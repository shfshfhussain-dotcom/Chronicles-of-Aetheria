import {
  ArmyFormation,
  CharacterCustomization,
  EquipSlot,
  GameWorldId,
  InventoryEntry,
  SaveSlotData,
} from './types';

const VALID_WORLDS: GameWorldId[] = ['mortal', 'inferno', 'abyss', 'celestial', 'chaos'];

export const VALID_CLOUD_SLOTS = ['autosave', 'slot_1', 'slot_2', 'slot_3'] as const;
export type ValidCloudSlotId = (typeof VALID_CLOUD_SLOTS)[number];

const VALID_EQUIP_SLOTS: EquipSlot[] = [
  'mainWeapon',
  'offWeapon',
  'helmet',
  'chest',
  'gloves',
  'legs',
  'boots',
  'cloak',
  'shield',
  'ring',
  'amulet',
];

const VALID_FORMATIONS: ArmyFormation[] = [
  'infantry_line',
  'shield_wall',
  'archer_line',
  'cavalry_wedge',
  'surround',
];

const VALID_RANKS = ['Hamlet', 'Barony', 'Dukedom', 'Sovereign Kingdom'] as const;
const VALID_CLASSES = ['knight', 'ranger', 'arcanist', 'reaver'] as const;

function stripUndefinedDeep<T>(val: T): T {
  if (Array.isArray(val)) {
    return val.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return val;
}

function clampInt(n: unknown, min: number, max: number, fallback: number): number {
  const num = typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : fallback;
  return Math.max(min, Math.min(max, num));
}

function clampNum(n: unknown, min: number, max: number, fallback: number): number {
  const num = typeof n === 'number' && Number.isFinite(n) ? n : fallback;
  return Math.max(min, Math.min(max, num));
}

function clampStr(s: unknown, maxLen: number, fallback: string): string {
  if (typeof s !== 'string') return fallback;
  const trimmed = s.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

export function isValidCloudSlotId(id: string): id is ValidCloudSlotId {
  return (VALID_CLOUD_SLOTS as readonly string[]).includes(id);
}

export function sanitizeHeroCustomization(
  raw: Partial<CharacterCustomization> | null | undefined
): CharacterCustomization {
  const c = raw || {};
  return {
    name: clampStr(c.name, 18, 'Alden'),
    gender: c.gender === 'female' ? 'female' : 'male',
    hairStyle: clampInt(c.hairStyle, 0, 3, 0),
    hairColor: clampStr(c.hairColor, 16, '#92400e'),
    skinColor: clampStr(c.skinColor, 16, '#f5d0b5'),
    faceStyle: clampInt(c.faceStyle, 0, 2, 0),
    tunicColor: clampStr(c.tunicColor, 16, '#1d4ed8'),
    cloakColor: clampStr(c.cloakColor, 16, '#b91c1c'),
    originClass: (VALID_CLASSES as readonly string[]).includes(String(c.originClass))
      ? (c.originClass as CharacterCustomization['originClass'])
      : 'knight',
    hideHelmet: Boolean(c.hideHelmet),
  };
}

export interface SanitizedCloudSavePayload extends SaveSlotData {
  ownerId: string;
}

export function sanitizeSaveForCloud(
  save: SaveSlotData,
  ownerId: string
): SanitizedCloudSavePayload {
  const slotId: ValidCloudSlotId = isValidCloudSlotId(save.slotId) ? save.slotId : 'autosave';
  const customization = sanitizeHeroCustomization(save.customization);

  const equipment: Partial<Record<EquipSlot, InventoryEntry>> = {};
  if (save.equipment && typeof save.equipment === 'object') {
    for (const slot of VALID_EQUIP_SLOTS) {
      const entry = save.equipment[slot];
      if (entry && typeof entry.itemId === 'string') {
        equipment[slot] = {
          instanceId: clampStr(entry.instanceId, 64, `eq_${slot}`),
          itemId: clampStr(entry.itemId, 64, 'dawnwatch_shortsword'),
          quantity: clampInt(entry.quantity, 1, 999, 1),
          upgradeLevel: clampInt(entry.upgradeLevel, 0, 20, 0),
        };
      }
    }
  }

  const inventory: InventoryEntry[] = Array.isArray(save.inventory)
    ? save.inventory.slice(0, 200).map((it, idx) => ({
        instanceId: clampStr(it?.instanceId, 64, `inv_${idx}`),
        itemId: clampStr(it?.itemId, 64, 'healing_draught'),
        quantity: clampInt(it?.quantity, 1, 9999, 1),
        upgradeLevel: clampInt(it?.upgradeLevel, 0, 20, 0),
      }))
    : [];

  const rawEquipped = Array.isArray(save.equippedAbilities) ? save.equippedAbilities : [];
  const equippedAbilities: [string, string, string, string] = [
    clampStr(rawEquipped[0], 48, 'whirlwind_slash'),
    clampStr(rawEquipped[1], 48, 'solar_firestorm'),
    clampStr(rawEquipped[2], 48, 'glacial_shatter'),
    clampStr(rawEquipped[3], 48, 'tempest_arc'),
  ];

  const factionRep: Record<string, number> = {};
  if (save.factionRep && typeof save.factionRep === 'object') {
    for (const [k, v] of Object.entries(save.factionRep).slice(0, 20)) {
      factionRep[clampStr(k, 48, 'kingdom_dawnkeep')] = clampInt(v, -1000, 1000, 0);
    }
  }

  const rawRank = save.kingdom?.rank;
  const kingdomRank = (VALID_RANKS as readonly string[]).includes(String(rawRank))
    ? (rawRank as SaveSlotData['kingdom']['rank'])
    : 'Hamlet';

  const kingdom = {
    name: clampStr(save.kingdom?.name, 48, `${customization.name}'s Keep`),
    rank: kingdomRank,
    gold: clampNum(save.kingdom?.gold, 0, 1e9, 0),
    wood: clampNum(save.kingdom?.wood, 0, 1e9, 0),
    stone: clampNum(save.kingdom?.stone, 0, 1e9, 0),
    iron: clampNum(save.kingdom?.iron, 0, 1e9, 0),
    food: clampNum(save.kingdom?.food, 0, 1e9, 0),
    population: clampInt(save.kingdom?.population, 0, 1000000, 25),
    happiness: clampNum(save.kingdom?.happiness, 0, 100, 75),
    security: clampNum(save.kingdom?.security, 0, 100, 50),
    buildings: Array.isArray(save.kingdom?.buildings)
      ? save.kingdom.buildings.slice(0, 32).map((b) => stripUndefinedDeep(b))
      : [],
  };

  const resolvedLevel = clampInt(save.level, 1, 800, 1);
  const currentWorldId: GameWorldId = VALID_WORLDS.includes(save.currentWorldId as GameWorldId)
    ? (save.currentWorldId as GameWorldId)
    : 'mortal';
  const rawUnlocked = Array.isArray(save.unlockedWorlds) ? save.unlockedWorlds : ['mortal'];
  const unlockedSet = new Set<GameWorldId>(['mortal']);
  for (const w of rawUnlocked) {
    if (VALID_WORLDS.includes(w as GameWorldId)) unlockedSet.add(w as GameWorldId);
  }
  if (currentWorldId !== 'mortal') unlockedSet.add(currentWorldId);

  return {
    ownerId: clampStr(ownerId, 128, 'unknown'),
    slotId,
    savedAt: clampStr(save.savedAt, 40, new Date().toISOString()),
    label: clampStr(save.label, 120, `${customization.name} — Lv ${resolvedLevel}`),
    playTimeSec: clampNum(save.playTimeSec, 0, 1e9, 0),
    customization,
    level: resolvedLevel,
    xp: clampNum(save.xp, 0, 1e12, 0),
    skillPoints: clampInt(save.skillPoints, 0, 5000, 0),
    attributes: {
      strength: clampInt(save.attributes?.strength, 1, 9999, 8),
      agility: clampInt(save.attributes?.agility, 1, 9999, 5),
      intelligence: clampInt(save.attributes?.intelligence, 1, 9999, 4),
      vitality: clampInt(save.attributes?.vitality, 1, 9999, 8),
    },
    hp: clampNum(save.hp, 0, 1e8, 250),
    stamina: clampNum(save.stamina, 0, 1e8, 120),
    mana: clampNum(save.mana, 0, 1e8, 80),
    gold: clampNum(save.gold, 0, 1e10, 0),
    x: clampNum(save.x, -1e6, 1e6, 0),
    y: clampNum(save.y, -1e6, 1e6, 0),
    currentDungeonId: save.currentDungeonId ? clampStr(save.currentDungeonId, 64, '') || null : null,
    currentWorldId,
    unlockedWorlds: Array.from(unlockedSet),
    appliedGrantSeq: clampInt(save.appliedGrantSeq, 0, 1e9, 0),
    inventory,
    equipment,
    unlockedAbilities: Array.isArray(save.unlockedAbilities)
      ? save.unlockedAbilities.slice(0, 32).map((a) => clampStr(a, 48, 'whirlwind_slash'))
      : ['whirlwind_slash'],
    equippedAbilities,
    ownedMounts: Array.isArray(save.ownedMounts)
      ? save.ownedMounts.slice(0, 20).map((m) => clampStr(m, 48, 'brown_courser'))
      : [],
    activeMountId: save.activeMountId ? clampStr(save.activeMountId, 64, '') || null : null,
    isMounted: Boolean(save.isMounted),
    quests: Array.isArray(save.quests)
      ? save.quests.slice(0, 100).map((q) => stripUndefinedDeep(q))
      : [],
    discoveredLandmarks: Array.isArray(save.discoveredLandmarks)
      ? save.discoveredLandmarks.slice(0, 80).map((id) => clampStr(id, 64, 'dawnkeep_castle'))
      : [],
    defeatedBosses: Array.isArray(save.defeatedBosses)
      ? save.defeatedBosses.slice(0, 36).map((id) => clampStr(id, 64, ''))
      : [],
    exploredChunks: Array.isArray(save.exploredChunks)
      ? save.exploredChunks.slice(0, 650).map((c) => clampStr(c, 24, '0,0'))
      : [],
    openedFeatures: Array.isArray(save.openedFeatures)
      ? save.openedFeatures.slice(0, 500).map((f) => clampStr(f, 48, ''))
      : [],
    factionRep,
    kingdom,
    army: Array.isArray(save.army)
      ? save.army.slice(0, 30).map((sq) => stripUndefinedDeep(sq))
      : [],
    armyFormation: VALID_FORMATIONS.includes(save.armyFormation) ? save.armyFormation : 'infantry_line',
    timeOfDay: clampNum(save.timeOfDay, 0, 24, 10.5),
    killsTotal: clampInt(save.killsTotal, 0, 1e8, 0),
  };
}

export function mergeCloudAndLocalSaves(
  localSaves: SaveSlotData[],
  cloudSaves: SaveSlotData[]
): { merged: SaveSlotData[]; cloudSlotIds: string[] } {
  const bySlot = new Map<string, SaveSlotData>();
  const cloudSlotIds: string[] = [];

  for (const s of localSaves) {
    if (s && s.slotId) {
      bySlot.set(s.slotId, s);
    }
  }

  for (const cs of cloudSaves) {
    if (!cs || !cs.slotId) continue;
    cloudSlotIds.push(cs.slotId);
    const existing = bySlot.get(cs.slotId);
    if (!existing) {
      bySlot.set(cs.slotId, cs);
    } else {
      const cloudTime = Date.parse(cs.savedAt || '') || 0;
      const localTime = Date.parse(existing.savedAt || '') || 0;
      if (cloudTime >= localTime) {
        bySlot.set(cs.slotId, cs);
      }
    }
  }

  const merged = Array.from(bySlot.values()).sort((a, b) =>
    (b.savedAt || '').localeCompare(a.savedAt || '')
  );

  return { merged, cloudSlotIds };
}

export function pickPrimaryAccountChronicle(saves: SaveSlotData[]): SaveSlotData | null {
  if (!saves || saves.length === 0) return null;
  const sorted = [...saves].sort((a, b) => {
    const timeDiff = (b.savedAt || '').localeCompare(a.savedAt || '');
    if (timeDiff !== 0) return timeDiff;
    return (b.level || 1) - (a.level || 1);
  });
  return sorted[0] || null;
}
