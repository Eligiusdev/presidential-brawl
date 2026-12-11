import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { writeFileSync } from 'node:fs';
import WebSocket from 'ws';
import { expect, test } from 'vitest';
import { ROOM_PROTOCOL } from '../src/network/roomProtocol.mjs';
import { decodeSnapshotFrame } from '../src/network/protoAdapter';
import { encodeBinaryInput } from '../src/network/binaryInput';
import type { PlayerAction } from '../src/types/game';

type Message = Record<string, any>;
type Profile = 'direct' | 'delay' | 'jitter' | 'resume' | 'rematch' | 'reselect';
type Row = { id: number; mode: Profile; pass: boolean; stage: string; ms: Record<string, number>; error?: string };
const profiles: Profile[] = ['direct', 'delay', 'jitter', 'resume', 'rematch', 'reselect'];
const count = Number(process.env.PB_ONLINE_RUNS ?? 90);
const workers = Number(process.env.PB_ONLINE_WORKERS ?? 5);
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const round = (ms: number) => Math.round(ms * 100) / 100;
const names = ['bolivar', 'kennedy', 'aquiles', 'lincoln', 'juana'];

function peer(url: string, profile: Profile, seed: number) {
  const socket = new WebSocket(url);
  const inbox: Message[] = [];
  let wake: (() => void) | undefined;
  let order = seed + 1;
  let closed = false;
  let seq = 0;
  type Lane = {
    queue: { due: number; deliver: () => void }[];
    timer?: ReturnType<typeof setTimeout>;
  };
  const lanes: Record<'in' | 'out', Lane> = { in: { queue: [] }, out: { queue: [] } };
  const drain = (lane: Lane) => {
    lane.timer = undefined;
    while (!closed && lane.queue[0]?.due <= performance.now()) {
      lane.queue.shift()!.deliver();
    }
    if (!closed && lane.queue.length) {
      lane.timer = setTimeout(() => drain(lane), Math.max(1, Math.ceil(lane.queue[0].due - performance.now())));
    }
  };
  const schedule = (direction: 'in' | 'out', deliver: () => void) => {
    const delay = profile === 'delay' ? 30 : profile === 'jitter' ? 55 + ((order++ * 17) % 31) - 15 : 0;
    if (!delay) { deliver(); return; }
    // A FIFO per direction models TCP ordering even when nearby timer
    // deadlines coalesce. Separate timers per packet can invert select/ready.
    const lane = lanes[direction];
    const due = Math.max(performance.now() + delay, lane.queue.at(-1)?.due ?? 0);
    lane.queue.push({ due, deliver });
    if (lane.timer === undefined) drain(lane);
  };
  socket.on('message', (bytes, binary) => {
    const buffer = bytes as Buffer;
    const data = binary ? decodeSnapshotFrame(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer) : JSON.parse(String(bytes));
    if (!data) return;
    schedule('in', () => {
      if (inbox.push(data as Message) > 300) inbox.shift();
      wake?.();
    });
  });
  socket.on('close', () => { closed = true; wake?.(); });
  socket.on('error', () => { closed = true; wake?.(); });
  const opened = new Promise<void>((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('error', reject);
  });
  function send(message: object | ArrayBuffer) {
    schedule('out', () => {
      if (socket.readyState === WebSocket.OPEN) socket.send(message instanceof ArrayBuffer ? message : JSON.stringify(message));
    });
  }
  async function next(predicate: (m: Message) => boolean, description: string, timeout = 5000) {
    const deadline = performance.now() + timeout;
    for (;;) {
      const error = inbox.find(m => m.type === 'error');
      if (error) throw Error(`${description}: ${error.code} ${error.message}`);
      const i = inbox.findIndex(predicate);
      if (i >= 0) return inbox.splice(i, 1)[0];
      const left = deadline - performance.now();
      if (closed || left <= 0) throw Error(`${description}: ${closed ? 'socket closed' : 'timeout'}`);
      await new Promise<void>(resolve => {
        const timer = setTimeout(() => { wake = undefined; resolve(); }, left);
        wake = () => { clearTimeout(timer); wake = undefined; resolve(); };
      });
    }
  }
  const input = (...actions: PlayerAction[]) => { const id = ++seq; send(encodeBinaryInput(id, new Set(actions))!); return id; };
  return { socket, opened, send, next, input, seedSeq: (seqBase: number) => { seq = seqBase; },
    terminate() {
      closed = true;
      for (const lane of Object.values(lanes)) { clearTimeout(lane.timer); lane.queue.length = 0; }
      socket.terminate();
    } };
}

async function measure<T>(row: Row, key: string, fn: () => Promise<T>) {
  row.stage = key;
  const t = performance.now();
  const result = await fn();
  row.ms[key] = round(performance.now() - t);
  return result;
}

