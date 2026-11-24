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

export const HEAVEN_CASTLE_CENTER = { tx: 180, ty: 162 };
export const HEAVEN_THRONE_TILE = { tx: 180, ty: 159 };
export const HEAVEN_PVP_ARENA = { cx: 224, cy: 178, halfW: 15, halfH: 12 };

export function isHeavenWorldAuthorized(roleBadge?: string, permissions: string[] = [], isSuperAdmin = false): boolean {
  return isSuperAdmin || roleBadge === 'admin' || permissions.includes('admin_crown');
}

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
        description: 'Fortified basalt hub connecting the Mortal Gate to the 9 realms of Inferno World.',
      },
      {
        id: 'inferno_lobby_bar',
        worldId: 'inferno',
        name: 'The Magma Mug Lobby & Bar',
        kind: 'tavern',
        tileX: 162,
        tileY: 184,
        recommendedLevel: 350,
        description: 'Warm hearthstone adventurer tavern & lobby bar. Rest here to restore full HP, Mana & Stamina.',
      },
      {
        id: 'inferno_cinder_village',
        worldId: 'inferno',
        name: 'Cinderhearth Village',
        kind: 'village',
        tileX: 138,
        tileY: 146,
        recommendedLevel: 355,
        description: 'Thriving volcanic smithing village built on cooled obsidian terraces with elders & traders.',
      },
      {
        id: 'inferno_ashwastes',
        worldId: 'inferno',
        name: 'Scorched Ashwastes',
        kind: 'hunting_ground',
        tileX: 76,
        tileY: 112,
        recommendedLevel: 365,
        description: 'Wide volcanic badlands overrun by Brimstone Hellhounds and Cinder Fiends.',
      },
      {
        id: 'inferno_ember_hamlet',
        worldId: 'inferno',
        name: 'Basalt Watch Village',
        kind: 'village',
        tileX: 244,
        tileY: 196,
        recommendedLevel: 380,
        description: 'Frontier merchant village guarding the bridge across the molten chasm.',
      },
      {
        id: 'inferno_caldera',
        worldId: 'inferno',
        name: 'Sulfur Caldera Overlook',
        kind: 'ruin',
        tileX: 286,
        tileY: 96,
        recommendedLevel: 395,
        description: 'Glowing magma fissures guarded by Pyroclast Titans with rich arcane crystal veins.',
      },
      {
        id: 'inferno_citadel',
        worldId: 'inferno',
        name: 'Brimstone War Citadel',
        kind: 'fortress',
        tileX: 98,
        tileY: 288,
        recommendedLevel: 415,
        description: 'Ancient demonic fortress deep in the south-western obsidian valley.',
      },
      {
        id: 'inferno_slag_hunting',
        worldId: 'inferno',
        name: 'Obsidian Rift Steppes',
        kind: 'hunting_ground',
        tileX: 204,
        tileY: 304,
        recommendedLevel: 422,
        description: 'High-yield hunting plains teeming with elite Fire Demons.',
      },
      {
        id: 'inferno_throne',
        worldId: 'inferno',
        name: 'Throne of Ignis-Malak',
        kind: 'boss_lair',
        tileX: 298,
        tileY: 284,
        recommendedLevel: 430,
        description: 'Lair of Ignis-Malak the Scorched. Vanquish him to unseal the Abyssal Void!',
      },
    ],
    tips: [
      'Monsters in Inferno World hit 3.5x harder than Mortal Dragons — upgrade gear or browse Cinderhearth Village smiths.',
      'Visit The Magma Mug Lobby & Bar just west of Emberfall Sanctuary to speak with the bartender and rest for 100% HP/Mana/Stamina.',
      'Explore all 9 Inferno Places across the 360x360 map — Villages, Lobby Bars, Hunting Grounds & Citadels — for Fast Travel beacons.',
      'Lava rivers block normal passage — stay on stone bridges or ride an Ember Drake mount to soar safely across.',
      'Defeat Ignis-Malak the Scorched at the Throne (SE) or reach Level 450 to unlock World 2: The Abyssal Void.',
    ],
    description:
      'A blistering volcanic dimension unlocked at Level 350, housing 9 sprawling settlements, lobby bars, villages, and Ignis-Malak.',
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
    bossTileX: 296,
    bossTileY: 292,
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
        id: 'abyss_lobby_bar',
        worldId: 'abyss',
        name: 'Voidlight Lounge & Lobby Bar',
        kind: 'tavern',
        tileX: 164,
        tileY: 170,
        recommendedLevel: 450,
        description: 'Lantern-lit sanctuary bar serving Abyssal Nectar. Rest here to recover full vitality.',
      },
      {
        id: 'abyss_eclipse_village',
        worldId: 'abyss',
        name: 'Umbravel Village',
        kind: 'village',
        tileX: 126,
        tileY: 196,
        recommendedLevel: 458,
        description: 'Quiet twilight settlement of void-scholars, armorers, and spirit merchants.',
      },
      {
        id: 'abyss_mire',
        worldId: 'abyss',
        name: 'Whispering Shadowmire',
        kind: 'hunting_ground',
        tileX: 68,
        tileY: 256,
        recommendedLevel: 468,
        description: 'Mist-choked wetlands haunted by Nullshadow Stalkers.',
      },
      {
        id: 'abyss_starwell_village',
        worldId: 'abyss',
        name: 'Duskwatch Village',
        kind: 'village',
        tileX: 256,
        tileY: 192,
        recommendedLevel: 482,
        description: 'Lanterned outpost town overlooking the eastern Rift of Echoes.',
      },
      {
        id: 'abyss_spires',
        worldId: 'abyss',
        name: 'Shattered Obsidian Spires',
        kind: 'ruin',
        tileX: 292,
        tileY: 112,
        recommendedLevel: 495,
        description: 'Suspended dark monoliths humming with Abyssal Soul Shards.',
      },
      {
        id: 'abyss_catacomb',
        worldId: 'abyss',
        name: 'Hollow Necropolis',
        kind: 'fortress',
        tileX: 128,
        tileY: 68,
        recommendedLevel: 515,
        description: 'Fortress city of Voidspire Arch-Wraiths and fallen spectral lords.',
      },
      {
        id: 'abyss_rift_plains',
        worldId: 'abyss',
        name: 'Rift of Endless Echoes',
        kind: 'hunting_ground',
        tileX: 184,
        tileY: 298,
        recommendedLevel: 522,
        description: 'Broad shadow plains ideal for farming Level 500–545 void elites.',
      },
      {
        id: 'abyss_horizon',
        worldId: 'abyss',
        name: 'Event Horizon Altar',
        kind: 'boss_lair',
        tileX: 296,
        tileY: 292,
        recommendedLevel: 535,
        description: 'Sanctum of Empress Nyx. Defeat her to ascend to the Celestial Aetherium!',
      },
    ],
    tips: [
      'Void enemies deal 7.5x base power — talk to Villagers in Umbravel or stop at Voidlight Lounge & Lobby Bar to rest anytime.',
      'Hunt Nullshadow Stalkers and Voidspire Arch-Wraiths across all 9 Abyssal Places to reach Level 550.',
      'Umbravel Village & Duskwatch Village keep safe monster-free stone plazas with merchants and lorekeepers.',
      'Defeat Empress Nyx at the Event Horizon Altar (SE) to forge Abyssal Eventide weapons and unlock Celestial Aetherium.',
    ],
    description: 'The twilight void domain beyond Inferno where 9 sprawling villages, lobby bars, ruins, and citadels await.',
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
    bossTileX: 296,
    bossTileY: 282,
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
        id: 'celestial_lobby_bar',
        worldId: 'celestial',
        name: 'Starhearth Celestial Bar',
        kind: 'tavern',
        tileX: 196,
        tileY: 174,
        recommendedLevel: 550,
        description: 'Golden-domed sky lounge & tavern bar. Rest here between flights for instant full recovery.',
      },
      {
        id: 'celestial_cloud_village',
        worldId: 'celestial',
        name: 'Skysong Village',
        kind: 'village',
        tileX: 140,
        tileY: 138,
        recommendedLevel: 558,
        description: 'Peaceful alabaster village of Astral Smiths, elders, and starlight weavers.',
      },
      {
        id: 'celestial_garden',
        worldId: 'celestial',
        name: 'Astral Starmeadows',
        kind: 'hunting_ground',
        tileX: 74,
        tileY: 96,
        recommendedLevel: 575,
        description: 'Luminous frost meadows patrolled by Valkyrie Sentinels.',
      },
      {
        id: 'celestial_sun_village',
        worldId: 'celestial',
        name: 'Halcyon Terrace Village',
        kind: 'village',
        tileX: 248,
        tileY: 168,
        recommendedLevel: 588,
        description: 'Eastern cloud village welcoming pilgrims bound for the Observatory.',
      },
      {
        id: 'celestial_observatory',
        worldId: 'celestial',
        name: 'Grand Astral Observatory',
        kind: 'ruin',
        tileX: 282,
        tileY: 78,
        recommendedLevel: 602,
        description: 'Ancient star-mapping citadel channeling lightning and solar magic.',
      },
      {
        id: 'celestial_forge',
        worldId: 'celestial',
        name: 'Solar Crucible Foundry',
        kind: 'fortress',
        tileX: 94,
        tileY: 286,
        recommendedLevel: 620,
        description: 'Radiant forge guarded by Solar Crucible Seraphs.',
      },
      {
        id: 'celestial_nimbus_plains',
        worldId: 'celestial',
        name: 'Radiant Nimbus Plains',
        kind: 'hunting_ground',
        tileX: 192,
        tileY: 304,
        recommendedLevel: 630,
        description: 'Wide high-altitude plateaus prowled by elite Celestial Archons.',
      },
      {
        id: 'celestial_sanctum',
        worldId: 'celestial',
        name: 'Sanctum of Eternal Light',
        kind: 'boss_lair',
        tileX: 296,
        tileY: 282,
        recommendedLevel: 642,
        description: 'Domain of Solarius the Fallen Archon. Conquering him opens Primordial Chaos Omega!',
      },
    ],
    tips: [
      'Astral Valkyrie Sentinels carry radiant shields — use Heavy Attacks [Shift + Attack] or Magic Skills to shatter their guard!',
      'Visit Starhearth Celestial Bar right beside Dawncloud Sanctuary or Skysong Village to rest & talk to Astral Artisans.',
      'Explore all 9 Celestial Places across the realm to reach Rank 650 before challenging Solarius.',
      'Claim the Solar Seraph Longspear here before entering the ultimate Primordial Chaos Omega realm.',
    ],
    description: 'High astral villages, sky-lounge bars, and blinding solar crucibles guarded by fallen seraph legions.',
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
    bossTileX: 292,
    bossTileY: 296,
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
        id: 'chaos_lobby_bar',
        worldId: 'chaos',
        name: 'Eternity Crossroads Tavern',
        kind: 'tavern',
        tileX: 164,
        tileY: 188,
        recommendedLevel: 650,
        description: 'Mythic adventurers lobby bar & resting hearth where champions gather before facing Omega.',
      },
      {
        id: 'chaos_rift_village',
        worldId: 'chaos',
        name: 'Chronos Refuge Village',
        kind: 'village',
        tileX: 142,
        tileY: 142,
        recommendedLevel: 662,
        description: 'Steadfast frontier village of timeless quartermasters, elders, and myth-forgers.',
      },
      {
        id: 'chaos_gorge',
        worldId: 'chaos',
        name: 'Stormheart Gorge',
        kind: 'hunting_ground',
        tileX: 72,
        tileY: 196,
        recommendedLevel: 685,
        description: 'Thunder-riven canyon hunted by Omega Stormheart Drakes.',
      },
      {
        id: 'chaos_edge_village',
        worldId: 'chaos',
        name: 'Aegis Ward Village',
        kind: 'village',
        tileX: 248,
        tileY: 192,
        recommendedLevel: 705,
        description: 'Eastern citadel hamlet offering supplies along the march to Entropy Caldera.',
      },
      {
        id: 'chaos_ruins',
        worldId: 'chaos',
        name: 'Shattered Chronos Ruins',
        kind: 'ruin',
        tileX: 196,
        tileY: 66,
        recommendedLevel: 725,
        description: 'Broken timeless citadel filled with legendary chests and arcane crystals.',
      },
      {
        id: 'chaos_crucible',
        worldId: 'chaos',
        name: 'Entropy Caldera',
        kind: 'fortress',
        tileX: 300,
        tileY: 146,
        recommendedLevel: 760,
        description: 'Roiling stronghold where Entropy Colossal Reavers test immortal warriors.',
      },
      {
        id: 'chaos_ash_frontier',
        worldId: 'chaos',
        name: 'Cataclysm Borderland',
        kind: 'hunting_ground',
        tileX: 102,
        tileY: 294,
        recommendedLevel: 780,
        description: 'Shattered frontier plateau ideal for pushing toward Level 800.',
      },
      {
        id: 'chaos_omega',
        worldId: 'chaos',
        name: 'Throne of Eternity',
        kind: 'boss_lair',
        tileX: 292,
        tileY: 296,
        recommendedLevel: 800,
        description: 'Seat of Chronos-Omega, Sovereign of All Worlds. Final test up to Level 800!',
      },
    ],
    tips: [
      'Primordial Chaos Omega is 26x deadlier than Aetheria — rest at Eternity Crossroads Tavern anytime to top off HP, Mana & Stamina.',
      'Speak with Village Elders and Myth-Forgers at Chronos Refuge Village & Aegis Ward Village for elite supplies.',
      'Each of the 9 Chaos Regions spans wide terrain with massive XP payouts up to Level 800.',
      'Defeat Chronos-Omega on the Throne of Eternity to claim the Chronos-Omega Sovereign Blade and immortal victory!',
    ],
    description: 'The ultimate chaotic frontier where 9 expansive villages, taverns, ruins, and fortresses surround Chronos-Omega.',
  },
  heaven: {
    id: 'heaven',
    order: 5,
    name: 'Void · White-Gold Heaven',
    subtitle: 'Admin & Owner Exclusive Sanctuary · Grand Castle, Protector Guards & PvP Arena',
    unlockLevel: 9999,
    maxLevelCap: 800,
    difficultyMult: 14.0,
    xpMult: 16.0,
    goldMult: 12.0,
    themeColor: '#fde047',
    ambientColor: 'rgba(255, 251, 235, 0.06)',
    groundTile: 'white_marble',
    accentTile: 'heaven_cloud',
    hazardTile: 'water',
    roadTile: 'gold_brick',
    enemyPool: [],
    bossId: 'boss_celestial_archon',
    bossTileX: 180,
    bossTileY: 132,
    places: [
      {
        id: 'heaven_promenade',
        worldId: 'heaven',
        name: 'Aurelian Heaven Promenade',
        kind: 'sanctuary',
        tileX: 180,
        tileY: 182,
        recommendedLevel: 800,
        description: 'Radiant white-marble sanctuary plaza at the south approach to the Grand Owner Castle.',
      },
      {
        id: 'heaven_owner_castle',
        worldId: 'heaven',
        name: 'Grand Owner Castle & Golden Throne',
        kind: 'owner_castle',
        tileX: 180,
        tileY: 162,
        recommendedLevel: 800,
        description: 'Sovereign White-and-Gold Citadel where Royal Guards salute the Owner on entry toward his Golden Throne.',
      },
      {
        id: 'heaven_pvp_arena',
        worldId: 'heaven',
        name: 'Grand White-Gold PvP Arena',
        kind: 'pvp_arena',
        tileX: 224,
        tileY: 178,
        recommendedLevel: 800,
        description: 'Colossal battleground where Champion Bots duel nonstop and Admins can enter PvP combat.',
      },
      {
        id: 'heaven_estate_west',
        worldId: 'heaven',
        name: 'Seraphic White-Gold Estate',
        kind: 'village',
        tileX: 146,
        tileY: 174,
        recommendedLevel: 800,
        description: 'White marble and gilded colonnade villas guarded by loyal Heaven Sentinels.',
      },
      {
        id: 'heaven_royal_bastion',
        worldId: 'heaven',
        name: 'Royal Guard Citadel',
        kind: 'fortress',
        tileX: 152,
        tileY: 148,
        recommendedLevel: 800,
        description: 'Golden-domed garrison housing the sworn protectors of every Admin and Owner.',
      },
      {
        id: 'heaven_golden_pavilion',
        worldId: 'heaven',
        name: 'Ambrosia Golden Pavilion',
        kind: 'tavern',
        tileX: 158,
        tileY: 194,
        recommendedLevel: 800,
        description: 'White-and-gold celestial banquet hall overlooking the cloud sea.',
      },
      {
        id: 'heaven_crown_spire',
        worldId: 'heaven',
        name: 'Crown Spire of Light',
        kind: 'ruin',
        tileX: 180,
        tileY: 132,
        recommendedLevel: 800,
        description: 'Northern gilded obelisk watching over the Void skies for invading Devil legions.',
      },
      {
        id: 'heaven_astral_terrace',
        worldId: 'heaven',
        name: 'Astral Marble Terrace',
        kind: 'village',
        tileX: 214,
        tileY: 148,
        recommendedLevel: 800,
        description: 'Sunlit white-gold colonnade watching over the eastern PvP Coliseum.',
      },
    ],
    tips: [
      'Walk north into the Grand Owner Castle — Royal Guards will salute and welcome you to your Golden Throne [E]!',
      'Every Royal Guard stationed in White-Gold Heaven is sworn to protect Admins & Owners from all threats.',
      'Step east into the Grand White-Gold PvP Arena where Champion Bots fight each other endlessly.',
      'Every 5 minutes Devils assault Heaven! If the Devils win, a one-time [Z] skill unlocks to annihilate them all.',
    ],
    description: 'Exclusive radiant White & Golden Void sanctuary crafted solely for Admins and Owners.',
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
  if (worldId === 'heaven') {
    return permissions.includes('admin_crown');
  }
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

export function isAscendedSafePlaceKind(kind: AscendedPlace['kind']): boolean {
  return kind === 'sanctuary' || kind === 'village' || kind === 'tavern' || kind === 'owner_castle';
}

export function getAscendedTileAt(worldId: Exclude<GameWorldId, 'mortal'>, tx: number, ty: number): TileType {
  if (worldId === 'heaven') {
    if (tx <= 2 || ty <= 2 || tx >= 357 || ty >= 357) return 'wall';

    // Grand Owner Castle Courtyard & Throne Carpet (Center-North: tx 170..190, ty 153..170)
    const inCastleX = Math.abs(tx - HEAVEN_CASTLE_CENTER.tx) <= 10;
    const inCastleY = ty >= 153 && ty <= 170;
    if (inCastleX && inCastleY) {
      const isSouthGate = ty >= 169 && Math.abs(tx - HEAVEN_CASTLE_CENTER.tx) <= 2;
      const isNorthArch = ty <= 154 && Math.abs(tx - HEAVEN_CASTLE_CENTER.tx) <= 1;
      const onOuterBorder =
        Math.abs(tx - HEAVEN_CASTLE_CENTER.tx) === 10 || ty === 153 || ty === 170;
      if (onOuterBorder && !isSouthGate && !isNorthArch) {
        return 'wall';
      }
      // Golden royal runner leading straight up to the Golden Throne!
      if (Math.abs(tx - HEAVEN_CASTLE_CENTER.tx) <= 1 && ty >= HEAVEN_THRONE_TILE.ty && ty <= 170) {
        return 'gold_brick';
      }
      if (Math.hypot(tx - HEAVEN_THRONE_TILE.tx, ty - HEAVEN_THRONE_TILE.ty) <= 2.3) {
        return 'gold_brick';
      }
      return 'white_marble';
    }

    // Grand White-Gold PvP Coliseum Arena (East: cx 224, cy 178, halfW 15, halfH 12)
    const adx = Math.abs(tx - HEAVEN_PVP_ARENA.cx);
    const ady = Math.abs(ty - HEAVEN_PVP_ARENA.cy);
    if (adx <= HEAVEN_PVP_ARENA.halfW && ady <= HEAVEN_PVP_ARENA.halfH) {
      const isArenaGate =
        (adx === HEAVEN_PVP_ARENA.halfW && ady <= 2) ||
        (ady === HEAVEN_PVP_ARENA.halfH && adx <= 2);
      if ((adx === HEAVEN_PVP_ARENA.halfW || ady === HEAVEN_PVP_ARENA.halfH) && !isArenaGate) {
        return 'wall';
      }
      if (Math.hypot(adx, ady) <= 3.6 || adx === 0 || ady === 0) {
        return 'gold_brick';
      }
      if (adx >= HEAVEN_PVP_ARENA.halfW - 2 || ady >= HEAVEN_PVP_ARENA.halfH - 2) {
        return 'gold_brick';
      }
      return 'arena_gold';
    }

    // Golden Promenade & Boulevards connecting Castle, Plaza, PvP Arena, and Estates
    const places = ASCENDED_WORLDS.heaven.places;
    let onRoad =
      distSegment(tx, ty, 180, 184, 180, 169) <= 2.3 ||
      distSegment(tx, ty, 180, 178, 209, 178) <= 2.1;
    if (!onRoad) {
      for (const p of places) {
        if (distSegment(tx, ty, 180, 182, p.tileX, p.tileY) <= 1.8) {
          onRoad = true;
          break;
        }
      }
    }
    for (const p of places) {
      if (p.kind === 'owner_castle' || p.kind === 'pvp_arena') continue;
      if (Math.hypot(tx - p.tileX, ty - p.tileY) <= 7.5) {
        return 'white_marble';
      }
    }
    if (onRoad) return 'gold_brick';

    const n = smoothWorldNoise(tx * 0.09, ty * 0.09, 77);
    if (n < 0.36) return 'heaven_cloud';
    return 'white_marble';
  }

  if (tx <= 2 || ty <= 2 || tx >= 357 || ty >= 357) return 'mountain';
  const def = ASCENDED_WORLDS[worldId];
  const seed = def.order * 17;

  // Connecting roads from central hub (180,180) to all outer places, plus ring links between villages & taverns
  const places = def.places;
  let onRoad = false;
  for (let i = 1; i < places.length; i++) {
    if (distSegment(tx, ty, 180, 180, places[i].tileX, places[i].tileY) <= 2.1) {
      onRoad = true;
      break;
    }
  }
  if (!onRoad && places.length >= 4) {
    // Link Lobby Bar -> Village 1 -> Hunting Ground / Village 2 -> Boss for natural exploration routes
    const pairs: [number, number][] = [
      [1, 2],
      [2, 3],
      [4, 5],
      [4, 8],
    ];
    for (const [a, b] of pairs) {
      if (places[a] && places[b] && distSegment(tx, ty, places[a].tileX, places[a].tileY, places[b].tileX, places[b].tileY) <= 1.9) {
        onRoad = true;
        break;
      }
    }
  }

  // Diagonal river/chasm cutting north-to-south at x ~ 232 + wave
  const riverX = 232 + Math.sin(ty * 0.05 + seed) * 14;
  if (Math.abs(tx - riverX) < 2.2) {
    return onRoad ? 'bridge' : def.hazardTile;
  }

  // Clear stone sanctuary plaza around each of the 9 places
  for (const p of places) {
    const rad = isAscendedSafePlaceKind(p.kind) ? 8.2 : 7.2;
    if (Math.hypot(tx - p.tileX, ty - p.tileY) <= rad) {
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
  if (worldId === 'heaven') return null;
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
