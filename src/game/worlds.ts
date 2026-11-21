import {
  AscendedPlace,
  AscendedWorldDef,
  GameWorldId,
  TileType,
} from './types';

function hashWorld2D(x: number, y: number, seed = 1): number {
  let n = Math.imul(x + seed * 97, 374761393) + Math.imul(y + seed * 131, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothWorldNoise(x: number, y: number, seed = 1): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hashWorld2D(xi, yi, seed);
  const b = hashWorld2D(xi + 1, yi, seed);
  const c = hashWorld2D(xi, yi + 1, seed);
  const d = hashWorld2D(xi + 1, yi + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function distSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const wx = px - x1;
  const wy = py - y1;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq)) : 0;
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

export const WORLD_ORDER: GameWorldId[] = ['mortal', 'inferno', 'abyss', 'celestial', 'chaos'];

export const ASCENDED_WORLDS: Record<Exclude<GameWorldId, 'mortal'>, AscendedWorldDef> = {
  inferno: {
    id: 'inferno',
    order: 1,
    name: 'Inferno World',
    subtitle: 'Realm I Beyond Level 350 · Molten Calderas & Basalt Citadels',
    unlockLevel: 350,
    maxLevelCap: 450,
    difficultyMult: 3.5,
    xpMult: 4.0,
    goldMult: 3.5,
    themeColor: '#f97316',
    ambientColor: 'rgba(155, 36, 12, 0.24)',
    groundTile: 'ash',
    accentTile: 'desert_stone',
    hazardTile: 'lava',
    roadTile: 'cobble',
    enemyPool: ['inferno_hellhound', 'inferno_pyro_titan', 'fire_demon'],
    bossId: 'boss_inferno_overlord',
    bossTileX: 286,
    bossTileY: 268,
    places: [
      {
        id: 'inferno_embergate',
        worldId: 'inferno',
        name: 'Emberfall Sanctuary',
        kind: 'sanctuary',
        tileX: 180,
        tileY: 180,
        recommendedLevel: 350,
        description: 'Fortified basalt hub connecting the Mortal Gate to the 5 regions of Inferno World.',
      },
      {
        id: 'inferno_ashwastes',
        worldId: 'inferno',
        name: 'Scorched Ashwastes',
        kind: 'hunting_ground',
        tileX: 92,
        tileY: 130,
        recommendedLevel: 365,
        description: 'Wide volcanic badlands overrun by Brimstone Hellhounds and Cinder Fiends.',
      },
      {
        id: 'inferno_caldera',
        worldId: 'inferno',
        name: 'Sulfur Caldera Overlook',
        kind: 'ruin',
        tileX: 272,
        tileY: 108,
        recommendedLevel: 390,
        description: 'Glowing magma fissures guarded by Pyroclast Titans with rich arcane crystal veins.',
      },
      {
        id: 'inferno_citadel',
        worldId: 'inferno',
        name: 'Brimstone War Citadel',
        kind: 'fortress',
        tileX: 116,
        tileY: 286,
        recommendedLevel: 415,
        description: 'Ancient demonic fortress deep in the south-western obsidian valley.',
      },
      {
        id: 'inferno_throne',
        worldId: 'inferno',
        name: 'Throne of Ignis-Malak',
        kind: 'boss_lair',
        tileX: 286,
        tileY: 268,
        recommendedLevel: 430,
        description: 'Lair of Ignis-Malak the Scorched. Vanquish him to unseal the Abyssal Void!',
      },
    ],
    tips: [
      'Monsters in Inferno World hit 3.5x harder than Mortal Dragons — equip upgraded Legendary or Mythic gear before venturing far.',
      'Explore all 5 Inferno Places across the 360x360 map to unlock Fast Travel beacons and harvest rare Wyrm Scales.',
      'Lava rivers block normal passage — stay on stone bridges or ride an Ember Drake mount to soar safely across.',
      'Defeat Ignis-Malak the Scorched at the Throne (SE) or reach Level 450 to unlock World 2: The Abyssal Void.',
      'Use [Q] Potions and Sacred Aegis [Skill] generously when surrounded by Brimstone Hellhounds and Pyroclast Titans.',
    ],
    description:
      'A blistering volcanic dimension unlocked at Level 350, housing 5 sprawling strongholds and Ignis-Malak.',
  },
  abyss: {
    id: 'abyss',
    order: 2,
    name: 'Abyssal Void',
    subtitle: 'World I After Inferno · Shattered Void & Eternal Eclipse',
    unlockLevel: 450,
    maxLevelCap: 550,
    requiredBossId: 'boss_inferno_overlord',
    difficultyMult: 7.5,
    xpMult: 8.5,
    goldMult: 6.5,
    themeColor: '#a855f7',
    ambientColor: 'rgba(28, 12, 54, 0.34)',
    groundTile: 'dark_soil',
    accentTile: 'cursed_stone',
    hazardTile: 'water',
    roadTile: 'cursed_stone',
    enemyPool: ['abyss_stalker', 'abyss_void_warden', 'wraith_mage'],
    bossId: 'boss_abyss_empress',
    bossTileX: 276,
    bossTileY: 286,
    places: [
      {
        id: 'abyss_watch',
        worldId: 'abyss',
        name: 'Nullgate Bastion',
        kind: 'sanctuary',
        tileX: 180,
        tileY: 180,
        recommendedLevel: 450,
        description: 'A twilight bastion anchored above the void abyss where adventurers regroup.',
      },
      {
        id: 'abyss_mire',
        worldId: 'abyss',
        name: 'Whispering Shadowmire',
        kind: 'hunting_ground',
        tileX: 82,
        tileY: 240,
        recommendedLevel: 465,
        description: 'Mist-choked wetlands haunted by Nullshadow Stalkers.',
      },
      {
        id: 'abyss_spires',
        worldId: 'abyss',
        name: 'Shattered Obsidian Spires',
        kind: 'ruin',
        tileX: 280,
        tileY: 148,
        recommendedLevel: 490,
        description: 'Suspended dark monoliths humming with Abyssal Soul Shards.',
      },
      {
        id: 'abyss_catacomb',
        worldId: 'abyss',
        name: 'Hollow Necropolis',
        kind: 'fortress',
        tileX: 140,
        tileY: 74,
        recommendedLevel: 515,
        description: 'Fortress city of Voidspire Arch-Wraiths and fallen spectral lords.',
      },
      {
        id: 'abyss_horizon',
        worldId: 'abyss',
        name: 'Event Horizon Altar',
        kind: 'boss_lair',
        tileX: 276,
        tileY: 286,
        recommendedLevel: 530,
        description: 'Sanctum of Empress Nyx. Defeat her to ascend to the Celestial Aetherium!',
      },
    ],
    tips: [
      'Void enemies deal 7.5x base power and launch fast ranged shadow barrages — time your Dodge Roll [Space] or Parry [RMB].',
      'Hunt Nullshadow Stalkers and Voidspire Arch-Wraiths across the 5 Abyssal Zones to push from Lv 450 to Lv 550.',
      'Seek out Blessing Shrines along the shattered spires for instant full Health, Mana, and Stamina recovery.',
      'Defeat Empress Nyx at the Event Horizon Altar (SE) to forge the Abyssal Eventide Scythe and unlock Celestial Aetherium.',
    ],
    description: 'The twilight void domain beyond Inferno where gravity fractures and shadow wraiths reign.',
  },
  celestial: {
    id: 'celestial',
    order: 3,
    name: 'Celestial Aetherium',
    subtitle: 'World II After Inferno · Golden Cloudsteppes & Solar Forges',
    unlockLevel: 550,
    maxLevelCap: 650,
    requiredBossId: 'boss_abyss_empress',
    difficultyMult: 14.0,
    xpMult: 16.0,
    goldMult: 11.0,
    themeColor: '#38bdf8',
    ambientColor: 'rgba(180, 225, 255, 0.14)',
    groundTile: 'snow',
    accentTile: 'ice',
    hazardTile: 'shallow_water',
    roadTile: 'desert_stone',
    enemyPool: ['celestial_valkyrie', 'celestial_archon_mage', 'frost_troll'],
    bossId: 'boss_celestial_archon',
    bossTileX: 284,
    bossTileY: 274,
    places: [
      {
        id: 'celestial_gate',
        worldId: 'celestial',
        name: 'Dawncloud Sanctuary',
        kind: 'sanctuary',
        tileX: 180,
        tileY: 180,
        recommendedLevel: 550,
        description: 'Radiant marble citadel suspended above golden astral seas.',
      },
      {
        id: 'celestial_garden',
        worldId: 'celestial',
        name: 'Astral Starmeadows',
        kind: 'hunting_ground',
        tileX: 94,
        tileY: 114,
        recommendedLevel: 570,
        description: 'Luminous frost meadows patrolled by Valkyrie Sentinels.',
      },
      {
        id: 'celestial_observatory',
        worldId: 'celestial',
        name: 'Grand Astral Observatory',
        kind: 'ruin',
        tileX: 266,
        tileY: 98,
        recommendedLevel: 600,
        description: 'Ancient star-mapping citadel channeling lightning and solar magic.',
      },
      {
        id: 'celestial_forge',
        worldId: 'celestial',
        name: 'Solar Crucible Foundry',
        kind: 'fortress',
        tileX: 108,
        tileY: 282,
        recommendedLevel: 620,
        description: 'Radiant forge guarded by Solar Crucible Seraphs.',
      },
      {
        id: 'celestial_sanctum',
        worldId: 'celestial',
        name: 'Sanctum of Eternal Light',
        kind: 'boss_lair',
        tileX: 284,
        tileY: 274,
        recommendedLevel: 640,
        description: 'Domain of Solarius the Fallen Archon. Conquering him opens Primordial Chaos Omega!',
      },
    ],
    tips: [
      'Astral Valkyrie Sentinels carry radiant shields — use Heavy Attacks [Shift + Attack] or Magic Skills to shatter their guard!',
      'Explore all 5 high-altitude Astral Places across the wide realm to level toward Rank 650.',
      'Solarius the Fallen Archon alternates between three phases of holy shockwaves and lightning volleys — watch his red telegraph rings.',
      'Claim the Solar Seraph Longspear here before entering the ultimate Primordial Chaos Omega realm.',
    ],
    description: 'High astral citadels and blinding solar crucibles guarded by fallen seraph legions.',
  },
  chaos: {
    id: 'chaos',
    order: 4,
    name: 'Primordial Chaos Omega',
    subtitle: 'World III After Inferno · Final Frontier Lv 650–800',
    unlockLevel: 650,
    maxLevelCap: 800,
    requiredBossId: 'boss_celestial_archon',
    difficultyMult: 26.0,
    xpMult: 30.0,
    goldMult: 20.0,
    themeColor: '#f43f5e',
    ambientColor: 'rgba(88, 20, 48, 0.28)',
    groundTile: 'cursed_stone',
    accentTile: 'ash',
    hazardTile: 'lava',
    roadTile: 'cobble',
    enemyPool: ['chaos_drake', 'chaos_omega_juggernaut', 'inferno_pyro_titan'],
    bossId: 'boss_chaos_omega',
    bossTileX: 272,
    bossTileY: 294,
    places: [
      {
        id: 'chaos_nexus',
        worldId: 'chaos',
        name: 'Riftwatch Basecamp',
        kind: 'sanctuary',
        tileX: 180,
        tileY: 180,
        recommendedLevel: 650,
        description: 'Final forward stronghold anchored at the heart of Primordial Chaos.',
      },
      {
        id: 'chaos_gorge',
        worldId: 'chaos',
        name: 'Stormheart Gorge',
        kind: 'hunting_ground',
        tileX: 84,
        tileY: 198,
        recommendedLevel: 685,
        description: 'Thunder-riven canyon hunted by Omega Stormheart Drakes.',
      },
      {
        id: 'chaos_ruins',
        worldId: 'chaos',
        name: 'Shattered Chronos Ruins',
        kind: 'ruin',
        tileX: 202,
        tileY: 72,
        recommendedLevel: 720,
        description: 'Broken timeless citadel filled with legendary chests and arcane crystals.',
      },
      {
        id: 'chaos_crucible',
        worldId: 'chaos',
        name: 'Entropy Caldera',
        kind: 'fortress',
        tileX: 292,
        tileY: 184,
        recommendedLevel: 760,
        description: 'Roiling stronghold where Entropy Colossal Reavers test immortal warriors.',
      },
      {
        id: 'chaos_omega',
        worldId: 'chaos',
        name: 'Throne of Eternity',
        kind: 'boss_lair',
        tileX: 272,
        tileY: 294,
        recommendedLevel: 800,
        description: 'Seat of Chronos-Omega, Sovereign of All Worlds. Final test up to Level 800!',
      },
    ],
    tips: [
      'Primordial Chaos Omega is 26x deadlier than Aetheria — bring your strongest Mythic weapon and deploy your full Army [G]!',
      'Each of the 5 Chaos Regions spans dozens of tiles with massive XP payouts up to Level 800.',
      'Omega Stormheart Drakes strike from long range; close distance quickly with Shadow Blink or Mount Sprint.',
      'Defeat Chronos-Omega on the Throne of Eternity to claim the Chronos-Omega Sovereign Blade and immortal victory!',
    ],
    description: 'The ultimate chaotic frontier where all elements collide before Chronos-Omega.',
  },
};

export function getWorldName(worldId: GameWorldId): string {
  if (worldId === 'mortal') return 'Aetheria (Mortal Kingdoms)';
  return ASCENDED_WORLDS[worldId]?.name || 'Aetheria';
}

export function getWorldMaxLevelCap(worldId: GameWorldId, unlockedWorlds: GameWorldId[] = ['mortal']): number {
  let cap = 350;
  for (const wid of unlockedWorlds) {
    if (wid !== 'mortal' && ASCENDED_WORLDS[wid]) {
      cap = Math.max(cap, ASCENDED_WORLDS[wid].maxLevelCap);
    }
  }
  if (worldId !== 'mortal' && ASCENDED_WORLDS[worldId]) {
    cap = Math.max(cap, ASCENDED_WORLDS[worldId].maxLevelCap);
  }
  return cap;
}

export function isWorldUnlocked(
  worldId: GameWorldId,
  level: number,
  defeatedBosses: string[],
  unlockedWorlds: GameWorldId[] = ['mortal'],
  permissions: string[] = []
): boolean {
  if (worldId === 'mortal') return true;
  if (permissions.includes('unlock_all_worlds') || permissions.includes('admin_crown')) return true;
  if (unlockedWorlds.includes(worldId)) return true;
  const def = ASCENDED_WORLDS[worldId];
  if (!def) return false;
  if (def.requiredBossId && defeatedBosses.includes(def.requiredBossId)) return true;
  return level >= def.unlockLevel;
}

export function getNextAscendWorld(
  currentWorldId: GameWorldId,
  level: number,
  defeatedBosses: string[],
  unlockedWorlds: GameWorldId[]
): GameWorldId | null {
  if (level >= 350 && currentWorldId === 'mortal' && !unlockedWorlds.includes('inferno')) {
    return 'inferno';
  }
  const idx = WORLD_ORDER.indexOf(currentWorldId);
  if (idx >= 0 && idx < WORLD_ORDER.length - 1) {
    const nextId = WORLD_ORDER[idx + 1];
    if (isWorldUnlocked(nextId, level, defeatedBosses, unlockedWorlds)) {
      return nextId;
    }
  }
  return null;
}

export function getAscendedPlaces(worldId: GameWorldId): AscendedPlace[] {
  if (worldId === 'mortal') return [];
  return ASCENDED_WORLDS[worldId]?.places || [];
}

export function getAscendedTileAt(worldId: Exclude<GameWorldId, 'mortal'>, tx: number, ty: number): TileType {
  if (tx <= 2 || ty <= 2 || tx >= 357 || ty >= 357) return 'mountain';
  const def = ASCENDED_WORLDS[worldId];
  const seed = def.order * 17;

  // Connecting roads from central hub (180,180) to all 4 outer places
  const places = def.places;
  let onRoad = false;
  for (let i = 1; i < places.length; i++) {
    if (distSegment(tx, ty, 180, 180, places[i].tileX, places[i].tileY) <= 2.1) {
      onRoad = true;
      break;
    }
  }

  // Diagonal river/chasm cutting north-to-south at x ~ 228 + wave
  const riverX = 232 + Math.sin(ty * 0.05 + seed) * 14;
  if (Math.abs(tx - riverX) < 2.2) {
    return onRoad ? 'bridge' : def.hazardTile;
  }

  // Clear stone sanctuary plaza around each of the 5 places
  for (const p of places) {
    if (Math.hypot(tx - p.tileX, ty - p.tileY) <= 7.5) {
      return def.roadTile;
    }
  }

  if (onRoad) return def.roadTile;

  const n = smoothWorldNoise(tx * 0.11, ty * 0.11, seed);
  if (n > 0.85) return 'mountain';
  if (n < 0.22) return def.accentTile;
  return def.groundTile;
}

export function getAscendedPropAt(
  worldId: Exclude<GameWorldId, 'mortal'>,
  tx: number,
  ty: number
): 'dead_tree' | 'rock' | 'ore' | 'pine' | null {
  const def = ASCENDED_WORLDS[worldId];
  for (const p of def.places) {
    if (Math.hypot(tx - p.tileX, ty - p.tileY) <= 9.5) return null;
  }
  const tile = getAscendedTileAt(worldId, tx, ty);
  if (tile === 'mountain' || tile === def.hazardTile || tile === 'bridge' || tile === def.roadTile) return null;
  const h = hashWorld2D(tx * 7 + 3, ty * 13 + 9, def.order * 29);
  if (h > 0.965) return 'ore';
  if (h < 0.045) return worldId === 'celestial' ? 'pine' : worldId === 'inferno' ? 'rock' : 'dead_tree';
  return null;
}

export function getAscendedFeatureAt(
  worldId: Exclude<GameWorldId, 'mortal'>,
  tx: number,
  ty: number
): 'chest' | 'shrine' | 'crystal' | null {
  if (tx % 14 !== 6 || ty % 14 !== 8) return null;
  const def = ASCENDED_WORLDS[worldId];
  for (const p of def.places) {
    if (Math.hypot(tx - p.tileX, ty - p.tileY) <= 10) return null;
  }
  const tile = getAscendedTileAt(worldId, tx, ty);
  if (tile === 'mountain' || tile === def.hazardTile || tile === 'bridge' || tile === def.roadTile) return null;
  const roll = hashWorld2D(tx * 11 + 5, ty * 19 + 2, def.order * 41);
  if (roll > 0.8) return 'chest';
  if (roll > 0.68) return 'shrine';
  if (roll > 0.56) return 'crystal';
  return null;
}

// === GRAND IMPERIAL COLISEUM ARENA (FOR PVP REALM SERVERS) ===
export const COLISEUM_WIDTH = 56;
export const COLISEUM_HEIGHT = 44;
export const COLISEUM_CENTER_X = 28;
export const COLISEUM_CENTER_Y = 22;

export const COLISEUM_SPAWN_GATES: { id: string; label: string; tx: number; ty: number }[] = [
  { id: 'west', label: 'West Iron Gate', tx: 10, ty: 22 },
  { id: 'east', label: 'East Iron Gate', tx: 45, ty: 22 },
  { id: 'north', label: 'North Imperial Gate', tx: 28, ty: 9 },
  { id: 'south', label: 'South Gladiator Gate', tx: 28, ty: 34 },
];

export const COLISEUM_PILLARS: { tx: number; ty: number }[] = [
  { tx: 19, ty: 15 },
  { tx: 36, ty: 15 },
  { tx: 19, ty: 28 },
  { tx: 36, ty: 28 },
];

export const COLISEUM_BRAZIERS: { tx: number; ty: number }[] = [
  { tx: 14, ty: 10 },
  { tx: 41, ty: 10 },
  { tx: 14, ty: 33 },
  { tx: 41, ty: 33 },
  { tx: 23, ty: 8 },
  { tx: 32, ty: 8 },
  { tx: 23, ty: 35 },
  { tx: 32, ty: 35 },
];

export interface ColiseumRuneSpot {
  id: string;
  kind: 'fury' | 'vitality' | 'haste';
  tx: number;
  ty: number;
}

export const COLISEUM_RUNES: ColiseumRuneSpot[] = [
  { id: 'rune_center', kind: 'fury', tx: 28, ty: 22 },
  { id: 'rune_north', kind: 'vitality', tx: 28, ty: 14 },
  { id: 'rune_south', kind: 'haste', tx: 28, ty: 29 },
];

export function getColiseumTile(tx: number, ty: number): TileType {
  // Spectator stands perimeter (oval Coliseum amphitheater walls)
  const dx = (tx - COLISEUM_CENTER_X) / 23.5;
  const dy = (ty - COLISEUM_CENTER_Y) / 17.5;
  const oval = dx * dx + dy * dy;

  if (tx <= 1 || ty <= 1 || tx >= COLISEUM_WIDTH - 2 || ty >= COLISEUM_HEIGHT - 2 || oval >= 0.94) {
    return 'dungeon_wall';
  }

  // 4 tactical obsidian/marble pillars inside the arena pit
  for (const p of COLISEUM_PILLARS) {
    if (tx === p.tx && ty === p.ty) return 'wall';
  }

  // Imperial cross walkways & center battle medallion
  const centerDist = Math.hypot(tx - COLISEUM_CENTER_X, ty - COLISEUM_CENTER_Y);
  if (centerDist <= 4.2 || Math.abs(tx - COLISEUM_CENTER_X) <= 1 || Math.abs(ty - COLISEUM_CENTER_Y) <= 1) {
    return 'cobble';
  }

  // Outer stone trim ring inside the arena
  if (oval >= 0.72) {
    return 'desert_stone';
  }

  // Polished Coliseum combat sand floor
  return 'sand';
}
