import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import WebSocket from 'ws';
import { ROOM_PROTOCOL } from '../src/network/roomProtocol.mjs';
import { decodeSnapshotFrame } from '../src/network/protoAdapter';

async function findPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as any).port;
  await new Promise<void>(resolve => server.close(() => resolve()));
  return port;
}

type Msg = any;

function connectWs(url: string) {
  const ws = new WebSocket(url);
  const inbox: Msg[] = [];
  let wake: (() => void) | undefined;
  ws.on('message', (data, isBinary) => {
    if (isBinary || Buffer.isBuffer(data) && data.length > 0 && data[0] !== 123) {
      const buf = data instanceof ArrayBuffer ? data : (data as Buffer).buffer.slice((data as Buffer).byteOffset, (data as Buffer).byteOffset + (data as Buffer).byteLength);
      const snap = decodeSnapshotFrame(buf as ArrayBuffer);
      if (snap) inbox.push(snap);
    } else {
      try { inbox.push(JSON.parse(String(data))); } catch {}
    }
    wake?.();
  });
  const send = (msg: object) => ws.send(JSON.stringify(msg));
  async function next(predicate: (m: Msg) => boolean, timeout = 4500): Promise<Msg> {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const i = inbox.findIndex(predicate);
      if (i >= 0) return inbox.splice(i, 1)[0];
      await new Promise<void>(resolve => { const t = setTimeout(resolve, 60); wake = () => { clearTimeout(t); resolve(); }; });
      wake = undefined;
    }
    throw new Error('Mensaje esperado ausente: ' + JSON.stringify(inbox.at(-1)).slice(0, 300));
  }
  return { ws, send, next, inbox };
}

