import {
  ARMY_UNITS,
  BUILDINGS,
  ITEMS,
  LANDMARKS,
  TILE_SIZE,
  WORLD_CENTER,
  WORLD_TILES,
} from './data';
import {
  AccountVaultData,
  BiomeId,
  CharacterCustomization,
  EquipSlot,
  GameWorldId,
  InventoryEntry,
  KingdomState,
  MountDef,
  PlayerAttributes,
  PlayerRace,
  Rarity,
  SaveSlotData,
  TargetFps,
  TileType,
} from './types';

export const DEFAULT_TARGET_FPS: TargetFps = 60;
const FPS_STORAGE_KEY = 'aetheria_target_fps_v1';

export interface FpsProfileMeta {
  fps: TargetFps;
  label: string;
  tierName: string;
  frameTimeMs: string;
  description: string;
  accentHex: string;
}

export const FPS_PROFILES: FpsProfileMeta[] = [
  {
    fps: 30,
    label: '30 FPS',
    tierName: 'Cinematic Saver',
    frameTimeMs: '33.3 ms',
    description: 'Smooth capped cinema pacing with minimal battery and GPU load.',
    accentHex: '#34d399',
  },
  {
    fps: 60,
    label: '60 FPS',
    tierName: 'Realm Standard',
    frameTimeMs: '16.7 ms',
    description: 'Crisp balanced combat responsiveness tuned for 60Hz monitors.',
    accentHex: '#38bdf8',
  },
  {
    fps: 120,
    label: '120 FPS',
    tierName: 'Ascended Ultra',
    frameTimeMs: '8.3 ms',
    description: 'Uncapped high-refresh precision for ultra-fluid dashes, parries, and skill VFX.',
    accentHex: '#fbbf24',
  },
];

export function sanitizeTargetFps(value: unknown): TargetFps {
  const n = Number(value);
  if (n === 30 || n === 60 || n === 120) return n;
  return DEFAULT_TARGET_FPS;
}

export function getFrameIntervalMs(fps: TargetFps): number {
  const clean = sanitizeTargetFps(fps);
  return 1000 / clean;
}

export function loadTargetFps(): TargetFps {
  if (typeof localStorage === 'undefined') return DEFAULT_TARGET_FPS;
  try {
    const raw = localStorage.getItem(FPS_STORAGE_KEY);
    return raw ? sanitizeTargetFps(raw) : DEFAULT_TARGET_FPS;
  } catch {
    return DEFAULT_TARGET_FPS;
  }
}

export function saveTargetFps(fps: TargetFps): TargetFps {
  const clean = sanitizeTargetFps(fps);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(FPS_STORAGE_KEY, String(clean));
    } catch {
      // Ignore storage quota errors
    }
  }
  return clean;
}

export function hash2D(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function smoothNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2D(xi, yi);
  const b = hash2D(xi + 1, yi);
  const c = hash2D(xi, yi + 1);
  const d = hash2D(xi + 1, yi + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

export function getBiomeAt(tileX: number, tileY: number): BiomeId {
  // Normalized map coords [-1, 1] around center (WORLD_CENTER, WORLD_CENTER)
  const dx = (tileX - WORLD_CENTER) / WORLD_CENTER;
  const dy = (tileY - WORLD_CENTER) / WORLD_CENTER;
  const dist = Math.hypot(dx, dy);
  const wobble = (smoothNoise(tileX * 0.03, tileY * 0.03) - 0.5) * 0.16;

  // Central heartlands: Green Kingdom
  if (dist + wobble < 0.34) return 'green_kingdom';

  // Northern hemisphere
  if (dy + wobble * 0.5 < -0.35) {
    if (dx > 0.36) return 'volcanic_lands';
    return 'frozen_north';
  }

  // Southern belt
  if (dy + wobble * 0.5 > 0.36) {
    if (dx < -0.1) return 'coastal_kingdom';
    return 'desert_empire';
  }

  // East vs West mid-belt
  if (dx + wobble * 0.5 > 0.25) {
    if (dy < -0.15) return 'volcanic_lands';
    return 'darklands';
  }
  if (dx + wobble * 0.5 < -0.25) {
    if (dy > 0.28) return 'coastal_kingdom';
    return 'wild_forests';
  }

  return 'green_kingdom';
}

// Road segments connecting the world's major regions cleanly across 360x360 map
const ROAD_SEGMENTS: [number, number, number, number][] = [
  [180, 180, 150, 198], // Dawnkeep -> Oakhaven
  [180, 180, 208, 162], // Dawnkeep -> Sunspire Outpost
  [150, 198, 108, 176], // Oakhaven -> Elderwood
  [108, 176, 84, 144],  // Elderwood -> Moonwell Shrine
  [108, 176, 86, 212],  // Elderwood -> Goblin Mine
  [180, 180, 180, 68],  // Dawnkeep -> Frosthold
  [180, 68, 138, 48],   // Frosthold -> Frozen Vault
  [180, 68, 214, 46],   // Frosthold -> Frostpeak Shrine
  [180, 180, 268, 222], // Dawnkeep -> Shadow Barrow
  [268, 222, 294, 188], // Barrow -> Dreadspire
  [294, 188, 318, 244], // Dreadspire -> Nightfall Shrine
  [180, 180, 276, 288], // Dawnkeep -> Qadira Oasis
  [276, 288, 308, 310], // Oasis -> Forgotten Tomb
  [276, 288, 238, 314], // Oasis -> Sunken Pyramid
  [150, 198, 78, 292],  // Oakhaven -> Saltwind Harbor
  [78, 292, 126, 318],  // Saltwind -> Kraken Cove
  [208, 162, 266, 96],  // Sunspire -> Cinderpeak Ruins
  [266, 96, 294, 78],   // Cinderpeak -> Dragon Caldera
  [294, 78, 326, 54],   // Dragon Caldera -> Aether Nexus
];

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const wx = px - x1;
  const wy = py - y1;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq)) : 0;
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

