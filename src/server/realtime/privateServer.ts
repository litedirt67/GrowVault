import { WebSocketServer, WebSocket } from 'ws';
import type { Server as HttpServer } from 'node:http';
import crypto from 'node:crypto';

export interface PrivateServerSettings {
  motd: string;
  gemMultiplier: number;
  speedMultiplier: number;
  gravityScale: number;
  freeBuild: boolean;
  startingGems: number;
  botCount: number;
  maxPlayers: number;
  defaultWorld: string;
  pvpEnabled: boolean;
}

export interface PrivateServerRoom {
  code: string;
  name: string;
  hostName: string;
  hostSecret: string;
  passcodeHash: string | null;
  isOfficial: boolean;
  createdAt: number;
  updatedAt: number;
  settings: PrivateServerSettings;
  worlds: Map<string, Map<string, { fg?: number; bg?: number }>>;
}

interface ClientConn {
  id: string;
  ws: WebSocket;
  serverCode: string;
  worldName: string;
  name: string;
  role: string;
  avatarColor: string;
  accessory: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  punching: boolean;
  isAlive: boolean;
}

export interface PublicPrivateServerSummary {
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

function hashPasscode(code: string): string {
  return crypto.createHash('sha256').update(`gv-ps:${code}`).digest('hex');
}

function sanitizeCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 16);
}

function sanitizeWorld(raw: string): string {
  return (
    raw
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, '')
      .slice(0, 20) || 'START'
  );
}