test.runIf(process.env.PB_ONLINE_RUNS !== undefined)('runs isolated online duel certification', { timeout: 300_000 }, async () => {
  const free = createServer();
  await new Promise<void>(done => free.listen(0, '127.0.0.1', done));
  const address = free.address();
  if (!address || typeof address === 'string') throw Error('Missing port');
  const port = address.port;
  await new Promise<void>(resolve => free.close(() => resolve()));
  const base = `http://127.0.0.1:${port}`;
  const url = `ws://127.0.0.1:${port}/api/rooms/ws`;
  const server = spawn(process.env.SERVER_BIN ?? '../server-bin', [], { env: { ...process.env, PORT: String(port), RENDER: '' }, stdio: ['ignore', 'ignore', 'pipe'] });
  let serverError = '';
  server.stderr?.on('data', data => { serverError += String(data); });
  const rows: Row[] = [];
  let next = 0;
  const persist = () => writeFileSync(process.env.PB_ONLINE_REPORT ?? '/tmp/pb-online-cert.json', JSON.stringify(rows.sort((a, b) => a.id - b.id), null, 2));

  async function duel(id: number) {
    const row: Row = { id, mode: profiles[(id - 1) % profiles.length], pass: false, stage: 'open', ms: {} };
    rows.push(row);
    const all: ReturnType<typeof peer>[] = [];
    const connect = async (request: object) => {
      const p = peer(url, row.mode, id + all.length);
      all.push(p);
      await p.opened;
      const hello = await p.next(m => m.type === 'hello', 'hello');
      expect(hello.protocol).toBe(ROOM_PROTOCOL);
      expect(hello.binaryInput).toBe(true);
      p.send({ protocol: ROOM_PROTOCOL, ...request });
      return { p, seat: await p.next(m => m.type === 'seat', 'seat') };
    };
    const t0 = performance.now();
    let keepWalking: ReturnType<typeof setInterval> | undefined;
    try {
      const host = await measure(row, 'create', () => connect({ type: 'create', maxPlayers: 2, stocks: 1, public: false }));
      let guest = await measure(row, 'join', () => connect({ type: 'join', code: host.seat.code }));
      expect([host.seat.slot, guest.seat.slot]).toEqual([0, 1]);
      expect(guest.seat.code).toBe(host.seat.code);
      const ids = [names[id % names.length], names[(id + 2) % names.length]];
      const ready = async () => {
        for (const [i, w] of [host, guest].entries()) {
          w.p.send({ type: 'select', fighterId: ids[i] });
          w.p.send({ type: 'ready', ready: true });
        }
        await host.p.next(m => m.type === 'room' && m.players?.every((p: Message, i: number) => p?.ready && p.fighterId === ids[i]), 'ready');
      };
      await measure(row, 'lobby', ready);
      const starting = await measure(row, 'start', async () => {
        host.p.send({ type: 'start' });
        const room = await host.p.next(m => m.type === 'room' && m.playing && !m.standings, 'playing');
        const states = await Promise.all([host, guest].map(w => w.p.next(m => m.type === 'snapshot' && m.players?.length === 2, 'initial snapshot')));
        for (const s of states) expect(s.players.map((p: Message) => p.fighterId)).toEqual(ids);
        return { room, states };
      });
      await measure(row, 'pingRtt', async () => { guest.p.send({ type: 'ping' }); await guest.p.next(m => m.type === 'pong', 'pong'); });
      let seq = 0;
      await measure(row, 'inputAckBoth', async () => {
        seq = guest.p.input('right');
        const snapshots = await Promise.all([host, guest].map(w => w.p.next(m => m.type === 'snapshot' && m.ack?.[1] >= seq &&
          m.players?.[1]?.x > starting.states[0].players[1].x && m.players[1].vx > 0, 'binary movement acknowledged')));
        expect(snapshots.every(m => m.tick >= starting.states[0].tick)).toBe(true);
      });
      await measure(row, 'attackAckBoth', async () => {
        seq = guest.p.input('light');
        await Promise.all([host, guest].map(w => w.p.next(m => m.type === 'snapshot' && m.ack?.[1] >= seq && m.players?.[1]?.atk, 'binary attack visible')));
      });
      await measure(row, 'rollbackCheckpoint', async () => {
        host.p.send({ type: 'rollbackSync', syncRequest: 1, stream: true });
        const state = await host.p.next(m => m.type === 'rollbackSync' && m.syncRequest === 1, 'rollback checkpoint');
        expect(state.checkpoint).toBeDefined();
        expect(state.stream).toBe(true);
      });
      await measure(row, 'rollbackPush', async () => {
        seq = guest.p.input('jump');
        await host.p.next(m => m.type === 'rollbackSync' && m.stream && !m.syncRequest && m.inputs?.some((e: Message) => e.slots[1]?.seq === seq && e.slots[1].held.includes('jump')), 'pushed confirmed input');
      });
      if (row.mode === 'resume') {
        await measure(row, 'resume', async () => {
          guest.p.terminate();
          await host.p.next(m => m.type === 'room' && m.players?.[1]?.connected === false, 'disconnected seat');
          guest = await connect({ type: 'resume', code: guest.seat.code, token: guest.seat.token });
          expect(guest.seat.slot).toBe(1);
          guest.p.seedSeq(seq);
          await host.p.next(m => m.type === 'room' && m.players?.[1]?.connected === true && m.playing, 'resumed room');
          seq = guest.p.input('right');
          await host.p.next(m => m.type === 'snapshot' && m.ack?.[1] >= seq && m.players?.[1]?.vx > 0, 'movement after resume');
        });
      }
      const ending = await measure(row, 'finish', async () => {
        // Walk the host off the unguarded left edge. Keep the input held;
        // the real server expires held inputs without refreshes after 500 ms.
        guest.p.input();
        host.p.input('left');
        keepWalking = setInterval(() => host.p.input('left'), 180);
        const done = await Promise.all([host, guest].map(w => w.p.next(m => m.type === 'room' && m.roundId === starting.room.roundId && m.standings?.length === 2, 'normal match end after ring-out', 16_000)));
        clearInterval(keepWalking);
        expect([...done[0].standings].sort()).toEqual([0, 1]);
        expect(done[1].standings).toEqual(done[0].standings);
        return done[0];
      });
      if (row.mode === 'rematch' || row.mode === 'reselect') {
        const choice = row.mode;
        await measure(row, choice, async () => {
          host.p.send({ type: 'postMatch', choice, roundId: ending.roundId });
          const waiting = await guest.p.next(m => m.type === 'room' && m.postMatchVotes?.[0] === choice, 'pending agreement');
          expect(waiting.roundId).toBe(ending.roundId);
          guest.p.send({ type: 'postMatch', choice, roundId: ending.roundId });
          await Promise.all([host, guest].map(async w => {
            const arrived = await w.p.next(m => m.type === 'room' && !m.standings && (choice === 'rematch' ? m.roundId > ending.roundId && m.playing : m.roundId === ending.roundId && !m.playing), choice);
            expect(arrived.code).toBe(ending.code);
            if (choice === 'reselect') expect(arrived.players.every((p: Message) => !p.fighterId && !p.ready)).toBe(true);
            else expect(arrived.players.map((p: Message) => p.fighterId)).toEqual(ids);
          }));
        });
      }
      row.stage = 'complete';
      row.pass = true;
    } catch (error) {
      row.error = String(error instanceof Error ? error.message : error).slice(0, 400);
    } finally {
      clearInterval(keepWalking);
      row.ms.total = round(performance.now() - t0);
      for (const p of all) {
        if (p.socket.readyState === WebSocket.OPEN) p.socket.send(JSON.stringify({ type: 'leave' }));
      }
      await sleep(40);
      all.forEach(p => p.terminate());
      persist();
    }
  }

  try {
    const deadline = performance.now() + 8000;
    for (;;) {
      try {
        if ((await fetch(base + '/health', { signal: AbortSignal.timeout(500) })).ok) break;
      } catch {}
      if (performance.now() > deadline) throw Error('Backend unavailable: ' + serverError.slice(-500));
      await sleep(60);
    }
    await Promise.all(Array.from({ length: workers }, async () => {
      while (next < count) await duel(++next);
    }));
    console.log(`online protocol: ${rows.filter(row => row.pass).length}/${rows.length}`);
    expect(rows.filter(row => !row.pass).map(row => `${row.id}:${row.stage}:${row.error}`)).toEqual([]);
  } finally {
    server.kill();
  }
});

