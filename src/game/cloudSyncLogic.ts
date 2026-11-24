import {
  AccountVaultData,
  ArmyFormation,
  CharacterCustomization,
  EquipSlot,
  GameWorldId,
  InventoryEntry,
  PlayerRace,
  SaveSlotData,
} from './types';

const VALID_WORLDS: GameWorldId[] = ['mortal', 'inferno', 'abyss', 'celestial', 'chaos', 'heaven'];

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
const VALID_RACES: readonly PlayerRace[] = ['human', 'rabbit', 'devil', 'shark'] as const;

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
  const clamped = Math.max(min, Math.min(max, num));
  return clamped === 0 ? 0 : clamped;
}

function clampNum(n: unknown, min: number, max: number, fallback: number): number {
  const num = typeof n === 'number' && Number.isFinite(n) ? n : fallback;
  return Math.max(min, Math.min(max, num));
}

function clampStr(s: unknown, maxLen: number, fallback: string, minLen = 1): string {
  if (typeof s !== 'string') return fallback;
  const trimmed = s.trim();
  if (trimmed.length < minLen) return fallback;
  return trimmed.slice(0, maxLen);
}

export function isValidCloudSlotId(id: string): id is ValidCloudSlotId {
  return (VALID_CLOUD_SLOTS as readonly string[]).includes(id);
}

export function sanitizeHeroCustomization(
  raw: Partial<CharacterCustomization> | null | undefined
): CharacterCustomization {
  const c = raw || {};
  const race: PlayerRace = (VALID_RACES as readonly string[]).includes(String(c.race))
    ? (c.race as PlayerRace)
    : 'human';
  const unlockedRaces = Array.isArray(c.unlockedRaces)
    ? Array.from(
        new Set(
          c.unlockedRaces.filter((r): r is PlayerRace => (VALID_RACES as readonly string[]).includes(String(r)))
        )
      ).slice(0, 4)
    : [];
  const raceSpinsUsed = clampInt(c.raceSpinsUsed, 0, 1000, 0);

  return {
    name: clampStr(c.name, 18, 'Alden', 1),
    gender: c.gender === 'female' ? 'female' : 'male',
    hairStyle: clampInt(c.hairStyle, 0, 3, 0),
    hairColor: clampStr(c.hairColor, 16, '#92400e', 4),
    skinColor: clampStr(c.skinColor, 16, '#f5d0b5', 4),
    faceStyle: clampInt(c.faceStyle, 0, 2, 0),
    tunicColor: clampStr(c.tunicColor, 16, '#1d4ed8', 4),
    cloakColor: clampStr(c.cloakColor, 16, '#b91c1c', 4),
    originClass: (VALID_CLASSES as readonly string[]).includes(String(c.originClass))
      ? (c.originClass as CharacterCustomization['originClass'])
      : 'knight',
    hideHelmet: Boolean(c.hideHelmet),
    race,
    unlockedRaces,
    raceSpinsUsed,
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
      ? save.kingdom.buildings
          .filter((b): b is NonNullable<typeof b> => Boolean(b && typeof b === 'object' && !Array.isArray(b)))
          .slice(0, 32)
          .map((b) => stripUndefinedDeep(b))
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
    skillPoints: clampInt(save.skillPoints, 0, 50000, 0),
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
    unlockedWorlds: Array.from(unlockedSet).slice(0, 6),
    appliedGrantSeq: clampInt(save.appliedGrantSeq, 0, 1e9, 0),
    inventory,
    equipment,
    unlockedAbilities: Array.isArray(save.unlockedAbilities)
      ? Array.from(new Set(save.unlockedAbilities.map((a) => clampStr(a, 48, 'whirlwind_slash')))).slice(0, 64)
      : ['whirlwind_slash'],
    equippedAbilities,
    ownedMounts: Array.isArray(save.ownedMounts)
      ? Array.from(new Set(save.ownedMounts.map((m) => clampStr(m, 48, 'brown_courser')))).slice(0, 60)
      : ['brown_courser'],
    activeMountId: save.activeMountId ? clampStr(save.activeMountId, 64, '') || null : null,
    isMounted: Boolean(save.isMounted),
    ownedCompanions: Array.isArray(save.ownedCompanions)
      ? Array.from(new Set(save.ownedCompanions.map((c) => clampStr(c, 48, 'flame_sprite')))).slice(0, 30)
      : ['flame_sprite'],
    activeCompanionId: save.activeCompanionId ? clampStr(save.activeCompanionId, 64, '') || null : 'flame_sprite',
    quests: Array.isArray(save.quests)
      ? save.quests
          .filter((q): q is NonNullable<typeof q> => Boolean(q && typeof q === 'object' && !Array.isArray(q)))
          .slice(0, 100)
          .map((q) => stripUndefinedDeep(q))
      : [],
    discoveredLandmarks: Array.isArray(save.discoveredLandmarks)
      ? save.discoveredLandmarks
          .map((id) => clampStr(id, 64, ''))
          .filter(Boolean)
          .slice(0, 80)
      : [],
    defeatedBosses: Array.isArray(save.defeatedBosses)
      ? save.defeatedBosses
          .map((id) => clampStr(id, 64, ''))
          .filter(Boolean)
          .slice(0, 36)
      : [],
    exploredChunks: Array.isArray(save.exploredChunks)
      ? save.exploredChunks
          .map((c) => clampStr(c, 24, ''))
          .filter(Boolean)
          .slice(0, 650)
      : [],
    openedFeatures: Array.isArray(save.openedFeatures)
      ? save.openedFeatures
          .map((f) => clampStr(f, 48, ''))
          .filter(Boolean)
          .slice(0, 500)
      : [],
    factionRep,
    kingdom,
    army: Array.isArray(save.army)
      ? save.army
          .filter((sq): sq is NonNullable<typeof sq> => Boolean(sq && typeof sq === 'object' && !Array.isArray(sq)))
          .slice(0, 30)
          .map((sq) => stripUndefinedDeep(sq))
      : [],
    armyFormation: VALID_FORMATIONS.includes(save.armyFormation) ? save.armyFormation : 'infantry_line',
    timeOfDay: clampNum(save.timeOfDay, 0, 24, 10.5),
    killsTotal: clampInt(save.killsTotal, 0, 1e8, 0),
    ...(save.lastLoginDate ? { lastLoginDate: clampStr(save.lastLoginDate, 40, '') } : {}),
    ...(typeof save.loginStreak === 'number' ? { loginStreak: clampInt(save.loginStreak, 0, 10000, 1) } : {}),
    ...(save.party && typeof save.party === 'object' ? { party: stripUndefinedDeep(save.party) } : {}),
    unlockedSkills: Array.isArray(save.unlockedSkills)
      ? Array.from(new Set(save.unlockedSkills.map((s) => clampStr(s, 64, '')).filter(Boolean))).slice(0, 60)
      : [],
    skillProgress: sanitizeSkillProgressMap(save.skillProgress),
  };
}