export function isOnRoad(tileX: number, tileY: number): boolean {
  for (const [x1, y1, x2, y2] of ROAD_SEGMENTS) {
    if (distToSegment(tileX, tileY, x1, y1, x2, y2) <= 1.8) return true;
  }
  return false;
}

export function getTileAt(tileX: number, tileY: number): TileType {
  if (tileX <= 1 || tileY <= 1 || tileX >= WORLD_TILES - 2 || tileY >= WORLD_TILES - 2) {
    return 'mountain';
  }

  // River curving through Green Kingdom & Wild Forests
  const riverY = 222 + Math.sin(tileX * 0.055) * 11;
  const isRiver =
    tileX > 36 &&
    tileX < 252 &&
    Math.abs(tileY - riverY) < 2.2;

  // Check roads first so bridges span rivers seamlessly
  const road = isOnRoad(tileX, tileY);
  if (isRiver) {
    return road ? 'bridge' : 'water';
  }

  // Clear plazas around landmarks
  for (const lm of LANDMARKS) {
    const d = Math.hypot(tileX - lm.tileX, tileY - lm.tileY);
    if (d <= 6.5) {
      if (lm.biome === 'desert_empire') return 'desert_stone';
      if (lm.biome === 'darklands') return 'cursed_stone';
      if (lm.biome === 'coastal_kingdom') return d < 3.5 ? 'wood_dock' : 'cobble';
      return 'cobble';
    }
  }

  if (road) {
    const b = getBiomeAt(tileX, tileY);
    if (b === 'green_kingdom') return 'cobble';
    return 'dirt_road';
  }

  const biome = getBiomeAt(tileX, tileY);
  const n = smoothNoise(tileX * 0.12, tileY * 0.12);
  const detail = hash2D(tileX, tileY);

  // Wheat fields near Oakhaven & Dawnkeep
  if (
    biome === 'green_kingdom' &&
    ((tileX >= 156 && tileX <= 171 && tileY >= 189 && tileY <= 203) ||
      (tileX >= 132 && tileX <= 145 && tileY >= 188 && tileY <= 200))
  ) {
    return 'wheat';
  }

  switch (biome) {
    case 'green_kingdom':
      if (n > 0.87) return 'mountain';
      if (detail > 0.85) return 'grass_flower';
      return 'grass';
    case 'wild_forests':
      if (n > 0.85) return 'mountain';
      if (detail > 0.82) return 'grass_flower';
      return 'grass';
    case 'darklands':
      if (n > 0.83) return 'mountain';
      if (n < 0.24) return 'cursed_stone';
      return 'dark_soil';
    case 'frozen_north':
      if (n > 0.81) return 'mountain';
      if (n < 0.25) return 'ice';
      return 'snow';
    case 'desert_empire':
      if (n > 0.85) return 'mountain';
      if (n < 0.2) return 'desert_stone';
      return 'sand';
    case 'volcanic_lands':
      if (n > 0.83) return 'mountain';
      if (n < 0.22) return 'lava';
      return 'ash';
    case 'coastal_kingdom':
      if (tileY > 328 || tileX < 32) return 'water';
      if (tileY > 318 || tileX < 40) return 'shallow_water';
      if (n > 0.72) return 'sand';
      return 'grass';
  }
}

export function isTileWalkable(tile: TileType, isMountedDragon = false): boolean {
  if (tile === 'mountain' || tile === 'wall' || tile === 'dungeon_wall') return false;
  if (tile === 'water' || tile === 'lava') return isMountedDragon;
  return true;
}

