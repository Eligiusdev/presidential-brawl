import { Field, STRIDE } from '../render/wasmBridge';
import { TouchResponse } from '../engine/touchResponse';
import type { createPixiCombat } from '../render/pixiCombat';
import './OnlineArena.css';
import { isCompactSnapshot, unpackSnapshot } from '../network/compactSnapshot';
import { LiveRollback, type SyncReply } from '../network/liveRollback';
import { encodeBinaryInput, inputIsDue, inputMask, techniqueInputMask, type SentInput } from '../network/binaryInput';
import { ROOM_PROTOCOL, ROOM_RESUME_MS } from '../network/roomProtocol.mjs';
import { AdaptiveRenderQuality, onlineRenderSize } from '../engine/renderPerformance';
import { preloadMatchArt } from '../engine/matchArt';
import { clearPerformanceSamples, performanceMetricsEnabled, samplePerformance, markOnlinePerformance, recordOnlineFrame, recordPredictionFrame, startOnlinePerformance } from '../engine/performanceMetrics';
import { VictoryShowcase } from './VictoryShowcase';
import { sound } from '../audio/soundEngine';
import { useEffect, useRef, useState } from 'react';
import { Crown, Globe, KeyRound, Swords, Users, X } from 'lucide-react';
import { DEFAULT_P1_KEYS, DEFAULT_P2_KEYS } from '../config/defaultConfig';
import { PRESIDENTS_DATA } from '../data/presidents';
import { STAGES_DATA, type RoomCapacity } from '../data/stages';
import { PixelRenderer } from '../engine/pixelRenderer';
import { renderMatchState, type MatchSnapshot, type RoomState, type ServerRoomMessage } from '../network/matchState';
import { decodeSnapshotFrame } from '../network/protoAdapter';
import { worldFromRich } from '../sim/wasmWorld';
import { OnlineMatchHUD } from './OnlineMatchHUD';
import { OnlinePerformanceReport } from './OnlinePerformanceReport';
import { readOnlinePerformanceReport, type OnlineReportEnd, type OnlinePerformanceReport as FrozenOnlineReport } from '../engine/onlinePerformanceReport';
import { OnlineDiagnostics } from './OnlineDiagnostics';
import { SnapshotPlayback } from '../network/snapshotPlayback';
import { RoomPing } from '../network/roomPing';
import { scheduleRoomResume } from '../network/roomResume';
import { shouldPublishOnlineHud } from '../network/onlineHudState';
import { stageArt } from '../engine/stageAtmosphere';
import { roomInviteUrl, roomSocketUrl, type OnlineIntent } from '../network/roomClient';
import { getClientId, getPlayerName } from '../network/playerIdentity';
import type { GameConfig, PlayerAction } from '../types/game';
import { OnlineLobby } from './OnlineLobby';
import { TouchControls } from './TouchControls';

const onlineOptions = new URLSearchParams(window.location.search);
const pixiSetting = onlineOptions.get('pixi');
const rollbackSetting = onlineOptions.get('rollback');
const preferRollbackStream = onlineOptions.get('rollbackSync') !== 'poll';
const jumpInputMask = inputMask(new Set(['jump']));
const keys = new Map<string, PlayerAction>();
for (const bindings of [DEFAULT_P1_KEYS, DEFAULT_P2_KEYS]) {
  for (const action of Object.keys(bindings) as PlayerAction[]) {
    for (const code of bindings[action]) keys.set(code, action);
  }
}

const seatStorageKey = 'brawl-online-seat';
function readSeat(): Seat | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(seatStorageKey) ?? 'null') as Seat | null;
    if (saved && typeof saved.token === 'string' && roomCodePattern.test(saved.code)) return saved;
  } catch {}
  return null;
}
function saveSeat(seat: Seat | null) {
  try {
    if (seat) sessionStorage.setItem(seatStorageKey, JSON.stringify(seat));
    else sessionStorage.removeItem(seatStorageKey);
  } catch {}
}

const roomCodePattern = /^(?:[A-F0-9]{5}|[A-F0-9]{10})$/;

type Seat = Extract<ServerRoomMessage, { type: 'seat' }>;
type Samples = { previous: MatchSnapshot; latest: MatchSnapshot; at: number };

const readPose = (fighter: Pick<MatchSnapshot['players'][number], 'atk' | 'dead' | 'stun' | 'dashT'> | undefined, cinematic: boolean) =>
  !fighter || cinematic || fighter.dead || fighter.stun || fighter.dashT ? 'other'
    : !fighter.atk ? 'neutral' : fighter.atk.spec.k === 'l' ? 'light' : 'other';

