export type BiomeId =
  | 'green_kingdom'
  | 'wild_forests'
  | 'darklands'
  | 'frozen_north'
  | 'desert_empire'
  | 'volcanic_lands'
  | 'coastal_kingdom';

export type TileType =
  | 'grass'
  | 'grass_flower'
  | 'cobble'
  | 'dirt_road'
  | 'wheat'
  | 'water'
  | 'shallow_water'
  | 'bridge'
  | 'sand'
  | 'desert_stone'
  | 'snow'
  | 'ice'
  | 'dark_soil'
  | 'cursed_stone'
  | 'ash'
  | 'lava'
  | 'mountain'
  | 'wall'
  | 'dungeon_floor'
  | 'dungeon_wall'
  | 'wood_dock'
  | 'white_marble'
  | 'gold_brick'
  | 'heaven_cloud'
  | 'arena_gold';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythical';

export type WeaponCategory =
  | 'longsword'
  | 'shortsword'
  | 'greatsword'
  | 'dagger'
  | 'dual_blades'
  | 'axe'
  | 'greataxe'
  | 'hammer'
  | 'spear'
  | 'halberd'
  | 'scythe'
  | 'mace'
  | 'flail'
  | 'shortbow'
  | 'longbow'
  | 'crossbow'
  | 'throwing'
  | 'fire_staff'
  | 'ice_staff'
  | 'lightning_staff'
  | 'dark_staff'
  | 'holy_staff';

export type ItemCategory =
  | 'weapon'
  | 'armor'
  | 'consumable'
  | 'material'
  | 'quest'
  | 'treasure'
  | 'artifact';

export type EquipSlot =
  | 'mainWeapon'
  | 'offWeapon'
  | 'helmet'
  | 'chest'
  | 'gloves'
  | 'legs'
  | 'boots'
  | 'cloak'
  | 'shield'
  | 'ring'
  | 'amulet';

export type ArmorWeight = 'light' | 'medium' | 'heavy' | 'robe' | 'royal' | 'ancient' | 'cursed' | 'legendary';

export type ElementType = 'physical' | 'fire' | 'ice' | 'lightning' | 'shadow' | 'holy';

export interface ItemStats {
  damage?: number;
  defense?: number;
  attackSpeed?: number; // multiplier: 1.0 normal, 1.5 fast, 0.7 heavy
  range?: number; // pixels
  critChance?: number; // 0..1
  manaCost?: number;
  strBonus?: number;
  agiBonus?: number;
  intBonus?: number;
  hpBonus?: number;
  staminaBonus?: number;
  manaBonus?: number;
  fireRes?: number;
  iceRes?: number;
  shadowRes?: number;
}

export interface GameItem {
  id: string;
  name: string;
  category: ItemCategory;
  rarity: Rarity;
  description: string;
  value: number;
  stackable: boolean;
  maxStack?: number;
  equipSlot?: EquipSlot;
  weaponCategory?: WeaponCategory;
  armorWeight?: ArmorWeight;
  element?: ElementType;
  stats?: ItemStats;
  upgradeLevel?: number;
  reqLevel?: number;
  colorPrimary: string;
  colorSecondary: string;
  healHp?: number;
  healStamina?: number;
  healMana?: number;
  setBonusId?: string;
}

export interface InventoryEntry {
  instanceId: string;
  itemId: string;
  quantity: number;
  upgradeLevel: number;
}

export type Gender = 'male' | 'female';
export type PlayerRace = 'human' | 'rabbit' | 'devil' | 'shark';

export interface CharacterCustomization {
  name: string;
  gender: Gender;
  hairStyle: number; // 0..3
  hairColor: string;
  skinColor: string;
  faceStyle: number; // 0..2
  tunicColor: string;
  cloakColor: string;
  originClass: 'knight' | 'ranger' | 'arcanist' | 'reaver';
  hideHelmet?: boolean;
  race?: PlayerRace;
  unlockedRaces?: PlayerRace[];
  raceSpinsUsed?: number;
}

export interface PlayerAttributes {
  strength: number;
  agility: number;
  intelligence: number;
  vitality: number;
}