export function getTreeOrPropAt(tileX: number, tileY: number): 'tree' | 'pine' | 'palm' | 'dead_tree' | 'rock' | 'herb' | 'ore' | null {
  if (isOnRoad(tileX, tileY)) return null;
  for (const lm of LANDMARKS) {
    if (Math.hypot(tileX - lm.tileX, tileY - lm.tileY) <= 8.5) return null;
  }
  const tile = getTileAt(tileX, tileY);
  if (!isTileWalkable(tile) || tile === 'bridge' || tile === 'wheat' || tile === 'cobble' || tile === 'shallow_water' || tile === 'wood_dock') {
    return null;
  }
  const h = hash2D(tileX * 7 + 13, tileY * 11 + 29);
  const biome = getBiomeAt(tileX, tileY);

  if (biome === 'wild_forests') {
    if (h < 0.16) return 'pine';
    if (h < 0.24) return 'tree';
    if (h > 0.985) return 'herb';
    if (h > 0.97 && h <= 0.985) return 'ore';
    return null;
  }
  if (biome === 'green_kingdom') {
    if (h < 0.065) return 'tree';
    if (h > 0.985) return 'herb';
    if (h > 0.975 && h <= 0.985) return 'ore';
    return null;
  }
  if (biome === 'darklands') {
    if (h < 0.08) return 'dead_tree';
    if (h > 0.975) return 'rock';
    if (h > 0.965 && h <= 0.975) return 'ore';
    return null;
  }
  if (biome === 'frozen_north') {
    if (h < 0.07) return 'pine';
    if (h > 0.97) return 'ore';
    return null;
  }
  if (biome === 'desert_empire') {
    if (h < 0.025) return 'palm';
    if (h > 0.98) return 'rock';
    return null;
  }
  if (biome === 'volcanic_lands') {
    if (h > 0.965) return 'ore';
    if (h < 0.03) return 'rock';
    return null;
  }
  if (biome === 'coastal_kingdom') {
    if (h < 0.05) return 'palm';
    if (h > 0.985) return 'herb';
    return null;
  }
  return null;
}

export function getWorldFeatureAt(tileX: number, tileY: number): 'chest' | 'shrine' | 'crystal' | null {
  // Deterministic sparse placement on a 12x12 grid so shrines/chests never clump
  if (tileX % 12 !== 5 || tileY % 12 !== 7) return null;
  if (tileX <= 5 || tileY <= 5 || tileX >= WORLD_TILES - 6 || tileY >= WORLD_TILES - 6) return null;
  if (isOnRoad(tileX, tileY)) return null;
  for (const lm of LANDMARKS) {
    if (Math.hypot(tileX - lm.tileX, tileY - lm.tileY) <= 9.5) return null;
  }
  const tile = getTileAt(tileX, tileY);
  if (!isTileWalkable(tile) || tile === 'bridge' || tile === 'wheat' || tile === 'shallow_water' || tile === 'wood_dock') {
    return null;
  }
  if (getTreeOrPropAt(tileX, tileY) !== null) return null;

  const roll = hash2D(tileX * 19 + 3, tileY * 23 + 11);
  if (roll > 0.84) return 'chest';
  if (roll > 0.74 && roll <= 0.84) return 'shrine';
  if (roll > 0.64 && roll <= 0.74) return 'crystal';
  return null;
}

export function resolveCircleTileCollision(
  x: number,
  y: number,
  radius: number,
  tileCheck: (tx: number, ty: number) => boolean
): { x: number; y: number } {
  let nx = x;
  let ny = y;
  const minTx = Math.floor((nx - radius) / TILE_SIZE);
  const maxTx = Math.floor((nx + radius) / TILE_SIZE);
  const minTy = Math.floor((ny - radius) / TILE_SIZE);
  const maxTy = Math.floor((ny + radius) / TILE_SIZE);

  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (!tileCheck(tx, ty)) {
        const rx = tx * TILE_SIZE;
        const ry = ty * TILE_SIZE;
        const closestX = Math.max(rx, Math.min(nx, rx + TILE_SIZE));
        const closestY = Math.max(ry, Math.min(ny, ry + TILE_SIZE));
        const dx = nx - closestX;
        const dy = ny - closestY;
        const distSq = dx * dx + dy * dy;
        if (distSq < radius * radius) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const overlap = radius - dist;
            nx += (dx / dist) * overlap;
            ny += (dy / dist) * overlap;
          } else {
            nx += radius;
          }
        }
      }
    }
  }
  return { x: nx, y: ny };
}

export const MAX_LEVEL = 350;
export const ASCENDED_MAX_LEVEL = 800;

export function getXpToNext(level: number, cap = MAX_LEVEL): number {
  if (level >= cap) return 0;
  const l = Math.max(1, level);
  // Steeply escalating curve up to Level 350 and beyond across Inferno/Abyss/Celestial/Chaos (up to Lv 800)
  return Math.round(100 + 65 * Math.pow(l - 1, 1.85) + 0.14 * Math.pow(l - 1, 3.05));
}

export interface DerivedStats {
  maxHp: number;
  maxStamina: number;
  maxMana: number;
  attackDamage: number;
  defense: number;
  critChance: number;
  critMultiplier: number;
  moveSpeed: number;
  attackSpeed: number;
  weaponRange: number;
}