function sanitizeSkillProgressMap(
  raw: unknown
): Record<string, { current: number; completed: boolean; mastery: number }> {
  const out: Record<string, { current: number; completed: boolean; mastery: number }> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 60)) {
    const cleanKey = clampStr(k, 64, '');
    if (!cleanKey || !v || typeof v !== 'object') continue;
    const obj = v as { current?: unknown; completed?: unknown; mastery?: unknown };
    out[cleanKey] = {
      current: clampInt(obj.current, 0, 100000, 0),
      completed: Boolean(obj.completed),
      mastery: clampInt(obj.mastery, 0, 20, 0),
    };
  }
  return out;
}

export function createDefaultAccountVault(ownerId = 'local'): AccountVaultData {
  return {
    ownerId: clampStr(ownerId, 128, 'local'),
    unlockedRaces: ['human'],
    activeRace: 'human',
    raceSpinsUsed: 0,
    ownedItemIds: [],
    ownedMounts: ['brown_courser'],
    activeMountId: 'brown_courser',
    ownedCompanions: ['flame_sprite'],
    activeCompanionId: 'flame_sprite',
    unlockedAbilities: ['firestorm', 'frost_nova', 'chain_lightning', 'whirlwind_cleave', 'shadow_blink', 'sacred_aegis'],
    unlockedSkills: [],
    skillProgress: {},
    unlockedWorlds: ['mortal'],
    defeatedBosses: [],
    highestLevel: 1,
    gold: 160,
    skillPoints: 1,
    attributes: { strength: 8, agility: 5, intelligence: 4, vitality: 8 },
    updatedAtIso: new Date().toISOString(),
  };
}