export interface AbilityDef {
  id: string;
  name: string;
  school: 'fire' | 'ice' | 'lightning' | 'shadow' | 'warrior' | 'holy';
  manaCost: number;
  staminaCost: number;
  cooldown: number; // seconds
  damageMult: number;
  radius: number;
  description: string;
  unlockLevel: number;
  color: string;
}

export interface MountDef {
  id: string;
  name: string;
  kind: 'horse' | 'warhorse' | 'royal_horse' | 'dire_wolf' | 'elder_stag' | 'dragon';
  horseModel?: 'standard' | 'dappled' | 'war' | 'royal' | 'inferno' | 'frost' | 'storm' | 'celestial' | 'void' | 'seraph';
  speedBonus: number; // multiplier e.g. 1.55
  maxStamina: number;
  maxHp: number;
  armorBonus: number;
  saddleColor: string;
  coatColor: string;
  maneColor?: string;
  auraColor?: string;
  hasWings?: boolean;
  hasHorn?: boolean;
  autoRarityScore?: number;
  rarity: Rarity;
  cost: number;
  description: string;
}

export type CompanionElement = 'fire' | 'ice' | 'shadow' | 'wind' | 'dragon';

export interface CompanionDef {
  id: string;
  name: string;
  title: string;
  element: CompanionElement;
  rarity: Rarity;
  tamingCostGold: number;
  buffDescription: string;
  buffType: 'attack_bonus' | 'speed_bonus' | 'xp_bonus' | 'regen' | 'gold_bonus';
  buffValue: number;
  description: string;
  colorBody: string;
  colorAccent: string;
  size: number;
}

export type EnemyPolicy = 'chaser' | 'kiter' | 'charger' | 'shielded' | 'caster' | 'boss';

export interface EnemyArchetype {
  id: string;
  name: string;
  title?: string;
  isBoss: boolean;
  biome: BiomeId | 'dungeon';
  maxHp: number;
  damage: number;
  speed: number;
  attackRange: number;
  aggroRange: number;
  xpReward: number;
  goldReward: number;
  policy: EnemyPolicy;
  element: ElementType;
  size: number; // radius in px
  colorBody: string;
  colorAccent: string;
  lootTable: { itemId: string; chance: number }[];
  phases?: number;
  recommendedLevel?: number;
  description: string;
}

export interface EnemyInstance {
  uid: string;
  archetypeId: string;
  name: string;
  title?: string;
  isBoss: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  attackRange: number;
  aggroRange: number;
  policy: EnemyPolicy;
  element: ElementType;
  size: number;
  facing: number; // radians
  state: 'idle' | 'patrol' | 'chase' | 'windup' | 'attack' | 'recover' | 'stagger' | 'dead';
  stateTimer: number;
  attackCooldown: number;
  hitFlash: number;
  phase: number;
  maxPhases: number;
  enraged: boolean;
  homeX: number;
  homeY: number;
  koTimer: number;
  walkDist: number;
  summoned?: boolean;
  shieldUp?: boolean;
  colorBody: string;
  colorAccent: string;
  telegraphX?: number;
  telegraphY?: number;
  telegraphRadius?: number;
  telegraphKind?: 'circle' | 'line' | 'cone';
}

export interface Landmark {
  id: string;
  name: string;
  kind: 'castle' | 'village' | 'tavern' | 'dungeon' | 'shrine' | 'camp' | 'harbor' | 'ruin' | 'citadel';
  biome: BiomeId;
  tileX: number;
  tileY: number;
  factionId?: string;
  dungeonId?: string;
  fastTravel: boolean;
  recommendedLevel?: number;
  description: string;
}

export type FactionRelation = 'allied' | 'friendly' | 'neutral' | 'hostile' | 'enemy';

export interface FactionDef {
  id: string;
  name: string;
  biome: BiomeId;
  leader: string;
  bannerColor: string;
  motto: string;
  description: string;
}

export interface BuildingDef {
  id: string;
  name: string;
  description: string;
  maxLevel: number;
  costGold: number;
  costWood: number;
  costStone: number;
  costIron: number;
  popBonus: number;
  foodRate: number;
  goldRate: number;
  defenseBonus: number;
  happinessBonus: number;
  unlocksUnit?: string;
}

