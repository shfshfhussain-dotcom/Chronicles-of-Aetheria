import {
  CharacterCustomization,
  RealmServerInfo,
  RealmServerPayload,
  RealmServerPlayer,
} from './types';

const CLIENT_ID_KEY = 'aetheria_client_id';
const HERO_PROFILE_KEY = 'aetheria_hero_profile';

export const DEFAULT_CUSTOMIZATION: CharacterCustomization = {
  name: 'Alden',
  gender: 'male',
  hairStyle: 0,
  hairColor: '#92400e',
  skinColor: '#f5d0b5',
  faceStyle: 0,
  tunicColor: '#1d4ed8',
  cloakColor: '#b91c1c',
  originClass: 'knight',
  hideHelmet: false,
};

export function getClientOwnerId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_KEY);
    if (existing) return existing;
    const next = `sovereign_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    localStorage.setItem(CLIENT_ID_KEY, next);
    return next;
  } catch {
    return 'sovereign_local';
  }
}

export function loadHeroProfile(): CharacterCustomization {
  try {
    const raw = localStorage.getItem(HERO_PROFILE_KEY);
    if (!raw) return { ...DEFAULT_CUSTOMIZATION };
    const parsed = JSON.parse(raw) as Partial<CharacterCustomization>;
    return {
      ...DEFAULT_CUSTOMIZATION,
      ...parsed,
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 18) : 'Alden',
    };
  } catch {
    return { ...DEFAULT_CUSTOMIZATION };
  }
}

export function saveHeroProfile(custom: CharacterCustomization): CharacterCustomization {
  const clean: CharacterCustomization = {
    ...DEFAULT_CUSTOMIZATION,
    ...custom,
    name: custom.name.trim().slice(0, 18) || 'Alden',
  };
  try {
    localStorage.setItem(HERO_PROFILE_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage limits
  }
  return clean;
}

export async function fetchRealmServers(): Promise<RealmServerInfo[]> {
  const res = await fetch('/api/servers');
  if (!res.ok) throw new Error('Unable to load realm directory');
  const json = (await res.json()) as { servers: RealmServerInfo[] };
  return json.servers || [];
}

export async function createRealmServer(payload: RealmServerPayload): Promise<RealmServerInfo> {
  const res = await fetch('/api/servers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = (await res.json()) as { server?: RealmServerInfo; error?: string };
  if (!res.ok || !json.server) throw new Error(json.error || 'Failed to create server');
  return json.server;
}

export async function updateRealmServer(
  id: string,
  payload: Partial<RealmServerPayload>
): Promise<RealmServerInfo> {
  const res = await fetch(`/api/servers/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = (await res.json()) as { server?: RealmServerInfo; error?: string };
  if (!res.ok || !json.server) throw new Error(json.error || 'Failed to update server settings');
  return json.server;
}

