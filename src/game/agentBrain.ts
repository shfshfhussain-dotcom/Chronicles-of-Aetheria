import {
  AgentBrainMode,
  AgentRace,
  EroraTargetInfo,
  GameWorldId,
  RealmServerPlayer,
  WorldAgentState,
} from './types';
import { BIOME_META, TILE_SIZE, WORLD_CENTER } from './data';
import { ASCENDED_WORLDS, getWorldName } from './worlds';
import { getBiomeAt } from './rules';

export interface RaceProfile {
  id: AgentRace;
  label: string;
  title: string;
  hpMult: number;
  damageMult: number;
  speedMult: number;
  skinColor: string;
  tunicColor: string;
  cloakColor: string;
  hairColor: string;
  accentColor: string;
  defaultWeaponId: string;
  defaultShieldId?: string;
}

export const AGENT_RACE_PROFILES: Record<AgentRace, RaceProfile> = {
  human: {
    id: 'human',
    label: 'Human',
    title: 'Vanguard Knight',
    hpMult: 1.0,
    damageMult: 1.0,
    speedMult: 1.02,
    skinColor: '#f5d0b5',
    tunicColor: '#1d4ed8',
    cloakColor: '#b91c1c',
    hairColor: '#78350f',
    accentColor: '#fde047',
    defaultWeaponId: 'knights_longsword',
    defaultShieldId: 'oak_kite_shield',
  },
  rabbit: {
    id: 'rabbit',
    label: 'Rabbit',
    title: 'Swift Leporin',
    hpMult: 0.92,
    damageMult: 1.05,
    speedMult: 1.24,
    skinColor: '#f8fafc',
    tunicColor: '#15803d',
    cloakColor: '#eab308',
    hairColor: '#e2e8f0',
    accentColor: '#fb7185',
    defaultWeaponId: 'silver_dagger',
  },
  devil: {
    id: 'devil',
    label: 'Devil',
    title: 'Crimson Fiend',
    hpMult: 1.12,
    damageMult: 1.22,
    speedMult: 1.08,
    skinColor: '#b91c1c',
    tunicColor: '#18181b',
    cloakColor: '#dc2626',
    hairColor: '#090d16',
    accentColor: '#f97316',
    defaultWeaponId: 'inferno_hellblade',
  },
  shark: {
    id: 'shark',
    label: 'Shark',
    title: 'Abyssal Leviathan',
    hpMult: 1.28,
    damageMult: 1.14,
    speedMult: 1.05,
    skinColor: '#38bdf8',
    tunicColor: '#0f172a',
    cloakColor: '#0284c7',
    hairColor: '#1e293b',
    accentColor: '#7dd3fc',
    defaultWeaponId: 'celestial_seraph_spear',
  },
};

export const BRAIN_MODE_LABELS: Record<AgentBrainMode, { label: string; summary: string }> = {
  grind: {
    label: 'Grind Levels & Monsters',
    summary: 'Hunts realm monsters & bosses, casts skills, levels up continuously.',
  },
  pvp_hunt: {
    label: 'Fight Players & Duel',
    summary: 'Tracks nearby challengers, dodges, blocks & engages in tactical duels.',
  },
  mentor: {
    label: 'Stop & Teach Players',
    summary: 'Approaches travelers, pauses beside them & teaches gameplay mechanics.',
  },
};

const NAME_POOL: Record<AgentRace, string[]> = {
  human: ['Kaelen', 'Arthur', 'Valen', 'Lyra', 'Garrick', 'Rowan'],
  rabbit: ['Lumi', 'Pippin', 'Clover', 'Zephyr', 'Bramble', 'Mochi'],
  devil: ['Dante', 'Azazel', 'Ignis', 'Nero', 'Lilith', 'Vex'],
  shark: ['Kisame', 'Tide', 'Mako', 'Riptide', 'Carcharias', 'Nautilus'],
};

export function pickAgentName(race: AgentRace, rawName?: string): string {
  const clean = (rawName || '').trim().slice(0, 22);
  if (clean.length > 0) return clean;
  const list = NAME_POOL[race] || NAME_POOL.human;
  return list[Math.floor(Math.random() * list.length)];
}