export interface KingdomBuildingState {
  buildingId: string;
  level: number;
  workers: number;
}

export interface KingdomState {
  name: string;
  rank: 'Hamlet' | 'Barony' | 'Dukedom' | 'Sovereign Kingdom';
  gold: number;
  wood: number;
  stone: number;
  iron: number;
  food: number;
  population: number;
  happiness: number;
  security: number;
  buildings: KingdomBuildingState[];
}

export type ArmyFormation = 'infantry_line' | 'shield_wall' | 'archer_line' | 'cavalry_wedge' | 'surround';

export interface ArmyUnitDef {
  id: string;
  name: string;
  role: 'melee' | 'ranged' | 'cavalry' | 'mage' | 'elite';
  hp: number;
  attack: number;
  defense: number;
  speed: number;
  costGold: number;
  costFood: number;
  color: string;
  weaponCategory: WeaponCategory;
}

export interface ArmySquadEntry {
  unitId: string;
  count: number;
  level: number;
}

export interface QuestObjective {
  id: string;
  description: string;
  type: 'kill' | 'visit' | 'collect' | 'talk' | 'build' | 'boss';
  targetId: string;
  required: number;
  current: number;
}

export interface QuestDef {
  id: string;
  title: string;
  category: 'main' | 'side' | 'faction' | 'bounty' | 'dungeon' | 'kingdom';
  giverNpcId: string;
  factionId?: string;
  summary: string;
  dialoguePrompt: string;
  dialogueAccept: string;
  dialogueComplete: string;
  objectives: Omit<QuestObjective, 'current'>[];
  rewardXp: number;
  rewardGold: number;
  rewardRep?: { factionId: string; amount: number };
  rewardItems?: string[];
}

export interface QuestProgress {
  questId: string;
  status: 'active' | 'ready' | 'completed';
  objectives: QuestObjective[];
}

export interface NpcDef {
  id: string;
  name: string;
  role:
    | 'ruler'
    | 'merchant'
    | 'blacksmith'
    | 'commander'
    | 'stablemaster'
    | 'questgiver'
    | 'villager'
    | 'guard'
    | 'ferryman'
    | 'innkeeper';
  landmarkId: string;
  worldId?: GameWorldId;
  tileX: number;
  tileY: number;
  factionId: string;
  greeting: string;
  canRest?: boolean;
  restCost?: number;
  shopItems?: string[];
  questIds?: string[];
  colorCloak: string;
  colorArmor: string;
}

export interface CraftingRecipe {
  id: string;
  profession: 'blacksmith' | 'armorer' | 'alchemist' | 'cook' | 'enchanter' | 'carpenter';
  outputItemId: string;
  outputQty: number;
  materials: { itemId: string; qty: number }[];
  goldCost: number;
  minLevel: number;
}

export type WeatherType = 'clear' | 'rain' | 'storm' | 'snow' | 'fog' | 'ash';

export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export type ActiveDrawer =
  | null
  | 'character'
  | 'inventory'
  | 'map'
  | 'quests'
  | 'kingdom'
  | 'crafting'
  | 'factions'
  | 'bestiary'
  | 'dialogue'
  | 'saveload'
  | 'party'
  | 'settings'
  | 'companions'
  | 'store';

export interface PartyMember {
  id: string;
  name: string;
  originClass: CharacterCustomization['originClass'];
  level: number;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  biomeId: BiomeId;
  worldId: GameWorldId;
  x: number;
  y: number;
  isLeader: boolean;
  isCompanion?: boolean;
  status: 'ready' | 'exploring' | 'combat' | 'resting' | 'traveling';
}

export interface PartyInvite {
  partyId: string;
  fromId: string;
  fromName: string;
  fromClass: CharacterCustomization['originClass'];
  fromLevel: number;
  targetKingdom: string;
  timestamp: number;
}

export interface PartyRallyCoordination {
  partyId: string;
  leaderName: string;
  targetKingdom: string;
  targetWorldId: GameWorldId;
  targetBiomeId: BiomeId;
  targetX: number;
  targetY: number;
  initiatedAt: number;
}