export function computeDerivedStats(
  level: number,
  attrs: PlayerAttributes,
  equipment: Partial<Record<EquipSlot, InventoryEntry>>
): DerivedStats {
  let str = attrs.strength;
  let agi = attrs.agility;
  let int = attrs.intelligence;
  let hpBonus = 0;
  let stamBonus = 0;
  let manaBonus = 0;
  let weaponDmg = 12;
  let defense = 4 + Math.floor(attrs.vitality * 0.6);
  let critChance = 0.08;
  let attackSpeed = 1.0;
  let weaponRange = 46;

  for (const slot of Object.keys(equipment) as EquipSlot[]) {
    const entry = equipment[slot];
    if (!entry) continue;
    const item = ITEMS[entry.itemId];
    if (!item || !item.stats) continue;
    const upgMult = 1 + entry.upgradeLevel * 0.14;
    if (item.stats.strBonus) str += item.stats.strBonus;
    if (item.stats.agiBonus) agi += item.stats.agiBonus;
    if (item.stats.intBonus) int += item.stats.intBonus;
    if (item.stats.hpBonus) hpBonus += Math.round(item.stats.hpBonus * upgMult);
    if (item.stats.staminaBonus) stamBonus += item.stats.staminaBonus;
    if (item.stats.manaBonus) manaBonus += item.stats.manaBonus;
    if (item.stats.defense) defense += Math.round(item.stats.defense * upgMult);
    if (item.stats.critChance) critChance += item.stats.critChance;
    if (slot === 'mainWeapon' && item.stats.damage) {
      weaponDmg = Math.round(item.stats.damage * upgMult);
      if (item.stats.attackSpeed) attackSpeed = item.stats.attackSpeed;
      if (item.stats.range) weaponRange = item.stats.range;
    }
  }

  const maxHp = 110 + (level - 1) * 18 + attrs.vitality * 10 + hpBonus;
  const maxStamina = 100 + agi * 4 + stamBonus;
  const maxMana = 60 + int * 8 + manaBonus;

  const mainWep = equipment.mainWeapon ? ITEMS[equipment.mainWeapon.itemId] : null;
  const isStaff = mainWep?.weaponCategory?.includes('staff');
  const isBow = mainWep?.weaponCategory === 'shortbow' || mainWep?.weaponCategory === 'longbow' || mainWep?.weaponCategory === 'crossbow';
  const statScale = isStaff ? int * 2.1 : isBow ? agi * 1.9 : str * 1.85;

  return {
    maxHp,
    maxStamina,
    maxMana,
    attackDamage: Math.round(weaponDmg + statScale + (level - 1) * 2),
    defense,
    critChance: Math.min(0.65, critChance + agi * 0.006),
    critMultiplier: 1.65 + agi * 0.012,
    moveSpeed: 155 + agi * 2.2,
    attackSpeed,
    weaponRange,
  };
}

export function calculateCombatDamage(params: {
  baseDamage: number;
  critChance: number;
  critMultiplier: number;
  targetDefense: number;
  isHeavy: boolean;
  isParryCounter: boolean;
  isBlocked: boolean;
  rng?: number;
}): { damage: number; isCrit: boolean } {
  const roll = params.rng ?? Math.random();
  const isCrit = params.isParryCounter || roll < params.critChance;
  let dmg = params.baseDamage;
  if (params.isHeavy) dmg *= 1.55;
  if (params.isParryCounter) dmg *= 1.85;
  if (isCrit) dmg *= params.critMultiplier;
  if (params.isBlocked) dmg *= 0.25;
  const mitigation = 100 / (100 + Math.max(0, params.targetDefense) * 2.5);
  return {
    damage: Math.max(1, Math.round(dmg * mitigation)),
    isCrit,
  };
}

export function computeKingdomTotals(kingdom: KingdomState): {
  population: number;
  foodRate: number;
  goldRate: number;
  security: number;
  happiness: number;
  rank: KingdomState['rank'];
} {
  let pop = 20;
  let foodRate = 4;
  let goldRate = 6;
  let security = 10;
  let happiness = 55;
  let keepLevel = 1;

  for (const b of kingdom.buildings) {
    const def = BUILDINGS.find((d) => d.id === b.buildingId);
    if (!def || b.level <= 0) continue;
    pop += def.popBonus * b.level;
    foodRate += def.foodRate * b.level;
    goldRate += def.goldRate * b.level;
    security += def.defenseBonus * b.level;
    happiness += def.happinessBonus * b.level;
    if (b.buildingId === 'main_castle') keepLevel = b.level;
  }

  let rank: KingdomState['rank'] = 'Hamlet';
  if (keepLevel >= 3 && pop >= 120) rank = 'Sovereign Kingdom';
  else if (keepLevel >= 2 || pop >= 85) rank = 'Dukedom';
  else if (pop >= 45) rank = 'Barony';

  return {
    population: pop,
    foodRate,
    goldRate,
    security: Math.min(100, security),
    happiness: Math.min(100, happiness),
    rank,
  };
}