export function NetworkPanel({ config, onActive, onOpenConfig, openSignal = 0, crtClass = '', intent = null, onIntentHandled }: {
  config: GameConfig; onActive: (active: boolean) => void; onOpenConfig: () => void; openSignal?: number; crtClass?: string;
  intent?: OnlineIntent | null; onIntentHandled?: () => void;
}) {
  const [invited] = useState(() => {
    const params = new URLSearchParams(location.search);
    const fromQuery = params.get('room');
    const fromPath = location.pathname.match(/^\/room\/([A-Za-z0-9]+)$/)?.[1];
    const code = fromQuery || fromPath;
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    return (code ?? (navigation?.type === 'reload' ? readSeat()?.code : '') ?? '').trim().toUpperCase();
  });
  const [open, setOpen] = useState(Boolean(invited));
  const [code, setCode] = useState(invited);
  useEffect(() => {
    if (!openSignal) return;
    setOpen(true);
    const fromPath = location.pathname.match(/^\/room\/([A-Za-z0-9]+)$/)?.[1];
    const fromQuery = new URLSearchParams(location.search).get('room');
    const next = (fromPath || fromQuery || '').trim().toUpperCase();
    if (next && roomCodePattern.test(next)) setCode(next);
  }, [openSignal]);
  const [capacity, setCapacity] = useState<RoomCapacity>(2);
  const [roomPublic, setRoomPublic] = useState(true);
  const [roomMode, setRoomMode] = useState<'ffa' | 'champion' | 'tournament'>('ffa');
  const [teamSize, setTeamSize] = useState(1);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [seat, setSeat] = useState<Seat | null>(null);
  const [status, setStatus] = useState('');
  const [incompatible, setIncompatible] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const retryUntil = useRef(0);
  const [busy, setBusy] = useState(false);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [roundReport, setRoundReport] = useState<FrozenOnlineReport | null>(null);
  const measurement = useRef<{ active: boolean; roundId: number | undefined } | null>(null);
  function keepRoundReport(end: OnlineReportEnd) {
    if (!performanceMetricsEnabled || !measurement.current?.active) return;
    const report = readOnlinePerformanceReport(end);
    if (report) setRoundReport(report);
  }
  const [snapshot, setSnapshot] = useState<MatchSnapshot | null>(null);
  const publishedHud = useRef<MatchSnapshot | null>(null);
  const roomRef = useRef(room);
  roomRef.current = room;
  const socket = useRef<WebSocket | null>(null);
  const authenticatedSocket = useRef<WebSocket | null>(null);
  const currentSeat = useRef<Seat | null>(null);
  const sequence = useRef(0);
  const [serverFighterIDs, setServerFighterIDs] = useState<string[]>();
  const serverCheckpointVersion = useRef<number | undefined>(undefined);
  const rollbackRequestId = useRef(0);
  const rollbackTimeline = useRef<LiveRollback | null>(null);
  const binaryInput = useRef(false);
  const techniqueSupport = useRef(false);
  const [showTechniques, setShowTechniques] = useState(false);
  const jumpSequence = useRef(-1);
  const lastSentInput = useRef<SentInput | null>(null);
  const reconnect = useRef<(() => void) | undefined>(undefined);
  const canvas = useRef<HTMLCanvasElement>(null);
  const samples = useRef<Samples | null>(null);
  const [playback] = useState(() => new SnapshotPlayback());
  const [touchResponse] = useState(() => new TouchResponse());
  const pendingTouches = useRef<{ seq: number; at: number }[]>([]);
  const fighterIds = room?.players.map(player => player?.fighterId ?? '').join(',') ?? '';
  useEffect(() => {
    const selected = new Set(fighterIds.split(','));
    void preloadMatchArt(PRESIDENTS_DATA.filter(fighter => selected.has(fighter.id)));
  }, [fighterIds]);
  const stageId = room ? (STAGES_DATA[room.stage] ?? STAGES_DATA[0]).id : undefined;
  useEffect(() => {
    if (!stageId) return;
    // Have both versions cached before the first drawn frame and later light transitions.
    stageArt(stageId, 'day');
    stageArt(stageId, 'night');
  }, [stageId]);
  const pressed = useRef(new Map<string, PlayerAction>());
  const touch = useRef(new Set<PlayerAction>());
  const enter = useRef<(request: { type: 'create'; maxPlayers: RoomCapacity; mode?: 'ffa' | 'champion' | 'tournament'; teamSize?: number; stocks?: number; public?: boolean; name?: string } | { type: 'join'; code: string } | { type: 'resume'; code: string; token: string }) => void>(() => {});
  const autoJoined = useRef(false);
  const onActiveRef = useRef(onActive);
  onActiveRef.current = onActive;
  const playing = Boolean(room?.playing && !room.standings);
  const showTouch = config.controls.touchMode === 'on' ||
    (config.controls.touchMode === 'auto' && ('ontouchstart' in window || navigator.maxTouchPoints > 0));
  const actions = () => {
    const held = new Set([...pressed.current.values(), ...touch.current]);
    if (!techniqueSupport.current) {
      held.delete('medium');
      held.delete('special');
    }
    return held;
  };
  const send = (message: object) => {
    if (socket.current?.readyState === WebSocket.OPEN && socket.current.bufferedAmount < 32000) {
      socket.current.send(JSON.stringify(message));
      return true;
    }
    return false;
  };
  const sendInput = () => {
    if (!socket.current || authenticatedSocket.current !== socket.current) return;
    if (socket.current.readyState !== WebSocket.OPEN || socket.current.bufferedAmount >= 32000) return;
    const held = actions();
    const mask = inputMask(held);
    const now = performance.now();
    if (!inputIsDue(lastSentInput.current, mask, now)) return;
    const seq = ++sequence.current;
    const frame = binaryInput.current ? encodeBinaryInput(seq, held) : null;
    if (frame) socket.current.send(frame);
    else socket.current.send(JSON.stringify({ type: 'input', seq, actions: [...held] }));
    if ((mask & jumpInputMask) && !((lastSentInput.current?.mask ?? 0) & jumpInputMask)) jumpSequence.current = seq;
    lastSentInput.current = { mask, at: now };
    return seq;
  };
  const clearInput = () => {
    pressed.current.clear(); touch.current.clear();
    if (performanceMetricsEnabled) { touchResponse.reset(); pendingTouches.current = []; }
    sendInput();
  };

  useEffect(() => {
    onActiveRef.current(open);
    return () => { onActiveRef.current(false); };
  }, [open]);

  enter.current = request => {
    sound.init();
    reconnect.current?.();
    reconnect.current = undefined;
    const manual = request.type === 'create' || request.type === 'join';
    if (manual) {
      retryUntil.current = 0;
      setRecovering(false);
      setIncompatible(false);
      if (performanceMetricsEnabled) { measurement.current = null; setRoundReport(null); }
      setRoom(null);
      setSeat(null);
      setSnapshot(null);
      samples.current = null;
      playback.reset();
      currentSeat.current = null;
      authenticatedSocket.current = null;
      saveSeat(null);
    }
    setBusy(true);
    if (manual || !retryUntil.current) setStatus('');
    setPingMs(null);
    publishedHud.current = null;
    const previous = socket.current;
    const url = new URL(roomSocketUrl());
    if (typeof DecompressionStream !== 'undefined') url.searchParams.set('snapshots', 'gzip1');
    const ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    serverCheckpointVersion.current = undefined;
    rollbackTimeline.current?.dispose();
    binaryInput.current = false;
    techniqueSupport.current = false;
    setShowTechniques(false);
    lastSentInput.current = null;
    socket.current = ws;
    if (previous && previous !== ws) try { previous.close(); } catch {}
    let lastReply = performance.now();
    const roomPing = new RoomPing();
    let lastWireSnapshotAt: number | null = null;
    const arrivals = () => {
      if (!performanceMetricsEnabled || document.hidden) return;
      const now = performance.now();
      if (lastWireSnapshotAt !== null) samplePerformance('wireSnapshot', now - lastWireSnapshotAt);
      lastWireSnapshotAt = now;
    };
    const onVisibility = () => {
      lastReply = performance.now();
      if (!document.hidden) return;
      roomPing.suspend();
      lastWireSnapshotAt = null;
      if (socket.current === ws) setPingMs(null);
    };
    document.addEventListener('visibilitychange', onVisibility);
    const stopWatching = () => {
      clearInterval(watchdog);
      document.removeEventListener('visibilitychange', onVisibility);
    };
    const watchdog = window.setInterval(() => {
      if (socket.current !== ws) { stopWatching(); return; }
      if (document.hidden) { lastReply = performance.now(); return; }
      const now = performance.now();
      const timeout = currentSeat.current ? 7000 : 30000;
      if ((request.type === 'resume' && retryUntil.current > 0 && Date.now() >= retryUntil.current) || now - lastReply > timeout) {
        disconnected(4000, 'connection timeout');
        ws.close(4000, 'connection timeout');
      }
      else {
        setPingMs(roomPing.current(now));
        roomPing.probe(now, () => send({ type: 'ping' }));
      }
    }, 1000);
    function incompatibleProtocol() {
      setIncompatible(true);
      setRecovering(false);
      setBusy(false);
      setStatus('La versión de esta página y la del servidor no coinciden.');
      socket.current = null;
      ws.close();
    }
    let unpacking = false;
    let queuedSnapshot: MessageEvent | null = null;
    let snapshotEpoch = 0;
    let wireRoom: RoomState | null = null;
    ws.onmessage = event => {
      if (socket.current !== ws) return;
      if (!(event.data instanceof ArrayBuffer) || !isCompactSnapshot(event.data)) {
        handleMessage(event);
        return;
      }
      lastReply = performance.now();
      arrivals();
      queuedSnapshot = event;
      if (unpacking) return;
      unpacking = true;
      void (async () => {
        try {
          while (queuedSnapshot && socket.current === ws) {
            const next = queuedSnapshot;
            queuedSnapshot = null;
            const start = performance.now();
            const epoch = snapshotEpoch;
            try {
              const frame = await unpackSnapshot(next.data);
              if (socket.current === ws && epoch === snapshotEpoch) {
                handleMessage(new MessageEvent('message', { data: frame }), next.data.byteLength);
                samplePerformance('unpack', performance.now() - start);
              }
            } catch {
              // The next independently encoded state can still be applied.
            }
          }
        } finally {
          unpacking = false;
        }
      })();
    };
    function handleMessage(event: MessageEvent, wireBytes?: number) {
      if (socket.current !== ws) return;
      const networkStart = performanceMetricsEnabled ? performance.now() : 0;
      let data: ServerRoomMessage | SyncReply;
      if (event.data instanceof ArrayBuffer) {
        const snap = decodeSnapshotFrame(event.data);
        if (!snap) return;
        data = snap as any;
      } else {
        try { data = JSON.parse(String(event.data)); } catch { return; }
      }
      lastReply = performance.now();
      if (data.type === 'pong') {
        const ms = roomPing.pong(lastReply);
        if (ms !== null && !document.hidden) {
          setPingMs(Math.round(ms));
          samplePerformance('rtt', ms);
        }
        return;
      }
      if (data.type === 'snapshot' && wireBytes === undefined) arrivals();
      if (networkStart) {
        const cost = lastReply - networkStart;
        samplePerformance('network', cost);
        if (data.type === 'snapshot' || data.type === 'rollbackSync') {
          const bytes = wireBytes ?? (typeof event.data === 'string' ? new Blob([event.data]).size : event.data.byteLength);
          markOnlinePerformance(data.type === 'snapshot' ? 'snapshot' : data.checkpoint ? 'checkpoint' : data.syncRequest === undefined ? 'confirmed stream' : 'confirmed inputs', bytes, cost, networkStart);
        }
      }
      if (data.type === 'rollbackSync') {
        rollbackTimeline.current?.receive(data);
        return;
      }
      if (data.type === 'hello') {
        binaryInput.current = data.binaryInput === true;
        techniqueSupport.current = ((data.inputMask ?? 0) & techniqueInputMask) === techniqueInputMask;
        setShowTechniques(techniqueSupport.current);
        serverCheckpointVersion.current = data.checkpointVersion;
        setServerFighterIDs(data.fighterIds);
        if (data.protocol !== ROOM_PROTOCOL) incompatibleProtocol();
        else send({
          ...request, protocol: ROOM_PROTOCOL, clientId: getClientId(),
          ...(request.type === 'resume' ? {} : { name: getPlayerName() || 'Jugador' }),
        });
        return;
      }
      if (data.type === 'seat') {
        authenticatedSocket.current = ws;
        pressed.current.clear();
        touch.current.clear();
        jumpSequence.current = -1;
        lastSentInput.current = null;
        saveSeat(data);
        retryUntil.current = 0;
        setRecovering(false);
        pendingTouches.current = [];
        currentSeat.current = data;
        sequence.current = Math.max(sequence.current, data.seq);
        setSeat(data);
        setBusy(false);
        setStatus('');
        setCode(data.code);
      }
      if (data.type === 'room') {
        if (wireRoom?.revision !== undefined && data.revision !== undefined && data.revision <= wireRoom.revision) return;
        const reset = wireRoom?.playing !== data.playing || wireRoom?.roundId !== data.roundId;
        const priorRoom = wireRoom ?? roomRef.current;
        if (priorRoom?.playing && !priorRoom.standings && (data.standings || !data.playing)) {
          const disconnectedPlayer = priorRoom.players.some((player, index) => player && !data.players[index]?.connected);
          keepRoundReport(disconnectedPlayer ? 'disconnected' : 'round-ended');
        }
        if (!data.playing) measurement.current = null;
        wireRoom = data;
        setRoom(data);
        if (reset) {
          snapshotEpoch++;
          queuedSnapshot = null;
          samples.current = null;
          playback.reset();
          publishedHud.current = null;
          pendingTouches.current = [];
          lastSentInput.current = null;
          jumpSequence.current = -1;
          pressed.current.clear();
          touch.current.clear();
          setSnapshot(null);
        }
      }
      if (data.type === 'snapshot') {
        // A queued frame from an earlier round can arrive after the next room state.
        if (data.roundId !== undefined && (!wireRoom?.playing || data.roundId !== wireRoom.roundId)) return;
        const last = samples.current?.latest;
        if (last && (data.frame ?? data.tick) <= (last.frame ?? last.tick)) return;
        const at = performance.now();
        if (samples.current) samplePerformance('snapshot', at - samples.current.at);
        samples.current = { previous: last ?? data, latest: data, at };
        playback.push(data);
        if (performanceMetricsEnabled && currentSeat.current) {
          const ack = data.ack[currentSeat.current.slot] ?? -1;
          while (pendingTouches.current.length && pendingTouches.current[0].seq <= ack) {
            samplePerformance('ack', at - pendingTouches.current.shift()!.at);
          }
        }
        if (last) {
          if (data.world.winnerPi !== null && last.world.winnerPi === null) sound.win();
          else if (data.players.some(p => p.stocks < (last.players.find(player => player.slot === p.slot)?.stocks ?? p.stocks))) sound.ko();
          else if (data.cine && !last.cine) sound.siren();
          else if (data.players.some(p => p.damage > (last.players.find(player => player.slot === p.slot)?.damage ?? p.damage))) sound.hit();
        }
        if (shouldPublishOnlineHud(publishedHud.current, data)) {
          publishedHud.current = data;
          setSnapshot(data);
        }
      }
      if (data.type === 'error') {
        if (data.code === 'PROTOCOL') { incompatibleProtocol(); return; }
        if (data.code === 'BANNED') {
          currentSeat.current = null; retryUntil.current = 0; saveSeat(null);
          setSeat(null); setRoom(null); setBusy(false); socket.current = null; ws.close();
          setStatus(data.message);
          return;
        }
        setStatus(data.message);
        setBusy(false);
        if (!currentSeat.current || data.code === 'RESUME' || data.code === 'ROOM_MISSING') {
          if (data.code === 'RESUME' || data.code === 'ROOM_MISSING') {
            currentSeat.current = null;
            retryUntil.current = 0;
            setRecovering(false);
            saveSeat(null);
            setSeat(null);
            setRoom(null);
          }
          socket.current = null;
          ws.close();
        }
      }
    };
    function disconnected(closeCode: number, reason: string) {
      stopWatching();
      if (socket.current !== ws) return;
      const lastRoom = wireRoom ?? roomRef.current;
      if (lastRoom?.playing && !lastRoom.standings) keepRoundReport('disconnected');
      setPingMs(null);
      socket.current = null;
      setBusy(false);
      clearInput();
      const saved = currentSeat.current;
      if (saved && closeCode !== 4001 && closeCode !== 4003 && reason !== 'expired' && reason !== 'kick' && reason !== 'ban') {
        const now = Date.now();
        retryUntil.current ||= now + ROOM_RESUME_MS;
        if (now < retryUntil.current) {
          setRecovering(true);
          setStatus('Conexión interrumpida. Intentando recuperar tu puesto…');
          reconnect.current = scheduleRoomResume(retryUntil.current,
            () => enter.current({ type: 'resume', code: saved.code, token: saved.token }),
            () => {
              reconnect.current = undefined;
              if (!socket.current && currentSeat.current === saved) finishDisconnect();
            });
          return;
        }
      }
      finishDisconnect();

      function finishDisconnect() {
        currentSeat.current = null;
        retryUntil.current = 0;
        if (closeCode !== 4001) saveSeat(null);
        setRecovering(false);
        setSeat(null);
        setRoom(null);
        setSnapshot(null);
        samples.current = null;
        playback.reset();
        setStatus(closeCode === 4003 ? (reason === 'ban' ? 'Fuiste vetado de esta sala.' : 'El anfitrión te expulsó de la sala.') : closeCode === 4001 ? 'El puesto se abrió en otra conexión.' : saved
          ? 'No se pudo recuperar tu puesto. Puedes volver a intentar con el código.'
          : 'No se pudo conectar con el servidor de salas.');
      }
    }
    ws.onclose = event => disconnected(event.code, event.reason);
  };
  useEffect(() => () => {
    reconnect.current?.();
    reconnect.current = undefined;
    const ws = socket.current;
    socket.current = null;
    ws?.close();
  }, []);

  // Join/create requests coming from the online rooms browser.
  useEffect(() => {
    if (!intent) return;
    setOpen(true);
    enter.current(intent.type === 'create' ? { ...intent, stocks: intent.stocks ?? config.match.stocks } : intent);
    onIntentHandled?.();
  }, [intent, onIntentHandled]);

  useEffect(() => {
    if (invited && roomCodePattern.test(invited) && !autoJoined.current) {
      autoJoined.current = true;
      const saved = readSeat();
      if (saved?.code === invited) {
        currentSeat.current = saved;
        enter.current({ type: 'resume', code: saved.code, token: saved.token });
        return;
      }
      enter.current({ type: 'join', code: invited });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function leave() {
    reconnect.current?.();
    reconnect.current = undefined;
    clearInput();
    send({ type: 'leave' });
    const ws = socket.current;
    socket.current = null;
    ws?.close();
    currentSeat.current = null;
    samples.current = null;
    playback.reset();
    publishedHud.current = null;
    setRoom(null);
    setSeat(null);
    setSnapshot(null);
    setBusy(false);
    setStatus('');
    retryUntil.current = 0;
    saveSeat(null);
    setRecovering(false);
    setIncompatible(false);
    setOpen(false);
  }

  useEffect(() => {
    if (!playing || !seat) return;
    const target = canvas.current;
    if (!target) return;
    const mode = config.video.onlineGraphics ?? 'auto';
    const renderer = new PixelRenderer();
    const mobile = document.documentElement.hasAttribute('data-mobile');
    const roomDuel = roomRef.current?.maxPlayers === 2;
    const quality = new AdaptiveRenderQuality(mode === 'hd' || config.video.adaptiveQuality !== false, mobile && mode !== 'hd');
    if (performanceMetricsEnabled) {
      if (measurement.current?.roundId !== room?.roundId) setRoundReport(null);
      measurement.current = { active: true, roundId: room?.roundId };
    }
    clearPerformanceSamples();
    const stopOnlinePerformance = startOnlinePerformance();
    pendingTouches.current = [];
    const slot = seat.slot;
    // Versus shares the local renderer; WebGL remains available for A/B tests.
    const pixiEnabled = pixiSetting === '1';
    const rollbackEnabled = rollbackSetting === '1' || (roomDuel && rollbackSetting !== '0');
    let stopped = false;
    let pixi: Awaited<ReturnType<typeof createPixiCombat>> | undefined;
    let preparingPixi = false;
    let pixiWarmupFrames = 0;
    let readRenderView: ((id: number) => Float32Array | null) | undefined;
    let pixiUnavailable = !pixiEnabled;
    const startPixiFrame = () => frame(performance.now());
    if ((rollbackEnabled || pixiEnabled) && serverCheckpointVersion.current !== undefined) {
      void import('../sim/wasmSim').then(module => module.loadWasmSim()).then(sim => {
        if (!stopped && sim.onlineCheckpointVersion === serverCheckpointVersion.current) {
          readRenderView = sim.onlineRenderView;
          if (!readRenderView) pixiUnavailable = true;
          if (rollbackEnabled && sim.online) rollbackTimeline.current = new LiveRollback(sim.online, slot, () => ++rollbackRequestId.current, preferRollbackStream);
        }
      }).catch(() => {});
    }
    let raf = 0;
    let nextPaintAt = performance.now();
    const paintStep = 1000 / 60;
    let previousPaint = 0;
    let appliedQuality = quality.quality;
    let dimensions = onlineRenderSize(config.video, mobile, appliedQuality);
    let previousCorrections = 0;
    let previousCheckpoints = 0;
    let wasPredicting = false;
    function frame(now: number) {
      if (!pixi) raf = requestAnimationFrame(frame);
      const buffer = samples.current;
      if (!target || !buffer || document.hidden || now + 2 < nextPaintAt) return;
      const frameStarted = performance.now();
      if (pixiEnabled && !preparingPixi && readRenderView) {
        preparingPixi = true;
        void import('../render/pixiCombat').then(module => module.createPixiCombat(target, buffer.latest, undefined, false, config.video.stageTime)).then(scene => {
          if (stopped) { scene.destroy(); return; }
          cancelAnimationFrame(raf);
          target.after(scene.app.canvas);
          target.hidden = true;
          target.parentElement?.classList.add('pixi-combat-active');
          pixi = scene;
          previousPaint = 0;
          nextPaintAt = 0;
          pixiWarmupFrames = 24;
          if (performanceMetricsEnabled) clearPerformanceSamples();
          scene.app.ticker.add(startPixiFrame);
          scene.app.ticker.start();
        }).catch(error => { pixiUnavailable = true; console.warn('Pixi combat unavailable', error); });
      }
      nextPaintAt += Math.max(1, Math.floor((now - nextPaintAt + 2) / paintStep) + 1) * paintStep;
      if (!pixi && appliedQuality !== quality.quality) {
        appliedQuality = quality.quality;
        dimensions = onlineRenderSize(config.video, mobile, appliedQuality);
      }
      const { width, height } = dimensions;
      if (!pixi && target.width !== width) target.width = width;
      if (!pixi && target.height !== height) target.height = height;
      const span = Math.max(33.33, (buffer.latest.tick - buffer.previous.tick) * 1000 / 60);
      const blend = Math.min(1, (now - buffer.at) / span);
      const since = (now - buffer.at) / (1000 / 60);
      const ping = roomRef.current?.players[slot]?.ping ?? 0;
      const prediction = Math.min(8, Math.max(0, since) + Math.min(5, 1 + ping / 20));
      sound.tickMusic(buffer.latest.players.some(p => p.stocks === 1 || p.damage > 150));
      const measuringFrame = pixiWarmupFrames === 0;
      const rollback = rollbackTimeline.current;
      const rollbackStart = performance.now();
      const predicted = (pixi || pixiUnavailable)
        ? rollback?.update(now, actions(), buffer.latest.frame ?? 0, Boolean(pixi)) : undefined;
      const predicting = Boolean(predicted) || Boolean(pixi && rollback?.hasRenderView(buffer.latest.frame ?? 0, now));
      if (rollback) {
        const rollbackCost = performance.now() - rollbackStart;
        if (measuringFrame) {
          samplePerformance('rollback', rollbackCost);
          recordPredictionFrame(predicting);
        }
        if (rollback.corrections !== previousCorrections || rollback.checkpoints !== previousCheckpoints || rollbackCost > 8) {
          markOnlinePerformance(rollback.checkpoints !== previousCheckpoints ? 'apply checkpoint' :
            rollback.corrections !== previousCorrections ? 'reconcile inputs' : 'slow prediction', undefined, rollbackCost, rollbackStart);
        }
        if (wasPredicting !== predicting) markOnlinePerformance(predicting ? 'predicting' : 'authoritative fallback');
        wasPredicting = predicting;
        previousCorrections = rollback.corrections;
        previousCheckpoints = rollback.checkpoints;
        if (performanceMetricsEnabled) {
          target.dataset.rollbackCorrections = String(rollback.corrections);
          target.dataset.rollbackCheckpoints = String(rollback.checkpoints);
        }
      }
      let cost: number;
      let visiblePose: 'neutral' | 'light' | 'other' = 'other';
      if (pixi && readRenderView) {
        const bridgeStart = performance.now();
        const view = rollback?.renderView(buffer.latest.frame ?? 0, now, readRenderView) ?? null;
        pixi.sync(view, buffer.latest, null, { previous: buffer.previous, blend });
        const drawStart = performance.now();
        if (measuringFrame) samplePerformance(view ? 'bridge' : 'bridgeFallback', drawStart - bridgeStart);
        pixi.app.render();
        if (performanceMetricsEnabled && showTouch && measuringFrame) {
          const offset = slot * STRIDE;
          const pose = view?.[offset + Field.Pose];
          visiblePose = view && !buffer.latest.cine ? (!view[offset + Field.Active] || pose === 3 || pose === 5
            ? 'other' : pose === 4 ? 'light' : 'neutral')
            : readPose(buffer.latest.players.find(p => p.slot === slot), Boolean(buffer.latest.cine));
        }
        cost = performance.now() - drawStart;
        if (measuringFrame) {
          samplePerformance('pixiDraw', cost);
          if (previousPaint) samplePerformance('pixiFrame', now - previousPaint);
        } else {
          pixiWarmupFrames--;
        }
      } else {
          const start = performance.now();
        const presentation = !predicted && (buffer.latest.world as any)?.rich ? playback.sample(now) : null;
        const snap = presentation?.latest ?? buffer.latest;
        const world = predicted ? worldFromRich(predicted) : (snap.world as any)?.rich
          ? worldFromRich(snap as any, (presentation?.previous ?? buffer.previous) as any, presentation?.blend ?? blend)
          : renderMatchState(buffer.previous, snap, blend, slot, actions(), prediction, jumpSequence.current);
        // Champion rounds also use the Versus camera when just two fighters
        // are active. Group rooms retain their full authoritative framing.
        if (world.fighters.length === 2) world.camera = undefined;
        renderer.renderWorld(target, world, config, quality.quality);
        if (performanceMetricsEnabled && showTouch) {
          visiblePose = readPose(world.fighters.find(f => f.pi === slot), Boolean(world.cine));
        }
        cost = performance.now() - start;
      }
      if (performanceMetricsEnabled && showTouch && measuringFrame) {
        const response = touchResponse.rendered(performance.now(), visiblePose);
        if (response !== undefined) samplePerformance('touchVisual', response);
      }
      if (previousPaint && measuringFrame) {
        quality.record(Math.min(160, now - previousPaint), performance.now() - frameStarted);
        recordOnlineFrame(now, previousPaint);
        samplePerformance('frame', now - previousPaint);
        samplePerformance('render', cost);
      }
      previousPaint = now;
    }
    const key = (e: KeyboardEvent) => {
      const action = keys.get(e.code);
      if (!action || e.ctrlKey || e.metaKey || e.altKey ||
        (e.type === 'keydown' && e.target instanceof HTMLElement && e.target.closest('button,input,select,textarea'))) return;
      e.preventDefault();
      if (e.repeat) return;
      if (e.type === 'keydown') {
        if (performanceMetricsEnabled) touchResponse.cancel();
        pressed.current.set(e.code, action);
      }
      else pressed.current.delete(e.code);
      sendInput();
    };
    const visibility = () => {
      if (document.hidden) clearInput();
      // Do not treat the time spent in another app as a frame/render spike.
      previousPaint = 0;
      nextPaintAt = 0;
    };
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    window.addEventListener('blur', clearInput);
    document.addEventListener('visibilitychange', visibility);
    lastSentInput.current = null;
    sendInput();
    const timer = window.setInterval(() => {
      sendInput();
      if (!document.hidden && (pixi || pixiUnavailable)) rollbackTimeline.current?.request(performance.now(), message =>
        (socket.current?.bufferedAmount ?? Infinity) < 8192 && send(message));
    }, 1000 / 30);
    raf = requestAnimationFrame(frame);
    return () => {
      stopped = true;
      if (pixi) {
        pixi.app.ticker.stop();
        pixi.destroy();
        target.hidden = false;
        target.parentElement?.classList.remove('pixi-combat-active');
      }
      if (measurement.current) measurement.current.active = false;
      stopOnlinePerformance();
      rollbackTimeline.current?.dispose();
      rollbackTimeline.current = null;
      cancelAnimationFrame(raf);
      clearInterval(timer);
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
      window.removeEventListener('blur', clearInput);
      document.removeEventListener('visibilitychange', visibility);
      clearInput();
    };
  }, [playing, room?.roundId, seat, config]);

  const reload = () => {
    const roomCode = currentSeat.current?.code || (roomCodePattern.test(code) ? code : null);
    const url = roomInviteUrl(roomCode ?? undefined);
    url.searchParams.set('refresh', Date.now().toString());
    location.replace(url);
  };
  const savedDiagnostics = performanceMetricsEnabled && roundReport && <OnlinePerformanceReport report={roundReport} />;
  const reloadButton = incompatible && <button type="button" className="console-btn" onClick={reload}>Recargar el juego</button>;
  const gameModes: Array<{ value: 'ffa' | 'tournament' | 'champion'; label: string; desc: string; icon: typeof Swords }> = [
    { value: 'ffa', label: 'Todos contra todos', desc: 'Cada jugador pelea por su cuenta', icon: Globe },
    { value: 'tournament', label: 'Equipos', desc: 'Lucha en equipos 2v2, 3v3 o 4v4', icon: Users },
    { value: 'champion', label: 'Champion', desc: 'El ganador avanza en la competencia', icon: Crown },
  ];
  const formatOptions = roomMode === 'tournament'
    ? [{ key: '2v2', maxPlayers: 4 as RoomCapacity, teamSize: 2, label: '2 vs 2' }, { key: '3v3', maxPlayers: 6 as RoomCapacity, teamSize: 3, label: '3 vs 3' }, { key: '4v4', maxPlayers: 8 as RoomCapacity, teamSize: 4, label: '4 vs 4' }]
    : [{ key: '2', maxPlayers: 2 as RoomCapacity, teamSize: 1, label: '2 jugadores' }, { key: '4', maxPlayers: 4 as RoomCapacity, teamSize: 1, label: '4 jugadores' }, { key: '6', maxPlayers: 6 as RoomCapacity, teamSize: 1, label: '6 jugadores' }, { key: '8', maxPlayers: 8 as RoomCapacity, teamSize: 1, label: '8 jugadores' }];
  const selectedFormat = formatOptions.find(f => f.maxPlayers === capacity && f.teamSize === teamSize) || formatOptions[0];
  if (!open) return null;
  if (room && seat && !room.playing) return <>
    <OnlineLobby fighterIDs={serverFighterIDs} stageTime={config.video.stageTime} room={room} slot={seat.slot} send={recovering || incompatible ? () => {} : send} leave={leave} onOpenConfig={onOpenConfig} />
    {status && <p className="online-status" role="status">{status} {reloadButton}</p>}
  </>;
  const championSlot = room?.standings?.[0];
  const champion = championSlot === undefined ? undefined : PRESIDENTS_DATA.find(f => f.id === room?.players[championSlot]?.fighterId);
  const localFighter = snapshot?.players.find(player => player.slot === seat?.slot);
  const groupArena = (snapshot?.players.length ?? (room?.mode === 'champion' ? 2 : room?.maxPlayers ?? 2)) > 2;
  const cleanOnline = (config.video.onlineGraphics ?? 'auto') !== 'arcade';
  const rivalDisconnected = room?.maxPlayers === 2 && seat != null &&
    room.players.some(player => player != null && player.slot !== seat.slot && !player.connected);
  const connectionNotice = !playing ? '' : recovering ? 'Intentando recuperar tu conexión…'
    : rivalDisconnected ? 'Tu rival perdió la conexión. Puede volver a la partida.' : '';
  if (room && seat) return <section data-gamepad-online data-gamepad-playing={playing || undefined} className={`online-screen online-match apex-frame apex-frame-combat ${cleanOnline ? '' : crtClass}`} aria-label="Combate en línea">
    <OnlineMatchHUD snap={snapshot} room={room} localSlot={seat.slot} pingMs={pingMs} />
    {performanceMetricsEnabled && playing && <OnlineDiagnostics />}
    <div className="online-arena" data-arena-framing={groupArena ? 'group' : 'versus'}>
      <canvas ref={canvas} data-renderer="canvas" className="pixel-canvas block h-full w-full object-contain" aria-label="Arena multijugador" />
      {showTouch && playing && !recovering && !incompatible && <div data-gamepad-ignore className="network-touch"><TouchControls inline techniques={showTechniques} ultReady={(localFighter?.ultCharge ?? 0) >= 100}
        hasGun={localFighter?.wk === 'mg' || localFighter?.wk === 'rocket'} movement={config.controls.touchMovement} scale={config.controls.touchScale ?? 1} layout={config.controls.touchLayout} joystick={config.controls.touchJoystick} dpad={config.controls.touchDpad} placements={config.controls.touchButtons} onAction={(action, down) => {
        const touchStarted = performanceMetricsEnabled && down && !document.hidden ? performance.now() : null;
        if (performanceMetricsEnabled) {
          if (action === 'light') {
            if (touchStarted !== null) touchResponse.press(touchStarted, actions().size === 0);
            else if (!down) touchResponse.release();
          } else if (down) touchResponse.cancel();
        }
        if (down) {
          touch.current.add(action);
        } else touch.current.delete(action);
        const seq = sendInput();
        if (touchStarted !== null && seq !== undefined) {
          if (pendingTouches.current.length >= 32) pendingTouches.current.shift();
          pendingTouches.current.push({ seq, at: touchStarted });
        }
      }} /></div>}
      <div className="online-connection-notice" role="status" aria-label="Estado de conexión del combate">
        {connectionNotice && <span>{connectionNotice}</span>}
      </div>
      {room.standings && <section className="online-results" aria-label="Posiciones">
        <h2>{room.mode === 'champion' ? ((room.championNext ?? 0) < (room.championSize ?? 0) ? 'Resultado del duelo' : 'Campeón') : room.mode === 'tournament' ? 'Resultados por equipos' : 'Posiciones'}</h2>
        {champion && <VictoryShowcase key={champion.id} fighter={champion} />}
        {room.mode === 'tournament' ? (() => {
          const ts = room.teamSize || 1;
          const teams = new Map<number, { team: number; slots: number[]; best: number }>();
          room.standings!.forEach((slot, place) => {
            const team = Math.floor(slot / ts);
            const t = teams.get(team) || { team, slots: [], best: place };
            t.slots.push(slot); t.best = Math.min(t.best, place); teams.set(team, t);
          });
          return <ol>{[...teams.values()].sort((a,b)=>a.best-b.best).map(t => <li key={t.team}>
            <strong>Equipo {String.fromCharCode(65+t.team)}</strong>
            <div style={{ fontSize: 12, opacity: .8 }}>{t.slots.map(s => { const hp = (samples.current?.latest ?? snapshot)?.players.find(h => h.slot === s); const f = PRESIDENTS_DATA.find(d => d.id === hp?.fighterId); return `J${s+1}${f?` · ${f.name}`:''}`; }).join(' · ')}</div>
          </li>)}</ol>;
        })() : <ol>{room.standings.map(slot => {
          const hp = (samples.current?.latest ?? snapshot)?.players.find(h => h.slot === slot); const fighter = PRESIDENTS_DATA.find(d => d.id === hp?.fighterId);
          return <li key={slot}>J{slot + 1}{fighter ? ` · ${fighter.name}` : ''}</li>;
        })}</ol>}
        {room.maxPlayers === 2 ? (() => {
          const connected = room.players.length === 2 && room.players.every(player => player?.connected);
          const ownChoice = room.postMatchVotes?.[seat.slot];
          const otherChoice = room.postMatchVotes?.[1 - seat.slot];
          const disabled = recovering || incompatible || !connected || room.roundId === undefined;
          const vote = (choice: 'rematch' | 'reselect') => send({
            type: 'postMatch', roundId: room.roundId, choice: ownChoice === choice ? '' : choice,
          });
          const message = !connected ? 'Tu rival se desconectó. Puedes esperar a que vuelva o salir de la sala.'
            : room.roundId === undefined ? 'Esta versión del servidor no admite revancha en la misma sala.'
            : ownChoice && otherChoice && ownChoice !== otherChoice ? 'Eligieron opciones distintas. Cambia tu voto para ponerse de acuerdo.'
            : otherChoice === 'rematch' ? 'Tu rival quiere la revancha.'
            : otherChoice === 'reselect' ? 'Tu rival quiere cambiar de personaje.'
            : ownChoice ? 'Esperando la decisión de tu rival.' : 'Los dos deben elegir la misma opción.';
          return <div className="flex flex-wrap justify-center gap-2" aria-label="Opciones después del duelo">
            <p className="basis-full text-center text-sm" role="status">{message}</p>
            <button type="button" className={ownChoice === 'rematch' ? 'console-btn console-btn-primary' : 'console-btn'}
              disabled={disabled} aria-pressed={ownChoice === 'rematch'} onClick={() => vote('rematch')}>Revancha</button>
            <button type="button" className={ownChoice === 'reselect' ? 'console-btn console-btn-primary' : 'console-btn'}
              disabled={disabled} aria-pressed={ownChoice === 'reselect'} onClick={() => vote('reselect')}>Cambiar personaje</button>
          </div>;
        })() : room.hostSlot === seat.slot && <button onClick={() => send({ type: 'lobby' })}>{room.mode === 'champion' && (room.championNext ?? 0) > 0 && (room.championNext ?? 0) < (room.championSize ?? 0) ? 'Siguiente duelo' : 'Volver a la sala'}</button>}
        {savedDiagnostics}
      </section>}
    </div>
    {recovering && !room.standings && savedDiagnostics && <div className="online-perf-reconnecting">{savedDiagnostics}</div>}
    <footer>
      <span role="status">{!(playing && recovering) && (status || (!showTouch && `J${seat.slot + 1} · WASD · J/K/L · C: definitiva`))}</span>
      {reloadButton}
      <button data-gamepad-back onClick={leave}>Salir</button>
    </footer>
  </section>;

  return <div data-gamepad-online className="console-modal-overlay" role="dialog" aria-modal="true" aria-label="Salas en línea" onMouseDown={(e) => { if (e.target === e.currentTarget) leave(); }}>
    <section className="console-modal room-modal">
      <header className="console-modal-head room-modal-head">
        <div className="room-modal-title">
          <div className="room-modal-icon" aria-hidden><Globe className="h-5 w-5" /></div>
          <div>
            <p className="console-modal-kicker">Multijugador en línea</p>
            <h2>Salas de combate</h2>
            <p className="room-modal-sub">Crea una sala o entra con un código para pelear en tiempo real.</p>
          </div>
        </div>
        <button type="button" data-gamepad-back className="console-modal-close" onClick={leave} aria-label="Cerrar"><X className="h-4 w-4" /></button>
      </header>

      <div className="console-modal-body room-modal-body">
        <section className="room-modal-section" aria-label="Crear sala">
          <div className="room-modal-section-head">
            <span className="room-modal-section-kicker"><Swords className="h-3.5 w-3.5" />Crear sala</span>
            <span className="room-modal-section-note">Elige modo y cantidad de personas</span>
          </div>
          <div className="room-mode-grid" role="radiogroup" aria-label="Modo de juego">
            {gameModes.map(mode => {
              const Icon = mode.icon;
              const selected = roomMode === mode.value;
              return <button
                key={mode.value}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`room-mode-card ${selected ? 'is-selected' : ''}`}
                disabled={incompatible || busy}
                onClick={() => {
                  sound.uiClick();
                  setRoomMode(mode.value);
                  if (mode.value === 'tournament') { setCapacity(4); setTeamSize(2); }
                  else { setCapacity(c => c < 2 ? 2 : c); setTeamSize(1); }
                }}
              >
                <span className="room-mode-icon" aria-hidden><Icon className="h-4 w-4" /></span>
                <span className="room-mode-text">
                  <strong>{mode.label}</strong>
                  <small>{mode.desc}</small>
                </span>
                <span className="room-mode-check" aria-hidden>{selected ? '●' : '○'}</span>
              </button>;
            })}
          </div>
          <div className="room-modal-section-head" style={{ marginTop: 8 }}>
            <span className="room-modal-section-kicker"><Users className="h-3.5 w-3.5" />{roomMode === 'tournament' ? 'Formato' : 'Jugadores'}</span>
          </div>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={roomMode === 'tournament' ? 'Formato de equipos' : 'Cantidad de jugadores'}>
            {formatOptions.map(f => {
              const selected = selectedFormat.key === f.key;
              return <button key={f.key} type="button" role="radio" aria-checked={selected}
                className={`console-btn ${selected ? 'console-btn-primary' : ''}`}
                disabled={incompatible || busy}
                onClick={() => { sound.uiClick(); setCapacity(f.maxPlayers); setTeamSize(f.teamSize); }}>
                {f.label}
              </button>;
            })}
          </div>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Visibilidad de la sala" style={{ marginTop: 4 }}>
            <button type="button" role="radio" aria-checked={roomPublic} className={`console-btn ${roomPublic ? 'console-btn-primary' : ''}`} disabled={incompatible || busy} onClick={() => { sound.uiClick(); setRoomPublic(true); }}><Globe className="h-4 w-4" />Pública</button>
            <button type="button" role="radio" aria-checked={!roomPublic} className={`console-btn ${!roomPublic ? 'console-btn-primary' : ''}`} disabled={incompatible || busy} onClick={() => { sound.uiClick(); setRoomPublic(false); }}>Privada</button>
          </div>
          <button type="button" data-gamepad-initial className="console-btn console-btn-primary room-modal-create" disabled={incompatible || busy} onClick={() => enter.current({ type: 'create', maxPlayers: selectedFormat.maxPlayers, mode: roomMode, teamSize: selectedFormat.teamSize, stocks: config.match.stocks, public: roomPublic, name: getPlayerName() || 'Jugador' })}>
            <Swords className="h-4 w-4" />Crear sala
          </button>
        </section>

        <div className="console-divider"><span>o únete con código</span></div>

        <section className="room-modal-section" aria-label="Unirse a sala">
          <div className="room-modal-section-head">
            <span className="room-modal-section-kicker"><KeyRound className="h-3.5 w-3.5" />Entrar a sala</span>
            <span className="room-modal-section-note">Pega el código que te compartieron</span>
          </div>
          <label className="room-code-field" htmlFor="room-code">
            <span className="room-code-label">Código de sala</span>
            <div className="room-code-input-wrap">
              <KeyRound className="h-4 w-4" aria-hidden />
              <input id="room-code" value={code} maxLength={10} placeholder="ABCDE" autoComplete="off" spellCheck={false}
                disabled={incompatible || busy}
                onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-F0-9]/g, '').slice(0, 10))} />
            </div>
          </label>
          <button type="button" className="console-btn room-modal-join" disabled={incompatible || busy || !roomCodePattern.test(code)} onClick={() => enter.current({ type: 'join', code })}>
            Entrar a la sala
          </button>
        </section>

        {savedDiagnostics}
        {(busy || status) && <p className={`console-modal-status ${status && !busy ? 'is-error' : ''}`} role="status">{busy ? 'Conectando con la sala…' : status} {reloadButton}</p>}
      </div>
    </section>
  </div>;
}