export function sanitizeAccountVault(
  raw: Partial<AccountVaultData> | null | undefined,
  ownerId = 'local'
): AccountVaultData {
  const base = createDefaultAccountVault(ownerId);
  const v = raw || {};
  const activeRace: PlayerRace = (VALID_RACES as readonly string[]).includes(String(v.activeRace))
    ? (v.activeRace as PlayerRace)
    : 'human';
  const unlockedRaces = Array.isArray(v.unlockedRaces)
    ? Array.from(
        new Set(
          v.unlockedRaces.filter((r): r is PlayerRace => (VALID_RACES as readonly string[]).includes(String(r)))
        )
      ).slice(0, 4)
    : base.unlockedRaces;

  const unlockedWorldSet = new Set<GameWorldId>(['mortal']);
  if (Array.isArray(v.unlockedWorlds)) {
    for (const w of v.unlockedWorlds) {
      if (VALID_WORLDS.includes(w as GameWorldId)) unlockedWorldSet.add(w as GameWorldId);
    }
  }

  return {
    ownerId: clampStr(ownerId || v.ownerId, 128, 'local'),
    unlockedRaces,
    activeRace,
    raceSpinsUsed: clampInt(v.raceSpinsUsed, 0, 1000, 0),
    ownedItemIds: Array.isArray(v.ownedItemIds)
      ? Array.from(new Set(v.ownedItemIds.map((id) => clampStr(id, 64, '')).filter(Boolean))).slice(0, 300)
      : [],
    ownedMounts: Array.isArray(v.ownedMounts)
      ? Array.from(new Set(['brown_courser', ...v.ownedMounts.map((m) => clampStr(m, 48, '')).filter(Boolean)])).slice(0, 60)
      : ['brown_courser'],
    activeMountId: v.activeMountId ? clampStr(v.activeMountId, 64, '') || null : 'brown_courser',
    ownedCompanions: Array.isArray(v.ownedCompanions)
      ? Array.from(new Set(['flame_sprite', ...v.ownedCompanions.map((c) => clampStr(c, 48, '')).filter(Boolean)])).slice(0, 30)
      : ['flame_sprite'],
    activeCompanionId: v.activeCompanionId ? clampStr(v.activeCompanionId, 64, '') || null : 'flame_sprite',
    unlockedAbilities: Array.isArray(v.unlockedAbilities)
      ? Array.from(new Set(v.unlockedAbilities.map((a) => clampStr(a, 48, '')).filter(Boolean))).slice(0, 64)
      : base.unlockedAbilities,
    unlockedSkills: Array.isArray(v.unlockedSkills)
      ? Array.from(new Set(v.unlockedSkills.map((s) => clampStr(s, 64, '')).filter(Boolean))).slice(0, 60)
      : [],
    skillProgress: sanitizeSkillProgressMap(v.skillProgress),
    unlockedWorlds: Array.from(unlockedWorldSet).slice(0, 6),
    defeatedBosses: Array.isArray(v.defeatedBosses)
      ? Array.from(new Set(v.defeatedBosses.map((b) => clampStr(b, 64, '')).filter(Boolean))).slice(0, 36)
      : [],
    highestLevel: clampInt(v.highestLevel, 1, 800, 1),
    gold: clampNum(v.gold, 0, 1e10, 160),
    skillPoints: clampInt(v.skillPoints, 0, 50000, 1),
    attributes: {
      strength: clampInt(v.attributes?.strength, 1, 9999, 8),
      agility: clampInt(v.attributes?.agility, 1, 9999, 5),
      intelligence: clampInt(v.attributes?.intelligence, 1, 9999, 4),
      vitality: clampInt(v.attributes?.vitality, 1, 9999, 8),
    },
    updatedAtIso: clampStr(v.updatedAtIso, 40, new Date().toISOString(), 10),
  };
}