function sanitizeName(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9_ -]/g, '').trim().slice(0, 24);
  return cleaned.length >= 2 ? cleaned : 'Player';
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export class PrivateServerHub {
  private rooms = new Map<string, PrivateServerRoom>();
  private clients = new Map<string, ClientConn>();
  private wss: WebSocketServer | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.seedDefaultRooms();
  }

  private seedDefaultRooms(): void {
    const now = Date.now();
    this.rooms.set('OFFICIAL', {
      code: 'OFFICIAL',
      name: 'GrowVault Public Realm',
      hostName: 'GrowVault',
      hostSecret: crypto.randomBytes(16).toString('hex'),
      passcodeHash: null,
      isOfficial: true,
      createdAt: now,
      updatedAt: now,
      settings: {
        motd: 'Selamat datang di GrowVault Public Realm! Ketik /find atau klik NPC buat hadiah.',
        gemMultiplier: 1,
        speedMultiplier: 1,
        gravityScale: 1,
        freeBuild: false,
        startingGems: 350,
        botCount: 4,
        maxPlayers: 40,
        defaultWorld: 'START',
        pvpEnabled: false,
      },
      worlds: new Map(),
    });

    this.rooms.set('SANDBOX', {
      code: 'SANDBOX',
      name: 'Private Creative Sandbox',
      hostName: 'BuilderHub',
      hostSecret: crypto.randomBytes(16).toString('hex'),
      passcodeHash: null,
      isOfficial: true,
      createdAt: now,
      updatedAt: now,
      settings: {
        motd: 'Mode kreatif bebas! Gems x3, kecepatan x1.25, cocok buat bangun bareng teman.',
        gemMultiplier: 3,
        speedMultiplier: 1.25,
        gravityScale: 0.92,
        freeBuild: true,
        startingGems: 5000,
        botCount: 3,
        maxPlayers: 25,
        defaultWorld: 'FARM',
        pvpEnabled: false,
      },
      worlds: new Map(),
    });
  }

  public listSummaries(): PublicPrivateServerSummary[] {
    const counts = new Map<string, number>();
    for (const c of this.clients.values()) {
      counts.set(c.serverCode, (counts.get(c.serverCode) ?? 0) + 1);
    }
    return Array.from(this.rooms.values())
      .map((r) => ({
        code: r.code,
        name: r.name,
        hostName: r.hostName,
        hasPasscode: Boolean(r.passcodeHash),
        isOfficial: r.isOfficial,
        playerCount: counts.get(r.code) ?? 0,
        maxPlayers: r.settings.maxPlayers,
        motd: r.settings.motd,
        gemMultiplier: r.settings.gemMultiplier,
        speedMultiplier: r.settings.speedMultiplier,
        gravityScale: r.settings.gravityScale,
        freeBuild: r.settings.freeBuild,
        startingGems: r.settings.startingGems,
        botCount: r.settings.botCount,
        defaultWorld: r.settings.defaultWorld,
        pvpEnabled: r.settings.pvpEnabled,
        updatedAt: r.updatedAt,
      }))
      .sort((a, b) => Number(b.isOfficial) - Number(a.isOfficial) || b.playerCount - a.playerCount || b.updatedAt - a.updatedAt);
  }

  public getRoom(code: string): PrivateServerRoom | undefined {
    return this.rooms.get(sanitizeCode(code));
  }

  public createRoom(input: {
    code?: string;
    name?: string;
    hostName?: string;
    passcode?: string;
    settings?: Partial<PrivateServerSettings>;
  }): { room: PublicPrivateServerSummary; hostSecret: string } {
    let code = input.code ? sanitizeCode(input.code) : '';
    if (code.length < 3) {
      code = `GV${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    }
    if (this.rooms.has(code)) {
      throw new Error('ROOM_EXISTS');
    }
    // Cap total custom rooms to prevent memory DoS
    if (this.rooms.size >= 60) {
      throw new Error('ROOM_LIMIT');
    }
    const now = Date.now();
    const s = input.settings ?? {};
    const hostSecret = crypto.randomBytes(16).toString('hex');
    const cleanPass = typeof input.passcode === 'string' && input.passcode.trim().length > 0 ? input.passcode.trim().slice(0, 32) : null;

    const room: PrivateServerRoom = {
      code,
      name: sanitizeName(input.name || `${input.hostName || 'Player'} Server`).slice(0, 36),
      hostName: sanitizeName(input.hostName || 'Host'),
      hostSecret,
      passcodeHash: cleanPass ? hashPasscode(cleanPass) : null,
      isOfficial: false,
      createdAt: now,
      updatedAt: now,
      settings: {
        motd: typeof s.motd === 'string' ? s.motd.trim().slice(0, 140) || 'Selamat datang di Private Server!' : 'Selamat datang di Private Server!',
        gemMultiplier: clampNum(s.gemMultiplier, 0.5, 10, 2),
        speedMultiplier: clampNum(s.speedMultiplier, 0.75, 2.2, 1.1),
        gravityScale: clampNum(s.gravityScale, 0.5, 1.5, 1),
        freeBuild: Boolean(s.freeBuild ?? true),
        startingGems: Math.round(clampNum(s.startingGems, 0, 100000, 1000)),
        botCount: Math.round(clampNum(s.botCount, 0, 8, 3)),
        maxPlayers: Math.round(clampNum(s.maxPlayers, 2, 50, 20)),
        defaultWorld: sanitizeWorld(s.defaultWorld || 'START'),
        pvpEnabled: Boolean(s.pvpEnabled),
      },
      worlds: new Map(),
    };
    this.rooms.set(code, room);
    const summary = this.listSummaries().find((r) => r.code === code)!;
    return { room: summary, hostSecret };
  }

  public updateRoom(
    code: string,
    hostSecret: string | undefined,
    patch: { name?: string; settings?: Partial<PrivateServerSettings> }
  ): PublicPrivateServerSummary {
    const room = this.getRoom(code);
    if (!room) throw new Error('NOT_FOUND');
    if (room.isOfficial || !hostSecret || hostSecret !== room.hostSecret) {
      throw new Error('FORBIDDEN');
    }
    if (typeof patch.name === 'string' && patch.name.trim().length >= 2) {
      room.name = sanitizeName(patch.name).slice(0, 36);
    }
    if (patch.settings) {
      const s = patch.settings;
      if (typeof s.motd === 'string') room.settings.motd = s.motd.trim().slice(0, 140);
      if (s.gemMultiplier !== undefined) room.settings.gemMultiplier = clampNum(s.gemMultiplier, 0.5, 10, room.settings.gemMultiplier);
      if (s.speedMultiplier !== undefined) room.settings.speedMultiplier = clampNum(s.speedMultiplier, 0.75, 2.2, room.settings.speedMultiplier);
      if (s.gravityScale !== undefined) room.settings.gravityScale = clampNum(s.gravityScale, 0.5, 1.5, room.settings.gravityScale);
      if (s.freeBuild !== undefined) room.settings.freeBuild = Boolean(s.freeBuild);
      if (s.startingGems !== undefined) room.settings.startingGems = Math.round(clampNum(s.startingGems, 0, 100000, room.settings.startingGems));
      if (s.botCount !== undefined) room.settings.botCount = Math.round(clampNum(s.botCount, 0, 8, room.settings.botCount));
      if (s.maxPlayers !== undefined) room.settings.maxPlayers = Math.round(clampNum(s.maxPlayers, 2, 50, room.settings.maxPlayers));
      if (s.defaultWorld !== undefined) room.settings.defaultWorld = sanitizeWorld(s.defaultWorld);
      if (s.pvpEnabled !== undefined) room.settings.pvpEnabled = Boolean(s.pvpEnabled);
    }
    room.updatedAt = Date.now();
    const summary = this.listSummaries().find((r) => r.code === room.code)!;
    this.broadcastToServer(room.code, {
      type: 'server:settings',
      server: summary,
    });
    return summary;
  }

  public deleteRoom(code: string, hostSecret: string | undefined): void {
    const room = this.getRoom(code);
    if (!room) throw new Error('NOT_FOUND');
    if (room.isOfficial || !hostSecret || hostSecret !== room.hostSecret) {
      throw new Error('FORBIDDEN');
    }
    this.broadcastToServer(room.code, {
      type: 'server:closed',
      code: room.code,
    });
    this.rooms.delete(room.code);
  }

  public attachWebSocket(httpServer: HttpServer): void {
    if (this.wss) return;
    this.wss = new WebSocketServer({ server: httpServer, path: '/ws', maxPayload: 16 * 1024 });

    this.wss.on('connection', (ws: WebSocket) => {
      const clientId = `p_${crypto.randomBytes(6).toString('hex')}`;
      const conn: ClientConn = {
        id: clientId,
        ws,
        serverCode: 'OFFICIAL',
        worldName: 'START',
        name: 'GuestBuilder',
        role: 'player',
        avatarColor: '#2563EB',
        accessory: 'none',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        facing: 1,
        punching: false,
        isAlive: true,
      };
      this.clients.set(clientId, conn);

      ws.on('pong', () => {
        conn.isAlive = true;
      });

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(String(raw));
          if (!msg || typeof msg.type !== 'string') return;
          this.handleMessage(conn, msg);
        } catch {
          // Ignore malformed client payloads
        }
      });

      ws.on('close', () => {
        this.clients.delete(clientId);
        this.broadcastToWorld(conn.serverCode, conn.worldName, {
          type: 'player:leave',
          id: conn.id,
          name: conn.name,
        }, clientId);
      });

      ws.on('error', () => {
        this.clients.delete(clientId);
      });
    });

    this.heartbeatTimer = setInterval(() => {
      for (const [id, conn] of this.clients.entries()) {
        if (!conn.isAlive) {
          conn.ws.terminate();
          this.clients.delete(id);
          continue;
        }
        conn.isAlive = false;
        try {
          conn.ws.ping();
        } catch {
          this.clients.delete(id);
        }
      }
    }, 30_000);
  }

  private handleMessage(conn: ClientConn, msg: Record<string, unknown>): void {
    switch (msg.type) {
      case 'join': {
        const prevServer = conn.serverCode;
        const prevWorld = conn.worldName;
        const targetCode = sanitizeCode(String(msg.serverCode || 'OFFICIAL')) || 'OFFICIAL';
        const room = this.rooms.get(targetCode);
        if (!room) {
          this.send(conn, { type: 'error', error: `Private server "${targetCode}" tidak ditemukan.` });
          return;
        }
        if (room.passcodeHash) {
          const provided = String(msg.passcode || '').trim();
          if (hashPasscode(provided) !== room.passcodeHash) {
            this.send(conn, { type: 'error', code: 'BAD_PASSCODE', error: 'Passcode private server salah.' });
            return;
          }
        }
        // Leave old room notification
        if (prevServer !== targetCode || prevWorld !== sanitizeWorld(String(msg.worldName || 'START'))) {
          this.broadcastToWorld(prevServer, prevWorld, {
            type: 'player:leave',
            id: conn.id,
            name: conn.name,
          }, conn.id);
        }

        conn.serverCode = room.code;
        conn.worldName = sanitizeWorld(String(msg.worldName || room.settings.defaultWorld));
        conn.name = sanitizeName(String(msg.name || conn.name));
        conn.role = ['owner', 'admin', 'moderator', 'vip', 'player'].includes(String(msg.role))
          ? String(msg.role)
          : 'player';
        conn.avatarColor = /^#[0-9a-fA-F]{6}$/.test(String(msg.avatarColor))
          ? String(msg.avatarColor)
          : '#2563EB';
        conn.accessory = String(msg.accessory || 'none').slice(0, 20);
        conn.x = clampNum(msg.x, 0, 10000, 0);
        conn.y = clampNum(msg.y, 0, 5000, 0);

        const peers = this.getWorldPeers(conn.serverCode, conn.worldName, conn.id);
        const worldDeltasMap = room.worlds.get(conn.worldName);
        const deltas: Array<{ tx: number; ty: number; fg?: number; bg?: number }> = [];
        if (worldDeltasMap) {
          for (const [key, val] of worldDeltasMap.entries()) {
            const [txStr, tyStr] = key.split(',');
            deltas.push({ tx: Number(txStr), ty: Number(tyStr), ...val });
          }
        }
        const summary = this.listSummaries().find((r) => r.code === room.code)!;

        this.send(conn, {
          type: 'joined',
          id: conn.id,
          worldName: conn.worldName,
          server: summary,
          peers,
          deltas: deltas.slice(0, 1200),
        });

        this.broadcastToWorld(conn.serverCode, conn.worldName, {
          type: 'player:join',
          player: this.serializePlayer(conn),
        }, conn.id);
        break;
      }

      case 'move': {
        conn.x = clampNum(msg.x, 0, 10000, conn.x);
        conn.y = clampNum(msg.y, 0, 5000, conn.y);
        conn.vx = clampNum(msg.vx, -1200, 1200, 0);
        conn.vy = clampNum(msg.vy, -1200, 1200, 0);
        conn.facing = msg.facing === -1 ? -1 : 1;
        conn.punching = Boolean(msg.punching);
        if (typeof msg.avatarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(msg.avatarColor)) {
          conn.avatarColor = msg.avatarColor;
        }
        this.broadcastToWorld(conn.serverCode, conn.worldName, {
          type: 'player:move',
          id: conn.id,
          x: conn.x,
          y: conn.y,
          vx: conn.vx,
          vy: conn.vy,
          facing: conn.facing,
          punching: conn.punching,
          avatarColor: conn.avatarColor,
          name: conn.name,
          role: conn.role,
        }, conn.id);
        break;
      }

      case 'tile:update': {
        const room = this.rooms.get(conn.serverCode);
        if (!room) return;
        const tx = Math.floor(clampNum(msg.tx, 0, 120, -1));
        const ty = Math.floor(clampNum(msg.ty, 0, 80, -1));
        if (tx < 0 || ty < 0) return;
        const fg = msg.fg !== undefined ? Math.max(0, Math.min(99999, Math.floor(Number(msg.fg)))) : undefined;
        const bg = msg.bg !== undefined ? Math.max(0, Math.min(99999, Math.floor(Number(msg.bg)))) : undefined;
        let worldMap = room.worlds.get(conn.worldName);
        if (!worldMap) {
          worldMap = new Map();
          room.worlds.set(conn.worldName, worldMap);
        }
        const key = `${tx},${ty}`;
        if (worldMap.size < 4000 || worldMap.has(key)) {
          const prev = worldMap.get(key) ?? {};
          worldMap.set(key, {
            ...(fg !== undefined ? { fg } : prev.fg !== undefined ? { fg: prev.fg } : {}),
            ...(bg !== undefined ? { bg } : prev.bg !== undefined ? { bg: prev.bg } : {}),
          });
        }
        this.broadcastToWorld(conn.serverCode, conn.worldName, {
          type: 'tile:update',
          tx,
          ty,
          fg,
          bg,
          by: conn.name,
        }, conn.id);
        break;
      }

      case 'chat': {
        const text = String(msg.text || '').trim().slice(0, 160);
        if (!text) return;
        this.broadcastToWorld(conn.serverCode, conn.worldName, {
          type: 'chat',
          id: conn.id,
          sender: conn.name,
          role: conn.role,
          text,
          timestamp: Date.now(),
        });
        break;
      }

      case 'bot:spawn': {
        const kind = ['merchant', 'helper', 'bot', 'guard', 'farmer'].includes(String(msg.kind))
          ? String(msg.kind)
          : 'bot';
        this.broadcastToWorld(conn.serverCode, conn.worldName, {
          type: 'bot:spawn',
          kind,
          name: typeof msg.name === 'string' ? sanitizeName(msg.name) : undefined,
          tx: Math.floor(clampNum(msg.tx, 2, 95, 25)),
          by: conn.name,
        }, conn.id);
        break;
      }

      case 'ping': {
        this.send(conn, { type: 'pong', ts: Number(msg.ts) || Date.now() });
        break;
      }
    }
  }

  private serializePlayer(conn: ClientConn) {
    return {
      id: conn.id,
      name: conn.name,
      role: conn.role,
      avatarColor: conn.avatarColor,
      accessory: conn.accessory,
      x: conn.x,
      y: conn.y,
      vx: conn.vx,
      vy: conn.vy,
      facing: conn.facing,
      punching: conn.punching,
    };
  }

  private getWorldPeers(serverCode: string, worldName: string, excludeId: string) {
    const list = [];
    for (const c of this.clients.values()) {
      if (c.id !== excludeId && c.serverCode === serverCode && c.worldName === worldName) {
        list.push(this.serializePlayer(c));
      }
    }
    return list;
  }

  private send(conn: ClientConn, data: unknown): void {
    if (conn.ws.readyState === WebSocket.OPEN) {
      conn.ws.send(JSON.stringify(data));
    }
  }

  private broadcastToWorld(serverCode: string, worldName: string, data: unknown, excludeId?: string): void {
    const raw = JSON.stringify(data);
    for (const c of this.clients.values()) {
      if (
        c.id !== excludeId &&
        c.serverCode === serverCode &&
        c.worldName === worldName &&
        c.ws.readyState === WebSocket.OPEN
      ) {
        c.ws.send(raw);
      }
    }
  }

  private broadcastToServer(serverCode: string, data: unknown): void {
    const raw = JSON.stringify(data);
    for (const c of this.clients.values()) {
      if (c.serverCode === serverCode && c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(raw);
      }
    }
  }

  public dispose(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.wss?.close();
    this.wss = null;
  }
}

export const privateServerHub = new PrivateServerHub();
