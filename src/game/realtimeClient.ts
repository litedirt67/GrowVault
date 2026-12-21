import type { Role } from './types';

export interface PrivateServerInfo {
  code: string;
  name: string;
  hostName: string;
  hasPasscode: boolean;
  isOfficial: boolean;
  playerCount: number;
  maxPlayers: number;
  motd: string;
  gemMultiplier: number;
  speedMultiplier: number;
  gravityScale: number;
  freeBuild: boolean;
  startingGems: number;
  botCount: number;
  defaultWorld: string;
  pvpEnabled: boolean;
  updatedAt: number;
}

export interface RemotePlayerState {
  id: string;
  name: string;
  role: Role;
  avatarColor: string;
  accessory: string;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  punching: boolean;
  walkPhase: number;
  speechText: string;
  speechTimer: number;
  lastSeenAt: number;
}

export interface RealtimeClientCallbacks {
  onStatusChange: (status: 'disconnected' | 'connecting' | 'connected', latencyMs?: number) => void;
  onJoined: (data: {
    id: string;
    worldName: string;
    server: PrivateServerInfo;
    peers: Array<{
      id: string;
      name: string;
      role: Role;
      avatarColor: string;
      accessory: string;
      x: number;
      y: number;
      vx: number;
      vy: number;
      facing: 1 | -1;
      punching: boolean;
    }>;
    deltas: Array<{ tx: number; ty: number; fg?: number; bg?: number }>;
  }) => void;
  onPeerJoin: (peer: {
    id: string;
    name: string;
    role: Role;
    avatarColor: string;
    accessory: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    facing: 1 | -1;
    punching: boolean;
  }) => void;
  onPeerMove: (peer: {
    id: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    facing: 1 | -1;
    punching: boolean;
    avatarColor?: string;
    name?: string;
    role?: Role;
  }) => void;
  onPeerLeave: (id: string, name: string) => void;
  onTileUpdate: (tx: number, ty: number, fg?: number, bg?: number, by?: string) => void;
  onChat: (msg: { id: string; sender: string; role: Role; text: string; timestamp: number }) => void;
  onBotSpawn: (payload: { kind: string; name?: string; tx: number; by?: string }) => void;
  onServerSettings: (server: PrivateServerInfo) => void;
  onServerClosed: (code: string) => void;
  onError: (message: string, code?: string) => void;
}

export class GrowVaultRealtimeClient {
  private ws: WebSocket | null = null;
  private cb: RealtimeClientCallbacks;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private disposed = false;
  private currentJoinPayload: {
    serverCode: string;
    worldName: string;
    name: string;
    role: Role;
    avatarColor: string;
    accessory: string;
    passcode?: string;
    x: number;
    y: number;
  } | null = null;
  public selfId: string | null = null;
  public connected = false;

  constructor(cb: RealtimeClientCallbacks) {
    this.cb = cb;
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  public connectAndJoin(payload: {
    serverCode: string;
    worldName: string;
    name: string;
    role: Role;
    avatarColor: string;
    accessory: string;
    passcode?: string;
    x: number;
    y: number;
  }): void {
    this.disposed = false;
    this.currentJoinPayload = payload;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send({ type: 'join', ...payload });
      return;
    }
    this.openSocket();
  }

  private openSocket(): void {
    if (this.disposed) return;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.cb.onStatusChange('connecting');
    let socket: WebSocket;
    try {
      socket = new WebSocket(this.getWsUrl());
    } catch {
      this.cb.onStatusChange('disconnected');
      this.scheduleReconnect();
      return;
    }
    this.ws = socket;

    socket.onopen = () => {
      this.connected = true;
      this.cb.onStatusChange('connected');
      if (this.currentJoinPayload) {
        this.send({ type: 'join', ...this.currentJoinPayload });
      }
      this.startPing();
    };

    socket.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (!msg || typeof msg.type !== 'string') return;
        switch (msg.type) {
          case 'joined':
            this.selfId = msg.id;
            this.cb.onJoined(msg);
            break;
          case 'player:join':
            if (msg.player) this.cb.onPeerJoin(msg.player);
            break;
          case 'player:move':
            this.cb.onPeerMove(msg);
            break;
          case 'player:leave':
            this.cb.onPeerLeave(msg.id, msg.name || 'Player');
            break;
          case 'tile:update':
            this.cb.onTileUpdate(msg.tx, msg.ty, msg.fg, msg.bg, msg.by);
            break;
          case 'chat':
            this.cb.onChat(msg);
            break;
          case 'bot:spawn':
            this.cb.onBotSpawn(msg);
            break;
          case 'server:settings':
            if (msg.server) this.cb.onServerSettings(msg.server);
            break;
          case 'server:closed':
            this.cb.onServerClosed(msg.code);
            break;
          case 'pong': {
            const ms = Math.max(0, Math.round(Date.now() - (Number(msg.ts) || Date.now())));
            this.cb.onStatusChange('connected', ms);
            break;
          }
          case 'error':
            this.cb.onError(String(msg.error || 'Terjadi kesalahan koneksi server.'), msg.code);
            break;
        }
      } catch {
        // ignore bad payloads
      }
    };

    socket.onclose = () => {
      this.connected = false;
      this.stopPing();
      this.cb.onStatusChange('disconnected');
      if (!this.disposed) this.scheduleReconnect();
    };

    socket.onerror = () => {
      this.connected = false;
    };
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = window.setInterval(() => {
      this.send({ type: 'ping', ts: Date.now() });
    }, 10_000);
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null || this.disposed) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.disposed) this.openSocket();
    }, 3500);
  }

  public sendMove(state: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    facing: 1 | -1;
    punching: boolean;
    avatarColor?: string;
  }): void {
    if (!this.connected) return;
    this.send({ type: 'move', ...state });
  }

  public sendTileUpdate(tx: number, ty: number, fg?: number, bg?: number): void {
    if (!this.connected) return;
    this.send({ type: 'tile:update', tx, ty, fg, bg });
  }

  public sendChat(text: string): void {
    if (!this.connected) return;
    this.send({ type: 'chat', text });
  }

  public sendSpawnBot(kind: string, name: string | undefined, tx: number): void {
    if (!this.connected) return;
    this.send({ type: 'bot:spawn', kind, name, tx });
  }

  private send(data: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }

  public disconnect(): void {
    this.disposed = true;
    this.stopPing();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.connected = false;
    this.cb.onStatusChange('disconnected');
  }
}