export function mergeAccountVaults(
  a: Partial<AccountVaultData> | null | undefined,
  b: Partial<AccountVaultData> | null | undefined,
  ownerId = 'local'
): AccountVaultData {
  const va = sanitizeAccountVault(a, ownerId);
  const vb = sanitizeAccountVault(b, ownerId);
  const timeA = Date.parse(va.updatedAtIso || '') || 0;
  const timeB = Date.parse(vb.updatedAtIso || '') || 0;
  const aNewer = timeA >= timeB;

  const mergedProgress: Record<string, { current: number; completed: boolean; mastery: number }> = {
    ...va.skillProgress,
  };
  for (const [k, p] of Object.entries(vb.skillProgress)) {
    const prev = mergedProgress[k];
    if (!prev) {
      mergedProgress[k] = p;
    } else {
      mergedProgress[k] = {
        current: Math.max(prev.current, p.current),
        completed: prev.completed || p.completed,
        mastery: Math.max(prev.mastery, p.mastery),
      };
    }
  }

  return sanitizeAccountVault(
    {
      ownerId,
      unlockedRaces: Array.from(new Set([...va.unlockedRaces, ...vb.unlockedRaces])),
      activeRace: aNewer ? va.activeRace : vb.activeRace,
      raceSpinsUsed: Math.max(va.raceSpinsUsed, vb.raceSpinsUsed),
      ownedItemIds: Array.from(new Set([...va.ownedItemIds, ...vb.ownedItemIds])),
      ownedMounts: Array.from(new Set([...va.ownedMounts, ...vb.ownedMounts])),
      activeMountId: aNewer ? va.activeMountId || vb.activeMountId : vb.activeMountId || va.activeMountId,
      ownedCompanions: Array.from(new Set([...va.ownedCompanions, ...vb.ownedCompanions])),
      activeCompanionId: aNewer ? va.activeCompanionId || vb.activeCompanionId : vb.activeCompanionId || va.activeCompanionId,
      unlockedAbilities: Array.from(new Set([...va.unlockedAbilities, ...vb.unlockedAbilities])),
      unlockedSkills: Array.from(new Set([...va.unlockedSkills, ...vb.unlockedSkills])),
      skillProgress: mergedProgress,
      unlockedWorlds: Array.from(new Set([...va.unlockedWorlds, ...vb.unlockedWorlds])),
      defeatedBosses: Array.from(new Set([...va.defeatedBosses, ...vb.defeatedBosses])),
      highestLevel: Math.max(va.highestLevel, vb.highestLevel),
      gold: aNewer ? Math.max(va.gold, vb.gold) : vb.gold,
      skillPoints: aNewer ? va.skillPoints : vb.skillPoints,
      attributes: {
        strength: Math.max(va.attributes.strength, vb.attributes.strength),
        agility: Math.max(va.attributes.agility, vb.attributes.agility),
        intelligence: Math.max(va.attributes.intelligence, vb.attributes.intelligence),
        vitality: Math.max(va.attributes.vitality, vb.attributes.vitality),
      },
      updatedAtIso: new Date().toISOString(),
    },
    ownerId
  );
}

export function extractAccountVaultFromSave(
  save: SaveSlotData,
  existingVault?: Partial<AccountVaultData> | null,
  ownerId = 'local'
): AccountVaultData {
  const itemIds = new Set<string>();
  for (const eq of Object.values(save.equipment || {})) {
    if (eq?.itemId) itemIds.add(eq.itemId);
  }
  for (const inv of save.inventory || []) {
    if (inv?.itemId) itemIds.add(inv.itemId);
  }

  const fromSave = sanitizeAccountVault(
    {
      ownerId,
      unlockedRaces: save.customization?.unlockedRaces || [],
      activeRace: save.customization?.race || 'human',
      raceSpinsUsed: save.customization?.raceSpinsUsed || 0,
      ownedItemIds: Array.from(itemIds),
      ownedMounts: save.ownedMounts || ['brown_courser'],
      activeMountId: save.activeMountId || 'brown_courser',
      ownedCompanions: save.ownedCompanions || ['flame_sprite'],
      activeCompanionId: save.activeCompanionId || 'flame_sprite',
      unlockedAbilities: save.unlockedAbilities || [],
      unlockedSkills: save.unlockedSkills || [],
      skillProgress: save.skillProgress || {},
      unlockedWorlds: save.unlockedWorlds || ['mortal'],
      defeatedBosses: save.defeatedBosses || [],
      highestLevel: save.level || 1,
      gold: save.gold || 0,
      skillPoints: save.skillPoints || 0,
      attributes: save.attributes || { strength: 8, agility: 5, intelligence: 4, vitality: 8 },
      updatedAtIso: save.savedAt || new Date().toISOString(),
    },
    ownerId
  );

  return existingVault ? mergeAccountVaults(fromSave, existingVault, ownerId) : fromSave;
}