// The regular duel certification only exercises two slots. Opt in to an
// eight-client loopback smoke so capacity regressions cannot hide in Cumbre.
test.runIf(process.env.PB_CUMBRE_RUNS !== undefined)(
  'keeps all seats synchronized in isolated Cumbre rooms',
  { timeout: 120_000 },
  async () => {
    const total = Number(process.env.PB_CUMBRE_RUNS);
    expect(Number.isSafeInteger(total) && total >= 1 && total <= 24).toBe(true);
    const listener = createServer();
    await new Promise<void>(done => listener.listen(0, '127.0.0.1', done));
    const address = listener.address();
    if (!address || typeof address === 'string') throw Error('Missing port');
    const { port } = address;
    await new Promise<void>(resolve => listener.close(() => resolve()));
    const url = `ws://127.0.0.1:${port}/api/rooms/ws`;
    const server = spawn(process.env.SERVER_BIN ?? '../server-bin', [], {
      env: { ...process.env, PORT: String(port), RENDER: '' },
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let serverError = '';
    server.stderr?.on('data', data => { serverError += String(data); });
    const results: (Row & { players: number })[] = [];
    const roster = ['bolivar', 'kennedy', 'aquiles', 'lincoln', 'juana', 'robinson', 'obama', 'napoleon'];

    try {
      const deadline = performance.now() + 8000;
      for (;;) {
        try {
          if ((await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(500) })).ok) break;
        } catch {}
        if (performance.now() > deadline) throw Error('Backend unavailable: ' + serverError.slice(-500));
        await sleep(60);
      }
      for (let i = 0; i < total; i++) {
        const players = i % 2 ? 8 : 4;
        const mode = i % 4 < 2 ? 'direct' : 'jitter';
        const row: Row & { players: number } = { id: i + 1, players, mode, pass: false, stage: 'open', ms: {} };
        results.push(row);
        const all: ReturnType<typeof peer>[] = [];
        const connect = async (request: object) => {
          const p = peer(url, mode, i + all.length);
          all.push(p);
          await p.opened;
          const hello = await p.next(m => m.type === 'hello', 'Cumbre hello');
          expect(hello.protocol).toBe(ROOM_PROTOCOL);
          expect(hello.binaryInput).toBe(true);
          p.send({ protocol: ROOM_PROTOCOL, ...request });
          return { p, seat: await p.next(m => m.type === 'seat', 'Cumbre seat') };
        };
        try {
          const host = await connect({ type: 'create', maxPlayers: players, stocks: 1, public: false });
          const group = [host];
          for (let j = 1; j < players; j++) {
            group.push(await connect({ type: 'join', code: host.seat.code }));
          }
          expect(group.map(w => w.seat.slot)).toEqual(Array.from({ length: players }, (_, j) => j));
          const ids = roster.slice(0, players);
          await measure(row, 'ready', async () => {
            group.forEach((w, j) => {
              w.p.send({ type: 'select', fighterId: ids[j] });
              w.p.send({ type: 'ready', ready: true });
            });
            await host.p.next(m => m.type === 'room' && m.players?.length === players &&
              m.players.every((p: Message, j: number) => p?.ready && p.fighterId === ids[j]), 'all Cumbre seats ready');
          });
          const first = await measure(row, 'start', async () => {
            host.p.send({ type: 'start' });
            const frames = await Promise.all(group.map(w => w.p.next(
              m => m.type === 'snapshot' && m.players?.length === players, 'first Cumbre frame')));
            for (const f of frames) expect(f.players.map((p: Message) => p.fighterId)).toEqual(ids);
            return frames[0];
          });
          const seqs = await measure(row, 'inputAckAll', async () => {
            const seqs = group.map(w => w.p.input('right'));
            await Promise.all(group.map(w => w.p.next(m => m.type === 'snapshot' &&
              m.tick >= first.tick && seqs.every((seq, j) => m.ack?.[j] >= seq), 'all Cumbre inputs acknowledged')));
            return seqs;
          });
          if (players === 8) {
            await measure(row, 'resumeLastSeat', async () => {
              const last = group[7];
              last.p.terminate();
              await host.p.next(m => m.type === 'room' && m.playing && m.players?.[7]?.connected === false, 'last seat disconnected');
              const resumed = await connect({ type: 'resume', code: last.seat.code, token: last.seat.token });
              expect(resumed.seat.slot).toBe(7);
              resumed.p.seedSeq(seqs[7]);
              group[7] = resumed;
              await host.p.next(m => m.type === 'room' && m.players?.[7]?.connected && m.playing, 'last seat resumed');
              const seq = resumed.p.input('light');
              await Promise.all(group.map(w => w.p.next(m => m.type === 'snapshot' && m.ack?.[7] >= seq, 'resumed input acknowledged')));
            });
          }
          row.stage = 'complete';
          row.pass = true;
        } catch (error) {
          row.error = String(error instanceof Error ? error.message : error).slice(0, 400);
        } finally {
          for (const p of all) {
            if (p.socket.readyState === WebSocket.OPEN) p.socket.send(JSON.stringify({ type: 'leave' }));
          }
          await sleep(40);
          for (const p of all) p.terminate();
          writeFileSync(process.env.PB_CUMBRE_REPORT ?? '/tmp/pb-cumbre-cert.json', JSON.stringify(results, null, 2));
        }
      }
      console.log(`Cumbre protocol: ${results.filter(r => r.pass).length}/${results.length}`);
      expect(results.filter(r => !r.pass).map(r => `${r.players}/${r.mode}/${r.stage}: ${r.error}`)).toEqual([]);
    } finally {
      server.kill();
    }
  },
);
