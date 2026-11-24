import {
  AgentBrainMode,
  AgentRace,
  CharacterCustomization,
  GameWorldId,
  PartyInvite,
  PartyMember,
  PartyRallyCoordination,
  PartyState,
  PvpHitEvent,
  PvpKillfeedEntry,
  RealmServerInfo,
  RealmServerPayload,
  RealmServerPlayer,
  WorldAgentState,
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
  race: 'human',
  unlockedRaces: [],
  raceSpinsUsed: 0,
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
    const validRaces = ['human', 'rabbit', 'devil', 'shark'];
    const race = validRaces.includes(String(parsed.race)) ? (parsed.race as CharacterCustomization['race']) : 'human';
    const unlockedRaces = Array.isArray(parsed.unlockedRaces)
      ? Array.from(new Set(parsed.unlockedRaces.filter((r): r is NonNullable<CharacterCustomization['race']> => validRaces.includes(String(r)))))
      : [];
    const raceSpinsUsed = typeof parsed.raceSpinsUsed === 'number' && Number.isFinite(parsed.raceSpinsUsed) ? Math.max(0, Math.floor(parsed.raceSpinsUsed)) : 0;
    return {
      ...DEFAULT_CUSTOMIZATION,
      ...parsed,
      race,
      unlockedRaces,
      raceSpinsUsed,
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 18) : 'Alden',
    };
  } catch {
    return { ...DEFAULT_CUSTOMIZATION };
  }
}