export interface PartyState {
  partyId: string;
  leaderId: string;
  leaderName: string;
  members: PartyMember[];
  activeRally?: PartyRallyCoordination | null;
}

export type TargetFps = 30 | 60 | 120;
export type GameWorldId = 'mortal' | 'inferno' | 'abyss' | 'celestial' | 'chaos' | 'heaven';
export type PlayerRole = 'player' | 'vip' | 'moderator' | 'admin';

export type AgentRace = 'human' | 'rabbit' | 'devil' | 'shark';
export type AgentBrainMode = 'grind' | 'pvp_hunt' | 'mentor';

export interface WorldAgentState {
  id: string;
  name: string;
  race: AgentRace;
  brainMode: AgentBrainMode;
  worldId: GameWorldId;
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  facing: number;
  walkDist: number;
  weaponId: string;
  shieldId?: string;
  tunicColor: string;
  cloakColor: string;
  hairColor: string;
  attackCooldown: number;
  attackProgress: number;
  hitFlash: number;
  reviveTimer: number;
  guardOwnerId: string | null;
  guardOwnerName: string | null;
  speechBubble: string | null;
  speechTimer: number;
  kills: number;
  combatState: 'roaming' | 'hunting' | 'fighting' | 'teaching' | 'guarding' | 'reviving';
  createdBy: string;
  updatedAt: string;
}

export interface EroraTargetInfo {
  id: string;
  name: string;
  kind: 'player' | 'agent';
  worldId: GameWorldId;
  biomeName: string;
  x: number;
  y: number;
  tileX: number;
  tileY: number;
  level: number;
  hp: number;
  maxHp: number;
  distanceTiles: number;
  race?: AgentRace;
  brainMode?: AgentBrainMode;
  guardOwnerName?: string | null;
}

export interface AscendedPlace {
  id: string;
  worldId: GameWorldId;
  name: string;
  kind:
    | 'sanctuary'
    | 'village'
    | 'tavern'
    | 'hunting_ground'
    | 'fortress'
    | 'ruin'
    | 'boss_lair'
    | 'owner_castle'
    | 'pvp_arena';
  tileX: number;
  tileY: number;
  recommendedLevel: number;
  description: string;
}

export interface AscendedWorldDef {
  id: GameWorldId;
  order: number;
  name: string;
  subtitle: string;
  unlockLevel: number;
  maxLevelCap: number;
  requiredBossId?: string;
  difficultyMult: number;
  xpMult: number;
  goldMult: number;
  themeColor: string;
  ambientColor: string;
  groundTile: TileType;
  accentTile: TileType;
  hazardTile: TileType;
  roadTile: TileType;
  enemyPool: string[];
  bossId: string;
  bossTileX: number;
  bossTileY: number;
  places: AscendedPlace[];
  tips: string[];
  description: string;
}

export interface SaveSlotData {
  slotId: string;
  savedAt: string;
  label: string;
  playTimeSec: number;
  customization: CharacterCustomization;
  level: number;
  xp: number;
  skillPoints: number;
  attributes: PlayerAttributes;
  hp: number;
  stamina: number;
  mana: number;
  gold: number;
  x: number;
  y: number;
  currentDungeonId: string | null;
  currentWorldId?: GameWorldId;
  unlockedWorlds?: GameWorldId[];
  appliedGrantSeq?: number;
  inventory: InventoryEntry[];
  equipment: Partial<Record<EquipSlot, InventoryEntry>>;
  unlockedAbilities: string[];
  equippedAbilities: [string, string, string, string];
  ownedMounts: string[];
  activeMountId: string | null;
  isMounted: boolean;
  ownedCompanions: string[];
  activeCompanionId: string | null;
  quests: QuestProgress[];
  discoveredLandmarks: string[];
  defeatedBosses: string[];
  exploredChunks: string[];
  openedFeatures?: string[];
  factionRep: Record<string, number>;
  kingdom: KingdomState;
  army: ArmySquadEntry[];
  armyFormation: ArmyFormation;
  timeOfDay: number; // 0..24
  killsTotal: number;
  lastLoginDate?: string;
  loginStreak?: number;
  party?: PartyState;
  unlockedSkills?: string[];
  skillProgress?: Record<string, { current: number; completed: boolean; mastery: number }>;
}