export function computeArmyPower(army: { unitId: string; count: number; level: number }[]): number {
  let power = 0;
  for (const sq of army) {
    const def = ARMY_UNITS[sq.unitId];
    if (!def) continue;
    power += sq.count * (def.attack * 2 + def.defense + def.hp * 0.2) * (1 + (sq.level - 1) * 0.2);
  }
  return Math.round(power);
}

export function computeMountAutoRarity(def: {
  kind: MountDef['kind'];
  speedBonus: number;
  armorBonus: number;
  maxStamina: number;
  maxHp: number;
  hasWings?: boolean;
  hasHorn?: boolean;
}): { rarity: Rarity; score: number } {
  const speedPart = Math.max(0, (def.speedBonus - 1.4) * 145);
  const armorPart = Math.max(0, def.armorBonus * 1.9);
  const hpPart = Math.max(0, def.maxHp * 0.14);
  const stamPart = Math.max(0, def.maxStamina * 0.15);
  const traitPart = (def.hasWings ? 36 : 0) + (def.hasHorn ? 26 : 0) + (def.kind === 'dragon' ? 38 : 0);
  const score = Math.round(speedPart + armorPart + hpPart + stamPart + traitPart);

  let rarity: Rarity = 'common';
  if (score >= 210) rarity = 'mythical';
  else if (score >= 160) rarity = 'legendary';
  else if (score >= 122) rarity = 'epic';
  else if (score >= 90) rarity = 'rare';
  else if (score >= 62) rarity = 'uncommon';

  return { rarity, score };
}

export function allocateAttributePoints(
  attributes: PlayerAttributes,
  availableSkillPoints: number,
  attr: keyof PlayerAttributes,
  requestedAmount: number
): { allocated: number; nextAttributes: PlayerAttributes; remainingSkillPoints: number } {
  const safeAvail = Math.max(0, Math.floor(availableSkillPoints || 0));
  const want = Math.max(0, Math.floor(requestedAmount || 0));
  const allocated = Math.min(safeAvail, want);
  if (allocated <= 0) {
    return {
      allocated: 0,
      nextAttributes: { ...attributes },
      remainingSkillPoints: safeAvail,
    };
  }
  return {
    allocated,
    nextAttributes: {
      ...attributes,
      [attr]: Math.min(9999, Math.max(1, (attributes[attr] || 1) + allocated)),
    },
    remainingSkillPoints: safeAvail - allocated,
  };
}