export function computeAgentMaxHp(level: number, race: AgentRace): number {
  const profile = AGENT_RACE_PROFILES[race] || AGENT_RACE_PROFILES.human;
  const lv = Math.max(1, Math.min(800, Math.round(level)));
  return Math.round((160 + lv * 28 + Math.pow(lv, 1.15) * 6) * profile.hpMult);
}

export function computeAgentDamage(level: number, race: AgentRace): number {
  const profile = AGENT_RACE_PROFILES[race] || AGENT_RACE_PROFILES.human;
  const lv = Math.max(1, Math.min(800, Math.round(level)));
  return Math.round((22 + lv * 3.8) * profile.damageMult);
}

export function getWorldSpawnCoords(worldId: GameWorldId): { x: number; y: number } {
  if (worldId === 'mortal') {
    return {
      x: (WORLD_CENTER + 4) * TILE_SIZE + 16,
      y: (WORLD_CENTER + 2) * TILE_SIZE + 16,
    };
  }
  const asc = ASCENDED_WORLDS[worldId];
  const anchor = asc.places[0];
  return {
    x: (anchor ? anchor.tileX : 180) * TILE_SIZE + 16,
    y: ((anchor ? anchor.tileY : 180) + 2) * TILE_SIZE + 16,
  };
}

export function getAgentXpToNext(level: number): number {
  const lv = Math.max(1, Math.min(800, Math.round(level)));
  if (lv >= 800) return 0;
  return Math.round(90 + lv * 35 + Math.pow(lv, 1.35));
}