export interface AccountVaultData {
  ownerId?: string;
  unlockedRaces: PlayerRace[];
  activeRace: PlayerRace;
  raceSpinsUsed: number;
  ownedItemIds: string[];
  ownedMounts: string[];
  activeMountId: string | null;
  ownedCompanions: string[];
  activeCompanionId: string | null;
  unlockedAbilities: string[];
  unlockedSkills: string[];
  skillProgress: Record<string, { current: number; completed: boolean; mastery: number }>;
  unlockedWorlds: GameWorldId[];
  defeatedBosses: string[];
  highestLevel: number;
  gold: number;
  skillPoints: number;
  attributes: PlayerAttributes;
  updatedAtIso: string;
}

export interface HudSnapshot {
  screen: GameScreenState;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  mana: number;
  maxMana: number;
  xp: number;
  xpToNext: number;
  level: number;
  maxLevelCap: number;
  gold: number;
  skillPoints: number;
  biomeId: BiomeId;
  regionName: string;
  currentWorldId: GameWorldId;
  currentWorldName: string;
  unlockedWorlds: GameWorldId[];
  infernoPromptReady: boolean;
  nextAscendWorldId: GameWorldId | null;
  timeOfDay: number;
  weather: WeatherType;
  isMounted: boolean;
  activeMountName: string | null;
  mountStamina: number;
  mountMaxStamina: number;
  equippedWeaponName: string;
  equippedWeaponRarity: Rarity;
  abilityCooldowns: [number, number, number, number];
  abilityMaxCooldowns: [number, number, number, number];
  equippedAbilities: [string, string, string, string];
  potionCount: number;
  parryFlash: number;
  blocking: boolean;
  interactPrompt: string | null;
  activeBoss: {
    name: string;
    title: string;
    hp: number;
    maxHp: number;
    phase: number;
    maxPhases: number;
    enraged: boolean;
    element: ElementType;
  } | null;
  activeQuestTitle: string | null;
  activeQuestObj: string | null;
  playerTileX: number;
  playerTileY: number;
  currentDungeonId: string | null;
  isColiseum: boolean;
  killsTotal: number;
  pvpKills: number;
  pvpDeaths: number;
  outcome: 'victory' | 'defeat' | null;
  outcomeReason: string;
  playTimeSec: number;
  notification: string | null;
  lastSavedAt: string | null;
  activeServerName?: string | null;
  activeServerPlayers?: number;
  activePermissions?: string[];
  roleBadge?: PlayerRole;
  targetFps: TargetFps;
  measuredFps: number;
  dailyRewardAvailable: boolean;
  loginStreak: number;
  party: PartyState | null;
  pendingPartyInvites: PartyInvite[];
  activePartyRally: PartyRallyCoordination | null;
  eroraActive: boolean;
  eroraTargets: EroraTargetInfo[];
  activeGuardName: string | null;
  activeGuardRace: AgentRace | null;
  activeGuardHp: number;
  activeGuardMaxHp: number;
  playerRace: PlayerRace;
  raceSkillCooldowns: [number, number, number];
  raceSkillMaxCooldowns: [number, number, number];
  sharkHoldingName: string | null;
  sharkGrabRemaining: number;
  raceActiveTimers: {
    lightningRain: number;
    rabbitShock: number;
    deathHole: number;
  };
  ownedCompanions: string[];
  activeCompanionId: string | null;
  activeCompanionName: string | null;
  activeCompanionBuffDesc: string | null;
  ownerSkillCooldowns?: [number, number, number];
  ownerSkillMaxCooldowns?: [number, number, number];
  justiceHoldingName?: string | null;
  justiceGrabRemaining?: number;
  devilGiantActive?: boolean;
  devilGiantRemaining?: number;
  devilGiantRoarCooldown?: number;
  ownerKillBanner?: {
    id: number;
    style: 'scary' | 'nuke';
    title: string;
    subtitle: string;
    stats?: { enemies: number; bots: number; players: number };
  } | null;
  isHeavenWorld?: boolean;
  isSittingOnThrone?: boolean;
  heavenCastleWelcomed?: boolean;
  heavenInvasionCountdown?: number;
  heavenInvasionState?: 'peace' | 'active' | 'devils_won';
  heavenDevilsAlive?: number;
  heavenGuardsAlive?: number;
  heavenInvasionTimeLeft?: number;
  heavenOneTimeZReady?: boolean;
}