export function createInitialSave(
  customization: CharacterCustomization,
  vault?: AccountVaultData | null
): SaveSlotData {
  const originGear: Record<
    CharacterCustomization['originClass'],
    { weapon: string; chest: string; ability: string; str: number; agi: number; int: number; vit: number }
  > = {
    knight: { weapon: 'iron_shortsword', chest: 'dawn_knight_plate', ability: 'whirlwind_cleave', str: 8, agi: 5, int: 4, vit: 8 },
    ranger: { weapon: 'hunters_shortbow', chest: 'leather_jerkin', ability: 'frost_nova', str: 5, agi: 9, int: 5, vit: 6 },
    arcanist: { weapon: 'ember_staff', chest: 'arcane_vestments', ability: 'firestorm', str: 4, agi: 5, int: 10, vit: 6 },
    reaver: { weapon: 'nordic_battleaxe', chest: 'leather_jerkin', ability: 'shadow_blink', str: 9, agi: 7, int: 4, vit: 6 },
  };
  const cfg = originGear[customization.originClass];
  const attrs: PlayerAttributes = {
    strength: cfg.str,
    agility: cfg.agi,
    intelligence: cfg.int,
    vitality: cfg.vit,
  };
  const equipment: Partial<Record<EquipSlot, InventoryEntry>> = {
    mainWeapon: { instanceId: 'init_wep', itemId: cfg.weapon, quantity: 1, upgradeLevel: 0 },
    chest: { instanceId: 'init_chest', itemId: cfg.chest, quantity: 1, upgradeLevel: 0 },
    shield: { instanceId: 'init_shield', itemId: 'oak_kite_shield', quantity: 1, upgradeLevel: 0 },
  };
  const derived = computeDerivedStats(1, attrs, equipment);

  const resolvedRace = sanitizePlayerRace(customization.race || vault?.activeRace);
  const mergedCustom: CharacterCustomization = vault
    ? {
        ...customization,
        race: resolvedRace,
        unlockedRaces: Array.from(
          new Set<PlayerRace>([
            ...(customization.unlockedRaces || []),
            ...(vault.unlockedRaces || []),
            ...(resolvedRace !== 'human' ? [resolvedRace] : []),
          ])
        ).slice(0, 4),
        raceSpinsUsed: Math.max(customization.raceSpinsUsed || 0, vault.raceSpinsUsed || 0),
      }
    : customization;

  const baseInventory: InventoryEntry[] = [
    { instanceId: 'init_wep_axe', itemId: 'nordic_battleaxe', quantity: 1, upgradeLevel: 0 },
    { instanceId: 'init_wep_bow', itemId: 'hunters_shortbow', quantity: 1, upgradeLevel: 0 },
    { instanceId: 'init_wep_staff', itemId: 'ember_staff', quantity: 1, upgradeLevel: 0 },
    { instanceId: 'init_pot1', itemId: 'crimson_potion', quantity: 4, upgradeLevel: 0 },
    { instanceId: 'init_mana1', itemId: 'mana_draught', quantity: 2, upgradeLevel: 0 },
    { instanceId: 'init_food1', itemId: 'roasted_venison', quantity: 3, upgradeLevel: 0 },
    { instanceId: 'init_wood', itemId: 'timber_log', quantity: 12, upgradeLevel: 0 },
    { instanceId: 'init_iron', itemId: 'iron_ore', quantity: 8, upgradeLevel: 0 },
  ];

  const equippedIds = new Set(
    Object.values(equipment)
      .filter(Boolean)
      .map((e) => e!.itemId)
  );
  const invIds = new Set(baseInventory.map((i) => i.itemId));
  if (vault?.ownedItemIds) {
    vault.ownedItemIds.forEach((itemId, idx) => {
      if (ITEMS[itemId] && !equippedIds.has(itemId) && !invIds.has(itemId)) {
        baseInventory.push({
          instanceId: `vault_item_${idx}_${itemId}`,
          itemId,
          quantity: 1,
          upgradeLevel: 0,
        });
        invIds.add(itemId);
      }
    });
  }

  const finalAttrs: PlayerAttributes = vault
    ? {
        strength: Math.max(attrs.strength, vault.attributes?.strength || attrs.strength),
        agility: Math.max(attrs.agility, vault.attributes?.agility || attrs.agility),
        intelligence: Math.max(attrs.intelligence, vault.attributes?.intelligence || attrs.intelligence),
        vitality: Math.max(attrs.vitality, vault.attributes?.vitality || attrs.vitality),
      }
    : attrs;
  const startLevel = vault ? Math.max(1, vault.highestLevel || 1) : 1;
  const finalDerived = computeDerivedStats(startLevel, finalAttrs, equipment);
  const baseAbilities = ['firestorm', 'frost_nova', 'chain_lightning', 'whirlwind_cleave', 'shadow_blink', 'sacred_aegis'];
  const mergedAbilities = vault
    ? Array.from(new Set([...baseAbilities, ...(vault.unlockedAbilities || [])]))
    : baseAbilities;
  const mergedMounts = vault
    ? Array.from(new Set(['brown_courser', ...(vault.ownedMounts || [])]))
    : ['brown_courser'];
  const mergedCompanions = vault
    ? Array.from(new Set(['flame_sprite', ...(vault.ownedCompanions || [])]))
    : ['flame_sprite'];
  const mergedWorlds: GameWorldId[] = vault
    ? Array.from(new Set<GameWorldId>(['mortal', ...(vault.unlockedWorlds || [])]))
    : ['mortal'];

  return {
    slotId: 'autosave',
    savedAt: new Date().toISOString(),
    label: `${mergedCustom.name} — Dawnkeep`,
    playTimeSec: 0,
    customization: mergedCustom,
    level: startLevel,
    xp: 0,
    skillPoints: vault ? Math.max(1, vault.skillPoints || 1) : 1,
    attributes: finalAttrs,
    hp: finalDerived.maxHp,
    stamina: finalDerived.maxStamina,
    mana: finalDerived.maxMana,
    gold: vault ? Math.max(160, vault.gold || 160) : 160,
    // Spawn on wide open cobble road just south of Dawnkeep Citadel gate!
    x: WORLD_CENTER * TILE_SIZE + TILE_SIZE / 2,
    y: (WORLD_CENTER + 3) * TILE_SIZE + TILE_SIZE / 2,
    currentDungeonId: null,
    currentWorldId: 'mortal',
    unlockedWorlds: mergedWorlds,
    appliedGrantSeq: 0,
    inventory: baseInventory,
    equipment,
    unlockedAbilities: mergedAbilities,
    equippedAbilities: [cfg.ability, 'firestorm', 'frost_nova', 'chain_lightning'],
    ownedMounts: mergedMounts,
    activeMountId: vault?.activeMountId || 'brown_courser',
    isMounted: false,
    ownedCompanions: mergedCompanions,
    activeCompanionId: vault?.activeCompanionId || 'flame_sprite',
    quests: [
      {
        questId: 'quest_dawn_patrol',
        status: 'active',
        objectives: [
          {
            id: 'kill_raiders',
            description: 'Defeat Highwaymen or Goblins',
            type: 'kill',
            targetId: 'goblin|bandit_archer',
            required: 4,
            current: 0,
          },
        ],
      },
    ],
    discoveredLandmarks: ['dawnkeep_castle'],
    defeatedBosses: vault ? [...(vault.defeatedBosses || [])] : [],
    exploredChunks: [],
    openedFeatures: [],
    factionRep: {
      kingdom_dawn: 35,
      northern_iron: 10,
      forest_alliance: 15,
      golden_desert: 5,
      shadow_dominion: -60,
      mercenary_guild: 10,
    },
    kingdom: {
      name: 'New Dawnkeep',
      rank: 'Hamlet',
      gold: 250,
      wood: 60,
      stone: 50,
      iron: 30,
      food: 80,
      population: 32,
      happiness: 65,
      security: 25,
      buildings: [
        { buildingId: 'main_castle', level: 1, workers: 4 },
        { buildingId: 'farmstead', level: 1, workers: 3 },
      ],
    },
    army: [
      { unitId: 'militia', count: 4, level: 1 },
      { unitId: 'archer', count: 2, level: 1 },
    ],
    armyFormation: 'infantry_line',
    timeOfDay: 10.5,
    killsTotal: 0,
    lastLoginDate: undefined,
    loginStreak: 1,
    unlockedSkills: vault ? [...(vault.unlockedSkills || [])] : [],
    skillProgress: vault ? { ...(vault.skillProgress || {}) } : {},
  };
}

