import type {
  RealmServerInfo,
  RealmServerPayload,
  RealmServerPlayer,
  RealmServerRules,
  ServerAccessMode,
  ServerGameMode,
  ServerRegion,
} from './types';

export interface StoredRealmServer {
  id: string;
  name: string;
  motd: string;
  ownerId: string;
  ownerName: string;
  region: ServerRegion;
  status: 'online' | 'offline';
  accessMode: ServerAccessMode;
  password: string | null;
  maxPlayers: number;
  reservedPlayers: number;
  rules: RealmServerRules;
  createdAt: string;
  updatedAt: string;
}

const VALID_REGIONS: ServerRegion[] = ['EU-West', 'EU-Central', 'NA-East', 'NA-West', 'Asia-Pacific'];
const VALID_MODES: ServerGameMode[] = ['coop', 'pvp', 'hardcore', 'boss_rush', 'sandbox'];
const VALID_ACCESS: ServerAccessMode[] = ['public', 'password', 'private'];

export function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function sanitizeRules(raw: Partial<RealmServerRules> | undefined): RealmServerRules {
  const r = raw || {};
  const mode: ServerGameMode = VALID_MODES.includes(r.mode as ServerGameMode) ? (r.mode as ServerGameMode) : 'coop';
  return {
    mode,
    difficultyScale: Math.round(clampNum(r.difficultyScale, 0.5, 3.0, 1.0) * 10) / 10,
    xpRate: Math.round(clampNum(r.xpRate, 0.5, 5.0, 1.0) * 10) / 10,
    lootRate: Math.round(clampNum(r.lootRate, 0.5, 3.0, 1.0) * 10) / 10,
    pvpEnabled: typeof r.pvpEnabled === 'boolean' ? r.pvpEnabled : mode === 'pvp',
    friendlyFire: Boolean(r.friendlyFire),
    keepInventory: typeof r.keepInventory === 'boolean' ? r.keepInventory : mode !== 'hardcore',
    bossesEnabled: typeof r.bossesEnabled === 'boolean' ? r.bossesEnabled : true,
    startingLevel: Math.round(clampNum(r.startingLevel, 1, 100, 1)),
    startingGold: Math.round(clampNum(r.startingGold, 0, 100000, 160)),
    worldSeed:
      typeof r.worldSeed === 'string' && r.worldSeed.trim()
        ? r.worldSeed.trim().slice(0, 24)
        : 'AETHERIA-360',
  };
}

export function sanitizeServerPayload(
  input: Partial<RealmServerPayload>,
  existing?: StoredRealmServer
): { ok: true; record: Omit<StoredRealmServer, 'id' | 'createdAt' | 'updatedAt' | 'reservedPlayers'> } | { ok: false; error: string } {
  const rawName = typeof input.name === 'string' ? input.name.trim() : existing?.name || '';
  if (rawName.length < 2 || rawName.length > 42) {
    return { ok: false, error: 'Server name must be between 2 and 42 characters.' };
  }

  const motd =
    typeof input.motd === 'string'
      ? input.motd.trim().slice(0, 140)
      : existing?.motd || 'Explore the Seven Kingdoms together.';

  const ownerId =
    typeof input.ownerId === 'string' && input.ownerId.trim()
      ? input.ownerId.trim().slice(0, 64)
      : existing?.ownerId || '';

  if (!ownerId || ownerId === 'crown_registry' || ownerId === 'local') {
    return { ok: false, error: 'You must sign in with a Google account to host a real Realm Server.' };
  }

  const ownerName =
    typeof input.ownerName === 'string' && input.ownerName.trim()
      ? input.ownerName.trim().slice(0, 24)
      : existing?.ownerName || 'Sovereign';

  const region: ServerRegion = VALID_REGIONS.includes(input.region as ServerRegion)
    ? (input.region as ServerRegion)
    : existing?.region || 'EU-West';

  const status: 'online' | 'offline' =
    input.status === 'offline' || input.status === 'online' ? input.status : existing?.status || 'online';

  const accessMode: ServerAccessMode = VALID_ACCESS.includes(input.accessMode as ServerAccessMode)
    ? (input.accessMode as ServerAccessMode)
    : existing?.accessMode || 'public';

  let password = existing?.password ?? null;
  if (input.clearPassword || accessMode !== 'password') {
    password = null;
  } else if (typeof input.password === 'string' && input.password.trim().length > 0) {
    password = input.password.trim().slice(0, 32);
  }

  if (accessMode === 'password' && !password) {
    return { ok: false, error: 'Password-protected realms require a non-empty passcode.' };
  }

  const maxPlayers = Math.round(clampNum(input.maxPlayers, 1, 64, existing?.maxPlayers || 16));
  const rules = sanitizeRules(input.rules || existing?.rules);
  if (rules.mode === 'pvp') {
    rules.pvpEnabled = true;
  }

  return {
    ok: true,
    record: {
      name: rawName,
      motd,
      ownerId,
      ownerName,
      region,
      status,
      accessMode,
      password,
      maxPlayers,
      rules,
    },
  };
}

export function evaluateServerJoin(
  server: StoredRealmServer,
  livePlayersCount: number,
  passwordAttempt?: string
): { canJoin: boolean; reason: 'offline' | 'full' | 'private' | 'invalid_password' | null } {
  if (server.status !== 'online') {
    return { canJoin: false, reason: 'offline' };
  }
  if (server.accessMode === 'private') {
    return { canJoin: false, reason: 'private' };
  }
  const total = server.reservedPlayers + livePlayersCount;
  if (total >= server.maxPlayers) {
    return { canJoin: false, reason: 'full' };
  }
  if (server.accessMode === 'password' && server.password && (passwordAttempt || '').trim() !== server.password) {
    return { canJoin: false, reason: 'invalid_password' };
  }
  return { canJoin: true, reason: null };
}

export function toPublicServerInfo(
  server: StoredRealmServer,
  livePlayers: RealmServerPlayer[]
): RealmServerInfo {
  const currentPlayers = Math.min(server.maxPlayers, server.reservedPlayers + livePlayers.length);
  const joinBlockedReason: 'offline' | 'full' | 'private' | null =
    server.status !== 'online'
      ? 'offline'
      : server.accessMode === 'private'
      ? 'private'
      : currentPlayers >= server.maxPlayers
      ? 'full'
      : null;

  return {
    id: server.id,
    name: server.name,
    motd: server.motd,
    ownerId: server.ownerId,
    ownerName: server.ownerName,
    region: server.region,
    status: server.status,
    accessMode: server.accessMode,
    hasPassword: Boolean(server.password),
    maxPlayers: server.maxPlayers,
    reservedPlayers: server.reservedPlayers,
    currentPlayers,
    players: livePlayers,
    rules: server.rules,
    createdAt: server.createdAt,
    updatedAt: server.updatedAt,
    canJoin: joinBlockedReason === null,
    joinBlockedReason,
  };
}

export function filterRealUserServers(list: StoredRealmServer[]): StoredRealmServer[] {
  return list.filter((s) => s && s.ownerId && s.ownerId !== 'crown_registry' && s.ownerId !== 'local');
}

export function createSeedServers(): StoredRealmServer[] {
  // Only real servers created by signed-in users are displayed in the directory.
  return [];
}