export type ServerAccessMode = 'public' | 'password' | 'private';
export type ServerGameMode = 'coop' | 'pvp' | 'hardcore' | 'boss_rush' | 'sandbox';
export type ServerRegion = 'EU-West' | 'EU-Central' | 'NA-East' | 'NA-West' | 'Asia-Pacific';

export interface RealmServerRules {
  mode: ServerGameMode;
  difficultyScale: number;
  xpRate: number;
  lootRate: number;
  pvpEnabled: boolean;
  friendlyFire: boolean;
  keepInventory: boolean;
  bossesEnabled: boolean;
  startingLevel: number;
  startingGold: number;
  worldSeed: string;
}

export interface RealmServerPlayer {
  clientId: string;
  uid?: string;
  name: string;
  level: number;
  originClass: CharacterCustomization['originClass'];
  customization: CharacterCustomization;
  x: number;
  y: number;
  facing?: number;
  biomeId: BiomeId;
  worldId?: GameWorldId;
  hp?: number;
  maxHp?: number;
  weaponId?: string;
  isAttacking?: boolean;
  isBlocking?: boolean;
  isRolling?: boolean;
  isMounted?: boolean;
  mountId?: string | null;
  kills?: number;
  deaths?: number;
  roleBadge?: PlayerRole;
  hasVoidPurpleAura?: boolean;
  isDevilGiant?: boolean;
  isSittingOnThrone?: boolean;
}

export interface PvpHitEvent {
  attackerId: string;
  attackerName: string;
  targetId: string;
  targetName: string;
  damage: number;
  isCrit: boolean;
  blocked: boolean;
  remainingHp: number;
  maxHp: number;
  killed: boolean;
  knockX: number;
  knockY: number;
  element: string;
  ownerExecution?: boolean;
}

export interface PvpKillfeedEntry {
  id: string;
  killerName: string;
  victimName: string;
  weaponId?: string;
  timestamp: number;
}

export interface RealmServerInfo {
  id: string;
  name: string;
  motd: string;
  ownerId: string;
  ownerName: string;
  region: ServerRegion;
  status: 'online' | 'offline';
  accessMode: ServerAccessMode;
  hasPassword: boolean;
  maxPlayers: number;
  reservedPlayers: number;
  currentPlayers: number;
  players: RealmServerPlayer[];
  rules: RealmServerRules;
  createdAt: string;
  updatedAt: string;
  canJoin: boolean;
  joinBlockedReason: 'offline' | 'full' | 'private' | null;
}

export interface RealmServerPayload {
  name: string;
  motd: string;
  ownerId: string;
  ownerName: string;
  ownerEmail?: string;
  region: ServerRegion;
  status: 'online' | 'offline';
  accessMode: ServerAccessMode;
  password?: string;
  clearPassword?: boolean;
  maxPlayers: number;
  rules: RealmServerRules;
}

export interface SystemConfig {
  gamePaused: boolean;
  pauseMessage: string;
  latestVersion: string;
  latestUpdateTitle: string;
  latestUpdateMessage: string;
  uploadSizeMb: number;
  downloadSizeMb: number;
  updatedByEmail: string;
  updatedAt?: string;
}

export interface SystemUpdateEntry {
  id: string;
  version: string;
  title: string;
  message: string;
  uploadSizeMb: number;
  downloadSizeMb: number;
  authorEmail: string;
  createdAtIso: string;
}

export interface PlayerAdminGrants {
  grantSeq: number;
  setGold: number | null;
  setLevel: number | null;
  bonusSkillPoints: number;
  grantedWeapons: string[];
  grantedAbilities: string[];
  role: PlayerRole;
  permissions: string[];
  playBlocked: boolean;
  assignedRace?: PlayerRace | null;
  updatedBy: string;
}

export interface UserRosterEntry {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
}