export function saveHeroProfile(custom: CharacterCustomization): CharacterCustomization {
  const validRaces = ['human', 'rabbit', 'devil', 'shark'];
  const race = validRaces.includes(String(custom.race)) ? custom.race : 'human';
  const unlockedRaces = Array.isArray(custom.unlockedRaces)
    ? Array.from(new Set(custom.unlockedRaces.filter((r): r is NonNullable<CharacterCustomization['race']> => validRaces.includes(String(r)))))
    : [];
  const raceSpinsUsed = typeof custom.raceSpinsUsed === 'number' && Number.isFinite(custom.raceSpinsUsed) ? Math.max(0, Math.floor(custom.raceSpinsUsed)) : 0;
  const clean: CharacterCustomization = {
    ...DEFAULT_CUSTOMIZATION,
    ...custom,
    race,
    unlockedRaces,
    raceSpinsUsed,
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

export async function fetchWorldAgents(): Promise<WorldAgentState[]> {
  const res = await fetch('/api/agents');
  if (!res.ok) throw new Error('Unable to load living world adventurers');
  const json = (await res.json()) as { agents: WorldAgentState[] };
  return json.agents || [];
}

export async function createWorldAgentApi(payload: {
  name?: string;
  race: AgentRace;
  brainMode: AgentBrainMode;
  worldId: GameWorldId;
  level?: number;
  x?: number;
  y?: number;
  guardOwnerId?: string | null;
  guardOwnerName?: string | null;
  createdBy?: string;
}): Promise<WorldAgentState> {
  const res = await fetch('/api/agents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = (await res.json()) as { agent?: WorldAgentState; error?: string };
  if (!res.ok || !json.agent) throw new Error(json.error || 'Failed to summon world adventurer');
  return json.agent;
}

export async function updateWorldAgentApi(
  id: string,
  payload: Partial<WorldAgentState>
): Promise<WorldAgentState> {
  const res = await fetch(`/api/agents/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = (await res.json()) as { agent?: WorldAgentState; error?: string };
  if (!res.ok || !json.agent) throw new Error(json.error || 'Failed to update world adventurer');
  return json.agent;
}

export async function deleteWorldAgentApi(id: string): Promise<void> {
  const res = await fetch(`/api/agents/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to remove world adventurer');
}

export interface RemoteVfxPacket {
  kind: string;
  x: number;
  y: number;
  angle: number;
  radius: number;
  color: string;
  color2: string;
  isHeavy?: boolean;
  label?: string;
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
  public activeParty: PartyState | null = null;
  public pendingPartyInvites: PartyInvite[] = [];
  public worldAgents: WorldAgentState[] = [];

  private serversListeners = new Set<(servers: RealmServerInfo[]) => void>();
  private roomListeners = new Set<(players: RealmServerPlayer[]) => void>();
  private agentsListeners = new Set<(agents: WorldAgentState[]) => void>();
  private pingListeners = new Set<(ms: number, connected: boolean) => void>();
  private kickedListeners = new Set<(reason: string) => void>();
  private pvpHitListeners = new Set<(hit: PvpHitEvent) => void>();
  private pvpVfxListeners = new Set<(senderId: string, vfx: RemoteVfxPacket) => void>();
  private killfeedListeners = new Set<(entry: PvpKillfeedEntry) => void>();
  private partyListeners = new Set<(party: PartyState | null) => void>();
  private partyInviteListeners = new Set<(invites: PartyInvite[]) => void>();
  private partyRallyListeners = new Set<(rally: PartyRallyCoordination | null) => void>();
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
            hit?: PvpHitEvent;
            senderId?: string;
            vfx?: RemoteVfxPacket;
            entry?: PvpKillfeedEntry;
            party?: PartyState;
            invite?: PartyInvite;
            rally?: PartyRallyCoordination;
            agents?: WorldAgentState[];
          };

          if (msg.type === 'pong' && typeof msg.ts === 'number') {
            this.pingMs = Math.max(2, Math.min(999, Date.now() - msg.ts));
            this.emitPing();
          } else if (msg.type === 'agents:list' && Array.isArray(msg.agents)) {
            this.worldAgents = msg.agents;
            for (const cb of this.agentsListeners) cb(this.worldAgents);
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
          } else if (msg.type === 'pvp:hit' && msg.hit) {
            for (const cb of this.pvpHitListeners) cb(msg.hit);
          } else if (msg.type === 'pvp:vfx' && msg.senderId && msg.vfx) {
            for (const cb of this.pvpVfxListeners) cb(msg.senderId, msg.vfx);
          } else if (msg.type === 'pvp:killfeed' && msg.entry) {
            for (const cb of this.killfeedListeners) cb(msg.entry);
          } else if (msg.type === 'party:update' && msg.party) {
            this.activeParty = msg.party;
            for (const cb of this.partyListeners) cb(this.activeParty);
          } else if (msg.type === 'party:invite_received' && msg.invite) {
            const inv = msg.invite;
            this.pendingPartyInvites = [inv, ...this.pendingPartyInvites.filter((i) => i.partyId !== inv.partyId)];
            for (const cb of this.partyInviteListeners) cb(this.pendingPartyInvites);
          } else if (msg.type === 'party:rally_prompt' && msg.rally) {
            const rally = msg.rally;
            if (this.activeParty) this.activeParty.activeRally = rally;
            for (const cb of this.partyRallyListeners) cb(rally);
          } else if (msg.type === 'party:disbanded') {
            this.activeParty = null;
            for (const cb of this.partyListeners) cb(null);
            for (const cb of this.partyRallyListeners) cb(null);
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

  public subscribeWorldAgents(cb: (agents: WorldAgentState[]) => void): () => void {
    this.ensureConnected();
    this.agentsListeners.add(cb);
    if (this.worldAgents.length > 0) cb(this.worldAgents);
    return () => this.agentsListeners.delete(cb);
  }

  public syncWorldAgentsState(agents: WorldAgentState[]): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && agents.length > 0) {
      this.ws.send(JSON.stringify({ type: 'agent:sync', agents }));
    }
  }

  public claimWorldAgentGuard(agentId: string, ownerId: string | null, ownerName: string | null): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'agent:guard_claim', agentId, ownerId, ownerName }));
    }
  }

  public sendAgentPvpAttack(payload: {
    agentId: string;
    targetClientId: string;
    damage: number;
    weaponId?: string;
  }): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'agent:pvp_attack', ...payload }));
    }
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

  public subscribePvpHit(cb: (hit: PvpHitEvent) => void): () => void {
    this.pvpHitListeners.add(cb);
    return () => this.pvpHitListeners.delete(cb);
  }

  public subscribePvpVfx(cb: (senderId: string, vfx: RemoteVfxPacket) => void): () => void {
    this.pvpVfxListeners.add(cb);
    return () => this.pvpVfxListeners.delete(cb);
  }

  public subscribeKillfeed(cb: (entry: PvpKillfeedEntry) => void): () => void {
    this.killfeedListeners.add(cb);
    return () => this.killfeedListeners.delete(cb);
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
    if (now - this.lastSyncAt < 65) return;
    this.lastSyncAt = now;
    this.ws.send(JSON.stringify({ type: 'player:sync', player }));
  }

  public sendPvpAttack(attack: {
    x: number;
    y: number;
    facing: number;
    range: number;
    damage: number;
    isHeavy?: boolean;
    isAoE?: boolean;
    critChance?: number;
    critMult?: number;
    element?: string;
    weaponId?: string;
    isOwnerSkill?: 'justice' | 'nuke' | 'roar';
  }): void {
    if (!this.activeServer || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'pvp:attack', attack }));
  }

  public sendPvpVfx(vfx: RemoteVfxPacket): void {
    if (!this.activeServer || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'pvp:vfx', vfx }));
  }

  public subscribeParty(cb: (party: PartyState | null) => void): () => void {
    this.partyListeners.add(cb);
    cb(this.activeParty);
    return () => this.partyListeners.delete(cb);
  }

  public subscribePartyInvites(cb: (invites: PartyInvite[]) => void): () => void {
    this.partyInviteListeners.add(cb);
    cb(this.pendingPartyInvites);
    return () => this.partyInviteListeners.delete(cb);
  }

  public subscribePartyRally(cb: (rally: PartyRallyCoordination | null) => void): () => void {
    this.partyRallyListeners.add(cb);
    cb(this.activeParty?.activeRally || null);
    return () => this.partyRallyListeners.delete(cb);
  }

  public createParty(party: PartyState): void {
    this.activeParty = party;
    for (const cb of this.partyListeners) cb(party);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'party:create', party }));
    }
  }

  public sendPartyInvite(invite: PartyInvite & { toId: string }): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'party:invite', invite }));
    }
  }

  public respondPartyInvite(response: {
    partyId: string;
    accepted: boolean;
    member?: PartyMember;
    fromId?: string;
    fromName?: string;
    fromClass?: PartyMember['originClass'];
    fromLevel?: number;
  }): void {
    this.pendingPartyInvites = this.pendingPartyInvites.filter((i) => i.partyId !== response.partyId);
    for (const cb of this.partyInviteListeners) cb(this.pendingPartyInvites);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'party:invite_response', ...response }));
    }
  }

  public syncPartyMember(partyId: string, member: PartyMember): void {
    if (this.activeParty && this.activeParty.partyId === partyId) {
      const idx = this.activeParty.members.findIndex((m) => m.id === member.id);
      if (idx >= 0) {
        this.activeParty.members[idx] = { ...this.activeParty.members[idx], ...member };
      }
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'party:member_sync', partyId, member }));
    }
  }

  public initiatePartyRally(rally: PartyRallyCoordination): void {
    if (this.activeParty && this.activeParty.partyId === rally.partyId) {
      this.activeParty.activeRally = rally;
      for (const cb of this.partyListeners) cb(this.activeParty);
      for (const cb of this.partyRallyListeners) cb(rally);
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'party:rally_start', rally }));
    }
  }

  public clearPartyRally(partyId: string): void {
    if (this.activeParty && this.activeParty.partyId === partyId) {
      this.activeParty.activeRally = null;
      for (const cb of this.partyListeners) cb(this.activeParty);
      for (const cb of this.partyRallyListeners) cb(null);
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'party:rally_clear', partyId }));
    }
  }

  public leaveParty(partyId: string, memberId: string): void {
    if (this.activeParty && this.activeParty.partyId === partyId) {
      if (this.activeParty.leaderId === memberId && this.activeParty.members.length <= 1) {
        this.activeParty = null;
      } else {
        this.activeParty.members = this.activeParty.members.filter((m) => m.id !== memberId);
        if (this.activeParty.leaderId === memberId && this.activeParty.members.length > 0) {
          this.activeParty.leaderId = this.activeParty.members[0].id;
          this.activeParty.leaderName = this.activeParty.members[0].name;
          this.activeParty.members[0].isLeader = true;
        }
      }
      for (const cb of this.partyListeners) cb(this.activeParty);
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'party:leave', partyId, memberId }));
    }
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