export async function duplicateRealmServer(
  id: string,
  ownerId: string,
  ownerName: string
): Promise<RealmServerInfo> {
  const res = await fetch(`/api/servers/${encodeURIComponent(id)}/duplicate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ownerId, ownerName }),
  });
  const json = (await res.json()) as { server?: RealmServerInfo; error?: string };
  if (!res.ok || !json.server) throw new Error(json.error || 'Failed to clone realm server');
  return json.server;
}

export async function deleteRealmServer(id: string, ownerId: string): Promise<void> {
  const res = await fetch(`/api/servers/${encodeURIComponent(id)}?ownerId=${encodeURIComponent(ownerId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(json.error || 'Failed to delete server');
  }
}

export async function verifyServerJoin(
  id: string,
  password?: string
): Promise<{ canJoin: boolean; server?: RealmServerInfo; error?: string }> {
  const res = await fetch(`/api/servers/${encodeURIComponent(id)}/verify-join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const json = (await res.json()) as { canJoin: boolean; server?: RealmServerInfo; error?: string };
  return json;
}

class RealmSocketClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private lastSyncAt = 0;

  public pingMs = 18;
  public connected = false;
  public activeServer: RealmServerInfo | null = null;
  public roomPlayers: RealmServerPlayer[] = [];

  private serversListeners = new Set<(servers: RealmServerInfo[]) => void>();
  private roomListeners = new Set<(players: RealmServerPlayer[]) => void>();
  private pingListeners = new Set<(ms: number, connected: boolean) => void>();
  private kickedListeners = new Set<(reason: string) => void>();
  private pendingJoinResolve: ((s: RealmServerInfo) => void) | null = null;
  private pendingJoinReject: ((err: Error) => void) | null = null;

  public ensureConnected(): void {
    if (typeof window === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.connected = true;
        this.emitPing();
        ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
        if (this.pingTimer) window.clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
          }
        }, 5000);
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as {
            type: string;
            ts?: number;
            servers?: RealmServerInfo[];
            server?: RealmServerInfo;
            players?: RealmServerPlayer[];
            error?: string;
            reason?: string;
          };

          if (msg.type === 'pong' && typeof msg.ts === 'number') {
            this.pingMs = Math.max(2, Math.min(999, Date.now() - msg.ts));
            this.emitPing();
          } else if (msg.type === 'servers:list' && msg.servers) {
            for (const cb of this.serversListeners) cb(msg.servers);
          } else if (msg.type === 'server:joined' && msg.server) {
            this.activeServer = msg.server;
            this.roomPlayers = msg.server.players || [];
            for (const cb of this.roomListeners) cb(this.roomPlayers);
            if (this.pendingJoinResolve) {
              const r = this.pendingJoinResolve;
              this.pendingJoinResolve = null;
              this.pendingJoinReject = null;
              r(msg.server);
            }
          } else if (msg.type === 'server:join_error') {
            if (this.pendingJoinReject) {
              const rj = this.pendingJoinReject;
              this.pendingJoinResolve = null;
              this.pendingJoinReject = null;
              rj(new Error(msg.error || 'Could not join realm server'));
            }
          } else if (msg.type === 'room:players' && msg.players) {
            this.roomPlayers = msg.players;
            for (const cb of this.roomListeners) cb(msg.players);
          } else if (msg.type === 'server:kicked') {
            this.activeServer = null;
            this.roomPlayers = [];
            for (const cb of this.roomListeners) cb([]);
            for (const cb of this.kickedListeners) cb(msg.reason || 'Disconnected from realm');
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        this.connected = false;
        this.emitPing();
        if (this.pingTimer) {
          window.clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
        if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = window.setTimeout(() => this.ensureConnected(), 2500);
      };
    } catch {
      this.connected = false;
    }
  }

  private emitPing(): void {
    for (const cb of this.pingListeners) cb(this.pingMs, this.connected);
  }

  public subscribeServers(cb: (servers: RealmServerInfo[]) => void): () => void {
    this.ensureConnected();
    this.serversListeners.add(cb);
    return () => this.serversListeners.delete(cb);
  }

  public subscribeRoomPlayers(cb: (players: RealmServerPlayer[]) => void): () => void {
    this.roomListeners.add(cb);
    return () => this.roomListeners.delete(cb);
  }

  public subscribeStatus(cb: (ms: number, connected: boolean) => void): () => void {
    this.pingListeners.add(cb);
    cb(this.pingMs, this.connected);
    return () => this.pingListeners.delete(cb);
  }

  public subscribeKicked(cb: (reason: string) => void): () => void {
    this.kickedListeners.add(cb);
    return () => this.kickedListeners.delete(cb);
  }

  public async joinRoom(
    serverId: string,
    player: RealmServerPlayer,
    password?: string
  ): Promise<RealmServerInfo> {
    this.ensureConnected();
    const check = await verifyServerJoin(serverId, password);
    if (!check.canJoin || !check.server) {
      throw new Error(check.error || 'Cannot join realm server');
    }
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      // Fallback to verified server info if socket still connecting
      this.activeServer = check.server;
      this.roomPlayers = check.server.players || [];
      return check.server;
    }

    return new Promise<RealmServerInfo>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        if (this.pendingJoinReject) {
          this.pendingJoinResolve = null;
          this.pendingJoinReject = null;
          reject(new Error('Realm join timed out'));
        }
      }, 6000);

      this.pendingJoinResolve = (srv) => {
        window.clearTimeout(timeout);
        resolve(srv);
      };
      this.pendingJoinReject = (err) => {
        window.clearTimeout(timeout);
        reject(err);
      };

      this.ws?.send(
        JSON.stringify({
          type: 'server:join',
          serverId,
          password,
          player,
        })
      );
    });
  }

  public syncPlayer(player: RealmServerPlayer): void {
    if (!this.activeServer || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    if (now - this.lastSyncAt < 90) return;
    this.lastSyncAt = now;
    this.ws.send(JSON.stringify({ type: 'player:sync', player }));
  }

  public leaveRoom(): void {
    this.activeServer = null;
    this.roomPlayers = [];
    for (const cb of this.roomListeners) cb([]);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'server:leave' }));
    }
  }
}

export const realmSocket = new RealmSocketClient();