export interface DailyRewardDefinition {
  day: number;
  gold: number;
  itemId?: string;
  itemQty?: number;
  title: string;
}

export const DAILY_LOGIN_REWARDS: DailyRewardDefinition[] = [
  { day: 1, gold: 1500, itemId: 'crimson_potion', itemQty: 5, title: 'Day 1: Adventurer Kit' },
  { day: 2, gold: 3000, itemId: 'timber_log', itemQty: 10, title: 'Day 2: Timber Reserves' },
  { day: 3, gold: 6000, itemId: 'iron_ore', itemQty: 8, title: 'Day 3: Ironstone Vein' },
  { day: 4, gold: 12000, itemId: 'sunherb', itemQty: 5, title: 'Day 4: Alchemist Sunherbs' },
  { day: 5, gold: 18000, itemId: 'shadow_shard', itemQty: 3, title: 'Day 5: Abyssal Soul Shards' },
  { day: 6, gold: 25000, itemId: 'greater_elixir', itemQty: 2, title: 'Day 6: Sovereign Elixirs' },
  { day: 7, gold: 50000, itemId: 'dragon_scale', itemQty: 1, title: 'Day 7: Ancient Wyrm Hoard' },
];

export function getTodayDateString(): string {
  const d = new Date();
  return d.toISOString().split('T')[0];
}

export function checkDailyLoginAvailable(lastLoginDate?: string): boolean {
  if (!lastLoginDate) return true;
  const today = getTodayDateString();
  return lastLoginDate !== today;
}

export function computeNextLoginStreak(lastLoginDate?: string, currentStreak = 0): { streak: number; isConsecutive: boolean } {
  if (!lastLoginDate) return { streak: 1, isConsecutive: true };
  const today = getTodayDateString();
  if (lastLoginDate === today) return { streak: Math.max(1, currentStreak), isConsecutive: true };

  const lastDate = new Date(lastLoginDate);
  const nowDate = new Date(today);
  const diffTime = nowDate.getTime() - lastDate.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays === 1) {
    const nextStreak = (currentStreak % 7) + 1;
    return { streak: nextStreak, isConsecutive: true };
  } else if (diffDays > 1) {
    return { streak: 1, isConsecutive: false };
  }
  return { streak: Math.max(1, currentStreak), isConsecutive: true };
}

// === RACE SELECTION, SPIN-TO-UNLOCK & ADVANTAGES ===
export const PLAYER_RACES: readonly PlayerRace[] = ['human', 'rabbit', 'devil', 'shark'] as const;
export const RACE_SPIN_COST_GOLD = 150_000_000; // 150M Gold for 2nd+ spin (1st spin is free)

export interface RaceAdvantageInfo {
  id: PlayerRace;
  name: string;
  tagline: string;
  accentColor: string;
  badgeBg: string;
  passiveLabel: string;
  skills: {
    id: string;
    name: string;
    keyHint: string;
    cooldown: number;
    description: string;
  }[];
}