describe('server-frontend room communication', () => {
  let host: ChildProcess;
  let port: number;
  let base: string;
  const peers: WebSocket[] = [];

  beforeAll(async () => {
    port = await findPort();
    const binBase = process.env.SERVER_BIN || '../server-bin';
    const bin = existsSync(binBase) ? binBase : `${binBase}.exe`;
    host = spawn(bin, [], { env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
    await new Promise<void>((resolve, reject) => {
      host.stdout?.once('data', () => resolve());
      host.once('exit', (c) => reject(new Error('server exited ' + c)));
    });
    base = `http://127.0.0.1:${port}`;
  }, 20000);

  afterAll(() => {
    for (const ws of peers) try { ws.terminate(); } catch {}
    try { host?.kill(); } catch {}
  });

  async function connect(body: object) {
    const c = connectWs(`ws://127.0.0.1:${port}/api/rooms/ws`);
    peers.push(c.ws);
    await new Promise<void>((resolve, reject) => { c.ws.once('open', () => resolve()); c.ws.once('error', reject); });
    c.send({ protocol: ROOM_PROTOCOL, ...body });
    return c;
  }

  it('reports health and protocol', async () => {
    const health = await (await fetch(base + '/health')).json();
    expect(health.status).toBe('ok');
    expect(health.roomProtocol).toBe(ROOM_PROTOCOL);
  });

  it('rejects missing protocol', async () => {
    const stale = await connect({ type: 'create', maxPlayers: 2, protocol: undefined });
    const err = await stale.next(m => m.type === 'error');
    expect(err.code).toBe('PROTOCOL');
    stale.ws.close();
  });

  it('creates, joins, starts and syncs snapshots', async () => {
    const creator = await connect({ type: 'create', maxPlayers: 2 });
    const seat = await creator.next(m => m.type === 'seat');
    expect(seat.slot).toBe(0);
    const joiner = await connect({ type: 'join', code: seat.code });
    const seat2 = await joiner.next(m => m.type === 'seat');
    expect(seat2.slot).toBe(1);

    creator.send({ type: 'select', fighterId: 'bolivar' });
    creator.send({ type: 'ready', ready: true });
    joiner.send({ type: 'select', fighterId: 'lincoln' });
    joiner.send({ type: 'ready', ready: true });
    await creator.next(m => m.type === 'room' && m.players.every((p: any) => p?.ready));
    creator.send({ type: 'start' });
    const snap = await joiner.next(m => m.type === 'snapshot');
    expect(snap.players.length).toBe(2);
    expect(snap.stage).toBeDefined();
    expect(snap.world.camera.zoom).toBeGreaterThan(0);
    expect(snap.world.seed).toBeGreaterThan(0);

    joiner.send({ type: 'input', seq: 1, actions: ['right'] });
    const moved = await creator.next(m => m.type === 'snapshot' && m.ack[1] === 1 && m.players[1].vx > 0);
    expect(moved.players[1].x).toBeGreaterThan(snap.players[1].x);

    joiner.send({ type: 'input', seq: 2, actions: ['light'] });
    const attacking = await creator.next(m => m.type === 'snapshot' && m.players[1]?.atk?.spec?.ph?.length > 0, 3000);
    expect(attacking.players[1].atk.spec.ph[0].a).toHaveLength(2);
    expect(attacking.players[1].atk.spec.ph[0].hb).toBeDefined();

    // Mixed clients during a rollout: the upgraded socket opts in;
    // the other still gets regular states without unsolicited messages.
    creator.send({ type: 'rollbackSync', syncRequest: 1, stream: true });
    const baseline = await creator.next(m => m.type === 'rollbackSync' && m.syncRequest === 1);
    expect(baseline.stream).toBe(true);
    expect(baseline.checkpoint).toBeDefined();
    joiner.send({ type: 'input', seq: 3, actions: ['jump'] });
    const pushed = await creator.next(m => m.type === 'rollbackSync' && m.stream && m.syncRequest === undefined
      && m.inputs?.some((entry: any) => entry.slots[1].seq === 3 && entry.slots[1].held.includes('jump')));
    const later = await creator.next(m => m.type === 'rollbackSync' && m.stream && m.syncRequest === undefined && m.frame > pushed.frame);
    expect(later.inputs.length).toBeLessThanOrEqual(6);
    expect(later.inputs.at(-1).frame).toBe(later.frame);
    expect(later.inputs[0].frame).toBeLessThanOrEqual(pushed.frame);
    expect(joiner.inbox.some(m => m.type === 'rollbackSync')).toBe(false);
    joiner.send({ type: 'rollbackSync', syncRequest: 2, matchId: baseline.matchId, afterFrame: pushed.frame });
    const polled = await joiner.next(m => m.type === 'rollbackSync' && m.syncRequest === 2);
    expect(polled.stream).toBeUndefined();
    expect(polled.inputs[0].frame).toBe(pushed.frame + 1);
  });

  it.each([4, 8])('starts a room with %i players and confirms movement to every client', async capacity => {
    const creator = await connect({ type: 'create', maxPlayers: capacity, public: false });
    const seat = await creator.next(message => message.type === 'seat');
    const guests = await Promise.all(Array.from({ length: capacity - 1 }, () =>
      connect({ type: 'join', code: seat.code })));
    const clients = [creator, ...guests];
    const seats = [seat, ...await Promise.all(guests.map(guest =>
      guest.next(message => message.type === 'seat')))];
    expect(new Set(seats.map(player => player.slot)).size).toBe(capacity);

    for (const client of clients) {
      client.send({ type: 'select', fighterId: 'bolivar' });
      client.send({ type: 'ready', ready: true });
    }
    await creator.next(message => message.type === 'room' && message.players.every((player: any) => player?.ready));
    creator.send({ type: 'start' });
    const snapshots = await Promise.all(clients.map(client => client.next(message => message.type === 'snapshot')));
    expect(snapshots.every(snapshot => snapshot.players.length === capacity)).toBe(true);
    const movingSlot = seats.at(-1).slot;
    clients.at(-1)!.send({ type: 'input', seq: 1, actions: ['right'] });
    const confirmed = await Promise.all(clients.map(client =>
      client.next(message => message.type === 'snapshot' && message.ack[movingSlot] === 1)));
    expect(confirmed.every(snapshot => snapshot.players[movingSlot].vx > 0)).toBe(true);
    clients.forEach(client => client.ws.close());
  });


  it('isolates two simultaneous rooms with the new Asian fighters', async () => {
    const startDuel = async (stage: number) => {
      const host = await connect({ type: 'create', maxPlayers: 2, public: false });
      const hello = await host.next(message => message.type === 'hello');
      expect(hello.fighterIds).toEqual(expect.arrayContaining(['xijinping', 'kimjongun']));
      const seat = await host.next(message => message.type === 'seat');
      const guest = await connect({ type: 'join', code: seat.code });
      await guest.next(message => message.type === 'seat');
      host.send({ type: 'stage', stage });
      host.send({ type: 'select', fighterId: 'xijinping' });
      guest.send({ type: 'select', fighterId: 'kimjongun' });
      host.send({ type: 'ready', ready: true });
      guest.send({ type: 'ready', ready: true });
      await host.next(message => message.type === 'room' && message.stage === stage &&
        message.players.every((player: any) => player?.ready));
      host.send({ type: 'start' });
      const snapshot = await guest.next(message => message.type === 'snapshot');
      expect(snapshot.players.map((player: any) => player.fighterId)).toEqual(['xijinping', 'kimjongun']);
      return { host, guest, snapshot };
    };
    const [a, b] = await Promise.all([startDuel(0), startDuel(1)]);
    expect([a.snapshot.stage, b.snapshot.stage]).toEqual([0, 1]);
    a.guest.send({ type: 'input', seq: 1, actions: ['right'] });
    const moved = await a.host.next(message => message.type === 'snapshot' && message.ack[1] === 1);
    const untouched = await b.host.next(message => message.type === 'snapshot' && message.tick >= moved.tick);
    expect(untouched.stage).toBe(1);
    expect(untouched.ack[1]).not.toBe(1);
    expect(untouched.players[1].x).toBe(b.snapshot.players[1].x);
  });

});