export function hydrateSaveWithAccountVault(
  save: SaveSlotData,
  vault: AccountVaultData
): SaveSlotData {
  const ownedSet = new Set<string>();
  for (const eq of Object.values(save.equipment || {})) {
    if (eq?.itemId) ownedSet.add(eq.itemId);
  }
  for (const inv of save.inventory || []) {
    if (inv?.itemId) ownedSet.add(inv.itemId);
  }
  const extraInv: InventoryEntry[] = [...(save.inventory || [])];
  vault.ownedItemIds.forEach((itemId, idx) => {
    if (!ownedSet.has(itemId)) {
      extraInv.push({
        instanceId: `vault_${idx}_${itemId}`,
        itemId,
        quantity: 1,
        upgradeLevel: 0,
      });
      ownedSet.add(itemId);
    }
  });

  const mergedProgress = { ...(save.skillProgress || {}) };
  for (const [k, p] of Object.entries(vault.skillProgress || {})) {
    const cur = mergedProgress[k];
    if (!cur) {
      mergedProgress[k] = p;
    } else {
      mergedProgress[k] = {
        current: Math.max(cur.current, p.current),
        completed: cur.completed || p.completed,
        mastery: Math.max(cur.mastery, p.mastery),
      };
    }
  }

  const saveTime = Date.parse(save.savedAt || '') || 0;
  const vaultTime = Date.parse(vault.updatedAtIso || '') || 0;
  const saveRaceValid = (VALID_RACES as readonly string[]).includes(String(save.customization?.race))
    ? (save.customization.race as PlayerRace)
    : null;
  const vaultRaceValid = (VALID_RACES as readonly string[]).includes(String(vault.activeRace))
    ? (vault.activeRace as PlayerRace)
    : null;
  const resolvedRace: PlayerRace =
    saveTime > vaultTime && saveRaceValid
      ? saveRaceValid
      : vaultRaceValid || saveRaceValid || 'human';

  const mergedUnlockedRaces = Array.from(
    new Set<PlayerRace>([
      ...(save.customization?.unlockedRaces || []),
      ...(vault.unlockedRaces || []),
      ...(resolvedRace !== 'human' ? [resolvedRace] : []),
    ])
  ).slice(0, 4);

  return {
    ...save,
    level: Math.max(save.level || 1, vault.highestLevel || 1),
    gold: Math.max(save.gold || 0, vault.gold || 0),
    attributes: {
      strength: Math.max(save.attributes?.strength || 8, vault.attributes?.strength || 8),
      agility: Math.max(save.attributes?.agility || 5, vault.attributes?.agility || 5),
      intelligence: Math.max(save.attributes?.intelligence || 4, vault.attributes?.intelligence || 4),
      vitality: Math.max(save.attributes?.vitality || 8, vault.attributes?.vitality || 8),
    },
    customization: {
      ...save.customization,
      race: resolvedRace,
      unlockedRaces: mergedUnlockedRaces,
      raceSpinsUsed: Math.max(save.customization?.raceSpinsUsed || 0, vault.raceSpinsUsed || 0),
    },
    inventory: extraInv,
    ownedMounts: Array.from(new Set([...(save.ownedMounts || ['brown_courser']), ...(vault.ownedMounts || [])])),
    activeMountId: save.activeMountId || vault.activeMountId || 'brown_courser',
    ownedCompanions: Array.from(
      new Set([...(save.ownedCompanions || ['flame_sprite']), ...(vault.ownedCompanions || [])])
    ),
    activeCompanionId: save.activeCompanionId || vault.activeCompanionId || 'flame_sprite',
    unlockedAbilities: Array.from(new Set([...(save.unlockedAbilities || []), ...(vault.unlockedAbilities || [])])),
    unlockedSkills: Array.from(new Set([...(save.unlockedSkills || []), ...(vault.unlockedSkills || [])])),
    skillProgress: mergedProgress,
    unlockedWorlds: Array.from(
      new Set<GameWorldId>(['mortal', ...(save.unlockedWorlds || []), ...(vault.unlockedWorlds || [])])
    ),
    defeatedBosses: Array.from(new Set([...(save.defeatedBosses || []), ...(vault.defeatedBosses || [])])),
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