export const RACE_ADVANTAGES: Record<PlayerRace, RaceAdvantageInfo> = {
  human: {
    id: 'human',
    name: 'Human',
    tagline: 'Celestial Chosen',
    accentColor: '#fde047',
    badgeBg: '#422006',
    passiveLabel: 'Balanced Sovereign Hero',
    skills: [
      {
        id: 'heaven_birds',
        name: 'Heaven Birds',
        keyHint: 'R',
        cooldown: 9,
        description: 'Celestial birds dive from the sky onto foes and obliterate enemies.',
      },
      {
        id: 'lightning_rain',
        name: 'Lightning Rain',
        keyHint: 'Z',
        cooldown: 12,
        description: 'Yellow lightning shocks rain from above for 3s, frying enemies.',
      },
    ],
  },
  rabbit: {
    id: 'rabbit',
    name: 'Rabbit',
    tagline: 'Tempest Leporin',
    accentColor: '#38bdf8',
    badgeBg: '#0c233a',
    passiveLabel: '+35% Movement Speed · Rabbit Ears',
    skills: [
      {
        id: 'blue_shockwave',
        name: 'Blue Shock Surge',
        keyHint: 'R',
        cooldown: 10,
        description: 'Fires high-speed blue electric shock bolts left & right for 3 seconds.',
      },
    ],
  },
  shark: {
    id: 'shark',
    name: 'Shark',
    tagline: 'Apex Leviathan',
    accentColor: '#0ea5e9',
    badgeBg: '#082f49',
    passiveLabel: 'Ocean Crest Fin · Hand Catch Finisher',
    skills: [
      {
        id: 'shark_grab',
        name: 'Jaws Catch & Crush',
        keyHint: 'T → RMB',
        cooldown: 8,
        description: '[T] Grab enemy into your hands for 3.5s. Right-Click [RMB] crushes their neck!',
      },
    ],
  },
  devil: {
    id: 'devil',
    name: 'Devil',
    tagline: 'Crimson Abyssal',
    accentColor: '#ef4444',
    badgeBg: '#3b0a0a',
    passiveLabel: 'Devil Ears & Horns · Bat Wings',
    skills: [
      {
        id: 'death_hole',
        name: 'Death Hole',
        keyHint: 'C',
        cooldown: 10,
        description: 'Spawns a black & dark-red Death Hole vortex that crushes and damages enemies.',
      },
      {
        id: 'devil_gate',
        name: 'Devil Gate',
        keyHint: 'N',
        cooldown: 14,
        description: 'Opens a black & red Devil Gate summoning undead zombies attacking foes for 1890 damage.',
      },
      {
        id: 'inferno_teleport',
        name: 'Inferno Neck Execution',
        keyHint: 'V',
        cooldown: 16,
        description: 'Grabs enemy by neck, teleports to Inferno World, explodes for 1890 damage and returns.',
      },
    ],
  },
};

export function sanitizePlayerRace(val: unknown): PlayerRace {
  return val === 'rabbit' || val === 'devil' || val === 'shark' || val === 'human' ? val : 'human';
}

export function normalizeUnlockedRaces(raw: unknown): PlayerRace[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<PlayerRace>();
  for (const item of raw) {
    if (item === 'human' || item === 'rabbit' || item === 'devil' || item === 'shark') {
      seen.add(item);
    }
  }
  return Array.from(seen);
}

export function getRaceSpeedMultiplier(race?: PlayerRace | null): number {
  return race === 'rabbit' ? 1.35 : 1.0;
}

export function getRaceSpinCost(spinsUsed: number): number {
  return Math.max(0, Math.floor(spinsUsed)) <= 0 ? 0 : RACE_SPIN_COST_GOLD;
}

export interface RaceSpinOutcome {
  ok: boolean;
  reason?: string;
  wonRace: PlayerRace;
  cost: number;
  nextUnlocked: PlayerRace[];
  nextSpinsUsed: number;
  nextGold: number;
}

export function performRaceSpin(
  unlockedRaw: unknown,
  spinsUsedRaw: number,
  currentGold: number,
  rng = Math.random()
): RaceSpinOutcome {
  const unlocked = normalizeUnlockedRaces(unlockedRaw);
  const spinsUsed = Math.max(0, Math.floor(spinsUsedRaw || 0));
  const cost = getRaceSpinCost(spinsUsed);
  const pool = PLAYER_RACES.filter((r) => !unlocked.includes(r));

  if (pool.length === 0) {
    return {
      ok: false,
      reason: 'All 4 races are already unlocked!',
      wonRace: unlocked[0] || 'human',
      cost: 0,
      nextUnlocked: unlocked,
      nextSpinsUsed: spinsUsed,
      nextGold: currentGold,
    };
  }

  if (currentGold < cost) {
    return {
      ok: false,
      reason: `Need ${cost.toLocaleString()} Gold (150M) to spin!`,
      wonRace: unlocked[0] || 'human',
      cost,
      nextUnlocked: unlocked,
      nextSpinsUsed: spinsUsed,
      nextGold: currentGold,
    };
  }

  const clampedRng = Math.max(0, Math.min(0.999999, rng));
  const wonRace = pool[Math.floor(clampedRng * pool.length)];
  const nextUnlocked = [...unlocked, wonRace];

  return {
    ok: true,
    wonRace,
    cost,
    nextUnlocked,
    nextSpinsUsed: spinsUsed + 1,
    nextGold: Math.max(0, currentGold - cost),
  };
}