export function createWorldAgent(params: {
  id?: string;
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
}): WorldAgentState {
  const profile = AGENT_RACE_PROFILES[params.race] || AGENT_RACE_PROFILES.human;
  const level = Math.max(1, Math.min(800, Math.round(params.level ?? 15)));
  const spawn = getWorldSpawnCoords(params.worldId);
  const x = typeof params.x === 'number' && Number.isFinite(params.x) ? params.x : spawn.x;
  const y = typeof params.y === 'number' && Number.isFinite(params.y) ? params.y : spawn.y;
  const maxHp = computeAgentMaxHp(level, params.race);
  const hasGuardOwner = Boolean(params.guardOwnerId && params.guardOwnerId.trim());
  const cleanOwnerId = hasGuardOwner ? params.guardOwnerId!.trim() : null;
  const cleanOwnerName = hasGuardOwner ? (params.guardOwnerName || 'Master').trim().slice(0, 24) : null;

  return {
    id: params.id || `soul_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: pickAgentName(params.race, params.name),
    race: params.race,
    brainMode: params.brainMode,
    worldId: params.worldId,
    level,
    xp: 0,
    hp: maxHp,
    maxHp,
    x,
    y,
    homeX: x,
    homeY: y,
    facing: 0,
    walkDist: 0,
    weaponId: profile.defaultWeaponId,
    shieldId: profile.defaultShieldId,
    tunicColor: profile.tunicColor,
    cloakColor: profile.cloakColor,
    hairColor: profile.hairColor,
    attackCooldown: 0,
    attackProgress: 0,
    hitFlash: 0,
    reviveTimer: 0,
    guardOwnerId: cleanOwnerId,
    guardOwnerName: cleanOwnerName,
    speechBubble: cleanOwnerId ? `Following you closely, ${cleanOwnerName}!` : null,
    speechTimer: cleanOwnerId ? 3.2 : 0,
    kills: 0,
    combatState: cleanOwnerId ? 'guarding' : params.brainMode === 'mentor' ? 'teaching' : 'roaming',
    createdBy: params.createdBy || 'admin',
    updatedAt: new Date().toISOString(),
  };
}

export function grantAgentXp(agent: WorldAgentState, xpGain: number): boolean {
  if (agent.level >= 800 || xpGain <= 0) return false;
  agent.xp += Math.round(xpGain);
  let leveledUp = false;
  let req = getAgentXpToNext(agent.level);
  while (req > 0 && agent.xp >= req && agent.level < 800) {
    agent.xp -= req;
    agent.level += 1;
    leveledUp = true;
    agent.maxHp = computeAgentMaxHp(agent.level, agent.race);
    agent.hp = agent.maxHp;
    req = getAgentXpToNext(agent.level);
  }
  if (agent.level >= 800) {
    agent.xp = 0;
  }
  return leveledUp;
}

export function applyGuardToggle(
  agents: WorldAgentState[],
  targetId: string,
  ownerId: string,
  ownerName: string
): { action: 'recruited' | 'dismissed' | 'none'; agent: WorldAgentState | null } {
  const target = agents.find((a) => a.id === targetId);
  if (!target) return { action: 'none', agent: null };

  if (target.guardOwnerId === ownerId) {
    target.guardOwnerId = null;
    target.guardOwnerName = null;
    target.combatState = target.brainMode === 'mentor' ? 'teaching' : 'roaming';
    target.speechBubble = `Standing down, ${ownerName}.`;
    target.speechTimer = 3.0;
    target.updatedAt = new Date().toISOString();
    return { action: 'dismissed', agent: target };
  }

  // Release any previous personal guard belonging to this owner
  for (const a of agents) {
    if (a.guardOwnerId === ownerId && a.id !== targetId) {
      a.guardOwnerId = null;
      a.guardOwnerName = null;
      a.combatState = a.brainMode === 'mentor' ? 'teaching' : 'roaming';
      a.updatedAt = new Date().toISOString();
    }
  }

  target.guardOwnerId = ownerId;
  target.guardOwnerName = ownerName;
  target.combatState = 'guarding';
  target.speechBubble = `My blade is yours, ${ownerName}!`;
  target.speechTimer = 3.5;
  target.updatedAt = new Date().toISOString();
  return { action: 'recruited', agent: target };
}

export function pickMentorLesson(context: {
  playerHpRatio: number;
  playerLevel: number;
  worldId: GameWorldId;
  hasMounted: boolean;
  nearbyEnemies: number;
  seedIndex: number;
}): string {
  if (context.playerHpRatio < 0.45) {
    return 'Low HP! Press [Q] for a Potion or rest at a Tavern Lobby Bar.';
  }
  if (context.worldId === 'mortal' && context.playerLevel >= 350) {
    return 'Level 350 reached! Open Worlds Atlas to enter Inferno World!';
  }
  if (context.nearbyEnemies > 0) {
    return 'Hold [RMB]/[K] to Parry, [LMB]/[F] to Strike, [Space] to Roll!';
  }
  const tips = [
    'Press [1-4] to unleash elemental skills & [Shift] to Heavy Strike!',
    'Press [H] to summon your steed & gallop faster across kingdoms.',
    'Press [P] to form a Party & declare a Kingdom March with allies!',
    'Press [E] near any Adventurer Guardian to bind them as your Guard!',
    'Visit Blackmiths & open [C] Crafting to forge Mythic weapons!',
    'Gather Herbs & Ore with [E], then upgrade Kingdom buildings [B].',
  ];
  return tips[Math.abs(context.seedIndex) % tips.length];
}

export function resolveEroraTargets(params: {
  adminX: number;
  adminY: number;
  adminWorldId: GameWorldId;
  localClientId: string;
  remotePlayers: RealmServerPlayer[];
  agents: WorldAgentState[];
}): EroraTargetInfo[] {
  const results: EroraTargetInfo[] = [];

  for (const rp of params.remotePlayers) {
    if (rp.clientId === params.localClientId) continue;
    const wid: GameWorldId = rp.worldId || 'mortal';
    const tx = Math.floor(rp.x / TILE_SIZE);
    const ty = Math.floor(rp.y / TILE_SIZE);
    const biomeName =
      wid === 'mortal'
        ? BIOME_META[rp.biomeId || getBiomeAt(tx, ty)]?.name || 'Aetheria'
        : getWorldName(wid);
    const distTiles =
      wid === params.adminWorldId
        ? Math.round(Math.hypot(rp.x - params.adminX, rp.y - params.adminY) / TILE_SIZE)
        : 9999;

    results.push({
      id: rp.clientId,
      name: rp.name,
      kind: 'player',
      worldId: wid,
      biomeName,
      x: rp.x,
      y: rp.y,
      tileX: tx,
      tileY: ty,
      level: rp.level,
      hp: Math.round(rp.hp ?? 100),
      maxHp: Math.round(rp.maxHp ?? 100),
      distanceTiles: distTiles,
    });
  }

  for (const ag of params.agents) {
    const tx = Math.floor(ag.x / TILE_SIZE);
    const ty = Math.floor(ag.y / TILE_SIZE);
    const biomeName =
      ag.worldId === 'mortal'
        ? BIOME_META[getBiomeAt(tx, ty)]?.name || 'Aetheria'
        : getWorldName(ag.worldId);
    const distTiles =
      ag.worldId === params.adminWorldId
        ? Math.round(Math.hypot(ag.x - params.adminX, ag.y - params.adminY) / TILE_SIZE)
        : 9999;

    results.push({
      id: ag.id,
      name: ag.name,
      kind: 'agent',
      worldId: ag.worldId,
      biomeName,
      x: ag.x,
      y: ag.y,
      tileX: tx,
      tileY: ty,
      level: ag.level,
      hp: Math.round(ag.hp),
      maxHp: Math.round(ag.maxHp),
      distanceTiles: distTiles,
      race: ag.race,
      brainMode: ag.brainMode,
      guardOwnerName: ag.guardOwnerName,
    });
  }

  return results.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'player' ? -1 : 1;
    if (a.worldId === params.adminWorldId && b.worldId !== params.adminWorldId) return -1;
    if (b.worldId === params.adminWorldId && a.worldId !== params.adminWorldId) return 1;
    return a.distanceTiles - b.distanceTiles;
  });
}

export type FighterPvpTarget =
  | { kind: 'remote_player'; clientId: string; name: string; x: number; y: number; dist: number }
  | { kind: 'local_player'; name: string; x: number; y: number; dist: number }
  | { kind: 'rival_agent'; agentId: string; name: string; x: number; y: number; dist: number };

export function pickFighterPvpTarget(params: {
  fighter: WorldAgentState;
  remotePlayers: RealmServerPlayer[];
  localPlayer: {
    clientId: string;
    name: string;
    x: number;
    y: number;
    hp: number;
    worldId: GameWorldId;
    canAttackLocal: boolean;
  };
  otherAgents: WorldAgentState[];
  maxRange?: number;
}): FighterPvpTarget | null {
  const maxRange = params.maxRange ?? 760;
  const f = params.fighter;
  let bestPlayerTarget: FighterPvpTarget | null = null;
  let bestPlayerDist = maxRange;

  // 1. Prioritize other multiplayer players in the same world
  for (const rp of params.remotePlayers) {
    if (rp.clientId === params.localPlayer.clientId) continue;
    if ((rp.worldId || 'mortal') !== f.worldId) continue;
    if (typeof rp.hp === 'number' && rp.hp <= 0) continue;
    const d = Math.hypot(rp.x - f.x, rp.y - f.y);
    if (d < bestPlayerDist) {
      bestPlayerDist = d;
      bestPlayerTarget = {
        kind: 'remote_player',
        clientId: rp.clientId,
        name: rp.name,
        x: rp.x,
        y: rp.y,
        dist: d,
      };
    }
  }

  // Also consider local non-god-mode player (up to 480px)
  if (
    params.localPlayer.canAttackLocal &&
    params.localPlayer.worldId === f.worldId &&
    params.localPlayer.hp > 1
  ) {
    const localDist = Math.hypot(params.localPlayer.x - f.x, params.localPlayer.y - f.y);
    if (localDist < Math.min(bestPlayerDist, 480)) {
      bestPlayerTarget = {
        kind: 'local_player',
        name: params.localPlayer.name,
        x: params.localPlayer.x,
        y: params.localPlayer.y,
        dist: localDist,
      };
    }
  }

  if (bestPlayerTarget) return bestPlayerTarget;

  // 2. If no real players in range, challenge rival fighter/unbound souls so fighters actively brawl
  let bestRival: FighterPvpTarget | null = null;
  let bestRivalDist = maxRange;
  for (const other of params.otherAgents) {
    if (other.id === f.id || other.worldId !== f.worldId) continue;
    if (other.combatState === 'reviving' || other.hp <= 0) continue;
    if (other.brainMode !== 'pvp_hunt' && !other.guardOwnerId) continue;
    const d = Math.hypot(other.x - f.x, other.y - f.y);
    if (d < bestRivalDist) {
      bestRivalDist = d;
      bestRival = {
        kind: 'rival_agent',
        agentId: other.id,
        name: other.name,
        x: other.x,
        y: other.y,
        dist: d,
      };
    }
  }

  return bestRival;
}

