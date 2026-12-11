import { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { DataConnection } from 'peerjs';
import {
  ConnectionStatus,
  GameId,
  GameSnapshot,
  PeerMessage,
  PlayerId,
  ScoreBoard,
} from '../types/arcade';

const ROOM_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const PEER_PREFIX = 'neonarcade-v2-';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

export function generateRoomCode(): string {
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return `PLAY-${suffix}`;
}

export function normalizeRoomCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!cleaned) return '';
  if (cleaned.length === 4 && !cleaned.includes('-')) {
    return `PLAY-${cleaned}`;
  }
  return cleaned;
}

function toPeerId(roomCode: string): string {
  return `${PEER_PREFIX}${normalizeRoomCode(roomCode)}`;
}

function getClientId(): string {
  const key = 'neon-arcade-client-id';
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const created = `c-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(key, created);
    return created;
  } catch {
    return `c-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function getRoomCodeFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  const room = params.get('room');
  return room ? normalizeRoomCode(room) : '';
}

export function syncUrlRoomParam(roomCode: string | null): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (roomCode) {
    url.searchParams.set('room', roomCode);
  } else {
    url.searchParams.delete('room');
  }
  window.history.replaceState({}, '', url.toString());
}

export interface IncomingPacket {
  game: GameId;
  matchSeed: number;
  payload: unknown;
  seq: number;
}

export interface MultiplayerState {
  status: ConnectionStatus;
  errorMessage: string | null;
  roomCode: string;
  role: 'host' | 'guest' | null;
  localPlayer: PlayerId;
  p1Name: string;
  p2Name: string;
  activeGame: GameId | null;
  scores: ScoreBoard;
  matchSeed: number;
  startingPlayer: PlayerId;
  latencyMs: number | null;
  restoredSnapshot: GameSnapshot | null;
  lastPacket: IncomingPacket | null;
}

export function useMultiplayer(initialLocalName: string) {
  const [state, setState] = useState<MultiplayerState>({
    status: 'idle',
    errorMessage: null,
    roomCode: '',
    role: null,
    localPlayer: 'p1',
    p1Name: initialLocalName || 'Player 1',
    p2Name: 'Waiting...',
    activeGame: null,
    scores: { p1: 0, p2: 0, draws: 0 },
    matchSeed: 1,
    startingPlayer: 'p1',
    latencyMs: null,
    restoredSnapshot: null,
    lastPacket: null,
  });

  const peerRef = useRef<Peer | null>(null);
  const connRef = useRef<DataConnection | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const localNameRef = useRef(initialLocalName || 'Player');
  const clientIdRef = useRef(getClientId());
  const snapshotRef = useRef<GameSnapshot | null>(null);
  const lastHeardRef = useRef<number>(Date.now());
  const packetSeqRef = useRef<number>(0);
  const manualLeaveRef = useRef<boolean>(false);
  const reconnectTimerRef = useRef<number | null>(null);
  const autoRetryCountRef = useRef<number>(0);

  const clearReconnectTimer = () => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  };

  const cleanupPeer = useCallback(() => {
    clearReconnectTimer();
    if (connRef.current) {
      try {
        connRef.current.close();
      } catch {
        // Ignore close errors
      }
      connRef.current = null;
    }
    if (peerRef.current) {
      try {
        peerRef.current.destroy();
      } catch {
        // Ignore destroy errors
      }
      peerRef.current = null;
    }
  }, []);

  const sendRaw = useCallback((msg: PeerMessage) => {
    const conn = connRef.current;
    if (conn && conn.open) {
      try {
        conn.send(msg);
      } catch {
        // Ignore transient send error
      }
    }
  }, []);

  const handleIncomingMessage = useCallback(
    (msg: PeerMessage) => {
      lastHeardRef.current = Date.now();

      switch (msg.type) {
        case 'PING': {
          sendRaw({ type: 'PONG', ts: msg.ts });
          break;
        }
        case 'PONG': {
          const rtt = Math.max(1, Math.round(Date.now() - msg.ts));
          setState((prev) => ({ ...prev, latencyMs: rtt }));
          break;
        }
        case 'HELLO': {
          // Host receives guest greeting
          const cur = stateRef.current;
          const guestName = msg.name.trim() || 'Player 2';
          setState((prev) => ({
            ...prev,
            status: 'connected',
            errorMessage: null,
            p2Name: guestName,
          }));
          sendRaw({
            type: 'WELCOME',
            p1Name: cur.p1Name,
            p2Name: guestName,
            activeGame: cur.activeGame,
            scores: cur.scores,
            matchSeed: cur.matchSeed,
            startingPlayer: cur.startingPlayer,
            snapshot: snapshotRef.current,
          });
          break;
        }
        case 'WELCOME': {
          autoRetryCountRef.current = 0;
          setState((prev) => ({
            ...prev,
            status: 'connected',
            errorMessage: null,
            p1Name: msg.p1Name,
            p2Name: msg.p2Name,
            activeGame: msg.activeGame,
            scores: msg.scores,
            matchSeed: msg.matchSeed,
            startingPlayer: msg.startingPlayer,
            restoredSnapshot: msg.snapshot,
          }));
          break;
        }
        case 'SWITCH_GAME': {
          snapshotRef.current = null;
          setState((prev) => ({
            ...prev,
            activeGame: msg.game,
            matchSeed: msg.matchSeed,
            startingPlayer: msg.startingPlayer,
            restoredSnapshot: null,
            lastPacket: null,
          }));
          break;
        }
        case 'REMATCH': {
          snapshotRef.current = null;
          setState((prev) => ({
            ...prev,
            activeGame: msg.game,
            matchSeed: msg.matchSeed,
            startingPlayer: msg.startingPlayer,
            restoredSnapshot: null,
            lastPacket: null,
          }));
          break;
        }
        case 'SCORE_SYNC': {
          setState((prev) => ({ ...prev, scores: msg.scores }));
          break;
        }
        case 'NAME_UPDATE': {
          setState((prev) => ({
            ...prev,
            p1Name: msg.player === 'p1' ? msg.name : prev.p1Name,
            p2Name: msg.player === 'p2' ? msg.name : prev.p2Name,
          }));
          break;
        }
        case 'GAME_PACKET': {
          packetSeqRef.current += 1;
          setState((prev) => ({
            ...prev,
            lastPacket: {
              game: msg.game,
              matchSeed: msg.matchSeed,
              payload: msg.payload,
              seq: packetSeqRef.current,
            },
          }));
          break;
        }
      }
    },
    [sendRaw]
  );

  const wireConnection = useCallback(
    (conn: DataConnection, role: 'host' | 'guest') => {
      if (connRef.current && connRef.current !== conn) {
        try {
          connRef.current.close();
        } catch {
          // Ignore old connection close
        }
      }
      connRef.current = conn;
      lastHeardRef.current = Date.now();

      const onOpen = () => {
        lastHeardRef.current = Date.now();
        if (role === 'guest') {
          sendRaw({
            type: 'HELLO',
            name: localNameRef.current,
            clientId: clientIdRef.current,
          });
        }
      };

      if (conn.open) {
        onOpen();
      } else {
        conn.on('open', onOpen);
      }

      conn.on('data', (data) => {
        if (data && typeof data === 'object' && 'type' in data) {
          handleIncomingMessage(data as PeerMessage);
        }
      });

      conn.on('close', () => {
        if (connRef.current !== conn || manualLeaveRef.current) return;
        connRef.current = null;
        setState((prev) => ({
          ...prev,
          status: 'disconnected',
          latencyMs: null,
          errorMessage:
            role === 'host'
              ? 'Opponent disconnected. Waiting for them to rejoin with the room code...'
              : 'Connection to host was lost.',
        }));
      });

      conn.on('error', () => {
        if (connRef.current !== conn || manualLeaveRef.current) return;
        setState((prev) => ({
          ...prev,
          status: 'disconnected',
          latencyMs: null,
          errorMessage: 'Room connection dropped briefly. You can rejoin with the room code.',
        }));
      });
    },
    [handleIncomingMessage, sendRaw]
  );

  const createRoom = useCallback(
    (hostName: string, initialGame: GameId | null = null) => {
      manualLeaveRef.current = false;
      cleanupPeer();
      localNameRef.current = hostName.trim() || 'Host';
      snapshotRef.current = null;

      const attemptCreate = (code: string, attempt = 0) => {
        setState({
          status: 'creating',
          errorMessage: null,
          roomCode: code,
          role: 'host',
          localPlayer: 'p1',
          p1Name: localNameRef.current,
          p2Name: 'Waiting for opponent...',
          activeGame: initialGame,
          scores: { p1: 0, p2: 0, draws: 0 },
          matchSeed: 1,
          startingPlayer: 'p1',
          latencyMs: null,
          restoredSnapshot: null,
          lastPacket: null,
        });

        const peer = new Peer(toPeerId(code), {
          debug: 0,
          config: { iceServers: ICE_SERVERS },
        });
        peerRef.current = peer;

        peer.on('open', () => {
          syncUrlRoomParam(code);
          setState((prev) => ({
            ...prev,
            status: 'waiting',
            errorMessage: null,
          }));
        });

        peer.on('connection', (conn) => {
          wireConnection(conn, 'host');
        });

        peer.on('disconnected', () => {
          if (!manualLeaveRef.current && peerRef.current === peer && !peer.destroyed) {
            try {
              peer.reconnect();
            } catch {
              // Ignore reconnect error
            }
          }
        });

        peer.on('error', (err) => {
          const errType = (err as { type?: string }).type;
          if (errType === 'unavailable-id' && attempt < 3) {
            cleanupPeer();
            attemptCreate(generateRoomCode(), attempt + 1);
            return;
          }
          setState((prev) => ({
            ...prev,
            status: 'error',
            errorMessage:
              errType === 'unavailable-id'
                ? 'That room code is already active. Please try again.'
                : `Unable to open private room: ${err.message || 'Please try again.'}`,
          }));
        });
      };

      attemptCreate(generateRoomCode(), 0);
    },
    [cleanupPeer, wireConnection]
  );

  const joinRoom = useCallback(
    (rawCode: string, guestName: string, isAutoRetry = false) => {
      const normalized = normalizeRoomCode(rawCode);
      if (!normalized) {
        setState((prev) => ({
          ...prev,
          status: 'error',
          errorMessage: 'Please enter a valid room code (e.g., PLAY-7X4K).',
        }));
        return;
      }

      manualLeaveRef.current = false;
      cleanupPeer();
      localNameRef.current = guestName.trim() || 'Player 2';

      if (!isAutoRetry) {
        autoRetryCountRef.current = 0;
      }

      setState((prev) => ({
        ...prev,
        status: isAutoRetry ? 'reconnecting' : 'connecting',
        errorMessage: null,
        roomCode: normalized,
        role: 'guest',
        localPlayer: 'p2',
        p2Name: localNameRef.current,
      }));

      const peer = new Peer({
        debug: 0,
        config: { iceServers: ICE_SERVERS },
      });
      peerRef.current = peer;

      const connectTimeout = window.setTimeout(() => {
        if (stateRef.current.status === 'connecting' || stateRef.current.status === 'reconnecting') {
          setState((prev) => ({
            ...prev,
            status: 'error',
            errorMessage: `Room ${normalized} did not respond. Check the code or ask the host if the room is open.`,
          }));
        }
      }, 12000);

      peer.on('open', () => {
        syncUrlRoomParam(normalized);
        const conn = peer.connect(toPeerId(normalized), {
          reliable: true,
          metadata: { name: localNameRef.current, clientId: clientIdRef.current },
        });
        wireConnection(conn, 'guest');

        conn.on('open', () => {
          window.clearTimeout(connectTimeout);
        });
      });

      peer.on('error', (err) => {
        window.clearTimeout(connectTimeout);
        const errType = (err as { type?: string }).type;
        if (errType === 'peer-unavailable') {
          if (autoRetryCountRef.current < 1) {
            autoRetryCountRef.current += 1;
            reconnectTimerRef.current = window.setTimeout(() => {
              joinRoom(normalized, localNameRef.current, true);
            }, 1400);
            return;
          }
          setState((prev) => ({
            ...prev,
            status: 'error',
            errorMessage: `Room ${normalized} was not found. Make sure the host has created it.`,
          }));
          return;
        }
        setState((prev) => ({
          ...prev,
          status: 'error',
          errorMessage: `Could not connect: ${err.message || 'Please check your internet connection.'}`,
        }));
      });
    },
    [cleanupPeer, wireConnection]
  );

  const reconnectRoom = useCallback(() => {
    const cur = stateRef.current;
    if (!cur.roomCode) return;
    if (cur.role === 'guest') {
      joinRoom(cur.roomCode, localNameRef.current, true);
    } else if (peerRef.current && peerRef.current.disconnected && !peerRef.current.destroyed) {
      try {
        peerRef.current.reconnect();
      } catch {
        // Ignore
      }
    }
  }, [joinRoom]);

  const leaveRoom = useCallback(() => {
    manualLeaveRef.current = true;
    cleanupPeer();
    snapshotRef.current = null;
    syncUrlRoomParam(null);
    setState({
      status: 'idle',
      errorMessage: null,
      roomCode: '',
      role: null,
      localPlayer: 'p1',
      p1Name: localNameRef.current,
      p2Name: 'Waiting...',
      activeGame: null,
      scores: { p1: 0, p2: 0, draws: 0 },
      matchSeed: 1,
      startingPlayer: 'p1',
      latencyMs: null,
      restoredSnapshot: null,
      lastPacket: null,
    });
  }, [cleanupPeer]);

  const switchGame = useCallback(
    (game: GameId | null) => {
      const nextSeed = stateRef.current.matchSeed + 1;
      snapshotRef.current = null;
      setState((prev) => ({
        ...prev,
        activeGame: game,
        matchSeed: nextSeed,
        startingPlayer: 'p1',
        restoredSnapshot: null,
        lastPacket: null,
      }));
      sendRaw({
        type: 'SWITCH_GAME',
        game,
        matchSeed: nextSeed,
        startingPlayer: 'p1',
      });
    },
    [sendRaw]
  );

  const requestRematch = useCallback(() => {
    const cur = stateRef.current;
    if (!cur.activeGame) return;
    const nextSeed = cur.matchSeed + 1;
    const nextStarter: PlayerId = cur.startingPlayer === 'p1' ? 'p2' : 'p1';
    snapshotRef.current = null;
    setState((prev) => ({
      ...prev,
      matchSeed: nextSeed,
      startingPlayer: nextStarter,
      restoredSnapshot: null,
      lastPacket: null,
    }));
    sendRaw({
      type: 'REMATCH',
      game: cur.activeGame,
      matchSeed: nextSeed,
      startingPlayer: nextStarter,
    });
  }, [sendRaw]);

  const sendPacket = useCallback(
    (game: GameId, matchSeed: number, payload: unknown) => {
      sendRaw({ type: 'GAME_PACKET', game, matchSeed, payload });
    },
    [sendRaw]
  );

  const updateScores = useCallback(
    (winner: PlayerId | 'draw') => {
      setState((prev) => {
        const next: ScoreBoard = {
          p1: prev.scores.p1 + (winner === 'p1' ? 1 : 0),
          p2: prev.scores.p2 + (winner === 'p2' ? 1 : 0),
          draws: prev.scores.draws + (winner === 'draw' ? 1 : 0),
        };
        if (prev.role === 'host') {
          sendRaw({ type: 'SCORE_SYNC', scores: next });
        }
        return { ...prev, scores: next };
      });
    },
    [sendRaw]
  );

  const resetScores = useCallback(() => {
    const cleared: ScoreBoard = { p1: 0, p2: 0, draws: 0 };
    setState((prev) => ({ ...prev, scores: cleared }));
    sendRaw({ type: 'SCORE_SYNC', scores: cleared });
  }, [sendRaw]);

  const updateLocalName = useCallback(
    (name: string) => {
      const clean = name.trim() || 'Player';
      localNameRef.current = clean;
      setState((prev) => {
        if (prev.role === 'host') {
          sendRaw({ type: 'NAME_UPDATE', player: 'p1', name: clean });
          return { ...prev, p1Name: clean };
        }
        if (prev.role === 'guest') {
          sendRaw({ type: 'NAME_UPDATE', player: 'p2', name: clean });
          return { ...prev, p2Name: clean };
        }
        return { ...prev, p1Name: clean };
      });
    },
    [sendRaw]
  );

  const setSnapshot = useCallback((snapshot: GameSnapshot) => {
    snapshotRef.current = snapshot;
  }, []);

  // Heartbeat loop when connected
  useEffect(() => {
    if (state.status !== 'connected') return;
    lastHeardRef.current = Date.now();
    const interval = window.setInterval(() => {
      if (Date.now() - lastHeardRef.current > 10500) {
        setState((prev) =>
          prev.status === 'connected'
            ? {
                ...prev,
                status: 'disconnected',
                latencyMs: null,
                errorMessage: 'Opponent timed out. Waiting for reconnect...',
              }
            : prev
        );
        return;
      }
      sendRaw({ type: 'PING', ts: Date.now() });
    }, 3000);

    return () => window.clearInterval(interval);
  }, [state.status, sendRaw]);

  useEffect(() => {
    return () => {
      manualLeaveRef.current = true;
      cleanupPeer();
    };
  }, [cleanupPeer]);

  return {
    state,
    createRoom,
    joinRoom,
    reconnectRoom,
    leaveRoom,
    switchGame,
    requestRematch,
    sendPacket,
    updateScores,
    resetScores,
    updateLocalName,
    setSnapshot,
  };
}
