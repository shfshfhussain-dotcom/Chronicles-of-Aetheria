import { audioManager, MusicSituation } from './audio';
import {
  ABILITIES,
  ARMY_UNITS,
  BIOME_META,
  COMPANIONS,
  ENEMY_ARCHETYPES,
  ITEMS,
  KINGDOM_DESTINATIONS,
  LANDMARKS,
  MOUNTS,
  NPCS,
  QUESTS,
  TAVERN_COMPANIONS,
  TavernCompanionDef,
  TILE_SIZE,
  WORLD_CENTER,
  WORLD_TILES,
} from './data';
import {
  ASCENDED_MAX_LEVEL,
  allocateAttributePoints,
  calculateCombatDamage,
  computeDerivedStats,
  computeKingdomTotals,
  computeMountAutoRarity,
  createInitialSave,
  getBiomeAt,
  getFrameIntervalMs,
  getRaceSpeedMultiplier,
  getTileAt,
  getTreeOrPropAt,
  getWorldFeatureAt,
  getXpToNext,
  isTileWalkable,
  loadTargetFps,
  RACE_ADVANTAGES,
  resolveCircleTileCollision,
  sanitizeTargetFps,
  saveTargetFps,
  checkDailyLoginAvailable,
  computeNextLoginStreak,
  DAILY_LOGIN_REWARDS,
  getTodayDateString,
} from './rules';
import {
  ASCENDED_WORLDS,
  COLISEUM_BRAZIERS,
  COLISEUM_CENTER_X,
  COLISEUM_CENTER_Y,
  COLISEUM_HEIGHT,
  COLISEUM_RUNES,
  COLISEUM_SPAWN_GATES,
  COLISEUM_WIDTH,
  HEAVEN_CASTLE_CENTER,
  HEAVEN_PVP_ARENA,
  HEAVEN_THRONE_TILE,
  getAscendedFeatureAt,
  getAscendedPlaces,
  getAscendedPropAt,
  getAscendedTileAt,
  getColiseumTile,
  getNextAscendWorld,
  getWorldMaxLevelCap,
  getWorldName,
  isAscendedSafePlaceKind,
  isHeavenWorldAuthorized,
  isWorldUnlocked,
} from './worlds';
import {
  drawAscendedPlaceStructure,
  drawCarriage,
  drawEnemySprite,
  drawHeavenBirdSprite,
  drawHeavenGoldenThrone,
  drawHeavenGuardSprite,
  drawHeroSprite,
  drawIronGate,
  drawLandmark,
  drawProp,
  drawSharinganEmblem,
  drawTamedCompanion,
  drawWorldAgentSprite,
  drawWorldFeature,
  getTileSprite,
} from './sprites';
import {
  AGENT_RACE_PROFILES,
  applyGuardToggle,
  computeAgentDamage,
  grantAgentXp,
  pickFighterPvpTarget,
  pickMentorLesson,
  resolveEroraTargets,
} from './agentBrain';
import { extractAccountVaultFromSave, hydrateSaveWithAccountVault, mergeAccountVaults } from './cloudSyncLogic';
import { getClientOwnerId, realmSocket, RemoteVfxPacket, saveHeroProfile } from './serverClient';
import { loadLocalAccountVault, saveGameSlot, saveGameSlotSync, saveLocalAccountVault } from './storage';
import {
  AccountVaultData,
  ActiveDrawer,
  ArmyFormation,
  AscendedPlace,
  BiomeId,
  CharacterCustomization,
  EnemyInstance,
  EquipSlot,
  EroraTargetInfo,
  GameScreenState,
  GameWorldId,
  HudSnapshot,
  InventoryEntry,
  Landmark,
  NpcDef,
  PartyInvite,
  PartyMember,
  PartyRallyCoordination,
  PartyState,
  PlayerAdminGrants,
  PlayerAttributes,
  PlayerRace,
  PlayerRole,
  PvpHitEvent,
  RealmServerInfo,
  RealmServerPlayer,
  SaveSlotData,
  TargetFps,
  TileType,
  WeatherType,
  WorldAgentState,
} from './types';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  scale: number;
  fontStyle?: 'normal' | 'scary';
}

interface Projectile {
  fromPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  radius: number;
  life: number;
  color: string;
  element: string;
}

interface VfxEffect {
  kind:
    | 'slash_arc'
    | 'thrust_cone'
    | 'shockwave'
    | 'whirlwind'
    | 'fire_pillar'
    | 'ice_spike'
    | 'lightning_bolt'
    | 'holy_beam'
    | 'afterimage'
    | 'erora_vortex'
    | 'nuke_blast'
    | 'devil_roar';
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  angle: number;
  radius: number;
  life: number;
  maxLife: number;
  color: string;
  color2: string;
  sweepDir?: number;
  isHeavy?: boolean;
  points?: { x: number; y: number }[];
}

interface WorldLootDrop {
  id: string;
  x: number;
  y: number;
  itemId: string;
  qty: number;
  gold?: number;
  bobPhase: number;
}

interface AlliedSoldier {
  uid: string;
  unitId: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  attack: number;
  speed: number;
  role: string;
  color: string;
  cooldown: number;
  facing: number;
  walkDist: number;
}

interface DungeonRoom {
  id: string;
  name: string;
  width: number;
  height: number;
  tiles: TileType[][];
  exitX: number;
  exitY: number;
  bossId: string;
  returnWorldX: number;
  returnWorldY: number;
}

const PARTICLE_POOL_SIZE = 512;
const TEXT_POOL_SIZE = 64;

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private paceTimer: number | null = null;
  private loopActive = false;
  private lastIdleRender = 0;
  private lastTime = 0;
  private lastRenderedAt = 0;
  private totalTime = 0;
  private targetFps: TargetFps = loadTargetFps();
  private fpsWindowStart = 0;
  private fpsFrames = 0;
  private measuredFps: number = loadTargetFps();
  private resizeObs: ResizeObserver | null = null;
  private canvasRect: DOMRect | null = null;

  public state: SaveSlotData;
  public screen: GameScreenState = 'title';
  public activeDrawer: ActiveDrawer = null;
  private externalModalOpen = false;
  public activeDialogueNpc: NpcDef | null = null;
  public activeServer: RealmServerInfo | null = null;
  public remotePlayers: RealmServerPlayer[] = [];
  public coliseumMode = false;
  public pvpKills = 0;
  public pvpDeaths = 0;
  private coliseumRespawnTimer = 0;
  private runeCooldowns = new Map<string, number>();
  private activeRuneBuff: { kind: 'fury' | 'vitality' | 'haste'; timer: number } | null = null;
  public activePermissions: string[] = [];
  public roleBadge: PlayerRole = 'player';
  public isSuperAdminMode = false;
  public eroraActive = false;
  public worldAgents: WorldAgentState[] = [];
  private agentSyncTimer = 0;
  private agentGallopTimer = 0;
  public party: PartyState | null = null;
  public pendingPartyInvites: PartyInvite[] = [];
  public activePartyRally: PartyRallyCoordination | null = null;
  private partySyncTimer = 0;

  private onHudUpdate: (hud: HudSnapshot) => void;
  private onDrawerChange: (drawer: ActiveDrawer, npc: NpcDef | null) => void;
  private onVaultSync?: (vault: AccountVaultData) => void;
  private vaultOwnerId = 'local';
  private accountVault: AccountVaultData | null = loadLocalAccountVault('local');
  private hudSyncTimer = 0;

  // Player dynamic runtime state
  private vx = 0;
  private vy = 0;
  private facing = 0;
  private walkDist = 0;
  private attackTimer = 0;
  private attackDuration = 0.28;
  private attackDidHit = false;
  private attackIsHeavy = false;
  private comboStep = 0;
  private rollTimer = 0;
  private rollCooldown = 0;
  private rollDirX = 1;
  private rollDirY = 0;
  private blocking = false;
  private parryWindow = 0;
  private parryFlash = 0;
  private hitFlash = 0;
  private invulnTimer = 0;
  private mountStamina = 120;
  private abilityCooldowns: [number, number, number, number] = [0, 0, 0, 0];
  private raceCooldowns: [number, number, number] = [0, 0, 0];
  private devilGates: { x: number; y: number; life: number; maxLife: number }[] = [];
  private heavenBirds: {
    x: number;
    y: number;
    targetX: number;
    targetY: number;
    startY: number;
    targetEnemyUid?: string;
    progress: number;
    speed: number;
    hit: boolean;
  }[] = [];
  private lightningRainTimer = 0;
  private lightningRainTick = 0;
  private rabbitShockTimer = 0;
  private rabbitShockTick = 0;
  private sharkGrabTimer = 0;
  private sharkGrabEnemyUid: string | null = null;
  private deathHoles: {
    x: number;
    y: number;
    radius: number;
    life: number;
    maxLife: number;
    tickTimer: number;
  }[] = [];
  private ownerCooldowns: [number, number, number] = [0, 0, 0];
  private justiceGrabTimer = 0;
  private justiceGrabTarget: { kind: 'enemy' | 'agent' | 'player'; id: string; name: string } | null = null;
  private devilGiantTimer = 0;
  private devilGiantStepDist = 0;
  private devilGiantRoarCooldown = 0;
  private nukeFlashTimer = 0;
  private ownerKillBanner: HudSnapshot['ownerKillBanner'] = null;
  private ownerKillBannerTimer = 0;
  private ownerBannerSeq = 0;
  private isSittingOnThrone = false;
  private heavenCastleWelcomed = false;
  private heavenInvasionCountdown = 300;
  private heavenInvasionState: 'peace' | 'active' | 'devils_won' = 'peace';
  private heavenInvasionBattleTimer = 0;
  private heavenOneTimeZReady = false;
  private heavenGuards: {
    id: string;
    name: string;
    roleTitle: string;
    x: number;
    y: number;
    homeX: number;
    homeY: number;
    hp: number;
    maxHp: number;
    facing: number;
    walkDist: number;
    attackCooldown: number;
    attackProgress: number;
    hitFlash: number;
    saluteTimer: number;
    speechBubble: string | null;
    speechTimer: number;
    reviveTimer: number;
  }[] = [];
  private heavenArenaBots: {
    id: string;
    name: string;
    race: PlayerRace;
    level: number;
    x: number;
    y: number;
    homeX: number;
    homeY: number;
    hp: number;
    maxHp: number;
    facing: number;
    walkDist: number;
    attackCooldown: number;
    attackProgress: number;
    hitFlash: number;
    reviveTimer: number;
    speechBubble: string | null;
    speechTimer: number;
    tunicColor: string;
    cloakColor: string;
    hairColor: string;
    weaponId: string;
  }[] = [];
  private squashX = 1;
  private squashY = 1;

  // Camera & Feel
  private camX = WORLD_CENTER * TILE_SIZE;
  private camY = WORLD_CENTER * TILE_SIZE;
  private camZoom = 1.42;
  private shakeTrauma = 0;
  private hitstopTimer = 0;
  private bossIntroTimer = 0;
  private bossFocusX = 0;
  private bossFocusY = 0;

  // Input tracking
  private keysHeld = new Set<string>();
  private justPressed = new Set<string>();
  private mouseScreenX = 0;
  private mouseScreenY = 0;
  private mouseDownLeft = false;
  private mouseDownRight = false;
  public touchMoveX = 0;
  public touchMoveY = 0;

  // World entities
  private enemies: EnemyInstance[] = [];
  private projectiles: Projectile[] = [];
  private vfxEffects: VfxEffect[] = [];
  private lootDrops: WorldLootDrop[] = [];
  private allies: AlliedSoldier[] = [];
  private alliesDeployed = false;
  private currentDungeon: DungeonRoom | null = null;
  private gatheredNodes = new Set<string>();
  private spawnTick = 0;

  // Weather & Notifications
  private weather: WeatherType = 'clear';
  private weatherTimer = 45;
  private notificationText: string | null = null;
  private notificationTimer = 0;
  private outcome: 'victory' | 'defeat' | null = null;
  private outcomeReason = '';
  private kingdomIncomeTimer = 0;
  private autosaveTimer = 0;
  private lastSavedAt: string | null = null;
  private onCloudSave?: (save: SaveSlotData, immediate: boolean) => void;
  private onCloudHeroSave?: (custom: CharacterCustomization) => void;
  private pausedFrameRendered = false;

  // Zero-GC Pools
  private particles: Particle[] = Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 1,
    size: 3,
    color: '#fff',
  }));
  private particleCursor = 0;

  private floatingTexts: FloatingText[] = Array.from({ length: TEXT_POOL_SIZE }, () => ({
    active: false,
    x: 0,
    y: 0,
    vy: -30,
    text: '',
    color: '#fff',
    life: 0,
    scale: 1,
    fontStyle: 'normal',
  }));
  private textCursor = 0;

  constructor(
    canvas: HTMLCanvasElement,
    onHudUpdate: (hud: HudSnapshot) => void,
    onDrawerChange: (drawer: ActiveDrawer, npc: NpcDef | null) => void
  ) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.onHudUpdate = onHudUpdate;
    this.onDrawerChange = onDrawerChange;

    this.state = createInitialSave({
      name: 'Alden',
      gender: 'male',
      hairStyle: 0,
      hairColor: '#92400e',
      skinColor: '#f5d0b5',
      faceStyle: 0,
      tunicColor: '#1d4ed8',
      cloakColor: '#b91c1c',
      originClass: 'knight',
    });

    this.mountStamina = MOUNTS[this.state.activeMountId || 'brown_courser']?.maxStamina ?? 120;
    this.seedWorldEntities();
    this.bindEvents();
    this.syncDocumentState();
    this.emitHud(true);
  }

  private bindEvents(): void {
    this.handleResize();
    this.resizeObs = new ResizeObserver(() => this.handleResize());
    if (this.canvas.parentElement) this.resizeObs.observe(this.canvas.parentElement);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('beforeunload', this.onPageExit);
    window.addEventListener('pagehide', this.onPageExit);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.addEventListener('mousemove', this.onMouseMove);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: true });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  public destroy(): void {
    if (this.screen === 'playing' || this.screen === 'paused') {
      this.autoSaveSyncNow();
    }
    realmSocket.leaveRoom();
    this.loopActive = false;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.paceTimer !== null) clearTimeout(this.paceTimer);
    this.rafId = null;
    this.paceTimer = null;
    this.resizeObs?.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('beforeunload', this.onPageExit);
    window.removeEventListener('pagehide', this.onPageExit);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.removeEventListener('mousemove', this.onMouseMove);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
    audioManager.stopAllLoops();
  }

  private handleResize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = parent.clientWidth;
    const h = parent.clientHeight;
    this.canvas.width = Math.max(1, Math.floor(w * dpr));
    this.canvas.height = Math.max(1, Math.floor(h * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    this.canvasRect = this.canvas.getBoundingClientRect();
    this.pausedFrameRendered = false;
    if (this.loopActive && this.rafId === null && this.paceTimer === null) {
      this.rafId = requestAnimationFrame(this.frameTick);
    }
  }

  private onWindowBlur = (): void => {
    this.keysHeld.clear();
    this.justPressed.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.blocking = false;
  };

  private onVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') {
      this.onWindowBlur();
      if (this.screen === 'playing' || this.screen === 'paused') {
        this.autoSaveSyncNow();
      }
    }
  };

  private onPageExit = (): void => {
    if (this.screen === 'playing' || this.screen === 'paused') {
      this.autoSaveSyncNow();
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    // Do not hijack typing inside inputs/textareas
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
      e.preventDefault();
    }

    audioManager.unlock();

    if (this.externalModalOpen) return;

    if (this.screen === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startNewAdventure(this.state.customization);
      }
      return;
    }

    if (code === 'Escape') {
      if (this.activeDrawer) {
        this.setDrawer(null);
      } else if (this.screen === 'playing') {
        this.setScreen('paused');
      } else if (this.screen === 'paused') {
        this.setScreen('playing');
      }
      return;
    }

    if (this.screen === 'paused') {
      if (code === 'KeyP') this.setScreen('playing');
      return;
    }

    if (this.screen !== 'playing') return;

    // UI hotkeys
    if (code === 'KeyI') {
      this.setDrawer(this.activeDrawer === 'inventory' ? null : 'inventory');
      return;
    }
    if (code === 'KeyM') {
      this.setDrawer(this.activeDrawer === 'map' ? null : 'map');
      return;
    }
    if (code === 'KeyJ') {
      this.setDrawer(this.activeDrawer === 'quests' ? null : 'quests');
      return;
    }
    if (code === 'Tab') {
      this.setDrawer(this.activeDrawer === 'character' ? null : 'character');
      return;
    }
    if (code === 'KeyB') {
      this.setDrawer(this.activeDrawer === 'kingdom' ? null : 'kingdom');
      return;
    }
    if (code === 'KeyV') {
      this.setDrawer(this.activeDrawer === 'crafting' ? null : 'crafting');
      return;
    }
    if (code === 'KeyC') {
      if (this.getPlayerRace() === 'devil' && !this.activeDrawer) {
        if (!this.keysHeld.has(code)) this.justPressed.add(code);
        this.keysHeld.add(code);
        return;
      }
      this.setDrawer(this.activeDrawer === 'crafting' ? null : 'crafting');
      return;
    }
    if (code === 'KeyP') {
      this.setDrawer(this.activeDrawer === 'party' ? null : 'party');
      return;
    }
    if (code === 'KeyU') {
      this.setDrawer(this.activeDrawer === 'store' ? null : 'store');
      return;
    }

    if (!this.keysHeld.has(code)) {
      this.justPressed.add(code);
    }
    this.keysHeld.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent): void => {
    this.canvasRect = this.canvas.getBoundingClientRect();
    this.mouseScreenX = e.clientX - this.canvasRect.left;
    this.mouseScreenY = e.clientY - this.canvasRect.top;
  };

  private onMouseDown = (e: MouseEvent): void => {
    audioManager.unlock();
    this.canvasRect = this.canvas.getBoundingClientRect();
    this.mouseScreenX = e.clientX - this.canvasRect.left;
    this.mouseScreenY = e.clientY - this.canvasRect.top;
    if (this.screen !== 'playing' || this.activeDrawer) return;
    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.justPressed.add('MouseLeft');
    } else if (e.button === 2) {
      this.mouseDownRight = true;
      this.justPressed.add('MouseRight');
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.mouseDownLeft = false;
    if (e.button === 2) this.mouseDownRight = false;
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.screen !== 'playing' || this.activeDrawer) return;
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    this.camZoom = Math.max(0.85, Math.min(2.2, this.camZoom + delta));
  };

  public start(): void {
    this.lastTime = performance.now();
    this.loopActive = true;
    this.ensureLoopRunning();
  }

  private ensureLoopRunning(): void {
    if (!this.loopActive) return;
    if (this.rafId === null && this.paceTimer === null) {
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.frameTick);
    }
  }

  public getTargetFps(): TargetFps {
    return this.targetFps;
  }

  public getMeasuredFps(): number {
    return this.measuredFps;
  }

  public setTargetFps(fps: TargetFps): TargetFps {
    const clean = sanitizeTargetFps(fps);
    this.targetFps = saveTargetFps(clean);
    this.measuredFps = clean;
    this.fpsWindowStart = performance.now();
    this.fpsFrames = 0;
    this.lastRenderedAt = 0;
    this.emitHud(true);
    if (this.screen === 'playing') {
      this.notify(`Display frame rate set to ${clean} FPS`);
    }
    return clean;
  }

  private scheduleNextFrame(delayMs?: number): void {
    if (!this.loopActive) return;
    if (delayMs && delayMs > 0) {
      this.paceTimer = window.setTimeout(() => {
        this.paceTimer = null;
        if (this.loopActive && this.rafId === null) {
          this.rafId = requestAnimationFrame(this.frameTick);
        }
      }, delayMs);
    } else if (this.rafId === null) {
      this.rafId = requestAnimationFrame(this.frameTick);
    }
  }

  private frameTick = (now: number): void => {
    this.rafId = null;
    if (!this.loopActive) return;

    if (
      this.screen === 'paused' ||
      this.screen === 'gameover' ||
      this.activeDrawer !== null ||
      this.externalModalOpen
    ) {
      this.lastTime = now;
      if (!this.pausedFrameRendered) {
        this.render();
        this.pausedFrameRendered = true;
      }
      // Suspend rAF spinning while paused/modal is open; woken by setScreen/setDrawer/resize
      return;
    }

    if (this.screen === 'title') {
      const idleDt = this.lastIdleRender ? Math.min(0.08, (now - this.lastIdleRender) / 1000) : 0.03;
      this.lastIdleRender = now;
      this.lastTime = now;
      this.update(idleDt);
      this.render();
      this.scheduleNextFrame(75);
      return;
    }

    const targetIntervalMs = getFrameIntervalMs(this.targetFps);
    const isWebDriver = typeof navigator !== 'undefined' && navigator.webdriver === true;

    // Enforce clean 30 / 60 FPS frame cap on normal displays (120 FPS runs unthrottled rAF)
    if (!isWebDriver && this.targetFps < 120 && this.lastRenderedAt > 0) {
      const sinceLast = now - this.lastRenderedAt;
      if (sinceLast < targetIntervalMs * 0.88) {
        const remain = Math.max(1, Math.floor(targetIntervalMs - sinceLast - 2));
        this.scheduleNextFrame(this.targetFps === 30 && remain > 8 ? remain : undefined);
        return;
      }
    }

    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    this.lastRenderedAt = now;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);

    this.fpsFrames += 1;
    if (this.fpsWindowStart === 0) this.fpsWindowStart = now;
    const fpsElapsed = now - this.fpsWindowStart;
    if (fpsElapsed >= 500) {
      this.measuredFps = Math.max(1, Math.min(this.targetFps, Math.round((this.fpsFrames * 1000) / fpsElapsed)));
      this.fpsFrames = 0;
      this.fpsWindowStart = now;
    }

    this.pausedFrameRendered = false;
    const t0 = performance.now();
    this.update(dt);
    this.render();
    const frameCost = performance.now() - t0;

    if (isWebDriver || frameCost >= 10) {
      this.scheduleNextFrame(65);
    } else if (this.targetFps === 30) {
      this.scheduleNextFrame(Math.max(4, Math.floor(targetIntervalMs - frameCost - 3)));
    } else {
      this.scheduleNextFrame();
    }
  };

  public addNotification(msg: string): void {
    this.notificationText = msg;
    this.notificationTimer = 3.8;
  }

  public setScreen(next: GameScreenState): void {
    const prev = this.screen;
    if ((next === 'paused' || next === 'title') && (prev === 'playing' || prev === 'paused')) {
      this.autoSaveSyncNow();
    }
    if (next === 'title') {
      this.activeServer = null;
      this.remotePlayers = [];
      realmSocket.leaveRoom();
    }
    this.screen = next;
    this.pausedFrameRendered = false;
    this.keysHeld.clear();
    this.justPressed.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.blocking = false;
    this.syncDocumentState();
    this.emitHud(true);
    this.ensureLoopRunning();
  }

  public setDrawer(drawer: ActiveDrawer, npc: NpcDef | null = null): void {
    this.activeDrawer = drawer;
    this.activeDialogueNpc = npc;
    this.pausedFrameRendered = false;
    this.keysHeld.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.onDrawerChange(drawer, npc);
    this.emitHud(true);
    this.ensureLoopRunning();
  }

  public setExternalModalOpen(open: boolean): void {
    if (this.externalModalOpen === open) return;
    this.externalModalOpen = open;
    this.pausedFrameRendered = false;
    this.keysHeld.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.ensureLoopRunning();
  }

  private syncDocumentState(): void {
    if (typeof document !== 'undefined') {
      document.body.dataset.state = this.screen;
    }
  }

  public getWorldId(): GameWorldId {
    return this.state.currentWorldId || 'mortal';
  }

  public getMaxLevelCap(): number {
    return getWorldMaxLevelCap(this.getWorldId(), this.state.unlockedWorlds || ['mortal']);
  }

  public startNewAdventure(customization: CharacterCustomization): void {
    audioManager.unlock();
    this.activeServer = null;
    this.remotePlayers = [];
    this.coliseumMode = false;
    this.pvpKills = 0;
    this.pvpDeaths = 0;
    this.coliseumRespawnTimer = 0;
    this.runeCooldowns.clear();
    this.activeRuneBuff = null;
    const vault = this.accountVault || loadLocalAccountVault(this.vaultOwnerId);
    this.state = createInitialSave(customization, vault);
    this.state.currentWorldId = 'mortal';
    this.state.appliedGrantSeq = 0;
    this.currentDungeon = null;
    this.gatheredNodes.clear();
    this.allies = [];
    this.alliesDeployed = false;
    this.outcome = null;
    this.outcomeReason = '';
    this.camX = this.state.x;
    this.camY = this.state.y;
    this.seedWorldEntities();
    this.setDrawer(null);
    this.setScreen('playing');
    this.notify(
      vault && (vault.ownedMounts.length > 1 || vault.ownedItemIds.length > 0 || vault.unlockedRaces.length > 1)
        ? 'New Adventure began with your Forever Account Vault unlocks preserved!'
        : 'Welcome to Dawnkeep! Speak with King Aldric [E] or open the Store [U].'
    );
    this.autoSaveNow(false, true);
  }

  public startInRealm(server: RealmServerInfo, customization: CharacterCustomization): void {
    audioManager.unlock();
    this.activeServer = server;
    this.remotePlayers = server.players || [];
    this.pvpKills = 0;
    this.pvpDeaths = 0;
    this.coliseumRespawnTimer = 0;
    this.runeCooldowns.clear();
    this.activeRuneBuff = null;
    this.state = createInitialSave(customization);
    this.state.currentWorldId = 'mortal';
    this.state.unlockedWorlds = ['mortal'];
    this.state.appliedGrantSeq = 0;
    const startLvl = Math.max(1, Math.min(ASCENDED_MAX_LEVEL, server.rules.startingLevel || 1));
    if (startLvl > 1) {
      this.state.level = startLvl;
      this.state.skillPoints += (startLvl - 1) * 2;
      const derived = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
      this.state.hp = derived.maxHp;
      this.state.stamina = derived.maxStamina;
      this.state.mana = derived.maxMana;
    }
    this.state.gold = Math.max(0, server.rules.startingGold ?? 160);
    this.currentDungeon = null;
    this.gatheredNodes.clear();
    this.allies = [];
    this.alliesDeployed = false;
    this.outcome = null;
    this.outcomeReason = '';

    if (server.rules.mode === 'pvp') {
      this.coliseumMode = true;
      const myJoined = (server.players || []).find((p) => p.clientId === getClientOwnerId());
      this.state.x = myJoined?.x ?? (COLISEUM_SPAWN_GATES[0].tx * TILE_SIZE + 16);
      this.state.y = myJoined?.y ?? (COLISEUM_SPAWN_GATES[0].ty * TILE_SIZE + 16);
      this.camZoom = 1.32;
    } else {
      this.coliseumMode = false;
    }

    this.camX = this.state.x;
    this.camY = this.state.y;
    this.seedWorldEntities();
    this.setDrawer(null);
    this.setScreen('playing');
    this.notify(
      this.coliseumMode
        ? `Imperial Coliseum Arena (${server.name}): Fight rival heroes & claim Center Runes!`
        : `Joined Realm: ${server.name} (${server.rules.xpRate}x XP · ${server.region})`
    );
    this.autoSaveNow(false);
  }

  public enterWorld(worldId: GameWorldId): void {
    const isAdminOrOwner = isHeavenWorldAuthorized(
      this.roleBadge,
      this.activePermissions,
      this.isSuperAdminMode
    );
    if (worldId === 'heaven' && !isAdminOrOwner) {
      this.notify('Access Denied: Void · White-Gold Heaven is strictly for Admins & Owners!');
      return;
    }

    const unlockedList = this.state.unlockedWorlds || ['mortal'];
    if (
      worldId !== 'heaven' &&
      !isWorldUnlocked(worldId, this.state.level, this.state.defeatedBosses, unlockedList, this.activePermissions)
    ) {
      const def = worldId !== 'mortal' ? ASCENDED_WORLDS[worldId] : null;
      this.notify(
        def
          ? `Reach Level ${def.unlockLevel} or defeat the preceding realm boss to enter ${def.name}!`
          : 'World locked!'
      );
      return;
    }
    this.currentDungeon = null;
    this.state.currentDungeonId = null;
    this.coliseumMode = false;
    this.isSittingOnThrone = false;
    this.heavenCastleWelcomed = false;
    if (!this.state.unlockedWorlds) this.state.unlockedWorlds = ['mortal'];
    if (worldId !== 'heaven' && !this.state.unlockedWorlds.includes(worldId)) {
      this.state.unlockedWorlds.push(worldId);
    }
    this.state.currentWorldId = worldId;
    if (worldId === 'heaven') {
      // Spawn cleanly on the grand golden approach right outside the Big Owner Castle gates!
      this.state.x = HEAVEN_CASTLE_CENTER.tx * TILE_SIZE + 16;
      this.state.y = (HEAVEN_CASTLE_CENTER.ty + 15) * TILE_SIZE + 16;
      this.facing = -Math.PI / 2;
    } else {
      this.state.x = WORLD_CENTER * TILE_SIZE + 16;
      this.state.y = (WORLD_CENTER + 3) * TILE_SIZE + 16;
    }
    this.camX = this.state.x;
    this.camY = this.state.y;

    const derived = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
    this.state.hp = derived.maxHp;
    this.state.stamina = derived.maxStamina;
    this.state.mana = derived.maxMana;
    this.gatheredNodes.clear();
    this.bringMyGuardTo(worldId, this.state.x - 42, this.state.y + 12);
    this.seedWorldEntities();
    this.setDrawer(null);
    this.setScreen('playing');
    audioManager.playPickupOrLevel(true);
    this.notify(
      worldId === 'heaven'
        ? 'Arrived in Void · White-Gold Heaven! Walk north into your Owner Castle!'
        : `Arrived in ${getWorldName(worldId)}!`
    );
    this.autoSaveNow(true, true);
  }

  public fastTravelToAscendedPlace(place: AscendedPlace): void {
    if (this.getWorldId() !== place.worldId) return;
    this.currentDungeon = null;
    this.state.currentDungeonId = null;
    this.state.x = place.tileX * TILE_SIZE + 16;
    this.state.y = (place.tileY + 2) * TILE_SIZE + 16;
    this.camX = this.state.x;
    this.camY = this.state.y;
    this.seedWorldEntities();
    this.setDrawer(null);
    this.notify(`Fast traveled to ${place.name}`);
    this.autoSaveNow(false);
  }

  public applyAdminGrants(grants: PlayerAdminGrants, forceSelf = false): void {
    this.activePermissions = [...(grants.permissions || [])];
    this.roleBadge = grants.role || 'player';
    if (
      this.activePermissions.includes('unlock_all_worlds') ||
      this.activePermissions.includes('admin_crown')
    ) {
      this.state.unlockedWorlds = ['mortal', 'inferno', 'abyss', 'celestial', 'chaos'];
    }

    const prevSeq = this.state.appliedGrantSeq || 0;
    if (forceSelf || grants.grantSeq > prevSeq) {
      this.state.appliedGrantSeq = Math.max(prevSeq, grants.grantSeq || 1);
      if (grants.assignedRace) {
        const unlocked = Array.from(
          new Set<PlayerRace>([
            ...(this.state.customization.unlockedRaces || []),
            grants.assignedRace,
          ])
        ).slice(0, 4);
        const cleanCustom = saveHeroProfile({
          ...this.state.customization,
          race: grants.assignedRace,
          unlockedRaces: unlocked,
        });
        this.state.customization = cleanCustom;
        this.onCloudHeroSave?.(cleanCustom);
        const baseVault = this.accountVault || loadLocalAccountVault(this.vaultOwnerId);
        if (baseVault) {
          this.accountVault = saveLocalAccountVault(
            {
              ...baseVault,
              activeRace: grants.assignedRace,
              unlockedRaces: Array.from(
                new Set<PlayerRace>([...(baseVault.unlockedRaces || []), grants.assignedRace])
              ).slice(0, 4),
              updatedAtIso: new Date().toISOString(),
            },
            this.vaultOwnerId
          );
        }
      }
      if (typeof grants.setGold === 'number') {
        this.state.gold = Math.max(0, Math.round(grants.setGold));
      }
      if (typeof grants.setLevel === 'number') {
        this.state.level = Math.max(1, Math.min(ASCENDED_MAX_LEVEL, Math.round(grants.setLevel)));
        this.state.xp = 0;
      }
      if (grants.bonusSkillPoints > 0) {
        this.state.skillPoints += Math.round(grants.bonusSkillPoints);
      }
      for (const wid of grants.grantedWeapons || []) {
        if (ITEMS[wid]) {
          const alreadyOwned =
            this.state.equipment.mainWeapon?.itemId === wid ||
            this.state.inventory.some((e) => e.itemId === wid);
          if (!alreadyOwned) {
            this.addItemToInventory(wid, 1);
          }
        }
      }
      for (const aid of grants.grantedAbilities || []) {
        if (ABILITIES[aid] && !this.state.unlockedAbilities.includes(aid)) {
          this.state.unlockedAbilities.push(aid);
        }
      }
      const derived = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
      this.state.hp = derived.maxHp;
      this.state.stamina = derived.maxStamina;
      this.state.mana = derived.maxMana;
      if (this.screen === 'playing') {
        this.notify('Sovereign Grants & Permissions applied!');
        this.autoSaveNow(true, true);
      } else {
        if (this.accountVault) {
          this.onVaultSync?.(this.accountVault);
        }
        this.emitHud(true);
      }
    } else {
      this.emitHud(true);
    }
  }

  public handleRemotePvpHit(hit: PvpHitEvent): void {
    const myId = getClientOwnerId();
    if (hit.attackerId === myId) {
      const target = this.remotePlayers.find((p) => p.clientId === hit.targetId);
      if (target) {
        this.spawnBurst(target.x, target.y, hit.isCrit ? '#fde047' : '#ef4444', 12, 135);
        this.spawnText(
          target.x,
          target.y - 26,
          hit.blocked ? `BLOCK ${hit.damage}` : hit.isCrit ? `${hit.damage}!` : `${hit.damage}`,
          hit.blocked ? '#93c5fd' : hit.isCrit ? '#fde047' : '#f8fafc',
          hit.isCrit ? 1.25 : 1.0
        );
      }
      if (hit.killed) {
        this.pvpKills += 1;
        this.state.gold += 50;
        this.gainXp(150);
        if (hit.ownerExecution) {
          this.showOwnerKillBanner('scary', 'KILLED BY OWNER', `${hit.targetName} was crushed by the Owner`);
          if (target) {
            this.spawnText(target.x, target.y - 44, 'KILLED BY OWNER', '#ef4444', 1.35, 'scary', 2.8);
          }
        } else {
          this.notify(`Arena KO! Defeated ${hit.targetName} (+50g · +150 XP)`);
        }
      }
    }

    if (hit.targetId === myId) {
      if (this.activePermissions.includes('god_mode') && !hit.ownerExecution) {
        this.spawnText(this.state.x, this.state.y - 26, 'IMMORTAL', '#fde047', 1.1);
        return;
      }
      this.hitFlash = 0.16;
      const isHeavy = hit.damage >= 35 || hit.isCrit;
      this.shakeTrauma = Math.min(1, this.shakeTrauma + (isHeavy ? 0.55 : 0.35));
      audioManager.playHitImpact(isHeavy, hit.isCrit, hit.blocked);
      const pushed = resolveCircleTileCollision(
        this.state.x + hit.knockX,
        this.state.y + hit.knockY,
        10,
        (tx, ty) => this.getWalkableAt(tx, ty)
      );
      this.state.x = pushed.x;
      this.state.y = pushed.y;
      this.spawnBurst(this.state.x, this.state.y, hit.isCrit ? '#fde047' : '#dc2626', 14, 140);
      this.spawnText(
        this.state.x,
        this.state.y - 24,
        hit.blocked ? `BLOCKED -${hit.damage}` : `-${hit.damage}`,
        hit.blocked ? '#93c5fd' : '#f87171',
        hit.isCrit ? 1.2 : 1.05
      );
      this.state.hp = Math.max(0, hit.remainingHp);
      if (hit.killed || this.state.hp <= 0) {
        this.pvpDeaths += 1;
        if (hit.ownerExecution) {
          this.spawnText(this.state.x, this.state.y - 42, 'KILLED BY OWNER', '#ef4444', 1.45, 'scary', 3.0);
          this.showOwnerKillBanner('scary', 'KILLED BY OWNER', `${hit.targetName} was destroyed by the Owner`);
        }
        if (this.coliseumMode) {
          this.coliseumRespawnTimer = 2.5;
          this.notify(hit.ownerExecution ? 'KILLED BY OWNER! Respawning in Coliseum...' : `Fallen to ${hit.attackerName}! Respawning in Coliseum...`);
        } else {
          this.outcome = 'defeat';
          this.outcomeReason = hit.ownerExecution ? 'KILLED BY OWNER' : `Defeated in PvP by ${hit.attackerName}.`;
          this.setScreen('gameover');
        }
      }
    }
  }

  public handleRemoteVfx(senderId: string, vfx: RemoteVfxPacket): void {
    if (senderId === getClientOwnerId()) return;
    const validKinds: VfxEffect['kind'][] = [
      'slash_arc',
      'thrust_cone',
      'shockwave',
      'whirlwind',
      'fire_pillar',
      'ice_spike',
      'lightning_bolt',
      'holy_beam',
      'afterimage',
      'nuke_blast',
      'devil_roar',
    ];
    const kind = validKinds.includes(vfx.kind as VfxEffect['kind'])
      ? (vfx.kind as VfxEffect['kind'])
      : 'slash_arc';
    const life = kind === 'nuke_blast' ? 1.35 : kind === 'devil_roar' ? 0.75 : 0.28;
    this.vfxEffects.push({
      kind,
      x: vfx.x,
      y: vfx.y,
      angle: vfx.angle,
      radius: vfx.radius,
      life,
      maxLife: life,
      color: vfx.color || '#f8fafc',
      color2: vfx.color2 || '#fde047',
      sweepDir: 1,
      isHeavy: vfx.isHeavy,
    });
    if (kind === 'nuke_blast') {
      this.nukeFlashTimer = 0.65;
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.95);
      audioManager.playNukeExplosion();
    } else if (kind === 'devil_roar') {
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.8);
      audioManager.playDevilGiantRoar();
    }
    if (vfx.label) {
      this.spawnText(vfx.x, vfx.y - 38, vfx.label, '#ef4444', 1.35, 'scary', 2.8);
    }
  }

  public setCloudCallbacks(
    onCloudSave?: (save: SaveSlotData, immediate: boolean) => void,
    onCloudHeroSave?: (custom: CharacterCustomization) => void,
    onVaultSync?: (vault: AccountVaultData) => void
  ): void {
    this.onCloudSave = onCloudSave;
    this.onCloudHeroSave = onCloudHeroSave;
    this.onVaultSync = onVaultSync;
  }

  public setAccountVault(vault: AccountVaultData | null, ownerId?: string): void {
    const resolvedOwner = ownerId || vault?.ownerId || this.vaultOwnerId || 'local';
    this.vaultOwnerId = resolvedOwner;
    if (!vault) return;
    const nextVault =
      this.accountVault && this.accountVault.ownerId === resolvedOwner
        ? mergeAccountVaults(this.accountVault, vault, resolvedOwner)
        : vault;
    this.accountVault = saveLocalAccountVault(nextVault, resolvedOwner);
    if (this.screen === 'playing' && this.state) {
      this.state = hydrateSaveWithAccountVault(this.state, this.accountVault);
      this.emitHud(true);
    }
  }

  private syncAccountVaultFromState(syncCloud = true): void {
    if (!this.state) return;
    const owner = this.vaultOwnerId || 'local';
    const nextVault = extractAccountVaultFromSave(this.state, this.accountVault, owner);
    this.accountVault = saveLocalAccountVault(nextVault, owner);
    if (syncCloud) {
      this.onVaultSync?.(this.accountVault);
    }
  }

  public updateCustomization(next: CharacterCustomization): void {
    const normalizedUnlocked = Array.from(
      new Set<PlayerRace>([
        ...(next.unlockedRaces || []),
        ...(next.race && next.race !== 'human' ? [next.race] : []),
      ])
    ).slice(0, 4);
    const clean = saveHeroProfile({
      ...next,
      unlockedRaces: normalizedUnlocked,
    });
    const nowIso = new Date().toISOString();
    this.state.customization = clean;
    this.state.savedAt = nowIso;

    const owner = this.vaultOwnerId || 'local';
    const baseVault = this.accountVault || loadLocalAccountVault(owner);
    const updatedVault = mergeAccountVaults(
      {
        ...(baseVault || {}),
        activeRace: clean.race || 'human',
        unlockedRaces: clean.unlockedRaces || [],
        raceSpinsUsed: Math.max(baseVault?.raceSpinsUsed || 0, clean.raceSpinsUsed || 0),
        updatedAtIso: nowIso,
      },
      baseVault,
      owner
    );
    updatedVault.activeRace = clean.race || 'human';
    updatedVault.updatedAtIso = nowIso;
    this.accountVault = saveLocalAccountVault(updatedVault, owner);

    this.onCloudHeroSave?.(clean);
    if (this.screen === 'playing') {
      this.autoSaveNow(true, true);
      this.notify(`Updated hero: ${clean.name} (${RACE_ADVANTAGES[clean.race || 'human'].name})`);
    } else {
      this.onVaultSync?.(this.accountVault);
      this.emitHud(true);
    }
  }

  public loadFromSave(save: SaveSlotData): void {
    audioManager.unlock();
    this.coliseumMode = false;
    this.pvpKills = 0;
    this.pvpDeaths = 0;
    this.coliseumRespawnTimer = 0;
    const cloned = JSON.parse(JSON.stringify(save)) as SaveSlotData;
    const vault = this.accountVault || loadLocalAccountVault(this.vaultOwnerId);
    this.state = vault ? hydrateSaveWithAccountVault(cloned, vault) : cloned;
    saveHeroProfile(this.state.customization);
    if (!this.state.openedFeatures) this.state.openedFeatures = [];
    if (!this.state.currentWorldId) this.state.currentWorldId = 'mortal';
    if (!this.state.unlockedWorlds || this.state.unlockedWorlds.length === 0) {
      this.state.unlockedWorlds = ['mortal'];
    }
    if (!this.state.unlockedSkills) this.state.unlockedSkills = [];
    if (!this.state.skillProgress) this.state.skillProgress = {};
    if (typeof this.state.appliedGrantSeq !== 'number') {
      this.state.appliedGrantSeq = 0;
    }
    this.currentDungeon = null;
    this.outcome = null;
    this.camX = this.state.x;
    this.camY = this.state.y;
    this.seedWorldEntities();
    if (this.state.currentDungeonId) {
      this.enterDungeon(this.state.currentDungeonId);
    }
    this.lastSavedAt = this.state.savedAt || null;
    this.setDrawer(null);
    this.setScreen('playing');
    this.syncAccountVaultFromState(false);
    this.notify(`Loaded chronicle: ${this.state.customization.name} (Lv ${this.state.level})`);
  }

  public isDailyRewardAvailable(): boolean {
    return checkDailyLoginAvailable(this.state.lastLoginDate);
  }

  public getLoginStreak(): number {
    return this.state.loginStreak || 1;
  }

  public claimDailyLoginReward(): { gold: number; itemAdded?: string; qty?: number; day: number } | null {
    if (!this.isDailyRewardAvailable()) {
      this.notify('Daily reward already claimed today!');
      return null;
    }
    const { streak } = computeNextLoginStreak(this.state.lastLoginDate, this.state.loginStreak || 0);
    this.state.loginStreak = streak;
    this.state.lastLoginDate = getTodayDateString();

    const rew = DAILY_LOGIN_REWARDS.find((r) => r.day === streak) || DAILY_LOGIN_REWARDS[0];
    this.state.gold += rew.gold;
    if (rew.itemId && rew.itemQty) {
      this.addItemToInventory(rew.itemId, rew.itemQty);
    }
    this.autoSaveNow(true, true);
    this.notify(`Claimed Day ${rew.day} Reward: +${rew.gold.toLocaleString()} Gold${rew.itemId ? ` & ${rew.itemQty}x ${ITEMS[rew.itemId]?.name || rew.itemId}` : ''}!`);
    this.spawnBurst(this.state.x, this.state.y, '#fbbf24', 20, 150);
    return { gold: rew.gold, itemAdded: rew.itemId, qty: rew.itemQty, day: rew.day };
  }

  public continueAfterVictory(): void {
    const derived = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
    this.outcome = null;
    this.outcomeReason = '';
    if (this.state.hp <= 0) this.state.hp = derived.maxHp;
    this.setScreen('playing');
    this.autoSaveNow(true);
    this.notify('Your legend endures! Journey onward through the Ascended Worlds up to Level 800.');
  }

  public autoSaveSyncNow(): void {
    if (!this.state) return;
    if (!this.state.openedFeatures) this.state.openedFeatures = [];
    const payload: SaveSlotData = {
      ...this.state,
      slotId: 'autosave',
      label: `${this.state.customization.name} — Lv ${this.state.level} ${BIOME_META[this.getCurrentBiome()].name}`,
    };
    const saved = saveGameSlotSync(payload);
    this.lastSavedAt = saved.savedAt;
    this.syncAccountVaultFromState(true);
    this.onCloudSave?.(saved, true);
  }

  public autoSaveNow(emitHudFlag = false, immediateCloud = false): void {
    if (!this.state) return;
    if (!this.state.openedFeatures) this.state.openedFeatures = [];
    const payload: SaveSlotData = {
      ...this.state,
      slotId: 'autosave',
      label: `${this.state.customization.name} — Lv ${this.state.level} ${BIOME_META[this.getCurrentBiome()].name}`,
    };
    const saved = saveGameSlotSync(payload);
    this.lastSavedAt = saved.savedAt;
    void saveGameSlot(saved);
    this.syncAccountVaultFromState(immediateCloud);
    this.onCloudSave?.(saved, immediateCloud);
    if (emitHudFlag) this.emitHud(true);
  }

  public async saveToSlot(slotId: string, label?: string): Promise<void> {
    const resolvedLabel =
      label || `${this.state.customization.name} — Lv ${this.state.level} ${BIOME_META[this.getCurrentBiome()].name}`;
    const payload: SaveSlotData = {
      ...JSON.parse(JSON.stringify(this.state)),
      slotId,
      savedAt: new Date().toISOString(),
      label: resolvedLabel,
    };
    await saveGameSlot(payload);
    this.syncAccountVaultFromState(true);
    this.onCloudSave?.(payload, true);
    this.lastSavedAt = payload.savedAt;
    this.notify(`Chronicle saved (${slotId === 'autosave' ? 'Autosave' : slotId.replace('_', ' ').toUpperCase()})`);
  }

  public notify(msg: string): void {
    this.notificationText = msg;
    this.notificationTimer = 3.8;
    this.emitHud(true);
  }

  private seedWorldEntities(): void {
    this.enemies = [];
    this.projectiles = [];
    this.lootDrops = [];

    if (this.coliseumMode) {
      return;
    }

    const wid = this.getWorldId();
    if (wid === 'heaven') {
      this.initHeavenWorldResidents();
      return;
    }
    if (wid !== 'mortal') {
      const ascDef = ASCENDED_WORLDS[wid];
      if (!this.state.defeatedBosses.includes(ascDef.bossId)) {
        this.spawnEnemy(ascDef.bossId, ascDef.bossTileX * TILE_SIZE + 16, ascDef.bossTileY * TILE_SIZE + 16);
      }
      if (!this.currentDungeon && ascDef.enemyPool.length > 0) {
        this.spawnEnemy(ascDef.enemyPool[0], (WORLD_CENTER + 12) * TILE_SIZE + 16, (WORLD_CENTER + 1) * TILE_SIZE + 16);
        this.spawnEnemy(
          ascDef.enemyPool[Math.min(1, ascDef.enemyPool.length - 1)],
          (WORLD_CENTER + 14) * TILE_SIZE + 16,
          (WORLD_CENTER + 4) * TILE_SIZE + 16
        );
        this.populateEnemiesAround(this.state.x, this.state.y, 18);
      }
      return;
    }

    // Seed world bosses across the expanded 360x360 regional strongholds (if not defeated)
    const bossSpawns: { id: string; tx: number; ty: number }[] = [
      { id: 'boss_bandit_warlord', tx: 216, ty: 158 },
      { id: 'boss_forest_guardian', tx: 92, ty: 172 },
      { id: 'boss_shadow_knight', tx: 294, ty: 192 },
      { id: 'boss_frozen_titan', tx: 146, ty: 56 },
      { id: 'boss_abyssal_behemoth', tx: 266, ty: 98 },
      { id: 'boss_ancient_dragon', tx: 294, ty: 82 },
    ];
    for (const b of bossSpawns) {
      if (!this.state.defeatedBosses.includes(b.id)) {
        this.spawnEnemy(b.id, b.tx * TILE_SIZE + 16, b.ty * TILE_SIZE + 16);
      }
    }

    // Seed an initial roadside bandit & goblin skirmish east of Dawnkeep so action is right outside the gates
    if (!this.currentDungeon) {
      this.spawnEnemy('goblin', (WORLD_CENTER + 12) * TILE_SIZE + 16, (WORLD_CENTER + 1) * TILE_SIZE + 16);
      this.spawnEnemy('bandit_archer', (WORLD_CENTER + 14) * TILE_SIZE + 16, (WORLD_CENTER + 3) * TILE_SIZE + 16);
      this.spawnEnemy('goblin', (WORLD_CENTER + 13) * TILE_SIZE + 16, (WORLD_CENTER + 5) * TILE_SIZE + 16);
    }

    // Seed patrols near player and across regions
    this.populateEnemiesAround(this.state.x, this.state.y, 18);
  }

  private populateEnemiesAround(cx: number, cy: number, targetCount: number): void {
    if (this.currentDungeon || this.coliseumMode || this.getWorldId() === 'heaven') return;
    const nonBossCount = this.enemies.filter((e) => !e.isBoss && e.state !== 'dead').length;
    if (nonBossCount >= targetCount) return;

    const wid = this.getWorldId();
    for (let attempt = 0; attempt < 25 && this.enemies.length < targetCount + 6; attempt++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 340 + Math.random() * 620;
      const wx = cx + Math.cos(ang) * dist;
      const wy = cy + Math.sin(ang) * dist;
      const tx = Math.floor(wx / TILE_SIZE);
      const ty = Math.floor(wy / TILE_SIZE);
      if (tx < 4 || ty < 4 || tx >= WORLD_TILES - 4 || ty >= WORLD_TILES - 4) continue;

      if (wid !== 'mortal') {
        const ascDef = ASCENDED_WORLDS[wid];
        if (
          ascDef.places.some(
            (p) => p.kind !== 'boss_lair' && Math.hypot(tx - p.tileX, ty - p.tileY) < (isAscendedSafePlaceKind(p.kind) ? 14 : 11)
          )
        ) {
          continue;
        }
        if (!isTileWalkable(getAscendedTileAt(wid, tx, ty))) continue;
        const archId = ascDef.enemyPool[Math.floor(Math.random() * ascDef.enemyPool.length)];
        this.spawnEnemy(archId, tx * TILE_SIZE + 16, ty * TILE_SIZE + 16);
        continue;
      }

      // Never spawn inside safe landmark towns
      const nearSafeTown = LANDMARKS.some(
        (lm) => lm.kind !== 'dungeon' && Math.hypot(tx - lm.tileX, ty - lm.tileY) < 16
      );
      if (nearSafeTown) continue;
      if (!isTileWalkable(getTileAt(tx, ty))) continue;

      const biome = getBiomeAt(tx, ty);
      const poolByBiome: Record<BiomeId, string[]> = {
        green_kingdom: ['bandit_archer', 'goblin', 'dire_wolf'],
        wild_forests: ['goblin', 'dire_wolf', 'bandit_archer'],
        darklands: ['skeleton_warrior', 'orc_brute', 'wraith_mage'],
        frozen_north: ['frost_troll', 'dire_wolf'],
        desert_empire: ['desert_scorpion', 'bandit_archer'],
        volcanic_lands: ['fire_demon', 'orc_brute'],
        coastal_kingdom: ['corsair_raider', 'bandit_archer'],
      };
      const choices = poolByBiome[biome];
      const archId = choices[Math.floor(Math.random() * choices.length)];
      this.spawnEnemy(archId, tx * TILE_SIZE + 16, ty * TILE_SIZE + 16);
    }
  }

  private getBiomeDifficultyMult(x: number, y: number): number {
    if (this.currentDungeon || this.coliseumMode) return 1;
    const wid = this.getWorldId();
    if (wid !== 'mortal') {
      return ASCENDED_WORLDS[wid].difficultyMult;
    }
    const tx = Math.floor(x / TILE_SIZE);
    const ty = Math.floor(y / TILE_SIZE);
    const biome = getBiomeAt(tx, ty);
    const mults: Record<BiomeId, number> = {
      green_kingdom: 1.0,
      wild_forests: 1.45,
      coastal_kingdom: 2.0,
      darklands: 3.2,
      desert_empire: 5.0,
      frozen_north: 7.5,
      volcanic_lands: 11.0,
    };
    return mults[biome] ?? 1.0;
  }

  private spawnEnemy(archetypeId: string, x: number, y: number, summoned = false): void {
    const arch = ENEMY_ARCHETYPES[archetypeId];
    if (!arch) return;
    if (arch.isBoss && this.activeServer && !this.activeServer.rules.bossesEnabled) return;
    const biomeScale = arch.isBoss ? 1 : this.getBiomeDifficultyMult(x, y);
    const serverScale = this.activeServer?.rules.difficultyScale || 1;
    const scale = biomeScale * serverScale;
    const scaledHp = Math.round(arch.maxHp * scale);
    const scaledDmg = Math.round(arch.damage * Math.pow(scale, 0.55));
    this.enemies.push({
      uid: `en_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      archetypeId: arch.id,
      name: arch.name,
      title: arch.title,
      isBoss: arch.isBoss,
      x,
      y,
      vx: 0,
      vy: 0,
      hp: scaledHp,
      maxHp: scaledHp,
      damage: scaledDmg,
      speed: arch.speed,
      attackRange: arch.attackRange,
      aggroRange: arch.aggroRange,
      policy: arch.policy,
      element: arch.element,
      size: arch.size,
      facing: Math.PI,
      state: 'idle',
      stateTimer: 0,
      attackCooldown: 0.4 + Math.random() * 0.6,
      hitFlash: 0,
      phase: 1,
      maxPhases: arch.phases || 1,
      enraged: false,
      homeX: x,
      homeY: y,
      koTimer: 0.45,
      walkDist: 0,
      summoned,
      shieldUp: arch.policy === 'shielded',
      colorBody: arch.colorBody,
      colorAccent: arch.colorAccent,
    } as EnemyInstance & { colorBody: string; colorAccent: string });
  }

  // === DUNGEONS ===
  public enterDungeon(dungeonId: string): void {
    const w = 34;
    const h = 26;
    const tiles: TileType[][] = Array.from({ length: h }, (_, y) =>
      Array.from({ length: w }, (_, x) => {
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) return 'dungeon_wall';
        if ((x === 10 || x === 23) && y > 4 && y < h - 5 && y !== 12 && y !== 13) return 'dungeon_wall';
        return 'dungeon_floor';
      })
    );

    const bossMap: Record<string, { name: string; bossId: string; mobs: string[] }> = {
      goblin_cavern: { name: 'Craghollow Goblin Mine', bossId: 'boss_forest_guardian', mobs: ['goblin', 'orc_brute'] },
      kraken_cove: { name: 'Stormtide Kraken Cove', bossId: 'boss_kraken_lord', mobs: ['corsair_raider', 'frost_troll'] },
      ancient_crypt: { name: 'Barrow of the Cursed King', bossId: 'boss_lich_king', mobs: ['skeleton_warrior', 'wraith_mage'] },
      frozen_vault: { name: 'Sanctum of the Frozen Titan', bossId: 'boss_frozen_titan', mobs: ['frost_troll', 'wraith_mage'] },
      desert_tomb: { name: 'Tomb of the Sun-Pharaoh', bossId: 'boss_shadow_knight', mobs: ['desert_scorpion', 'skeleton_warrior'] },
      sunken_pyramid: { name: 'Sunken Sun Pyramid', bossId: 'boss_sand_pharaoh', mobs: ['desert_scorpion', 'wraith_mage'] },
      dragon_lair: { name: 'Obsidian Dragon Caldera', bossId: 'boss_ancient_dragon', mobs: ['fire_demon', 'orc_brute'] },
      aether_nexus: { name: 'Nexus of the Void Sovereign', bossId: 'boss_void_sovereign', mobs: ['fire_demon', 'wraith_mage'] },
    };

    const cfg = bossMap[dungeonId] || bossMap.ancient_crypt;
    this.currentDungeon = {
      id: dungeonId,
      name: cfg.name,
      width: w,
      height: h,
      tiles,
      exitX: 3 * TILE_SIZE + 16,
      exitY: 13 * TILE_SIZE,
      bossId: cfg.bossId,
      returnWorldX: this.state.x,
      returnWorldY: this.state.y,
    };

    this.state.currentDungeonId = dungeonId;
    this.state.x = 4 * TILE_SIZE;
    this.state.y = 13 * TILE_SIZE;
    this.camX = this.state.x;
    this.camY = this.state.y;
    this.enemies = [];
    this.projectiles = [];
    this.lootDrops = [];

    // Populate dungeon rooms & boss
    this.spawnEnemy(cfg.mobs[0], 14 * TILE_SIZE, 9 * TILE_SIZE);
    this.spawnEnemy(cfg.mobs[1], 14 * TILE_SIZE, 17 * TILE_SIZE);
    this.spawnEnemy(cfg.mobs[0], 20 * TILE_SIZE, 13 * TILE_SIZE);
    this.spawnEnemy(cfg.bossId, 28 * TILE_SIZE, 13 * TILE_SIZE);

    // Treasure chest drop in side chamber
    this.lootDrops.push({
      id: 'dng_loot_1',
      x: 17 * TILE_SIZE,
      y: 4 * TILE_SIZE,
      itemId: 'greater_elixir',
      qty: 2,
      gold: 160,
      bobPhase: 0,
    });

    this.notify(`Entered Dungeon: ${cfg.name}`);
    this.autoSaveNow(false);
    this.emitHud(true);
  }

  public exitDungeon(): void {
    if (!this.currentDungeon) return;
    this.state.x = this.currentDungeon.returnWorldX;
    this.state.y = this.currentDungeon.returnWorldY + 40;
    this.currentDungeon = null;
    this.state.currentDungeonId = null;
    this.camX = this.state.x;
    this.camY = this.state.y;
    this.seedWorldEntities();
    this.notify('Returned to the Open World');
    this.autoSaveNow(false);
    this.emitHud(true);
  }

  private getWalkableAt(tx: number, ty: number): boolean {
    if (this.coliseumMode) {
      if (tx < 0 || ty < 0 || tx >= COLISEUM_WIDTH || ty >= COLISEUM_HEIGHT) return false;
      return isTileWalkable(getColiseumTile(tx, ty), false);
    }
    if (this.currentDungeon) {
      if (tx < 0 || ty < 0 || tx >= this.currentDungeon.width || ty >= this.currentDungeon.height) return false;
      return isTileWalkable(this.currentDungeon.tiles[ty][tx]);
    }
    if (tx < 0 || ty < 0 || tx >= WORLD_TILES || ty >= WORLD_TILES) return false;
    const isDragon = this.state.isMounted && this.state.activeMountId === 'ember_drake';
    const wid = this.getWorldId();
    if (wid !== 'mortal') {
      return isTileWalkable(getAscendedTileAt(wid, tx, ty), isDragon);
    }
    return isTileWalkable(getTileAt(tx, ty), isDragon);
  }

  private getCurrentBiome(): BiomeId {
    return getBiomeAt(Math.floor(this.state.x / TILE_SIZE), Math.floor(this.state.y / TILE_SIZE));
  }

  private update(dt: number): void {
    this.totalTime += dt;

    // Title screen live camera tour!
    if (this.screen === 'title') {
      const tourAngle = this.totalTime * 0.14;
      this.camX = (WORLD_CENTER - 2) * TILE_SIZE + Math.cos(tourAngle) * 180;
      this.camY = (WORLD_CENTER + 1) * TILE_SIZE + Math.sin(tourAngle * 0.8) * 105;
      audioManager.setMusicSituation('title');
      return;
    }

    if (this.screen === 'paused' || this.screen === 'gameover') {
      return;
    }

    // Decay visual timers even during hitstop
    if (this.shakeTrauma > 0) this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.2);
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
    if (this.parryFlash > 0) this.parryFlash = Math.max(0, this.parryFlash - dt);
    if (this.notificationTimer > 0) {
      this.notificationTimer -= dt;
      if (this.notificationTimer <= 0) this.notificationText = null;
    }
    this.squashX += (1 - this.squashX) * Math.min(1, dt * 14);
    this.squashY += (1 - this.squashY) * Math.min(1, dt * 14);
    this.updateParticles(dt);
    this.updateVfx(dt);

    // Pause simulation briefly during hitstop or open modals
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }
    if (this.activeDrawer) {
      return;
    }

    this.state.playTimeSec += dt;
    this.state.timeOfDay = (this.state.timeOfDay + dt * 0.08) % 24;

    // Periodic kingdom passive resource generation
    this.kingdomIncomeTimer += dt;
    if (this.kingdomIncomeTimer >= 10) {
      this.kingdomIncomeTimer = 0;
      const totals = computeKingdomTotals(this.state.kingdom);
      this.state.kingdom.gold += Math.max(0, Math.round(totals.goldRate / 2));
      this.state.kingdom.food = Math.max(0, this.state.kingdom.food + Math.round(totals.foodRate / 2));
      this.state.kingdom.population = totals.population;
      this.state.kingdom.security = totals.security;
      this.state.kingdom.happiness = totals.happiness;
      this.state.kingdom.rank = totals.rank;
    }

    // Continuous autosave every 10s
    this.autosaveTimer += dt;
    if (this.autosaveTimer >= 10) {
      this.autosaveTimer = 0;
      this.autoSaveNow(false);
    }

    if (this.activeServer) {
      const derivedSync = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
      realmSocket.syncPlayer({
        clientId: getClientOwnerId(),
        name: this.state.customization.name,
        level: this.state.level,
        originClass: this.state.customization.originClass,
        customization: this.state.customization,
        x: Math.round(this.state.x),
        y: Math.round(this.state.y),
        facing: this.facing,
        biomeId: this.getCurrentBiome(),
        worldId: this.getWorldId(),
        hp: Math.round(this.state.hp),
        maxHp: Math.round(derivedSync.maxHp),
        weaponId: this.state.equipment.mainWeapon?.itemId,
        isAttacking: this.attackTimer > 0,
        isBlocking: this.blocking,
        isRolling: this.rollTimer > 0,
        isMounted: this.state.isMounted,
        mountId: this.state.activeMountId,
        kills: this.pvpKills,
        deaths: this.pvpDeaths,
        roleBadge: this.roleBadge,
        hasVoidPurpleAura: this.isSuperAdminMode,
        isDevilGiant: this.isSuperAdminMode && this.devilGiantTimer > 0,
        isSittingOnThrone: this.isSittingOnThrone,
      });
    }

    // Party sync, companion movement & rally timers
    if (this.party) {
      this.partySyncTimer += dt;
      if (this.partySyncTimer >= 1.0) {
        this.partySyncTimer = 0;
        const myId = getClientOwnerId();
        const me = this.party.members.find((m) => m.id === myId);
        const derivedSync = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
        if (me) {
          me.hp = Math.round(this.state.hp);
          me.maxHp = Math.round(derivedSync.maxHp);
          me.mana = Math.round(this.state.mana);
          me.maxMana = Math.round(derivedSync.maxMana);
          me.level = this.state.level;
          me.biomeId = this.getCurrentBiome();
          me.worldId = this.getWorldId();
          me.x = Math.round(this.state.x);
          me.y = Math.round(this.state.y);
          realmSocket.syncPartyMember(this.party.partyId, me);
        }
      }

      // Smooth companion movement following player
      const companions = this.party.members.filter((m) => m.isCompanion);
      if (companions.length > 0) {
        const curBiome = this.getCurrentBiome();
        const curWorld = this.getWorldId();
        companions.forEach((comp, idx) => {
          const angle = (idx / companions.length) * Math.PI * 2 + this.totalTime * 0.25;
          const targetX = this.state.x + Math.cos(angle) * 48;
          const targetY = this.state.y + Math.sin(angle) * 48;
          const dx = targetX - comp.x;
          const dy = targetY - comp.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 350) {
            comp.x = targetX;
            comp.y = targetY;
          } else if (dist > 12) {
            const step = Math.min(dist, 140 * dt);
            comp.x += (dx / dist) * step;
            comp.y += (dy / dist) * step;
          }
          comp.biomeId = curBiome;
          comp.worldId = curWorld;
        });
      }

      // Check rally expiration (60 seconds)
      if (this.activePartyRally && Date.now() - this.activePartyRally.initiatedAt > 60000) {
        this.activePartyRally = null;
        if (this.party) this.party.activeRally = null;
      }
    }

    // Dynamic Weather cycle
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = 35 + Math.random() * 35;
      const wid = this.getWorldId();
      if (this.coliseumMode || wid === 'heaven') {
        this.weather = 'clear';
      } else if (wid === 'inferno' || wid === 'chaos') {
        this.weather = 'ash';
      } else if (wid === 'abyss') {
        this.weather = 'fog';
      } else if (wid === 'celestial') {
        this.weather = 'snow';
      } else {
        const biome = this.getCurrentBiome();
        if (biome === 'frozen_north') this.weather = Math.random() < 0.7 ? 'snow' : 'clear';
        else if (biome === 'volcanic_lands') this.weather = Math.random() < 0.75 ? 'ash' : 'clear';
        else if (biome === 'darklands') this.weather = Math.random() < 0.6 ? 'fog' : 'rain';
        else if (biome === 'desert_empire') this.weather = 'clear';
        else this.weather = Math.random() < 0.25 ? 'rain' : 'clear';
      }
    }
    this.spawnWeatherParticles();

    const derived = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);

    // Passive Regen
    this.state.stamina = Math.min(derived.maxStamina, this.state.stamina + (this.blocking ? 6 : 22) * dt);
    this.state.mana = this.activePermissions.includes('infinite_mana')
      ? derived.maxMana
      : Math.min(derived.maxMana, this.state.mana + 6.5 * dt);
    if (this.state.isMounted && this.state.activeMountId) {
      const m = MOUNTS[this.state.activeMountId];
      if (m) this.mountStamina = Math.min(m.maxStamina, this.mountStamina + 16 * dt);
    }

    for (let i = 0; i < 4; i++) {
      if (this.abilityCooldowns[i] > 0) this.abilityCooldowns[i] = Math.max(0, this.abilityCooldowns[i] - dt);
    }
    for (let i = 0; i < 3; i++) {
      if (this.raceCooldowns[i] > 0) this.raceCooldowns[i] = Math.max(0, this.raceCooldowns[i] - dt);
      if (this.ownerCooldowns[i] > 0) this.ownerCooldowns[i] = Math.max(0, this.ownerCooldowns[i] - dt);
    }
    if (this.devilGiantRoarCooldown > 0) this.devilGiantRoarCooldown = Math.max(0, this.devilGiantRoarCooldown - dt);
    if (this.nukeFlashTimer > 0) this.nukeFlashTimer = Math.max(0, this.nukeFlashTimer - dt);
    if (this.ownerKillBannerTimer > 0) {
      this.ownerKillBannerTimer = Math.max(0, this.ownerKillBannerTimer - dt);
      if (this.ownerKillBannerTimer <= 0) this.ownerKillBanner = null;
    }

    // Coliseum Arena Rune Buff & Cooldowns
    if (this.activeRuneBuff) {
      this.activeRuneBuff.timer -= dt;
      if (this.activeRuneBuff.timer <= 0) this.activeRuneBuff = null;
    }
    for (const [rid, cd] of this.runeCooldowns.entries()) {
      if (cd - dt <= 0) this.runeCooldowns.delete(rid);
      else this.runeCooldowns.set(rid, cd - dt);
    }

    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.rollCooldown > 0) this.rollCooldown -= dt;
    if (this.parryWindow > 0) this.parryWindow -= dt;

    if (this.coliseumRespawnTimer > 0) {
      this.coliseumRespawnTimer -= dt;
      if (this.coliseumRespawnTimer <= 0) {
        const gate = COLISEUM_SPAWN_GATES[Math.floor(Math.random() * COLISEUM_SPAWN_GATES.length)];
        this.state.x = gate.tx * TILE_SIZE + 16;
        this.state.y = gate.ty * TILE_SIZE + 16;
        this.state.hp = derived.maxHp;
        this.state.stamina = derived.maxStamina;
        this.state.mana = derived.maxMana;
        this.invulnTimer = 1.8;
        this.spawnBurst(this.state.x, this.state.y, '#fde047', 18, 140);
        this.notify(`Entered via ${gate.label}!`);
      }
    } else {
      this.handlePlayerControls(dt, derived);
      if (this.coliseumMode) {
        this.checkColiseumRunes(derived);
      }
    }

    this.updateRaceSkills(dt, derived);
    this.updateOwnerSkills(dt, derived);
    if (!this.currentDungeon && !this.coliseumMode && this.getWorldId() === 'heaven') {
      this.updateHeavenWorld(dt, derived);
    }
    this.updateEnemies(dt, derived);
    this.updateAllies(dt);
    this.updateWorldAgents(dt, derived);
    this.updateProjectiles(dt, derived);
    this.checkLandmarksAndPickups(dt);

    // Periodic world enemy population refill
    this.spawnTick += dt;
    if (this.spawnTick >= 4) {
      this.spawnTick = 0;
      this.populateEnemiesAround(this.state.x, this.state.y, 16);
    }

    // Smooth camera follow (or brief boss intro pan)
    if (this.bossIntroTimer > 0) {
      this.bossIntroTimer -= dt;
      this.camX += (this.bossFocusX - this.camX) * Math.min(1, dt * 5);
      this.camY += (this.bossFocusY - this.camY) * Math.min(1, dt * 5);
    } else {
      this.camX += (this.state.x - this.camX) * Math.min(1, dt * 9);
      this.camY += (this.state.y - this.camY) * Math.min(1, dt * 9);
    }

    // Adaptive Music Selection
    this.updateMusicSituation();

    // Clear single-frame edge triggers
    this.justPressed.clear();

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.25) {
      this.hudSyncTimer = 0;
      this.emitHud(false);
    }
  }

  private checkColiseumRunes(derived: ReturnType<typeof computeDerivedStats>): void {
    for (const r of COLISEUM_RUNES) {
      if ((this.runeCooldowns.get(r.id) || 0) > 0) continue;
      const rx = r.tx * TILE_SIZE + 16;
      const ry = r.ty * TILE_SIZE + 16;
      if (Math.hypot(this.state.x - rx, this.state.y - ry) <= 26) {
        this.runeCooldowns.set(r.id, 18);
        audioManager.playPickupOrLevel(true);
        if (r.kind === 'fury') {
          this.activeRuneBuff = { kind: 'fury', timer: 12 };
          this.spawnBurst(rx, ry, '#ef4444', 20, 150);
          this.spawnText(rx, ry - 20, 'FURY +45% DMG!', '#f87171', 1.25);
          this.notify('Imperial Fury Rune claimed: +45% Combat Damage for 12s!');
        } else if (r.kind === 'vitality') {
          const heal = Math.round(derived.maxHp * 0.45);
          this.state.hp = Math.min(derived.maxHp, this.state.hp + heal);
          this.spawnBurst(rx, ry, '#4ade80', 20, 150);
          this.spawnText(rx, ry - 20, `+${heal} HP`, '#4ade80', 1.25);
          this.notify('Coliseum Vitality Rune claimed: +45% Health restored!');
        } else {
          this.activeRuneBuff = { kind: 'haste', timer: 10 };
          this.abilityCooldowns = [0, 0, 0, 0];
          this.spawnBurst(rx, ry, '#38bdf8', 20, 150);
          this.spawnText(rx, ry - 20, 'HASTE & CD RESET!', '#38bdf8', 1.25);
          this.notify('Coliseum Haste Rune claimed: +30% Speed & Cooldowns Reset!');
        }
      }
    }
  }

  private updateMusicSituation(): void {
    if (this.coliseumMode) {
      audioManager.setMusicSituation('boss_p1');
      return;
    }
    const activeBoss = this.getNearbyActiveBoss();
    if (activeBoss) {
      const next: MusicSituation =
        activeBoss.phase >= 3 ? 'boss_p3' : activeBoss.phase === 2 ? 'boss_p2' : 'boss_p1';
      audioManager.setMusicSituation(next);
      return;
    }
    const inCombat = this.enemies.some(
      (e) => e.state !== 'dead' && Math.hypot(e.x - this.state.x, e.y - this.state.y) < 280
    );
    if (inCombat) {
      audioManager.setMusicSituation('combat');
      return;
    }
    if (this.currentDungeon || this.getWorldId() === 'abyss' || this.getWorldId() === 'chaos') {
      audioManager.setMusicSituation('dark');
      return;
    }
    if (this.getWorldId() === 'inferno') {
      audioManager.setMusicSituation('volcanic');
      return;
    }
    if (this.getWorldId() === 'heaven') {
      audioManager.setMusicSituation(this.heavenInvasionState === 'active' ? 'boss_p2' : 'village');
      return;
    }
    if (this.getWorldId() === 'celestial') {
      audioManager.setMusicSituation('frozen');
      return;
    }
    const tx = Math.floor(this.state.x / TILE_SIZE);
    const ty = Math.floor(this.state.y / TILE_SIZE);
    const nearVillage = LANDMARKS.some(
      (lm) => (lm.kind === 'village' || lm.kind === 'castle' || lm.kind === 'harbor') && Math.hypot(tx - lm.tileX, ty - lm.tileY) < 16
    );
    if (nearVillage) {
      audioManager.setMusicSituation('village');
      return;
    }
    audioManager.setMusicSituation(BIOME_META[this.getCurrentBiome()].musicTheme);
  }

  private handlePlayerControls(dt: number, derived: ReturnType<typeof computeDerivedStats>): void {
    // Quick Potion [Q]
    if (this.justPressed.has('KeyQ')) {
      this.useQuickPotion();
    }

    // Mount / Dismount [H]
    if (this.justPressed.has('KeyH')) {
      this.toggleMount();
    }

    // Deploy / Recall Army Squad [G]
    if (this.justPressed.has('KeyG')) {
      this.toggleArmyDeployment();
    }

    // Interact [E]
    if (this.justPressed.has('KeyE')) {
      this.tryInteract();
    }

    // Erora Uchiha Sight [X] (Super-Admin only)
    if (this.justPressed.has('KeyX') && (this.isSuperAdminMode || this.roleBadge === 'admin')) {
      this.toggleEroraSight();
    }

    // Race Skills:
    // [R] -> Race Primary (Human Heaven Birds / Rabbit Blue Shock)
    // [Z] -> Race Secondary (Human Lightning Rain)
    // [T] -> Shark Jaws Catch
    // [C] -> Devil Death Hole
    const race = this.getPlayerRace();
    if (this.justPressed.has('KeyT') && race === 'shark') {
      this.triggerRaceSkill(0, derived);
    }
    if (this.justPressed.has('KeyC') && race === 'devil') {
      this.triggerRaceSkill(0, derived);
    }
    if (this.justPressed.has('KeyR')) {
      this.triggerRaceSkill(0, derived);
    }
    if (this.justPressed.has('KeyZ')) {
      if (
        this.getWorldId() === 'heaven' &&
        this.heavenOneTimeZReady &&
        isHeavenWorldAuthorized(this.roleBadge, this.activePermissions, this.isSuperAdminMode)
      ) {
        this.triggerHeavenOneTimeZ();
      } else if (race === 'human') {
        this.triggerRaceSkill(1, derived);
      }
    }

    // Exclusive Owner Skills for shfshfhussain@gmail.com only:
    // [K] Justice (Arm-neck lock -> RMB Destroy), [L] Nuke, [O] Devil Giant, [Y] Giant Roar
    if (this.isSuperAdminMode) {
      if (this.justPressed.has('KeyK')) {
        this.triggerOwnerSkill(0, derived);
      }
      if (this.justPressed.has('KeyL')) {
        this.triggerOwnerSkill(1, derived);
      }
      if (this.justPressed.has('KeyO')) {
        this.triggerOwnerSkill(2, derived);
      }
      if (this.justPressed.has('KeyY') && this.devilGiantTimer > 0) {
        this.triggerDevilGiantRoar(derived);
      }
      if (this.justPressed.has('MouseRight') && this.justiceGrabTimer > 0 && this.justiceGrabTarget) {
        this.executeJusticeDestroy();
      }
    }

    // Shark Finisher: Right-Click [RMB] crushes & kills enemy held in hand!
    if (this.justPressed.has('MouseRight') && race === 'shark' && this.sharkGrabTimer > 0 && this.sharkGrabEnemyUid) {
      this.executeSharkNeckCrush();
    }

    // Special Abilities [1-4]
    const abKeys = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
    for (let i = 0; i < 4; i++) {
      if (this.justPressed.has(abKeys[i])) {
        this.triggerAbility(i, derived);
      }
    }

    // Block / Parry (Right click or K when not super admin, disabled while holding Shark/Justice target)
    const holdingSharkTarget = race === 'shark' && this.sharkGrabTimer > 0 && Boolean(this.sharkGrabEnemyUid);
    const holdingJusticeTarget = this.isSuperAdminMode && this.justiceGrabTimer > 0 && Boolean(this.justiceGrabTarget);
    const wantBlock =
      (this.mouseDownRight && !holdingSharkTarget && !holdingJusticeTarget) ||
      (!this.isSuperAdminMode && this.keysHeld.has('KeyK'));
    if (wantBlock && !this.blocking) {
      this.parryWindow = 0.24; // Crisp 240ms perfect parry window
    }
    this.blocking = wantBlock && this.rollTimer <= 0;

    // Facing toward mouse if mouse moved recently, or movement vector
    const worldMouse = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
    if (this.mouseScreenX > 0 && this.mouseScreenY > 0) {
      this.facing = Math.atan2(worldMouse.y - this.state.y, worldMouse.x - this.state.x);
    }

    // Movement vector
    let mx = this.touchMoveX;
    let my = this.touchMoveY;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) my -= 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) my += 1;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) mx -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) mx += 1;

    const mag = Math.hypot(mx, my);
    if (mag > 0.01) {
      mx /= mag;
      my /= mag;
      if (!this.mouseDownLeft && !this.mouseDownRight) {
        this.facing = Math.atan2(my, mx);
      }
    }

    // Dodge Roll [Space]
    if (this.justPressed.has('Space') && this.rollTimer <= 0 && this.rollCooldown <= 0 && this.state.stamina >= 18) {
      this.state.stamina -= 18;
      this.rollTimer = 0.26;
      this.rollCooldown = 0.48;
      this.invulnTimer = 0.3;
      this.rollDirX = mag > 0.1 ? mx : Math.cos(this.facing);
      this.rollDirY = mag > 0.1 ? my : Math.sin(this.facing);
      this.squashX = 1.25;
      this.squashY = 0.78;
      this.spawnBurst(this.state.x, this.state.y + 8, '#cbd5e1', 8, 70);
      audioManager.playWeaponSwing('dagger', false);
    }

    // Attack [Left Mouse or J or F]
    const wantAttack = this.justPressed.has('MouseLeft') || this.justPressed.has('KeyF');
    const wantHeavy = this.keysHeld.has('ShiftLeft') && wantAttack;
    if (wantAttack && this.attackTimer <= 0 && this.rollTimer <= 0) {
      this.startPlayerAttack(derived, wantHeavy);
    }

    // Process active attack
    if (this.attackTimer > 0) {
      this.attackTimer -= dt;
      const progress = 1 - Math.max(0, this.attackTimer / this.attackDuration);
      if (!this.attackDidHit && progress >= 0.38) {
        this.attackDidHit = true;
        this.executePlayerAttackHit(derived);
      }
    }

    // Compute velocity (+35% Rabbit race speed passive!)
    const raceSpeedMult = getRaceSpeedMultiplier(this.state.customization.race);
    let speed = derived.moveSpeed * raceSpeedMult * (this.activeRuneBuff?.kind === 'haste' ? 1.3 : 1);
    const sprinting = this.keysHeld.has('ShiftLeft') && mag > 0.1 && this.state.stamina > 2;
    if (this.state.isMounted && this.state.activeMountId) {
      const m = MOUNTS[this.state.activeMountId];
      speed *= m ? m.speedBonus : 1.5;
      if (sprinting && this.mountStamina > 2) {
        speed *= 1.28;
        this.mountStamina = Math.max(0, this.mountStamina - 18 * dt);
      }
    } else if (sprinting) {
      speed *= 1.38;
      this.state.stamina = Math.max(0, this.state.stamina - 18 * dt);
    }
    if (this.blocking) speed *= 0.55;

    if (this.isSittingOnThrone && (mag > 0.1 || this.justPressed.has('Space'))) {
      this.isSittingOnThrone = false;
      this.notify('Rose from the Royal Golden Throne.');
    }

    if (this.isSittingOnThrone) {
      this.vx = 0;
      this.vy = 0;
      this.facing = Math.PI / 2;
      this.state.x = HEAVEN_THRONE_TILE.tx * TILE_SIZE + 16;
      this.state.y = HEAVEN_THRONE_TILE.ty * TILE_SIZE + 14;
      this.state.hp = Math.min(derived.maxHp, this.state.hp + 35 * dt);
      this.state.mana = Math.min(derived.maxMana, this.state.mana + 35 * dt);
      this.state.stamina = Math.min(derived.maxStamina, this.state.stamina + 35 * dt);
    } else if (this.rollTimer > 0) {
      this.rollTimer -= dt;
      this.vx = this.rollDirX * 360;
      this.vy = this.rollDirY * 360;
    } else {
      this.vx = mx * speed;
      this.vy = my * speed;
    }

    if (!this.isSittingOnThrone) {
      const nextX = this.state.x + this.vx * dt;
      const nextY = this.state.y + this.vy * dt;
      const resolved = resolveCircleTileCollision(nextX, nextY, 10, (tx, ty) => this.getWalkableAt(tx, ty));
      const moved = Math.hypot(resolved.x - this.state.x, resolved.y - this.state.y);
      this.walkDist += moved;
      this.state.x = resolved.x;
      this.state.y = resolved.y;

      if (moved > 0.6 && this.rollTimer <= 0) {
      const tile = this.currentDungeon
        ? 'dungeon_floor'
        : this.coliseumMode
        ? 'sand'
        : getTileAt(Math.floor(this.state.x / TILE_SIZE), Math.floor(this.state.y / TILE_SIZE));
      const surface =
        tile === 'cobble' || tile === 'dungeon_floor' || tile === 'desert_stone'
          ? 'stone'
          : tile === 'bridge' || tile === 'wood_dock'
          ? 'wood'
          : tile === 'sand'
          ? 'sand'
          : tile === 'snow' || tile === 'ice'
          ? 'snow'
          : tile === 'shallow_water' || tile === 'water'
          ? 'water'
          : 'grass';
      audioManager.playFootstep(surface, this.state.isMounted);

      // Devil Giant Towering Footstep Tremors, Shockwaves & Booming Sound
      if (this.isSuperAdminMode && this.devilGiantTimer > 0) {
        this.devilGiantStepDist += moved;
        if (this.devilGiantStepDist >= 34) {
          this.devilGiantStepDist = 0;
          audioManager.playDevilGiantStep();
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.28);
          this.vfxEffects.push({
            kind: 'shockwave',
            x: this.state.x,
            y: this.state.y + 14,
            angle: 0,
            radius: 48,
            life: 0.28,
            maxLife: 0.28,
            color: '#dc2626',
            color2: '#090d16',
          });
          this.spawnBurst(this.state.x, this.state.y + 14, '#ef4444', 10, 125);
        }
      }

      // Mounted Gallop Dust & Royal/Nightmare Hoof Sparks
      if (this.state.isMounted) {
        this.agentGallopTimer += dt;
        if (this.agentGallopTimer >= 0.08) {
          this.agentGallopTimer = 0;
          const m = this.state.activeMountId ? MOUNTS[this.state.activeMountId] : null;
          const sparkCol =
            m?.id === 'obsidian_nightmare'
              ? '#f97316'
              : m?.kind === 'royal_horse'
              ? '#fde047'
              : m?.kind === 'dragon'
              ? '#ef4444'
              : '#d6d3d1';
          this.spawnParticle(
            this.state.x - Math.cos(this.facing) * 14 + (Math.random() - 0.5) * 10,
            this.state.y + 16,
            -Math.cos(this.facing) * 40 + (Math.random() - 0.5) * 24,
            -12 - Math.random() * 18,
            0.38,
            m?.kind === 'royal_horse' || m?.id === 'obsidian_nightmare' ? 3.5 : 2.5,
            sparkCol
          );
        }
      }
    }
    }
  }

  private startPlayerAttack(derived: ReturnType<typeof computeDerivedStats>, isHeavy: boolean): void {
    const wep = this.state.equipment.mainWeapon ? ITEMS[this.state.equipment.mainWeapon.itemId] : null;
    const cat = wep?.weaponCategory || 'shortsword';
    const infMana = this.activePermissions.includes('infinite_mana');
    const staminaCost = isHeavy ? 20 : 8;
    if (this.state.stamina < staminaCost && !cat.includes('staff')) {
      this.notify('Low Stamina!');
      return;
    }
    if (cat.includes('staff') && wep?.stats?.manaCost && !infMana) {
      if (this.state.mana < wep.stats.manaCost) {
        this.notify('Insufficient Mana!');
        return;
      }
      this.state.mana -= wep.stats.manaCost;
    } else if (!cat.includes('staff')) {
      this.state.stamina = Math.max(0, this.state.stamina - staminaCost);
    }

    this.attackIsHeavy = isHeavy;
    this.attackDuration = (isHeavy ? 0.42 : 0.27) / derived.attackSpeed;
    this.attackTimer = this.attackDuration;
    this.attackDidHit = false;
    this.comboStep = (this.comboStep + 1) % 3;
    this.squashX = 1.14;
    this.squashY = 0.88;
    audioManager.playWeaponSwing(cat, isHeavy);
  }

  private executePlayerAttackHit(derived: ReturnType<typeof computeDerivedStats>): void {
    const wep = this.state.equipment.mainWeapon ? ITEMS[this.state.equipment.mainWeapon.itemId] : null;
    const cat = wep?.weaponCategory || 'shortsword';
    const furyMult = this.activeRuneBuff?.kind === 'fury' ? 1.45 : 1;
    const pvpActive = Boolean(this.activeServer && (this.activeServer.rules.pvpEnabled || this.activeServer.rules.mode === 'pvp'));

    // Ranged Bow / Crossbow / Magic Staff launches projectile!
    if (cat === 'shortbow' || cat === 'longbow' || cat === 'crossbow' || cat.includes('staff')) {
      const speed = cat.includes('staff') ? 410 : 510;
      const col = wep?.colorPrimary || '#fde047';
      const col2 = wep?.colorSecondary || '#ffffff';
      this.projectiles.push({
        fromPlayer: true,
        x: this.state.x + Math.cos(this.facing) * 18,
        y: this.state.y + Math.sin(this.facing) * 18,
        vx: Math.cos(this.facing) * speed,
        vy: Math.sin(this.facing) * speed,
        damage: derived.attackDamage * furyMult * (this.attackIsHeavy ? 1.45 : 1),
        radius: cat.includes('staff') ? 9 : 6,
        life: 1.2,
        color: col,
        element: wep?.element || 'physical',
      });
      this.vfxEffects.push({
        kind: 'shockwave',
        x: this.state.x + Math.cos(this.facing) * 20,
        y: this.state.y + Math.sin(this.facing) * 20,
        angle: this.facing,
        radius: 22,
        life: 0.22,
        maxLife: 0.22,
        color: col,
        color2: col2,
      });
      if (pvpActive) {
        realmSocket.sendPvpVfx({
          kind: 'shockwave',
          x: this.state.x + Math.cos(this.facing) * 20,
          y: this.state.y + Math.sin(this.facing) * 20,
          angle: this.facing,
          radius: 22,
          color: col,
          color2: col2,
        });
      }
      this.spawnBurst(
        this.state.x + Math.cos(this.facing) * 20,
        this.state.y + Math.sin(this.facing) * 20,
        col,
        9,
        120
      );
      return;
    }

    // Melee arc hit detection + Dramatic Sweeping Slash Crescent Show!
    const isGiant = this.isSuperAdminMode && this.devilGiantTimer > 0;
    const range = derived.weaponRange + (this.attackIsHeavy ? 16 : 0) + (isGiant ? 28 : 0);
    const arcCol = isGiant ? '#dc2626' : wep?.colorPrimary || '#e2e8f0';
    const arcCol2 = isGiant ? '#fde047' : wep?.colorSecondary || '#fde047';
    const vfxKind: VfxEffect['kind'] =
      cat === 'spear' || cat === 'halberd' || cat === 'dagger' ? 'thrust_cone' : 'slash_arc';

    this.vfxEffects.push({
      kind: vfxKind,
      x: this.state.x,
      y: this.state.y - (isGiant ? 10 : 4),
      angle: this.facing,
      radius: vfxKind === 'thrust_cone' ? range + 14 : range + 10,
      life: this.attackIsHeavy ? 0.3 : 0.22,
      maxLife: this.attackIsHeavy ? 0.3 : 0.22,
      color: arcCol,
      color2: arcCol2,
      sweepDir: this.comboStep % 2 === 0 ? 1 : -1,
      isHeavy: this.attackIsHeavy || isGiant,
    });
    if (isGiant) {
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.22);
    }

    if (pvpActive) {
      realmSocket.sendPvpVfx({
        kind: vfxKind,
        x: this.state.x,
        y: this.state.y - 4,
        angle: this.facing,
        radius: range + 12,
        color: arcCol,
        color2: arcCol2,
        isHeavy: this.attackIsHeavy,
      });
      realmSocket.sendPvpAttack({
        x: this.state.x,
        y: this.state.y,
        facing: this.facing,
        range: range + 16,
        damage: derived.attackDamage * furyMult * (this.attackIsHeavy ? 1.35 : 1),
        isHeavy: this.attackIsHeavy,
        isAoE: false,
        critChance: derived.critChance,
        critMult: derived.critMultiplier,
        element: wep?.element || 'physical',
        weaponId: wep?.id,
      });
    }

    if (this.attackIsHeavy) {
      this.vfxEffects.push({
        kind: 'shockwave',
        x: this.state.x + Math.cos(this.facing) * 28,
        y: this.state.y + Math.sin(this.facing) * 28,
        angle: 0,
        radius: range * 0.9,
        life: 0.3,
        maxLife: 0.3,
        color: arcCol2,
        color2: '#ffffff',
      });
    }

    for (let i = -4; i <= 4; i++) {
      const ang = this.facing + i * 0.22;
      this.spawnParticle(
        this.state.x + Math.cos(ang) * (range * 0.8),
        this.state.y + Math.sin(ang) * (range * 0.8),
        Math.cos(ang) * 75,
        Math.sin(ang) * 75,
        0.24,
        4,
        arcCol
      );
    }

    let hitAny = false;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const dx = e.x - this.state.x;
      const dy = e.y - this.state.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= range + e.size) {
        const angDiff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - this.facing), Math.cos(Math.atan2(dy, dx) - this.facing)));
        if (angDiff <= 1.35 || dist < 26) {
          this.damageEnemy(e, derived.attackDamage * furyMult, derived.critChance, derived.critMultiplier, this.attackIsHeavy, false);
          hitAny = true;
        }
      }
    }

    // Also allow player to fight hostile PvP Fighter world souls & Heaven Arena PvP Bots
    if (!this.currentDungeon && !this.coliseumMode) {
      const wid = this.getWorldId();
      const myId = getClientOwnerId();
      for (const ag of this.worldAgents) {
        if (ag.worldId !== wid || ag.combatState === 'reviving' || ag.guardOwnerId === myId) continue;
        if (ag.brainMode !== 'pvp_hunt') continue;
        const dx = ag.x - this.state.x;
        const dy = ag.y - this.state.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= range + 16) {
          const angDiff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - this.facing), Math.cos(Math.atan2(dy, dx) - this.facing)));
          if (angDiff <= 1.35 || dist < 26) {
            this.damageHostileWorldAgent(ag, derived.attackDamage * furyMult, derived.critChance, derived.critMultiplier, this.attackIsHeavy);
            hitAny = true;
          }
        }
      }
      if (wid === 'heaven') {
        for (const bot of this.heavenArenaBots) {
          if (bot.hp <= 0 || bot.reviveTimer > 0) continue;
          const dx = bot.x - this.state.x;
          const dy = bot.y - this.state.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= range + 18) {
            const angDiff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - this.facing), Math.cos(Math.atan2(dy, dx) - this.facing)));
            if (angDiff <= 1.35 || dist < 26) {
              this.damageHeavenArenaBot(bot, derived.attackDamage * furyMult, derived.critChance, derived.critMultiplier, this.attackIsHeavy);
              hitAny = true;
            }
          }
        }
      }
    }

    if (hitAny && this.attackIsHeavy) {
      this.hitstopTimer = 0.045;
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.32);
    }
  }

  public triggerAbility(slotIdx: number, derived?: ReturnType<typeof computeDerivedStats>): void {
    const abId = this.state.equippedAbilities[slotIdx];
    const ab = ABILITIES[abId];
    if (!ab) return;
    if (this.abilityCooldowns[slotIdx] > 0) return;
    const infMana = this.activePermissions.includes('infinite_mana');
    if ((!infMana && this.state.mana < ab.manaCost) || this.state.stamina < ab.staminaCost) {
      this.notify('Not enough Mana or Stamina!');
      return;
    }

    const stats = derived || computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
    if (!infMana) this.state.mana -= ab.manaCost;
    this.state.stamina -= ab.staminaCost;
    this.abilityCooldowns[slotIdx] = infMana ? Math.min(1.5, ab.cooldown) : ab.cooldown;

    audioManager.playAbility(ab.school);
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.42);
    this.squashX = 1.22;
    this.squashY = 0.82;

    if (ab.id === 'whirlwind_cleave') {
      // Twin 360-degree rotating blade tempest rings!
      this.vfxEffects.push({
        kind: 'whirlwind',
        x: this.state.x,
        y: this.state.y,
        angle: this.facing,
        radius: ab.radius,
        life: 0.48,
        maxLife: 0.48,
        color: '#fbbf24',
        color2: '#f8fafc',
      });
      this.vfxEffects.push({
        kind: 'shockwave',
        x: this.state.x,
        y: this.state.y,
        angle: 0,
        radius: ab.radius * 1.1,
        life: 0.38,
        maxLife: 0.38,
        color: '#fde047',
        color2: '#ffffff',
      });
    } else if (ab.id === 'firestorm') {
      // Erupting circle of 8 towering Flame Pillars + blazing shockwave!
      this.vfxEffects.push({
        kind: 'shockwave',
        x: this.state.x,
        y: this.state.y,
        angle: 0,
        radius: ab.radius * 1.15,
        life: 0.46,
        maxLife: 0.46,
        color: '#f97316',
        color2: '#fef08a',
      });
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2;
        const r = ab.radius * 0.65;
        this.vfxEffects.push({
          kind: 'fire_pillar',
          x: this.state.x + Math.cos(ang) * r,
          y: this.state.y + Math.sin(ang) * r,
          angle: ang,
          radius: 26,
          life: 0.56,
          maxLife: 0.56,
          color: '#f97316',
          color2: '#fde047',
        });
      }
    } else if (ab.id === 'frost_nova') {
      // 10 jagged Glacial Crystal Spikes + frost shockwave!
      this.vfxEffects.push({
        kind: 'shockwave',
        x: this.state.x,
        y: this.state.y,
        angle: 0,
        radius: ab.radius * 1.1,
        life: 0.44,
        maxLife: 0.44,
        color: '#38bdf8',
        color2: '#e0f2fe',
      });
      for (let k = 0; k < 10; k++) {
        const ang = (k / 10) * Math.PI * 2;
        const r = ab.radius * 0.68;
        this.vfxEffects.push({
          kind: 'ice_spike',
          x: this.state.x + Math.cos(ang) * r,
          y: this.state.y + Math.sin(ang) * r,
          angle: ang,
          radius: 30,
          life: 0.58,
          maxLife: 0.58,
          color: '#38bdf8',
          color2: '#ffffff',
        });
      }
    } else if (ab.id === 'chain_lightning') {
      // Branching jagged Purple-Gold Lightning Bolts chaining across enemies (or storm starburst)!
      const targets = this.enemies
        .filter((e) => e.state !== 'dead' && Math.hypot(e.x - this.state.x, e.y - this.state.y) <= ab.radius + 50)
        .slice(0, 5);
      if (targets.length > 0) {
        let prevX = this.state.x;
        let prevY = this.state.y;
        for (const t of targets) {
          this.spawnLightningBolt(prevX, prevY, t.x, t.y, '#c084fc', '#fde047');
          prevX = t.x;
          prevY = t.y;
        }
      } else {
        for (let k = 0; k < 5; k++) {
          const ang = this.facing + ((k - 2) * 0.55);
          this.spawnLightningBolt(
            this.state.x,
            this.state.y,
            this.state.x + Math.cos(ang) * (ab.radius * 0.9),
            this.state.y + Math.sin(ang) * (ab.radius * 0.9),
            '#c084fc',
            '#fde047'
          );
        }
      }
      this.vfxEffects.push({
        kind: 'shockwave',
        x: this.state.x,
        y: this.state.y,
        angle: 0,
        radius: ab.radius,
        life: 0.36,
        maxLife: 0.36,
        color: '#a855f7',
        color2: '#fde047',
      });
    } else if (ab.id === 'shadow_blink') {
      const worldMouse = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
      const ang = this.mouseScreenX > 0 ? Math.atan2(worldMouse.y - this.state.y, worldMouse.x - this.state.x) : this.facing;
      const startX = this.state.x;
      const startY = this.state.y;
      const dest = resolveCircleTileCollision(
        this.state.x + Math.cos(ang) * 140,
        this.state.y + Math.sin(ang) * 140,
        10,
        (tx, ty) => this.getWalkableAt(tx, ty)
      );
      for (let s = 0; s < 4; s++) {
        const t = s / 4;
        this.vfxEffects.push({
          kind: 'afterimage',
          x: startX + (dest.x - startX) * t,
          y: startY + (dest.y - startY) * t,
          angle: ang,
          radius: 16,
          life: 0.36 - s * 0.04,
          maxLife: 0.36,
          color: '#7c3aed',
          color2: '#e879f9',
        });
      }
      this.state.x = dest.x;
      this.state.y = dest.y;
    } else if (ab.id === 'sacred_aegis') {
      const heal = Math.round(stats.maxHp * 0.35);
      this.state.hp = Math.min(stats.maxHp, this.state.hp + heal);
      this.spawnText(this.state.x, this.state.y - 26, `+${heal} HP`, '#4ade80', 1.25);
      this.vfxEffects.push({
        kind: 'holy_beam',
        x: this.state.x,
        y: this.state.y,
        angle: 0,
        radius: ab.radius,
        life: 0.65,
        maxLife: 0.65,
        color: '#fde047',
        color2: '#4ade80',
      });
    }

    this.spawnBurst(this.state.x, this.state.y, ab.color, 34, 240);

    const furyMult = this.activeRuneBuff?.kind === 'fury' ? 1.45 : 1;
    if (this.activeServer && (this.activeServer.rules.pvpEnabled || this.activeServer.rules.mode === 'pvp')) {
      realmSocket.sendPvpVfx({
        kind: ab.id === 'whirlwind_cleave' ? 'whirlwind' : ab.id === 'sacred_aegis' ? 'holy_beam' : 'shockwave',
        x: this.state.x,
        y: this.state.y,
        angle: this.facing,
        radius: ab.radius,
        color: ab.color,
        color2: '#ffffff',
        isHeavy: true,
      });
      realmSocket.sendPvpAttack({
        x: this.state.x,
        y: this.state.y,
        facing: this.facing,
        range: ab.radius + 16,
        damage: stats.attackDamage * ab.damageMult * furyMult,
        isHeavy: true,
        isAoE: true,
        critChance: stats.critChance,
        critMult: stats.critMultiplier,
        element: ab.school,
        weaponId: this.state.equipment.mainWeapon?.itemId,
      });
    }

    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      if (Math.hypot(e.x - this.state.x, e.y - this.state.y) <= ab.radius + e.size) {
        this.damageEnemy(e, stats.attackDamage * ab.damageMult * furyMult, stats.critChance, stats.critMultiplier, true, false);
      }
    }
    if (!this.currentDungeon && !this.coliseumMode) {
      const wid = this.getWorldId();
      const myId = getClientOwnerId();
      for (const ag of this.worldAgents) {
        if (ag.worldId !== wid || ag.combatState === 'reviving' || ag.guardOwnerId === myId) continue;
        if (ag.brainMode !== 'pvp_hunt') continue;
        if (Math.hypot(ag.x - this.state.x, ag.y - this.state.y) <= ab.radius + 16) {
          this.damageHostileWorldAgent(ag, stats.attackDamage * ab.damageMult * furyMult, stats.critChance, stats.critMultiplier, true);
        }
      }
      if (wid === 'heaven') {
        for (const bot of this.heavenArenaBots) {
          if (bot.hp <= 0 || bot.reviveTimer > 0) continue;
          if (Math.hypot(bot.x - this.state.x, bot.y - this.state.y) <= ab.radius + 18) {
            this.damageHeavenArenaBot(bot, stats.attackDamage * ab.damageMult * furyMult, stats.critChance, stats.critMultiplier, true);
          }
        }
      }
    }
    this.emitHud(true);
  }

  public getPlayerRace(): PlayerRace {
    return this.state.customization.race || 'human';
  }

  public triggerRaceSkill(slotIdx: 0 | 1 | 2 = 0, derived?: ReturnType<typeof computeDerivedStats>): void {
    const race = this.getPlayerRace();
    const info = RACE_ADVANTAGES[race];
    const skillDef = info.skills[slotIdx];
    if (!skillDef) return;

    if (this.raceCooldowns[slotIdx] > 0) {
      this.notify(`${skillDef.name} cooling down (${this.raceCooldowns[slotIdx].toFixed(1)}s)`);
      return;
    }

    const stats = derived || computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
    const infMana = this.activePermissions.includes('infinite_mana');
    const cd = infMana ? Math.min(2, skillDef.cooldown) : skillDef.cooldown;

    if (race === 'human') {
      if (slotIdx === 0) {
        this.raceCooldowns[0] = cd;
        this.castHeavenBirds();
      } else {
        this.raceCooldowns[1] = cd;
        this.castLightningRain();
      }
    } else if (race === 'rabbit') {
      this.raceCooldowns[0] = cd;
      this.rabbitShockTimer = 3.0;
      this.rabbitShockTick = 0;
      audioManager.playRabbitBlueShock();
      this.spawnBurst(this.state.x, this.state.y, '#38bdf8', 22, 190);
      this.spawnText(this.state.x, this.state.y - 30, 'BLUE SHOCK SURGE!', '#38bdf8', 1.2);
      this.notify('Rabbit Blue Shock Surge active for 3 seconds!');
    } else if (race === 'shark') {
      this.castSharkGrab(cd);
    } else if (race === 'devil') {
      if (slotIdx === 0) {
        this.raceCooldowns[0] = cd;
        this.castDevilDeathHole(stats);
      } else if (slotIdx === 1) {
        this.raceCooldowns[1] = cd;
        this.castDevilGate();
      } else {
        this.raceCooldowns[2] = cd;
        this.castInfernoTeleport();
      }
    }
    this.emitHud(true);
  }

  private castHeavenBirds(): void {
    audioManager.playHeavenBirds();
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.38);
    this.squashX = 1.18;
    this.squashY = 0.85;

    const living = this.enemies
      .filter((e) => e.state !== 'dead' && Math.hypot(e.x - this.state.x, e.y - this.state.y) <= 340)
      .sort((a, b) => Math.hypot(a.x - this.state.x, a.y - this.state.y) - Math.hypot(b.x - this.state.x, b.y - this.state.y))
      .slice(0, 7);

    if (living.length > 0) {
      living.forEach((e, idx) => {
        const dropOffset = 250 + idx * 18;
        this.heavenBirds.push({
          x: e.x + (Math.random() - 0.5) * 18,
          y: e.y - dropOffset,
          targetX: e.x,
          targetY: e.y,
          startY: e.y - dropOffset,
          targetEnemyUid: e.uid,
          progress: 0,
          speed: 2.35,
          hit: false,
        });
      });
    } else {
      for (let k = 0; k < 6; k++) {
        const ang = this.facing + (k - 2.5) * 0.36;
        const dist = 70 + (k % 3) * 45;
        const tx = this.state.x + Math.cos(ang) * dist;
        const ty = this.state.y + Math.sin(ang) * dist;
        const dropOffset = 245 + k * 14;
        this.heavenBirds.push({
          x: tx,
          y: ty - dropOffset,
          targetX: tx,
          targetY: ty,
          startY: ty - dropOffset,
          progress: 0,
          speed: 2.4,
          hit: false,
        });
      }
    }

    this.spawnText(this.state.x, this.state.y - 32, 'HEAVEN BIRDS!', '#fde047', 1.28);
    this.notify('Human Skill: Heaven Birds descend from the sky!');
  }

  private castLightningRain(): void {
    this.lightningRainTimer = 3.0;
    this.lightningRainTick = 0;
    audioManager.playLightningRainBolt();
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.35);
    this.vfxEffects.push({
      kind: 'shockwave',
      x: this.state.x,
      y: this.state.y,
      angle: 0,
      radius: 220,
      life: 0.4,
      maxLife: 0.4,
      color: '#facc15',
      color2: '#fef9c3',
    });
    this.spawnText(this.state.x, this.state.y - 32, 'LIGHTNING RAIN (3s)!', '#fde047', 1.25);
    this.notify('Human Skill: Yellow Lightning Rain raging for 3 seconds!');
  }

  private castSharkGrab(cooldown: number): void {
    // Search nearest living enemy within generous Shark catch reach
    let best: EnemyInstance | null = null;
    let bestDist = 195;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const d = Math.hypot(e.x - this.state.x, e.y - this.state.y);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }

    audioManager.playSharkGrab();
    if (!best) {
      // Swift water lunge forward if no enemy close
      const dest = resolveCircleTileCollision(
        this.state.x + Math.cos(this.facing) * 65,
        this.state.y + Math.sin(this.facing) * 65,
        10,
        (tx, ty) => this.getWalkableAt(tx, ty)
      );
      this.state.x = dest.x;
      this.state.y = dest.y;
      this.spawnBurst(this.state.x, this.state.y, '#0ea5e9', 16, 150);
      this.raceCooldowns[0] = 1.5;
      this.notify('No enemy in Shark Catch reach — lunged forward!');
      return;
    }

    // Snap swiftly to caught enemy & hold in hands for 3.5 seconds!
    this.raceCooldowns[0] = cooldown;
    this.sharkGrabEnemyUid = best.uid;
    this.sharkGrabTimer = 3.5;
    best.state = 'stagger';
    best.stateTimer = 0.5;
    best.telegraphRadius = undefined;

    const handX = this.state.x + Math.cos(this.facing) * 24;
    const handY = this.state.y + Math.sin(this.facing) * 24 - 4;
    best.x = handX;
    best.y = handY;

    this.vfxEffects.push({
      kind: 'shockwave',
      x: handX,
      y: handY,
      angle: 0,
      radius: 46,
      life: 0.3,
      maxLife: 0.3,
      color: '#38bdf8',
      color2: '#ffffff',
    });
    this.spawnBurst(handX, handY, '#38bdf8', 18, 160);
    this.spawnText(handX, handY - 24, `CAUGHT! [RMB] CRUSH`, '#38bdf8', 1.18);
    this.notify(`Caught ${best.name} in your hands! Right-Click [RMB] within 3.5s to destroy their neck!`);
  }

  public executeSharkNeckCrush(): void {
    const target = this.enemies.find((e) => e.uid === this.sharkGrabEnemyUid && e.state !== 'dead');
    this.sharkGrabTimer = 0;
    this.sharkGrabEnemyUid = null;
    if (!target) return;

    audioManager.playSharkNeckCrush();
    this.hitstopTimer = 0.065;
    this.shakeTrauma = 0.88;
    this.squashX = 1.28;
    this.squashY = 0.76;

    this.vfxEffects.push({
      kind: 'shockwave',
      x: target.x,
      y: target.y,
      angle: 0,
      radius: 75,
      life: 0.35,
      maxLife: 0.35,
      color: '#dc2626',
      color2: '#38bdf8',
    });
    this.spawnBurst(target.x, target.y, '#ef4444', 32, 240);
    this.spawnBurst(target.x, target.y, '#f8fafc', 16, 170);
    this.spawnText(target.x, target.y - target.size - 16, 'NECK DESTROYED!', '#f87171', 1.35);

    target.hp = 0;
    this.handleEnemyDefeat(target);
    this.notify(`Destroyed ${target.name}'s neck!`);
    this.emitHud(true);
  }

  private castDevilDeathHole(derived: ReturnType<typeof computeDerivedStats>): void {
    const worldMouse = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
    const hasMouse = this.mouseScreenX > 0 && this.mouseScreenY > 0;
    const ang = hasMouse
      ? Math.atan2(worldMouse.y - this.state.y, worldMouse.x - this.state.x)
      : this.facing;
    const dist = hasMouse
      ? Math.min(180, Math.max(48, Math.hypot(worldMouse.x - this.state.x, worldMouse.y - this.state.y)))
      : 92;
    const cx = this.state.x + Math.cos(ang) * dist;
    const cy = this.state.y + Math.sin(ang) * dist;

    audioManager.playDevilDeathHole(false);
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.52);
    this.squashX = 1.18;
    this.squashY = 0.84;

    this.deathHoles.push({
      x: cx,
      y: cy,
      radius: 132,
      life: 4.0,
      maxLife: 4.0,
      tickTimer: 0.02,
    });
    this.spawnBurst(cx, cy, '#dc2626', 28, 200);
    this.spawnBurst(cx, cy, '#090d16', 18, 130);
    this.spawnText(cx, cy - 28, 'DEATH HOLE!', '#ef4444', 1.3);
    this.notify('Devil Death Hole unleashed!');

    // Initial shockwave pulse
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      if (Math.hypot(e.x - cx, e.y - cy) <= 132 + e.size) {
        this.damageEnemy(e, derived.attackDamage * 1.6, derived.critChance, derived.critMultiplier, true, false);
      }
    }
  }

  private castDevilGate(): void {
    audioManager.playDevilGateSummon();
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.7);
    this.squashX = 1.22;
    this.squashY = 0.8;

    const gx = this.state.x + Math.cos(this.facing) * 75;
    const gy = this.state.y + Math.sin(this.facing) * 75;

    this.vfxEffects.push({
      kind: 'shockwave',
      x: gx,
      y: gy,
      angle: 0,
      radius: 140,
      life: 0.6,
      maxLife: 0.6,
      color: '#dc2626',
      color2: '#090d16',
    });
    this.spawnBurst(gx, gy, '#dc2626', 35, 220);
    this.spawnBurst(gx, gy, '#f87171', 20, 160);
    this.spawnText(gx, gy - 36, 'DEVIL GATE [1890 DMG]!', '#ef4444', 1.4);
    this.notify('Devil Gate opened! Undead zombies swarm and deal 1890 damage!');

    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      if (Math.hypot(e.x - gx, e.y - gy) <= 160 + e.size) {
        e.hp = Math.max(0, e.hp - 1890);
        this.hitstopTimer = 0.08;
        this.spawnText(e.x, e.y - e.size - 12, '1890', '#ef4444', 1.35);
        if (e.hp <= 0) {
          this.handleEnemyDefeat(e);
        }
      }
    }
  }

  private castInfernoTeleport(): void {
    audioManager.playInfernoExplosion();
    this.shakeTrauma = 1.0;
    this.squashX = 1.35;
    this.squashY = 0.72;

    let target = this.enemies.find((e) => e.state !== 'dead' && Math.hypot(e.x - this.state.x, e.y - this.state.y) <= 220);
    const tx = target ? target.x : this.state.x + Math.cos(this.facing) * 90;
    const ty = target ? target.y : this.state.y + Math.sin(this.facing) * 90;

    this.vfxEffects.push({
      kind: 'shockwave',
      x: tx,
      y: ty,
      angle: 0,
      radius: 180,
      life: 0.7,
      maxLife: 0.7,
      color: '#991b1b',
      color2: '#ef4444',
    });
    this.spawnBurst(tx, ty, '#ef4444', 45, 260);
    this.spawnBurst(tx, ty, '#090d16', 25, 180);
    this.spawnText(tx, ty - 40, 'INFERNO EXECUTION (1890)!', '#f87171', 1.45);
    this.notify('Teleported to Inferno World and executed target for 1890 damage!');

    if (target) {
      target.hp = Math.max(0, target.hp - 1890);
      this.hitstopTimer = 0.12;
      this.spawnText(target.x, target.y - target.size - 20, '-1890', '#dc2626', 1.5);
      if (target.hp <= 0) {
        this.handleEnemyDefeat(target);
      }
    } else {
      for (const e of this.enemies) {
        if (e.state === 'dead') continue;
        if (Math.hypot(e.x - this.state.x, e.y - this.state.y) <= 220) {
          e.hp = Math.max(0, e.hp - 1890);
          if (e.hp <= 0) {
            this.handleEnemyDefeat(e);
          }
        }
      }
    }
  }

  // === EXCLUSIVE OWNER SKILLS (shfshfhussain@gmail.com ONLY) ===

  private showOwnerKillBanner(
    style: 'scary' | 'nuke',
    title: string,
    subtitle: string,
    stats?: { enemies: number; bots: number; players: number }
  ): void {
    this.ownerBannerSeq += 1;
    this.ownerKillBanner = {
      id: this.ownerBannerSeq,
      style,
      title,
      subtitle,
      stats,
    };
    this.ownerKillBannerTimer = style === 'nuke' ? 5.5 : 4.2;
    this.emitHud(true);
  }

  public triggerOwnerSkill(slotIdx: 0 | 1 | 2, derived?: ReturnType<typeof computeDerivedStats>): void {
    if (!this.isSuperAdminMode) return;
    const stats = derived || computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
    const names = ['Justice [K]', 'Nuke [L]', 'Devil Giant [O]'] as const;

    if (this.ownerCooldowns[slotIdx] > 0) {
      this.notify(`${names[slotIdx]} cooling down (${this.ownerCooldowns[slotIdx].toFixed(1)}s)`);
      return;
    }

    if (slotIdx === 0) {
      this.castJusticeGrab();
    } else if (slotIdx === 1) {
      this.ownerCooldowns[1] = 10;
      this.castNukeExplosion();
    } else {
      this.ownerCooldowns[2] = 20;
      this.activateDevilGiant(stats);
    }
    this.emitHud(true);
  }

  private castJusticeGrab(): void {
    const wid = this.getWorldId();
    const myId = getClientOwnerId();
    let bestKind: 'enemy' | 'agent' | 'player' | null = null;
    let bestId = '';
    let bestName = '';
    let bestDist = 260;

    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const d = Math.hypot(e.x - this.state.x, e.y - this.state.y);
      if (d < bestDist) {
        bestDist = d;
        bestKind = 'enemy';
        bestId = e.uid;
        bestName = e.name;
      }
    }

    if (!this.currentDungeon && !this.coliseumMode) {
      for (const ag of this.worldAgents) {
        if (ag.worldId !== wid || ag.combatState === 'reviving' || ag.guardOwnerId === myId) continue;
        const d = Math.hypot(ag.x - this.state.x, ag.y - this.state.y);
        if (d < bestDist) {
          bestDist = d;
          bestKind = 'agent';
          bestId = ag.id;
          bestName = ag.name;
        }
      }
    }

    if (this.activeServer) {
      for (const rp of this.remotePlayers) {
        if (rp.clientId === myId || (rp.worldId || 'mortal') !== wid) continue;
        const d = Math.hypot(rp.x - this.state.x, rp.y - this.state.y);
        if (d < bestDist) {
          bestDist = d;
          bestKind = 'player';
          bestId = rp.clientId;
          bestName = rp.name;
        }
      }
    }

    audioManager.playJusticeGrab();
    if (!bestKind) {
      this.spawnBurst(this.state.x + Math.cos(this.facing) * 32, this.state.y, '#c084fc', 16, 150);
      this.notify('Justice [K]: No enemy, bot, or player within grasp range!');
      return;
    }

    this.ownerCooldowns[0] = 5;
    this.justiceGrabTimer = 4.5;
    this.justiceGrabTarget = { kind: bestKind, id: bestId, name: bestName };

    const handX = this.state.x + Math.cos(this.facing) * 28;
    const handY = this.state.y + Math.sin(this.facing) * 28 - 8;

    if (bestKind === 'enemy') {
      const en = this.enemies.find((e) => e.uid === bestId);
      if (en) {
        en.state = 'stagger';
        en.stateTimer = 0.6;
        en.telegraphRadius = undefined;
        en.x = handX;
        en.y = handY;
      }
    } else if (bestKind === 'agent') {
      const ag = this.worldAgents.find((a) => a.id === bestId);
      if (ag) {
        ag.x = handX;
        ag.y = handY;
        ag.speechBubble = 'Locked by Justice!';
        ag.speechTimer = 2.0;
      }
    }

    this.vfxEffects.push({
      kind: 'shockwave',
      x: handX,
      y: handY,
      angle: 0,
      radius: 56,
      life: 0.35,
      maxLife: 0.35,
      color: '#c084fc',
      color2: '#dc2626',
    });
    this.spawnBurst(handX, handY, '#c084fc', 20, 175);
    this.spawnBurst(handX, handY, '#dc2626', 14, 130);
    this.spawnText(handX, handY - 28, 'JUSTICE LOCK! [RMB] DESTROY', '#ef4444', 1.2);
    this.notify(`Justice Locked ${bestName} by the neck! Right-Click [RMB] to DESTROY!`);
  }

  public executeJusticeDestroy(): void {
    if (!this.isSuperAdminMode || !this.justiceGrabTarget) return;
    const targetInfo = this.justiceGrabTarget;
    this.justiceGrabTimer = 0;
    this.justiceGrabTarget = null;

    let impactX = this.state.x + Math.cos(this.facing) * 32;
    let impactY = this.state.y + Math.sin(this.facing) * 32 - 8;

    if (targetInfo.kind === 'enemy') {
      const en = this.enemies.find((e) => e.uid === targetInfo.id && e.state !== 'dead');
      if (en) {
        impactX = en.x;
        impactY = en.y;
        en.hp = 0;
        this.handleEnemyDefeat(en);
      }
    } else if (targetInfo.kind === 'agent') {
      const ag = this.worldAgents.find((a) => a.id === targetInfo.id);
      if (ag) {
        impactX = ag.x;
        impactY = ag.y;
        ag.hp = 0;
        ag.hitFlash = 0.2;
        this.gainXp(120 + Math.round(ag.level * 6));
        this.state.gold += 60 + Math.round(ag.level * 2);
      }
    } else if (targetInfo.kind === 'player' && this.activeServer) {
      const rp = this.remotePlayers.find((p) => p.clientId === targetInfo.id);
      if (rp) {
        impactX = rp.x;
        impactY = rp.y;
      }
      realmSocket.sendPvpAttack({
        x: impactX,
        y: impactY,
        facing: this.facing,
        range: 260,
        damage: 999999,
        isHeavy: true,
        isAoE: true,
        critChance: 1,
        critMult: 2,
        element: 'shadow',
        isOwnerSkill: 'justice',
      });
      realmSocket.sendPvpVfx({
        kind: 'shockwave',
        x: impactX,
        y: impactY,
        angle: 0,
        radius: 135,
        color: '#dc2626',
        color2: '#090d16',
        isHeavy: true,
        label: 'KILLED BY OWNER',
      });
    }

    audioManager.playJusticeDestroy();
    this.hitstopTimer = 0.085;
    this.shakeTrauma = 1.0;
    this.squashX = 1.32;
    this.squashY = 0.72;

    this.vfxEffects.push({
      kind: 'shockwave',
      x: impactX,
      y: impactY,
      angle: 0,
      radius: 115,
      life: 0.5,
      maxLife: 0.5,
      color: '#dc2626',
      color2: '#c084fc',
    });
    this.spawnBurst(impactX, impactY, '#dc2626', 44, 280);
    this.spawnBurst(impactX, impactY, '#090d16', 28, 190);
    this.spawnBurst(impactX, impactY, '#c084fc', 18, 220);

    // Scary Horror Typography in World + On-Screen Banner!
    this.spawnText(impactX, impactY - 34, 'KILLED BY OWNER', '#ef4444', 1.45, 'scary', 3.2);
    this.showOwnerKillBanner('scary', 'KILLED BY OWNER', `${targetInfo.name} was destroyed by Justice`);
    this.notify(`JUSTICE: ${targetInfo.name} WAS KILLED BY OWNER!`);
    this.emitHud(true);
  }

  private castNukeExplosion(): void {
    const wid = this.getWorldId();
    const myId = getClientOwnerId();
    const blastRadius = 1500;
    const cx = this.state.x;
    const cy = this.state.y;

    audioManager.playNukeExplosion();
    this.nukeFlashTimer = 0.85;
    this.hitstopTimer = 0.1;
    this.shakeTrauma = 1.0;
    this.squashX = 1.35;
    this.squashY = 0.7;

    let enemiesKilled = 0;
    let botsKilled = 0;
    let playersKilled = 0;

    // 1. Destroy all living Enemies within massive world blast radius
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      if (Math.hypot(e.x - cx, e.y - cy) <= blastRadius) {
        e.hp = 0;
        this.handleEnemyDefeat(e);
        enemiesKilled += 1;
      }
    }

    // 2. Destroy Bots (World Agents + Heaven Arena Bots) in current world within blast radius
    if (!this.currentDungeon && !this.coliseumMode) {
      for (const ag of this.worldAgents) {
        if (ag.worldId !== wid || ag.combatState === 'reviving' || ag.guardOwnerId === myId) continue;
        if (Math.hypot(ag.x - cx, ag.y - cy) <= blastRadius) {
          ag.hp = 0;
          ag.hitFlash = 0.2;
          botsKilled += 1;
          this.gainXp(90 + Math.round(ag.level * 4));
          this.state.gold += 45 + Math.round(ag.level * 2);
          this.spawnText(ag.x, ag.y - 34, 'KILLED BY OWNER', '#ef4444', 1.05, 'scary', 2.2);
        }
      }
      if (wid === 'heaven') {
        for (const bot of this.heavenArenaBots) {
          if (bot.hp <= 0 || bot.reviveTimer > 0) continue;
          if (Math.hypot(bot.x - cx, bot.y - cy) <= blastRadius) {
            bot.hp = 0;
            bot.reviveTimer = 4.0;
            botsKilled += 1;
            this.spawnText(bot.x, bot.y - 34, 'KILLED BY OWNER', '#ef4444', 1.05, 'scary', 2.2);
          }
        }
      }
    }

    // 3. Destroy Player Users in current world within blast radius
    if (this.activeServer) {
      for (const rp of this.remotePlayers) {
        if (rp.clientId === myId || (rp.worldId || 'mortal') !== wid) continue;
        if (Math.hypot(rp.x - cx, rp.y - cy) <= blastRadius) {
          playersKilled += 1;
        }
      }
      realmSocket.sendPvpAttack({
        x: cx,
        y: cy,
        facing: 0,
        range: blastRadius,
        damage: 999999,
        isHeavy: true,
        isAoE: true,
        critChance: 1,
        critMult: 2,
        element: 'fire',
        isOwnerSkill: 'nuke',
      });
      realmSocket.sendPvpVfx({
        kind: 'nuke_blast',
        x: cx,
        y: cy,
        angle: 0,
        radius: 680,
        color: '#f97316',
        color2: '#fef08a',
        isHeavy: true,
        label: 'NUKE DETONATED BY OWNER',
      });
    }

    // Massive Nuclear VFX Layers
    this.vfxEffects.push({
      kind: 'nuke_blast',
      x: cx,
      y: cy,
      angle: 0,
      radius: 720,
      life: 1.45,
      maxLife: 1.45,
      color: '#f97316',
      color2: '#fef08a',
      isHeavy: true,
    });
    for (let ring = 0; ring < 3; ring++) {
      this.vfxEffects.push({
        kind: 'shockwave',
        x: cx,
        y: cy,
        angle: 0,
        radius: 260 + ring * 210,
        life: 0.75 + ring * 0.2,
        maxLife: 0.75 + ring * 0.2,
        color: ring === 0 ? '#fef08a' : ring === 1 ? '#f97316' : '#dc2626',
        color2: '#ffffff',
      });
    }
    this.spawnBurst(cx, cy, '#fef08a', 60, 420);
    this.spawnBurst(cx, cy, '#f97316', 65, 360);
    this.spawnBurst(cx, cy, '#dc2626', 55, 290);
    this.spawnBurst(cx, cy, '#c084fc', 30, 250);

    const totalKills = enemiesKilled + botsKilled + playersKilled;
    this.spawnText(cx, cy - 52, `NUKE IMPACT! ${totalKills} KILLED`, '#fef08a', 1.5, 'scary', 3.0);
    this.showOwnerKillBanner(
      'nuke',
      `NUKE IMPACT · ${totalKills} TOTAL KILLS`,
      `${enemiesKilled} Enemies · ${botsKilled} Bots · ${playersKilled} Players Killed`,
      { enemies: enemiesKilled, bots: botsKilled, players: playersKilled }
    );
    this.notify(
      `NUKE DETONATED! Killed ${enemiesKilled} Enemies · ${botsKilled} Bots · ${playersKilled} Players!`
    );
  }

  private activateDevilGiant(derived: ReturnType<typeof computeDerivedStats>): void {
    this.devilGiantTimer = 18.0;
    this.devilGiantStepDist = 0;
    this.devilGiantRoarCooldown = 0;
    audioManager.playDevilGiantTransform();

    this.hitstopTimer = 0.08;
    this.shakeTrauma = 1.0;
    this.squashX = 1.38;
    this.squashY = 0.68;

    this.vfxEffects.push({
      kind: 'devil_roar',
      x: this.state.x,
      y: this.state.y,
      angle: 0,
      radius: 280,
      life: 0.85,
      maxLife: 0.85,
      color: '#dc2626',
      color2: '#090d16',
      isHeavy: true,
    });
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      this.vfxEffects.push({
        kind: 'fire_pillar',
        x: this.state.x + Math.cos(a) * 52,
        y: this.state.y + Math.sin(a) * 52,
        angle: 0,
        radius: 56,
        life: 0.72,
        maxLife: 0.72,
        color: '#dc2626',
        color2: '#f97316',
      });
    }
    this.spawnBurst(this.state.x, this.state.y, '#dc2626', 50, 290);
    this.spawnBurst(this.state.x, this.state.y, '#090d16', 32, 200);
    this.spawnText(this.state.x, this.state.y - 52, 'DEVIL GIANT FORM!', '#ef4444', 1.45, 'scary', 2.4);
    this.notify('Transformed into DEVIL GIANT for 18s! Press [Y] or click Roar for Giant Roar!');

    if (this.activeServer) {
      realmSocket.sendPvpVfx({
        kind: 'devil_roar',
        x: this.state.x,
        y: this.state.y,
        angle: 0,
        radius: 280,
        color: '#dc2626',
        color2: '#090d16',
        isHeavy: true,
        label: 'DEVIL GIANT AWAKENED!',
      });
    }

    // Initial shockwave knocks & damages nearby foes
    this.applyDevilGiantRoarImpact(derived);
  }

  public triggerDevilGiantRoar(derived?: ReturnType<typeof computeDerivedStats>): void {
    if (!this.isSuperAdminMode || this.devilGiantTimer <= 0) return;
    if (this.devilGiantRoarCooldown > 0) {
      this.notify(`Devil Roar cooling down (${this.devilGiantRoarCooldown.toFixed(1)}s)`);
      return;
    }
    const stats = derived || computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
    this.devilGiantRoarCooldown = 3.5;

    audioManager.playDevilGiantRoar();
    this.shakeTrauma = 1.0;
    this.hitstopTimer = 0.06;
    this.squashX = 1.3;
    this.squashY = 0.74;

    this.vfxEffects.push({
      kind: 'devil_roar',
      x: this.state.x,
      y: this.state.y,
      angle: 0,
      radius: 300,
      life: 0.85,
      maxLife: 0.85,
      color: '#ef4444',
      color2: '#090d16',
      isHeavy: true,
    });
    this.spawnBurst(this.state.x, this.state.y, '#ef4444', 44, 300);
    this.spawnBurst(this.state.x, this.state.y, '#fde047', 20, 240);
    this.spawnText(this.state.x, this.state.y - 58, 'DEVIL ROAR!!', '#ef4444', 1.5, 'scary', 2.0);

    if (this.activeServer) {
      realmSocket.sendPvpVfx({
        kind: 'devil_roar',
        x: this.state.x,
        y: this.state.y,
        angle: 0,
        radius: 300,
        color: '#ef4444',
        color2: '#090d16',
        isHeavy: true,
      });
    }

    this.applyDevilGiantRoarImpact(stats);
    this.emitHud(true);
  }

  private applyDevilGiantRoarImpact(derived: ReturnType<typeof computeDerivedStats>): void {
    const roarRadius = 275;
    const dmg = derived.attackDamage * 3.2;

    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      if (Math.hypot(e.x - this.state.x, e.y - this.state.y) <= roarRadius + e.size) {
        this.damageEnemy(e, dmg, derived.critChance, derived.critMultiplier, true, false);
      }
    }

    if (!this.currentDungeon && !this.coliseumMode) {
      const wid = this.getWorldId();
      const myId = getClientOwnerId();
      for (const ag of this.worldAgents) {
        if (ag.worldId !== wid || ag.combatState === 'reviving' || ag.guardOwnerId === myId) continue;
        if (Math.hypot(ag.x - this.state.x, ag.y - this.state.y) <= roarRadius) {
          this.damageHostileWorldAgent(ag, dmg, derived.critChance, derived.critMultiplier, true);
        }
      }
    }

    if (this.activeServer) {
      realmSocket.sendPvpAttack({
        x: this.state.x,
        y: this.state.y,
        facing: 0,
        range: roarRadius,
        damage: dmg * 0.9,
        isHeavy: true,
        isAoE: true,
        critChance: derived.critChance,
        critMult: derived.critMultiplier,
        element: 'fire',
        isOwnerSkill: 'roar',
      });
    }
  }

  private updateOwnerSkills(dt: number, _derived: ReturnType<typeof computeDerivedStats>): void {
    if (!this.isSuperAdminMode) {
      this.justiceGrabTimer = 0;
      this.justiceGrabTarget = null;
      this.devilGiantTimer = 0;
      return;
    }

    if (this.devilGiantTimer > 0) {
      this.devilGiantTimer = Math.max(0, this.devilGiantTimer - dt);
      if (Math.random() < 0.55) {
        this.spawnParticle(
          this.state.x + (Math.random() - 0.5) * 34,
          this.state.y + 8 - Math.random() * 44,
          (Math.random() - 0.5) * 30,
          -45 - Math.random() * 45,
          0.45,
          4,
          Math.random() < 0.65 ? '#dc2626' : '#090d16'
        );
      }
      if (this.devilGiantTimer <= 0) {
        this.notify('Devil Giant transformation faded.');
      }
    }

    if (this.justiceGrabTimer > 0 && this.justiceGrabTarget) {
      this.justiceGrabTimer = Math.max(0, this.justiceGrabTimer - dt);
      const handX = this.state.x + Math.cos(this.facing) * 28;
      const handY = this.state.y + Math.sin(this.facing) * 28 - 8;
      const tgt = this.justiceGrabTarget;
      let stillValid = false;

      if (tgt.kind === 'enemy') {
        const en = this.enemies.find((e) => e.uid === tgt.id && e.state !== 'dead');
        if (en) {
          stillValid = true;
          en.state = 'stagger';
          en.stateTimer = 0.25;
          en.telegraphRadius = undefined;
          en.x = handX;
          en.y = handY;
        }
      } else if (tgt.kind === 'agent') {
        const ag = this.worldAgents.find((a) => a.id === tgt.id && a.hp > 0 && a.combatState !== 'reviving');
        if (ag) {
          stillValid = true;
          ag.x = handX;
          ag.y = handY;
        }
      } else if (tgt.kind === 'player') {
        const rp = this.remotePlayers.find((p) => p.clientId === tgt.id);
        if (rp) {
          stillValid = true;
        }
      }

      if (!stillValid || this.justiceGrabTimer <= 0) {
        if (stillValid && this.justiceGrabTimer <= 0) {
          this.notify(`Justice grasp on ${tgt.name} released.`);
        }
        this.justiceGrabTimer = 0;
        this.justiceGrabTarget = null;
      }
    }
  }

  private updateRaceSkills(dt: number, derived: ReturnType<typeof computeDerivedStats>): void {
    const pvpActive = Boolean(
      this.activeServer && (this.activeServer.rules.pvpEnabled || this.activeServer.rules.mode === 'pvp')
    );

    // 1. Human Heaven Birds descending from the sky
    for (let i = this.heavenBirds.length - 1; i >= 0; i--) {
      const b = this.heavenBirds[i];
      if (b.targetEnemyUid) {
        const tgt = this.enemies.find((e) => e.uid === b.targetEnemyUid && e.state !== 'dead');
        if (tgt) {
          b.targetX = tgt.x;
          b.targetY = tgt.y;
        }
      }
      b.progress += b.speed * dt;
      const p = Math.min(1, b.progress);
      b.x += (b.targetX - b.x) * Math.min(1, dt * 10);
      b.y = b.startY + (b.targetY - b.startY) * (p * p);

      if (Math.random() < 0.6) {
        this.spawnParticle(b.x, b.y, (Math.random() - 0.5) * 30, -35 - Math.random() * 35, 0.32, 3, '#fde047');
      }

      if (b.progress >= 1 && !b.hit) {
        b.hit = true;
        this.vfxEffects.push({
          kind: 'holy_beam',
          x: b.targetX,
          y: b.targetY,
          angle: 0,
          radius: 52,
          life: 0.45,
          maxLife: 0.45,
          color: '#fde047',
          color2: '#ffffff',
        });
        this.vfxEffects.push({
          kind: 'shockwave',
          x: b.targetX,
          y: b.targetY,
          angle: 0,
          radius: 68,
          life: 0.34,
          maxLife: 0.34,
          color: '#fde047',
          color2: '#fef9c3',
        });
        this.spawnBurst(b.targetX, b.targetY, '#fde047', 22, 185);
        audioManager.playHitImpact(true, true, false);

        for (const e of this.enemies) {
          if (e.state === 'dead') continue;
          if (Math.hypot(e.x - b.targetX, e.y - b.targetY) <= 58 + e.size) {
            if (!e.isBoss) {
              this.spawnText(e.x, e.y - e.size - 12, 'HEAVEN KILL!', '#fde047', 1.25);
              e.hp = 0;
              this.handleEnemyDefeat(e);
            } else {
              this.damageEnemy(e, derived.attackDamage * 4.5, 1, derived.critMultiplier, true, false);
            }
          }
        }
        if (!this.currentDungeon && !this.coliseumMode) {
          const wid = this.getWorldId();
          const myId = getClientOwnerId();
          for (const ag of this.worldAgents) {
            if (ag.worldId !== wid || ag.combatState === 'reviving' || ag.guardOwnerId === myId) continue;
            if (ag.brainMode === 'pvp_hunt' && Math.hypot(ag.x - b.targetX, ag.y - b.targetY) <= 64) {
              this.damageHostileWorldAgent(ag, derived.attackDamage * 3.5, 1, derived.critMultiplier, true);
            }
          }
        }
        if (pvpActive) {
          realmSocket.sendPvpAttack({
            x: b.targetX,
            y: b.targetY,
            facing: 0,
            range: 64,
            damage: derived.attackDamage * 2.8,
            isHeavy: true,
            isAoE: true,
            critChance: 1,
            critMult: derived.critMultiplier,
            element: 'holy',
          });
        }
        this.heavenBirds.splice(i, 1);
      }
    }

    // 2. Human 3-Second Yellow Lightning Rain
    if (this.lightningRainTimer > 0) {
      this.lightningRainTimer = Math.max(0, this.lightningRainTimer - dt);
      this.lightningRainTick -= dt;
      if (this.lightningRainTick <= 0) {
        this.lightningRainTick = 0.17;
        audioManager.playLightningRainBolt();

        const nearby = this.enemies
          .filter((e) => e.state !== 'dead' && Math.hypot(e.x - this.state.x, e.y - this.state.y) <= 250)
          .slice(0, 2);

        const strikes: { x: number; y: number }[] =
          nearby.length > 0
            ? nearby.map((e) => ({ x: e.x, y: e.y }))
            : [
                {
                  x: this.state.x + (Math.random() - 0.5) * 320,
                  y: this.state.y + (Math.random() - 0.5) * 260,
                },
                {
                  x: this.state.x + (Math.random() - 0.5) * 320,
                  y: this.state.y + (Math.random() - 0.5) * 260,
                },
              ];

        for (const st of strikes) {
          this.spawnLightningBolt(st.x + (Math.random() - 0.5) * 26, st.y - 230, st.x, st.y, '#facc15', '#fef9c3');
          this.vfxEffects.push({
            kind: 'shockwave',
            x: st.x,
            y: st.y,
            angle: 0,
            radius: 54,
            life: 0.25,
            maxLife: 0.25,
            color: '#facc15',
            color2: '#ffffff',
          });
          this.spawnBurst(st.x, st.y, '#fde047', 12, 140);

          for (const e of this.enemies) {
            if (e.state === 'dead') continue;
            if (Math.hypot(e.x - st.x, e.y - st.y) <= 58 + e.size) {
              if (!e.isBoss) {
                this.spawnText(e.x, e.y - e.size - 10, '⚡ ZAPPED!', '#fde047', 1.2);
                e.hp = 0;
                this.handleEnemyDefeat(e);
              } else {
                this.damageEnemy(e, derived.attackDamage * 2.1, derived.critChance, derived.critMultiplier, true, false);
              }
            }
          }
          if (!this.currentDungeon && !this.coliseumMode) {
            const wid = this.getWorldId();
            const myId = getClientOwnerId();
            for (const ag of this.worldAgents) {
              if (ag.worldId !== wid || ag.combatState === 'reviving' || ag.guardOwnerId === myId) continue;
              if (ag.brainMode === 'pvp_hunt' && Math.hypot(ag.x - st.x, ag.y - st.y) <= 58) {
                this.damageHostileWorldAgent(ag, derived.attackDamage * 2.0, derived.critChance, derived.critMultiplier, true);
              }
            }
          }
          if (pvpActive) {
            realmSocket.sendPvpAttack({
              x: st.x,
              y: st.y,
              facing: 0,
              range: 56,
              damage: derived.attackDamage * 1.4,
              isHeavy: false,
              isAoE: true,
              critChance: derived.critChance,
              critMult: derived.critMultiplier,
              element: 'lightning',
            });
          }
        }
      }
    }

    // 3. Rabbit 3-Second Left & Right High-Speed Blue Shock Attacks
    if (this.rabbitShockTimer > 0) {
      this.rabbitShockTimer = Math.max(0, this.rabbitShockTimer - dt);
      this.rabbitShockTick -= dt;
      if (this.rabbitShockTick <= 0) {
        this.rabbitShockTick = 0.14;
        audioManager.playRabbitBlueShock();
        const dmg = derived.attackDamage * 1.55;
        const speed = 680;
        const spreadY = (Math.random() - 0.5) * 48;

        // Shoot Left (-X) & Right (+X) simultaneously!
        for (const dir of [-1, 1] as const) {
          this.projectiles.push({
            fromPlayer: true,
            x: this.state.x + dir * 16,
            y: this.state.y - 4,
            vx: dir * speed,
            vy: dir === 1 ? spreadY : -spreadY,
            damage: dmg,
            radius: 10,
            life: 0.72,
            color: '#38bdf8',
            element: 'lightning',
          });
          this.spawnLightningBolt(
            this.state.x,
            this.state.y - 4,
            this.state.x + dir * 74,
            this.state.y - 4 + (Math.random() - 0.5) * 18,
            '#38bdf8',
            '#e0f2fe'
          );
          this.spawnBurst(this.state.x + dir * 18, this.state.y - 4, '#60a5fa', 6, 120);
        }
      }
    }

    // 4. Shark 3.5-Second Hold-in-Hands State
    if (this.sharkGrabTimer > 0 && this.sharkGrabEnemyUid) {
      const held = this.enemies.find((e) => e.uid === this.sharkGrabEnemyUid && e.state !== 'dead');
      if (!held) {
        this.sharkGrabTimer = 0;
        this.sharkGrabEnemyUid = null;
      } else {
        this.sharkGrabTimer = Math.max(0, this.sharkGrabTimer - dt);
        held.state = 'stagger';
        held.stateTimer = 0.25;
        held.telegraphRadius = undefined;
        const handX = this.state.x + Math.cos(this.facing) * 24;
        const handY = this.state.y + Math.sin(this.facing) * 24 - 4;
        held.x = handX;
        held.y = handY;

        if (this.sharkGrabTimer <= 0) {
          this.sharkGrabEnemyUid = null;
          this.notify(`${held.name} slipped free!`);
        }
      }
    }

    // 5. Devil Death Hole (Black & Dark-Red Vortex)
    for (let i = this.deathHoles.length - 1; i >= 0; i--) {
      const hole = this.deathHoles[i];
      hole.life -= dt;
      hole.tickTimer -= dt;
      if (hole.life <= 0) {
        this.deathHoles.splice(i, 1);
        continue;
      }

      // Smooth inward pull + dark-red & black particles
      if (Math.random() < 0.75) {
        const ang = Math.random() * Math.PI * 2;
        const r = hole.radius * (0.45 + Math.random() * 0.5);
        this.spawnParticle(
          hole.x + Math.cos(ang) * r,
          hole.y + Math.sin(ang) * r,
          -Math.cos(ang) * 95,
          -Math.sin(ang) * 95,
          0.42,
          3.8,
          Math.random() < 0.55 ? '#dc2626' : '#090d16'
        );
      }

      for (const e of this.enemies) {
        if (e.state === 'dead') continue;
        const dx = hole.x - e.x;
        const dy = hole.y - e.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 8 && dist <= hole.radius * 1.15) {
          const pull = (e.isBoss ? 36 : 110) * dt;
          e.x += (dx / dist) * pull;
          e.y += (dy / dist) * pull;
        }
      }

      if (hole.tickTimer <= 0) {
        hole.tickTimer = 0.26;
        audioManager.playDevilDeathHole(true);
        const tickDmg = derived.attackDamage * 1.38;
        for (const e of this.enemies) {
          if (e.state === 'dead') continue;
          if (Math.hypot(e.x - hole.x, e.y - hole.y) <= hole.radius + e.size) {
            this.damageEnemy(e, tickDmg, derived.critChance, derived.critMultiplier, true, false);
          }
        }
        if (!this.currentDungeon && !this.coliseumMode) {
          const wid = this.getWorldId();
          const myId = getClientOwnerId();
          for (const ag of this.worldAgents) {
            if (ag.worldId !== wid || ag.combatState === 'reviving' || ag.guardOwnerId === myId) continue;
            if (ag.brainMode === 'pvp_hunt' && Math.hypot(ag.x - hole.x, ag.y - hole.y) <= hole.radius) {
              this.damageHostileWorldAgent(ag, tickDmg, derived.critChance, derived.critMultiplier, true);
            }
          }
        }
        if (pvpActive) {
          realmSocket.sendPvpAttack({
            x: hole.x,
            y: hole.y,
            facing: 0,
            range: hole.radius,
            damage: tickDmg * 0.9,
            isHeavy: true,
            isAoE: true,
            critChance: derived.critChance,
            critMult: derived.critMultiplier,
            element: 'shadow',
          });
        }
      }
    }
  }

  private damageHostileWorldAgent(
    ag: WorldAgentState,
    rawDamage: number,
    critChance: number,
    critMult: number,
    isHeavy: boolean
  ): void {
    const res = calculateCombatDamage({
      baseDamage: rawDamage,
      critChance,
      critMultiplier: critMult,
      targetDefense: Math.min(18, Math.round(ag.level * 0.2)),
      isHeavy,
      isParryCounter: false,
      isBlocked: false,
    });
    ag.hp = Math.max(0, ag.hp - res.damage);
    ag.hitFlash = 0.1;
    this.spawnBurst(ag.x, ag.y, res.isCrit ? '#fde047' : '#ef4444', 10, 120);
    this.spawnText(ag.x, ag.y - 26, res.isCrit ? `${res.damage}!` : `${res.damage}`, res.isCrit ? '#fde047' : '#f8fafc', res.isCrit ? 1.18 : 1.0);
    audioManager.playHitImpact(isHeavy, res.isCrit, false);
    if (ag.hp <= 0) {
      this.gainXp(65 + Math.round(ag.level * 4));
      this.state.gold += 35 + Math.round(ag.level * 1.5);
      this.spawnText(ag.x, ag.y - 42, 'DUEL KO!', '#fde047', 1.15);
    }
  }

  private damageEnemy(
    e: EnemyInstance,
    rawDamage: number,
    critChance: number,
    critMult: number,
    isHeavy: boolean,
    isParryCounter: boolean
  ): void {
    const blocked = !!e.shieldUp && !isHeavy && !isParryCounter && Math.random() < 0.45;
    const res = calculateCombatDamage({
      baseDamage: rawDamage,
      critChance,
      critMultiplier: critMult,
      targetDefense: e.isBoss ? 14 : 4,
      isHeavy,
      isParryCounter,
      isBlocked: blocked,
    });

    e.hp = Math.max(0, e.hp - res.damage);
    e.hitFlash = 0.08;
    const ang = Math.atan2(e.y - this.state.y, e.x - this.state.x);
    const kb = e.isBoss ? 4 : isHeavy ? 20 : 12;
    const pushed = resolveCircleTileCollision(
      e.x + Math.cos(ang) * kb,
      e.y + Math.sin(ang) * kb,
      e.size,
      (tx, ty) => this.getWalkableAt(tx, ty)
    );
    e.x = pushed.x;
    e.y = pushed.y;

    if (!e.isBoss && isHeavy) {
      e.state = 'stagger';
      e.stateTimer = 0.25;
    }

    audioManager.playHitImpact(isHeavy, res.isCrit, blocked);
    this.spawnBurst(e.x, e.y, res.isCrit ? '#fde047' : '#ef4444', res.isCrit ? 14 : 8, 120);
    this.spawnText(
      e.x,
      e.y - e.size - 8,
      blocked ? `BLOCK ${res.damage}` : res.isCrit ? `${res.damage}!` : `${res.damage}`,
      blocked ? '#94a3b8' : res.isCrit ? '#fde047' : '#f8fafc',
      res.isCrit ? 1.25 : 1.0
    );

    // Multi-Phase Boss Transition!
    if (e.isBoss && e.hp > 0) {
      const hpRatio = e.hp / e.maxHp;
      const nextPhase = e.maxPhases >= 3 && hpRatio <= 0.34 ? 3 : e.maxPhases >= 2 && hpRatio <= 0.67 ? 2 : 1;
      if (nextPhase > e.phase) {
        e.phase = nextPhase;
        e.enraged = nextPhase >= 2;
        e.speed *= 1.15;
        this.hitstopTimer = 0.06;
        this.shakeTrauma = 0.75;
        audioManager.playBossRoar();
        this.spawnBurst(e.x, e.y, '#dc2626', 32, 240);
        this.notify(`${e.name} enters Phase ${e.phase}!`);
        if (nextPhase === 2) {
          this.spawnEnemy('skeleton_warrior', e.x - 50, e.y + 40, true);
          this.spawnEnemy('skeleton_warrior', e.x + 50, e.y + 40, true);
        }
      }
    }

    if (e.hp <= 0) {
      this.handleEnemyDefeat(e);
    }
  }

  private handleEnemyDefeat(e: EnemyInstance): void {
    e.state = 'dead';
    e.koTimer = 0.45;
    this.state.killsTotal += 1;
    const arch = ENEMY_ARCHETYPES[e.archetypeId];
    if (!arch) return;

    const wid = this.getWorldId();
    const ascDef = wid !== 'mortal' ? ASCENDED_WORLDS[wid] : null;
    const xpScale = ascDef ? ascDef.xpMult : e.isBoss ? 1 : this.getBiomeDifficultyMult(e.x, e.y);
    const goldScale = ascDef ? ascDef.goldMult : e.isBoss ? 1 : Math.sqrt(this.getBiomeDifficultyMult(e.x, e.y));
    const xpGain = Math.round(arch.xpReward * xpScale);
    const goldGain = Math.round(arch.goldReward * goldScale);
    this.gainXp(xpGain);
    this.state.gold += goldGain;
    this.spawnText(e.x, e.y - 26, `+${xpGain} XP · +${goldGain}g`, '#fbbf24', 1.05);

    // Drops
    for (const drop of arch.lootTable) {
      if (Math.random() <= drop.chance) {
        this.lootDrops.push({
          id: `drop_${Date.now()}_${Math.random()}`,
          x: e.x + (Math.random() - 0.5) * 24,
          y: e.y + (Math.random() - 0.5) * 24,
          itemId: drop.itemId,
          qty: 1,
          bobPhase: Math.random() * 6,
        });
      }
    }

    // Quest objective tracking
    this.advanceQuestObjective(e.isBoss ? 'boss' : 'kill', e.archetypeId, 1);

    if (e.isBoss) {
      this.hitstopTimer = 0.07;
      this.shakeTrauma = 0.85;
      audioManager.setMusicSituation('victory');
      if (!this.state.defeatedBosses.includes(e.archetypeId)) {
        this.state.defeatedBosses.push(e.archetypeId);
      }
      if (e.archetypeId === 'boss_inferno_overlord') {
        this.notify(`VICTORY! ${e.name} slain — World 2: Abyssal Void UNLOCKED!`);
      } else if (e.archetypeId === 'boss_abyss_empress') {
        this.notify(`VICTORY! ${e.name} slain — World 3: Celestial Aetherium UNLOCKED!`);
      } else if (e.archetypeId === 'boss_celestial_archon') {
        this.notify(`VICTORY! ${e.name} slain — World 4: Primordial Chaos Omega UNLOCKED!`);
      } else {
        this.notify(`VICTORY! ${e.name} has been vanquished!`);
      }
      this.autoSaveNow(true, true);

      // Victory screen when Ignis Aurelius, Void Sovereign Aetheron, or Chronos-Omega is slain!
      if (
        e.archetypeId === 'boss_ancient_dragon' ||
        e.archetypeId === 'boss_void_sovereign' ||
        e.archetypeId === 'boss_chaos_omega'
      ) {
        this.outcome = 'victory';
        this.outcomeReason =
          e.archetypeId === 'boss_chaos_omega'
            ? 'You vanquished Chronos-Omega across all Four Ascended Worlds!'
            : e.archetypeId === 'boss_void_sovereign'
            ? 'You vanquished Aetheron the Eternal inside the Void Nexus!'
            : 'You slew Ignis Aurelius and united the Seven Crowns of Aetheria!';
        this.setScreen('gameover');
      }
    }
  }

  private updateEnemies(dt: number, derived: ReturnType<typeof computeDerivedStats>): void {
    let attackTokens = 3; // Crowd control attack token pool

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hitFlash > 0) e.hitFlash -= dt;

      if (e.state === 'dead') {
        e.koTimer -= dt;
        if (e.koTimer <= 0) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      if (this.sharkGrabTimer > 0 && e.uid === this.sharkGrabEnemyUid) {
        continue;
      }

      const dx = this.state.x - e.x;
      const dy = this.state.y - e.y;
      const dist = Math.hypot(dx, dy);
      if (e.attackCooldown > 0) e.attackCooldown -= dt;

      // Boss first-encounter trigger
      if (e.isBoss && dist < 340 && e.state === 'idle') {
        e.state = 'chase';
        this.bossIntroTimer = 1.1;
        this.bossFocusX = e.x;
        this.bossFocusY = e.y;
        audioManager.playBossRoar();
        this.notify(`BOSS ENCOUNTER: ${e.name}, ${e.title || ''}`);
      }

      if (e.state === 'stagger') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) e.state = 'chase';
        continue;
      }

      if (e.state === 'windup') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = 0.14;
          this.executeEnemyAttack(e, derived);
        }
        continue;
      }

      if (e.state === 'attack') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = e.isBoss ? 0.35 : 0.45;
          e.attackCooldown = e.isBoss ? (e.phase >= 2 ? 0.85 : 1.25) : 1.3;
          e.telegraphRadius = undefined;
        }
        continue;
      }

      if (e.state === 'recover') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) e.state = 'chase';
        continue;
      }

      // Detection & Patrol
      if (dist <= e.aggroRange) {
        e.state = 'chase';
      } else if (dist > e.aggroRange * 1.8 && !e.isBoss) {
        e.state = 'idle';
      }

      if (e.state === 'idle') {
        // Gentle patrol around home
        const homeDist = Math.hypot(e.homeX - e.x, e.homeY - e.y);
        if (homeDist > 50) {
          const hang = Math.atan2(e.homeY - e.y, e.homeX - e.x);
          e.x += Math.cos(hang) * 35 * dt;
          e.y += Math.sin(hang) * 35 * dt;
          e.walkDist += 35 * dt;
        }
        continue;
      }

      e.facing = Math.atan2(dy, dx);

      // Distinct Movement Policies (Chaser, Kiter, Charger, Shielded, Caster, Boss)
      let moveX = 0;
      let moveY = 0;

      if (e.policy === 'kiter' || e.policy === 'caster') {
        if (dist < 130) {
          moveX = -dx / dist;
          moveY = -dy / dist;
        } else if (dist > e.attackRange * 0.9) {
          moveX = dx / dist;
          moveY = dy / dist;
        } else {
          // Strafe
          moveX = -dy / dist;
          moveY = dx / dist;
        }
      } else if (dist > e.attackRange * 0.82) {
        moveX = dx / dist;
        moveY = dy / dist;
      }

      if (moveX !== 0 || moveY !== 0) {
        const nextPos = resolveCircleTileCollision(
          e.x + moveX * e.speed * dt,
          e.y + moveY * e.speed * dt,
          e.size,
          (tx, ty) => this.getWalkableAt(tx, ty)
        );
        e.walkDist += Math.hypot(nextPos.x - e.x, nextPos.y - e.y);
        e.x = nextPos.x;
        e.y = nextPos.y;
      }

      // Initiate attack with visible windup telegraph
      if (dist <= e.attackRange && e.attackCooldown <= 0 && (e.isBoss || attackTokens > 0)) {
        if (!e.isBoss) attackTokens--;
        e.state = 'windup';
        e.stateTimer = e.isBoss ? 0.55 : 0.36;
        e.telegraphX = e.policy === 'kiter' || e.policy === 'caster' ? this.state.x : e.x;
        e.telegraphY = e.policy === 'kiter' || e.policy === 'caster' ? this.state.y : e.y;
        e.telegraphRadius = e.isBoss ? e.attackRange * 1.15 : e.policy === 'charger' ? 42 : e.attackRange;
        e.telegraphKind = e.policy === 'kiter' || e.policy === 'caster' ? 'line' : 'circle';
      }
    }
  }

  private executeEnemyAttack(e: EnemyInstance, derived: ReturnType<typeof computeDerivedStats>): void {
    const dx = this.state.x - e.x;
    const dy = this.state.y - e.y;
    const dist = Math.hypot(dx, dy);

    // Ranged / Caster / Boss Phase 2+ Projectiles
    if (e.policy === 'kiter' || e.policy === 'caster' || (e.isBoss && dist > 90)) {
      const baseAng = Math.atan2(dy, dx);
      const count = e.isBoss ? (e.phase >= 3 ? 5 : 3) : 1;
      const spread = 0.24;
      for (let i = 0; i < count; i++) {
        const ang = baseAng + (i - (count - 1) / 2) * spread;
        this.projectiles.push({
          fromPlayer: false,
          x: e.x + Math.cos(ang) * (e.size + 6),
          y: e.y + Math.sin(ang) * (e.size + 6),
          vx: Math.cos(ang) * (e.isBoss ? 290 : 250),
          vy: Math.sin(ang) * (e.isBoss ? 290 : 250),
          damage: e.damage * (e.isBoss && e.enraged ? 1.25 : 1),
          radius: e.isBoss ? 8 : 5,
          life: 1.6,
          color: e.element === 'fire' ? '#f97316' : e.element === 'ice' ? '#38bdf8' : e.element === 'shadow' ? '#c084fc' : '#f8fafc',
          element: e.element,
        });
      }
      return;
    }

    // Charger dash
    if (e.policy === 'charger') {
      const ang = Math.atan2(dy, dx);
      const dashed = resolveCircleTileCollision(
        e.x + Math.cos(ang) * 46,
        e.y + Math.sin(ang) * 46,
        e.size,
        (tx, ty) => this.getWalkableAt(tx, ty)
      );
      e.x = dashed.x;
      e.y = dashed.y;
    }

    // Boss & Melee Attack Visual Show + Hit check against player
    const atkAng = Math.atan2(dy, dx);
    if (e.isBoss) {
      const elCol = e.element === 'fire' ? '#f97316' : e.element === 'ice' ? '#38bdf8' : e.element === 'shadow' ? '#c084fc' : '#dc2626';
      this.vfxEffects.push({
        kind: 'shockwave',
        x: e.x,
        y: e.y,
        angle: atkAng,
        radius: e.telegraphRadius || e.attackRange + 24,
        life: 0.36,
        maxLife: 0.36,
        color: elCol,
        color2: '#ffffff',
      });
      this.vfxEffects.push({
        kind: 'slash_arc',
        x: e.x,
        y: e.y,
        angle: atkAng,
        radius: e.attackRange + 14,
        life: 0.28,
        maxLife: 0.28,
        color: elCol,
        color2: '#fde047',
        sweepDir: 1,
        isHeavy: true,
      });
    } else {
      this.vfxEffects.push({
        kind: 'slash_arc',
        x: e.x,
        y: e.y,
        angle: atkAng,
        radius: e.attackRange + 6,
        life: 0.18,
        maxLife: 0.18,
        color: e.colorAccent,
        color2: '#f8fafc',
        sweepDir: 1,
      });
    }

    const hitRange = (e.telegraphRadius || e.attackRange) + 12;
    if (Math.hypot(this.state.x - e.x, this.state.y - e.y) <= hitRange) {
      this.damagePlayer(e.damage * (e.enraged ? 1.2 : 1), e, derived);
    }
  }

  private damagePlayer(rawDmg: number, attacker: EnemyInstance | null, derived: ReturnType<typeof computeDerivedStats>): void {
    if (this.invulnTimer > 0 || this.activePermissions.includes('god_mode')) return;

    // Perfect Parry!
    if (this.blocking && this.parryWindow > 0) {
      this.parryFlash = 0.35;
      this.hitstopTimer = 0.055;
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.35);
      audioManager.playParryClang();
      this.spawnBurst(this.state.x, this.state.y, '#fde047', 16, 170);
      this.spawnText(this.state.x, this.state.y - 26, 'PARRY!', '#fde047', 1.3);
      if (attacker) {
        this.damageEnemy(attacker, derived.attackDamage * 1.4, 1, derived.critMultiplier, true, true);
      }
      return;
    }

    const res = calculateCombatDamage({
      baseDamage: rawDmg,
      critChance: 0,
      critMultiplier: 1,
      targetDefense: derived.defense,
      isHeavy: false,
      isParryCounter: false,
      isBlocked: this.blocking && this.state.stamina >= 10,
      rng: 1,
    });

    if (this.blocking && this.state.stamina >= 10) {
      this.state.stamina -= 10;
      audioManager.playHitImpact(false, false, true);
      this.spawnText(this.state.x, this.state.y - 20, `BLOCKED -${res.damage}`, '#93c5fd', 0.95);
    } else {
      this.hitFlash = 0.14;
      this.invulnTimer = 0.35;
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.42);
      audioManager.playHitImpact(true, false, false);
      this.spawnBurst(this.state.x, this.state.y, '#dc2626', 12, 130);
      this.spawnText(this.state.x, this.state.y - 22, `-${res.damage}`, '#f87171', 1.15);
    }

    this.state.hp = Math.max(0, this.state.hp - res.damage);
    if (this.state.hp <= 0) {
      this.outcome = 'defeat';
      this.outcomeReason = attacker ? `Fallen in battle against ${attacker.name}.` : 'Overwhelmed in the wilds of Aetheria.';
      this.setScreen('gameover');
    }
  }

  // === AUTONOMOUS WORLD ADVENTURERS (4 RACES, PLAYER BRAINS, FOREVER ALIVE, [E] GUARD) & ERORA SKILL ===

  public setWorldAgents(agents: WorldAgentState[]): void {
    const prevMap = new Map(this.worldAgents.map((a) => [a.id, a]));
    this.worldAgents = agents.map((incoming) => {
      const prev = prevMap.get(incoming.id);
      if (prev && incoming.worldId === prev.worldId && incoming.combatState === prev.combatState) {
        return {
          ...incoming,
          x: prev.x,
          y: prev.y,
          hp: prev.hp,
          level: Math.max(prev.level, incoming.level),
          xp: prev.xp,
          walkDist: prev.walkDist,
          attackCooldown: prev.attackCooldown,
          attackProgress: prev.attackProgress,
          speechBubble: prev.speechBubble,
          speechTimer: prev.speechTimer,
        };
      }
      return { ...incoming };
    });
    this.emitHud(true);
  }

  public getMyGuard(): WorldAgentState | null {
    const myId = getClientOwnerId();
    return this.worldAgents.find((a) => a.guardOwnerId === myId) || null;
  }

  private bringMyGuardTo(worldId: GameWorldId, x: number, y: number): void {
    const guard = this.getMyGuard();
    if (!guard) return;
    guard.worldId = worldId;
    guard.x = x;
    guard.y = y;
    guard.homeX = x;
    guard.homeY = y;
    guard.combatState = 'guarding';
    realmSocket.syncWorldAgentsState([guard]);
  }

  public getNearbyWorldAgent(): WorldAgentState | null {
    if (this.currentDungeon || this.coliseumMode) return null;
    const wid = this.getWorldId();
    let best: WorldAgentState | null = null;
    let bestDist = 76;
    for (const ag of this.worldAgents) {
      if (ag.worldId !== wid || ag.combatState === 'reviving') continue;
      const d = Math.hypot(ag.x - this.state.x, ag.y - this.state.y);
      if (d < bestDist) {
        bestDist = d;
        best = ag;
      }
    }
    return best;
  }

  public toggleEroraSight(): void {
    this.eroraActive = !this.eroraActive;
    this.vfxEffects.push({
      kind: 'erora_vortex',
      x: this.state.x,
      y: this.state.y,
      angle: 0,
      radius: 52,
      life: 0.65,
      maxLife: 0.65,
      color: '#dc2626',
      color2: '#090d16',
    });
    audioManager.playAbility('shadow');
    this.notify(
      this.eroraActive
        ? 'ERORA ACTIVATED — Uchiha Sharingan Sight reveals all players & souls!'
        : 'Erora Sight deactivated.'
    );
    this.emitHud(true);
  }

  public getEroraTargets(): EroraTargetInfo[] {
    return resolveEroraTargets({
      adminX: this.state.x,
      adminY: this.state.y,
      adminWorldId: this.getWorldId(),
      localClientId: getClientOwnerId(),
      remotePlayers: this.remotePlayers,
      agents: this.worldAgents,
    });
  }

  public eroraTeleportToTarget(targetId: string): boolean {
    const targets = this.getEroraTargets();
    const target = targets.find((t) => t.id === targetId);
    if (!target) {
      this.notify('Erora could not lock onto that target.');
      return false;
    }

    // Departure Sharingan vortex
    this.vfxEffects.push({
      kind: 'erora_vortex',
      x: this.state.x,
      y: this.state.y,
      angle: 0,
      radius: 56,
      life: 0.6,
      maxLife: 0.6,
      color: '#ef4444',
      color2: '#090d16',
    });

    const targetWorld = target.worldId || 'mortal';
    if (this.getWorldId() !== targetWorld) {
      if (!this.state.unlockedWorlds) this.state.unlockedWorlds = ['mortal'];
      if (!this.state.unlockedWorlds.includes(targetWorld)) {
        this.state.unlockedWorlds.push(targetWorld);
      }
      this.currentDungeon = null;
      this.state.currentDungeonId = null;
      this.coliseumMode = false;
      this.state.currentWorldId = targetWorld;
      this.gatheredNodes.clear();
      this.seedWorldEntities();
    }

    this.currentDungeon = null;
    this.state.currentDungeonId = null;
    this.state.x = target.x - 42;
    this.state.y = target.y + 8;
    this.camX = this.state.x;
    this.camY = this.state.y;
    this.bringMyGuardTo(targetWorld, this.state.x - 38, this.state.y + 18);

    // Arrival Sharingan Kamui Vortex
    this.vfxEffects.push({
      kind: 'erora_vortex',
      x: this.state.x,
      y: this.state.y,
      angle: 0,
      radius: 68,
      life: 0.85,
      maxLife: 0.85,
      color: '#dc2626',
      color2: '#090d16',
    });
    this.spawnBurst(this.state.x, this.state.y, '#ef4444', 28, 190);
    this.spawnText(this.state.x, this.state.y - 32, 'ERORA WARP!', '#ef4444', 1.3);
    audioManager.playAbility('shadow');
    this.notify(`Erora Warped directly to ${target.name} (${target.biomeName})!`);
    this.emitHud(true);
    return true;
  }

  private updateWorldAgents(dt: number, derived: ReturnType<typeof computeDerivedStats>): void {
    if (this.worldAgents.length === 0) return;
    const wid = this.getWorldId();
    const myId = getClientOwnerId();
    const myName = this.state.customization.name || 'Traveler';
    const hpRatio = this.state.hp / Math.max(1, derived.maxHp);
    let forceSyncAgents = false;

    for (const ag of this.worldAgents) {
      if (ag.hitFlash > 0) ag.hitFlash = Math.max(0, ag.hitFlash - dt);
      if (ag.attackCooldown > 0) ag.attackCooldown = Math.max(0, ag.attackCooldown - dt);
      if (ag.attackProgress > 0) ag.attackProgress = Math.max(0, ag.attackProgress - dt * 3.4);
      if (ag.speechTimer > 0) {
        ag.speechTimer -= dt;
        if (ag.speechTimer <= 0) ag.speechBubble = null;
      }

      // Immortal Auto-Revive ("never end forever alive for all players")
      if (ag.hp <= 0 || ag.combatState === 'reviving') {
        if (ag.combatState !== 'reviving') {
          ag.combatState = 'reviving';
          ag.reviveTimer = 3.5;
          ag.speechBubble = 'Spirit enduring...';
          ag.speechTimer = 2.0;
        }
        ag.reviveTimer -= dt;
        if (ag.reviveTimer <= 0) {
          ag.hp = ag.maxHp;
          ag.reviveTimer = 0;
          ag.combatState = ag.guardOwnerId ? 'guarding' : ag.brainMode === 'mentor' ? 'teaching' : 'roaming';
          if (ag.worldId === wid) {
            this.spawnBurst(ag.x, ag.y, '#c084fc', 18, 130);
            this.spawnText(ag.x, ag.y - 28, 'REVIVED!', '#fde047', 1.05);
          }
        }
        continue;
      }

      // Only actively move & engage if in the current world (or follow master if guarded)
      const isMyGuard = ag.guardOwnerId === myId;
      if (isMyGuard && ag.worldId !== wid && !this.currentDungeon) {
        ag.worldId = wid;
        ag.x = this.state.x - 42;
        ag.y = this.state.y + 12;
        forceSyncAgents = true;
      }
      if (ag.worldId !== wid || this.currentDungeon) continue;

      const profile = AGENT_RACE_PROFILES[ag.race] || AGENT_RACE_PROFILES.human;
      const moveSpeed = 136 * profile.speedMult;
      const dmg = computeAgentDamage(ag.level, ag.race);

      // Helper to move toward a target position cleanly
      const moveToward = (tx: number, ty: number, speed: number, minDist = 12) => {
        const dx = tx - ag.x;
        const dy = ty - ag.y;
        const d = Math.hypot(dx, dy);
        if (d <= minDist) return d;
        ag.facing = Math.atan2(dy, dx);
        const step = Math.min(d, speed * dt);
        const res = resolveCircleTileCollision(
          ag.x + (dx / d) * step,
          ag.y + (dy / d) * step,
          10,
          (tileX, tileY) => this.getWalkableAt(tileX, tileY)
        );
        ag.walkDist += Math.hypot(res.x - ag.x, res.y - ag.y);
        ag.x = res.x;
        ag.y = res.y;
        return d;
      };

      const awardAgentProgress = (xpGain: number, isKill = false) => {
        if (isKill) ag.kills += 1;
        if (grantAgentXp(ag, xpGain)) {
          forceSyncAgents = true;
          this.spawnBurst(ag.x, ag.y, '#fde047', 24, 175);
          this.spawnText(ag.x, ag.y - 36, `LEVEL UP! Lv ${ag.level}`, '#fde047', 1.25);
          ag.speechBubble = `Reached Level ${ag.level}!`;
          ag.speechTimer = 2.6;
        }
      };

      // Helper to attack an enemy monster
      const strikeEnemy = (target: EnemyInstance) => {
        ag.facing = Math.atan2(target.y - ag.y, target.x - ag.x);
        if (ag.attackCooldown > 0) return;
        ag.attackCooldown = ag.race === 'rabbit' ? 0.52 : 0.68;
        ag.attackProgress = 1;
        this.vfxEffects.push({
          kind: 'slash_arc',
          x: ag.x,
          y: ag.y,
          angle: ag.facing,
          radius: 44,
          life: 0.2,
          maxLife: 0.2,
          color: profile.accentColor,
          color2: '#ffffff',
          sweepDir: 1,
        });
        const actualDmg = Math.max(10, Math.round(dmg * (0.9 + Math.random() * 0.25)));
        target.hp = Math.max(0, target.hp - actualDmg);
        target.hitFlash = 0.08;
        this.spawnBurst(target.x, target.y, profile.accentColor, 6, 95);
        this.spawnText(target.x, target.y - target.size - 8, `${actualDmg}`, profile.accentColor, 0.9);

        // Grinding brains earn real combat XP on hit + major bounty on kill
        if (!isMyGuard && ag.brainMode === 'grind') {
          const hitXp = Math.max(10, Math.round(14 + actualDmg * 0.28));
          awardAgentProgress(hitXp, false);
        }

        if (target.hp <= 0) {
          this.handleEnemyDefeat(target);
          const baseKillXp = 90 + Math.round(target.maxHp * 0.4) + Math.round(target.damage * 2.5) + (target.isBoss ? 250 : 0);
          const xpReward = !isMyGuard && ag.brainMode === 'grind' ? Math.round(baseKillXp * 1.45) : baseKillXp;
          this.spawnText(ag.x, ag.y - 26, `+${xpReward} XP`, '#38bdf8', 0.88);
          awardAgentProgress(xpReward, true);
          forceSyncAgents = true;
        } else if (Math.random() < 0.35 && target.state !== 'dead') {
          ag.hp = Math.max(0, ag.hp - Math.max(2, Math.round(target.damage * 0.24)));
          ag.hitFlash = 0.06;
        }
      };

      // 1. PERSONAL GUARD BRAIN (Bound via [E] or Admin Panel "Follow Me / Guard")
      if (isMyGuard) {
        ag.combatState = 'guarding';
        const masterDist = Math.hypot(this.state.x - ag.x, this.state.y - ag.y);
        if (masterDist > 420) {
          ag.x = this.state.x - 42;
          ag.y = this.state.y + 12;
          this.spawnBurst(ag.x, ag.y, '#fde047', 12, 100);
          continue;
        }

        // Defend master against any nearby monster OR hostile PvP Fighter
        let hostileFighter: WorldAgentState | null = null;
        let fighterDist = 250;
        for (const other of this.worldAgents) {
          if (other.id === ag.id || other.worldId !== wid || other.combatState === 'reviving') continue;
          if (other.brainMode === 'pvp_hunt' && other.guardOwnerId !== myId) {
            const d = Math.hypot(other.x - this.state.x, other.y - this.state.y);
            if (d < fighterDist) {
              fighterDist = d;
              hostileFighter = other;
            }
          }
        }

        let threat: EnemyInstance | null = null;
        let threatDist = 250;
        for (const en of this.enemies) {
          if (en.state === 'dead') continue;
          const d = Math.hypot(en.x - this.state.x, en.y - this.state.y);
          if (d < threatDist) {
            threatDist = d;
            threat = en;
          }
        }

        if (hostileFighter && (!threat || fighterDist < threatDist)) {
          const dToF = Math.hypot(hostileFighter.x - ag.x, hostileFighter.y - ag.y);
          if (dToF > 40) {
            moveToward(hostileFighter.x, hostileFighter.y, moveSpeed * 1.18, 36);
          } else {
            ag.facing = Math.atan2(hostileFighter.y - ag.y, hostileFighter.x - ag.x);
            if (ag.attackCooldown <= 0) {
              ag.attackCooldown = 0.65;
              ag.attackProgress = 1;
              this.vfxEffects.push({
                kind: 'slash_arc',
                x: ag.x,
                y: ag.y,
                angle: ag.facing,
                radius: 44,
                life: 0.2,
                maxLife: 0.2,
                color: '#fde047',
                color2: '#ffffff',
                sweepDir: 1,
              });
              const guardDmg = Math.max(12, Math.round(dmg * 1.05));
              hostileFighter.hp = Math.max(0, hostileFighter.hp - guardDmg);
              hostileFighter.hitFlash = 0.08;
              this.spawnBurst(hostileFighter.x, hostileFighter.y, '#fde047', 8, 100);
              this.spawnText(hostileFighter.x, hostileFighter.y - 26, `${guardDmg}`, '#fde047', 0.95);
              if (hostileFighter.hp <= 0) awardAgentProgress(140, true);
            }
          }
        } else if (threat) {
          const dToThreat = Math.hypot(threat.x - ag.x, threat.y - ag.y);
          if (dToThreat > 40) {
            moveToward(threat.x, threat.y, moveSpeed * 1.15, 36);
          } else {
            strikeEnemy(threat);
          }
        } else {
          // Orbit flank behind hero smoothly
          const flankAngle = this.facing + Math.PI * 0.78;
          const anchorX = this.state.x + Math.cos(flankAngle) * 44;
          const anchorY = this.state.y + Math.sin(flankAngle) * 44;
          if (Math.hypot(anchorX - ag.x, anchorY - ag.y) > 16) {
            moveToward(anchorX, anchorY, moveSpeed * 1.15, 14);
          } else {
            ag.facing = this.facing;
          }
        }
        continue;
      }

      // 2. MENTOR BRAIN ("stop and learn players what to do")
      if (ag.brainMode === 'mentor') {
        const distToPlayer = Math.hypot(this.state.x - ag.x, this.state.y - ag.y);
        if (distToPlayer < 270) {
          ag.combatState = 'teaching';
          if (distToPlayer > 66) {
            moveToward(this.state.x, this.state.y, moveSpeed * 0.92, 62);
          } else {
            ag.facing = Math.atan2(this.state.y - ag.y, this.state.x - ag.x);
            if (!ag.speechBubble || ag.speechTimer <= 0.1) {
              const nearDanger = this.enemies.filter(
                (en) => en.state !== 'dead' && Math.hypot(en.x - this.state.x, en.y - this.state.y) < 220
              ).length;
              ag.speechBubble = pickMentorLesson({
                playerHpRatio: hpRatio,
                playerLevel: this.state.level,
                worldId: wid,
                hasMounted: this.state.isMounted,
                nearbyEnemies: nearDanger,
                seedIndex: Math.floor(this.totalTime / 4.2 + ag.x),
              });
              ag.speechTimer = 4.4;
            }
          }
        } else {
          const patAng = this.totalTime * 0.45 + ag.homeX * 0.01;
          const px = ag.homeX + Math.cos(patAng) * 75;
          const py = ag.homeY + Math.sin(patAng) * 75;
          moveToward(px, py, moveSpeed * 0.55, 16);
        }
        continue;
      }

      // 3. FIGHTERS BRAIN ('pvp_hunt' — Hunt & Attack Other Players + Rival Combatants)
      if (ag.brainMode === 'pvp_hunt') {
        const canAttackLocal =
          this.screen === 'playing' &&
          this.totalTime > 5 &&
          !this.externalModalOpen &&
          this.activeDrawer === null &&
          !this.activePermissions.includes('god_mode');

        const pvpTarget = pickFighterPvpTarget({
          fighter: ag,
          remotePlayers: this.remotePlayers,
          localPlayer: {
            clientId: getClientOwnerId(),
            name: myName,
            x: this.state.x,
            y: this.state.y,
            hp: this.state.hp,
            worldId: wid,
            canAttackLocal,
          },
          otherAgents: this.worldAgents,
          maxRange: 760,
        });

        if (pvpTarget) {
          ag.combatState = 'fighting';
          if (pvpTarget.dist > 44) {
            moveToward(pvpTarget.x, pvpTarget.y, moveSpeed * 1.18, 40);
          } else {
            ag.facing = Math.atan2(pvpTarget.y - ag.y, pvpTarget.x - ag.x);
            if (ag.attackCooldown <= 0) {
              ag.attackCooldown = 0.9;
              ag.attackProgress = 1;
              this.vfxEffects.push({
                kind: 'slash_arc',
                x: ag.x,
                y: ag.y,
                angle: ag.facing,
                radius: 48,
                life: 0.22,
                maxLife: 0.22,
                color: '#ef4444',
                color2: '#fde047',
                sweepDir: 1,
                isHeavy: true,
              });

              if (pvpTarget.kind === 'remote_player') {
                const mpDmg = Math.max(14, Math.round(dmg * 0.65));
                realmSocket.sendAgentPvpAttack({
                  agentId: ag.id,
                  targetClientId: pvpTarget.clientId,
                  damage: mpDmg,
                  weaponId: ag.weaponId,
                });
                this.spawnBurst(pvpTarget.x, pvpTarget.y, '#ef4444', 10, 130);
                this.spawnText(pvpTarget.x, pvpTarget.y - 28, `${mpDmg}!`, '#f87171', 1.08);
              } else if (pvpTarget.kind === 'local_player') {
                const rawDuelDmg = Math.max(8, Math.round(dmg * 0.45));
                const maxFairDuelHit = Math.max(12, Math.round(derived.maxHp * 0.22));
                const duelDmg = Math.min(rawDuelDmg, maxFairDuelHit);
                this.damagePlayer(duelDmg, null, derived);
              } else if (pvpTarget.kind === 'rival_agent') {
                const rival = this.worldAgents.find((x) => x.id === pvpTarget.agentId);
                if (rival && rival.combatState !== 'reviving') {
                  const rivalDmg = Math.max(12, Math.round(dmg * 0.55));
                  rival.hp = Math.max(0, rival.hp - rivalDmg);
                  rival.hitFlash = 0.08;
                  this.spawnBurst(rival.x, rival.y, '#ef4444', 8, 110);
                  this.spawnText(rival.x, rival.y - 26, `${rivalDmg}`, '#fca5a5', 0.95);
                  if (rival.hp <= 0) {
                    this.spawnText(ag.x, ag.y - 28, '+PVP WIN!', '#fde047', 1.1);
                    awardAgentProgress(180 + rival.level * 10, true);
                    forceSyncAgents = true;
                  }
                }
              }
            }
          }
          continue;
        }
      }

      // 4. GRIND LEVELS BRAIN (Wide Monster Search + Active Roaming + XP & Leveling)
      let nearestMonster: EnemyInstance | null = null;
      let nearestDist = ag.brainMode === 'grind' ? 980 : 460;
      for (const en of this.enemies) {
        if (en.state === 'dead') continue;
        const d = Math.hypot(en.x - ag.x, en.y - ag.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearestMonster = en;
        }
      }

      if (nearestMonster) {
        ag.combatState = 'hunting';
        if (nearestDist > 42) {
          moveToward(nearestMonster.x, nearestMonster.y, moveSpeed * 1.12, 38);
        } else {
          strikeEnemy(nearestMonster);
        }
      } else {
        ag.combatState = 'roaming';
        const roamRadius = ag.brainMode === 'grind' ? 260 : 120;
        const patAng = this.totalTime * 0.6 + ag.homeY * 0.02;
        const rx = ag.homeX + Math.cos(patAng) * roamRadius;
        const ry = ag.homeY + Math.sin(patAng * 0.85) * roamRadius;
        moveToward(rx, ry, moveSpeed * 0.78, 16);
      }
    }

    this.agentSyncTimer += dt;
    if (forceSyncAgents || this.agentSyncTimer >= 2.2) {
      this.agentSyncTimer = 0;
      realmSocket.syncWorldAgentsState(this.worldAgents);
    }
  }

  private updateProjectiles(dt: number, derived: ReturnType<typeof computeDerivedStats>): void {
    const pvpActive = Boolean(
      this.activeServer &&
        (this.activeServer.rules.pvpEnabled || this.activeServer.rules.mode === 'pvp')
    );
    const myId = getClientOwnerId();
    const myWorldId = this.getWorldId();

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const tx = Math.floor(p.x / TILE_SIZE);
      const ty = Math.floor(p.y / TILE_SIZE);
      if (p.life <= 0 || !this.getWalkableAt(tx, ty)) {
        this.spawnBurst(p.x, p.y, p.color, 5, 70);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.fromPlayer) {
        let hit = false;
        for (const e of this.enemies) {
          if (e.state === 'dead') continue;
          if (Math.hypot(e.x - p.x, e.y - p.y) <= e.size + p.radius) {
            this.damageEnemy(e, p.damage, derived.critChance, derived.critMultiplier, false, false);
            hit = true;
            break;
          }
        }
        if (!hit && pvpActive && !this.currentDungeon) {
          for (const rp of this.remotePlayers) {
            if (rp.clientId === myId) continue;
            if (!this.coliseumMode && (rp.worldId || 'mortal') !== myWorldId) continue;
            if (Math.hypot(rp.x - p.x, rp.y - p.y) <= 16 + p.radius) {
              realmSocket.sendPvpAttack({
                x: p.x,
                y: p.y,
                facing: Math.atan2(p.vy, p.vx),
                range: 32,
                damage: p.damage,
                isHeavy: false,
                isAoE: true,
                critChance: derived.critChance,
                critMult: derived.critMultiplier,
                element: p.element,
                weaponId: this.state.equipment.mainWeapon?.itemId,
              });
              hit = true;
              break;
            }
          }
        }
        if (hit) this.projectiles.splice(i, 1);
      } else {
        if (Math.hypot(this.state.x - p.x, this.state.y - p.y) <= 12 + p.radius) {
          this.damagePlayer(p.damage, null, derived);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  // === ALLIED ARMY SQUAD SIMULATION ===
  public toggleArmyDeployment(): void {
    if (this.alliesDeployed) {
      this.allies = [];
      this.alliesDeployed = false;
      this.notify('Army Squad returned to garrison.');
      return;
    }

    this.allies = [];
    for (const sq of this.state.army) {
      const def = ARMY_UNITS[sq.unitId];
      if (!def) continue;
      for (let i = 0; i < Math.min(sq.count, 8); i++) {
        this.allies.push({
          uid: `ally_${sq.unitId}_${i}`,
          unitId: sq.unitId,
          x: this.state.x + (Math.random() - 0.5) * 60,
          y: this.state.y + 40 + (Math.random() - 0.5) * 30,
          hp: def.hp * (1 + (sq.level - 1) * 0.2),
          maxHp: def.hp * (1 + (sq.level - 1) * 0.2),
          attack: def.attack * (1 + (sq.level - 1) * 0.2),
          speed: def.speed,
          role: def.role,
          color: def.color,
          cooldown: 0,
          facing: 0,
          walkDist: 0,
        });
      }
    }
    this.alliesDeployed = this.allies.length > 0;
    this.notify(
      this.alliesDeployed
        ? `Deployed ${this.allies.length} Soldiers (${this.state.armyFormation.replace('_', ' ')})!`
        : 'Recruit soldiers in the Kingdom/Army panel [B] first!'
    );
  }

  private updateAllies(dt: number): void {
    if (!this.alliesDeployed || this.allies.length === 0) return;

    this.allies.forEach((a, idx) => {
      if (a.cooldown > 0) a.cooldown -= dt;

      // Nearest enemy within 260px
      let nearest: EnemyInstance | null = null;
      let bestDist = 260;
      for (const e of this.enemies) {
        if (e.state === 'dead') continue;
        const d = Math.hypot(e.x - a.x, e.y - a.y);
        if (d < bestDist) {
          bestDist = d;
          nearest = e;
        }
      }

      if (nearest) {
        const range = a.role === 'ranged' || a.role === 'mage' ? 190 : 34;
        if (bestDist > range) {
          const ang = Math.atan2(nearest.y - a.y, nearest.x - a.x);
          a.x += Math.cos(ang) * a.speed * dt;
          a.y += Math.sin(ang) * a.speed * dt;
          a.walkDist += a.speed * dt;
          a.facing = ang;
        } else if (a.cooldown <= 0) {
          a.cooldown = 1.1;
          if (a.role === 'ranged' || a.role === 'mage') {
            const ang = Math.atan2(nearest.y - a.y, nearest.x - a.x);
            this.projectiles.push({
              fromPlayer: true,
              x: a.x,
              y: a.y,
              vx: Math.cos(ang) * 340,
              vy: Math.sin(ang) * 340,
              damage: a.attack,
              radius: 4,
              life: 0.9,
              color: a.role === 'mage' ? '#c084fc' : '#f8fafc',
              element: 'physical',
            });
          } else {
            this.damageEnemy(nearest, a.attack, 0.1, 1.5, false, false);
          }
        }
      } else {
        // Hold tactical formation around player!
        const slot = this.getFormationOffset(this.state.armyFormation, idx, this.allies.length);
        const tx = this.state.x + slot.dx;
        const ty = this.state.y + slot.dy;
        const d = Math.hypot(tx - a.x, ty - a.y);
        if (d > 10) {
          const ang = Math.atan2(ty - a.y, tx - a.x);
          a.x += Math.cos(ang) * Math.min(a.speed * 1.15, d * 4) * dt;
          a.y += Math.sin(ang) * Math.min(a.speed * 1.15, d * 4) * dt;
          a.walkDist += a.speed * dt;
          a.facing = ang;
        }
      }
    });
  }

  private getFormationOffset(form: ArmyFormation, idx: number, total: number): { dx: number; dy: number } {
    const col = idx - (total - 1) / 2;
    if (form === 'surround') {
      const ang = (idx / Math.max(1, total)) * Math.PI * 2;
      return { dx: Math.cos(ang) * 58, dy: Math.sin(ang) * 58 };
    }
    if (form === 'cavalry_wedge') {
      const row = Math.floor(idx / 2);
      const side = idx % 2 === 0 ? -1 : 1;
      return { dx: side * (24 + row * 18), dy: 34 + row * 22 };
    }
    if (form === 'shield_wall') {
      return { dx: col * 24, dy: -36 };
    }
    return { dx: col * 26, dy: 42 };
  }

  private checkLandmarksAndPickups(dt: number): void {
    // Auto-pickup nearby ground loot drops
    for (let i = this.lootDrops.length - 1; i >= 0; i--) {
      const l = this.lootDrops[i];
      l.bobPhase += dt * 4;
      if (Math.hypot(l.x - this.state.x, l.y - this.state.y) < 28) {
        if (l.gold) this.state.gold += l.gold;
        this.addItemToInventory(l.itemId, l.qty);
        const name = ITEMS[l.itemId]?.name || l.itemId;
        this.spawnText(this.state.x, this.state.y - 20, `+${l.qty} ${name}`, '#38bdf8', 0.95);
        audioManager.playPickupOrLevel(false);
        this.lootDrops.splice(i, 1);
      }
    }

    // Discover landmarks as player explores
    if (!this.currentDungeon && !this.coliseumMode && this.getWorldId() === 'mortal') {
      const tx = Math.floor(this.state.x / TILE_SIZE);
      const ty = Math.floor(this.state.y / TILE_SIZE);
      for (const lm of LANDMARKS) {
        if (!this.state.discoveredLandmarks.includes(lm.id) && Math.hypot(tx - lm.tileX, ty - lm.tileY) <= 13) {
          this.state.discoveredLandmarks.push(lm.id);
          this.gainXp(65);
          this.notify(`Discovered ${lm.name}! (+65 XP · Fast Travel Unlocked)`);
          audioManager.playPickupOrLevel(false);
          this.autoSaveNow(false);
        }
      }
    }
  }

  private getNearbyWorldFeature(): { key: string; kind: 'chest' | 'shrine' | 'crystal'; tx: number; ty: number } | null {
    if (this.currentDungeon || this.coliseumMode) return null;
    const wid = this.getWorldId();
    const tx = Math.floor(this.state.x / TILE_SIZE);
    const ty = Math.floor(this.state.y / TILE_SIZE);
    const opened = this.state.openedFeatures || [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = tx + dx;
        const ny = ty + dy;
        const key = `${wid}:${nx},${ny}`;
        if (opened.includes(key) || (wid === 'mortal' && opened.includes(`${nx},${ny}`))) continue;
        const feat = wid === 'mortal' ? getWorldFeatureAt(nx, ny) : getAscendedFeatureAt(wid, nx, ny);
        if (feat) return { key: wid === 'mortal' ? `${nx},${ny}` : key, kind: feat, tx: nx, ty: ny };
      }
    }
    return null;
  }

  private tryInteract(): void {
    if (this.coliseumMode) return;

    // 0. Owner's Golden Throne in White-Gold Heaven
    if (!this.currentDungeon && this.getWorldId() === 'heaven') {
      const throneX = HEAVEN_THRONE_TILE.tx * TILE_SIZE + 16;
      const throneY = HEAVEN_THRONE_TILE.ty * TILE_SIZE + 16;
      if (Math.hypot(this.state.x - throneX, this.state.y - throneY) < 54) {
        this.toggleSitOnHeavenThrone();
        return;
      }
    }

    // 1. Dungeon Exit Portal
    if (this.currentDungeon) {
      if (Math.hypot(this.state.x - this.currentDungeon.exitX, this.state.y - this.currentDungeon.exitY) < 55) {
        this.exitDungeon();
        return;
      }
    }

    // 2. NPC Dialogue / Shop / Quests
    const nearNpc = this.getNearbyNpc();
    if (nearNpc) {
      this.setDrawer('dialogue', nearNpc);
      return;
    }

    // 2b. Recruit unguarded Living Adventurer as Personal Guard [E]
    const myId = getClientOwnerId();
    const nearAgent = this.getNearbyWorldAgent();
    if (nearAgent && nearAgent.guardOwnerId !== myId) {
      const res = applyGuardToggle(
        this.worldAgents,
        nearAgent.id,
        myId,
        this.state.customization.name
      );
      if (res.agent) {
        realmSocket.claimWorldAgentGuard(res.agent.id, myId, this.state.customization.name);
        this.spawnBurst(res.agent.x, res.agent.y, '#fde047', 20, 140);
        audioManager.playPickupOrLevel(true);
        this.notify(`${res.agent.name} is now your Personal Guard!`);
        this.emitHud(true);
      }
      return;
    }

    // 3. Dungeon Entrance Portal
    const nearPortal = this.getNearbyDungeonLandmark();
    if (nearPortal && nearPortal.dungeonId) {
      this.enterDungeon(nearPortal.dungeonId);
      return;
    }

    // 4. Interactive World Chests, Shrines, and Arcane Crystals
    const wid = this.getWorldId();
    const feat = this.getNearbyWorldFeature();
    if (feat) {
      if (!this.state.openedFeatures) this.state.openedFeatures = [];
      this.state.openedFeatures.push(feat.key);
      const wx = feat.tx * TILE_SIZE + 16;
      const wy = feat.ty * TILE_SIZE + 16;

      if (feat.kind === 'chest') {
        const bonusGold = (90 + Math.round(this.state.level * 14)) * (wid === 'mortal' ? 1 : 2);
        const lootPool = ['greater_elixir', 'crimson_potion', 'sunstone_ring', 'knights_longsword', 'crimson_cloak'];
        const itemId = lootPool[(feat.tx + feat.ty) % lootPool.length];
        this.state.gold += bonusGold;
        this.addItemToInventory(itemId, 1);
        this.gainXp((120 + this.state.level * 10) * (wid === 'mortal' ? 1 : 2));
        this.spawnBurst(wx, wy, '#fde047', 22, 160);
        this.notify(`Opened Treasure Chest: +${bonusGold}g & ${ITEMS[itemId]?.name || itemId}!`);
      } else if (feat.kind === 'shrine') {
        const derived = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
        this.state.hp = derived.maxHp;
        this.state.stamina = derived.maxStamina;
        this.state.mana = derived.maxMana;
        this.gainXp(150 + this.state.level * 12);
        this.spawnBurst(wx, wy, '#38bdf8', 24, 180);
        this.notify('Blessing Shrine Activated! Vitality, Mana & Stamina restored.');
      } else {
        const isFireRealm = wid === 'inferno' || wid === 'chaos' || (wid === 'mortal' && getBiomeAt(feat.tx, feat.ty) === 'volcanic_lands');
        const shardId = isFireRealm ? 'dragon_scale' : 'shadow_shard';
        this.addItemToInventory(shardId, 1);
        this.gainXp(140 + this.state.level * 10);
        this.spawnBurst(wx, wy, '#c084fc', 20, 150);
        this.notify(`Harvested Arcane Crystal: +1 ${ITEMS[shardId]?.name || shardId}!`);
      }
      audioManager.playPickupOrLevel(true);
      this.autoSaveNow(true);
      return;
    }

    // 5. Gatherable Resource Node (Sunherb, Ore, Timber)
    const tx = Math.floor(this.state.x / TILE_SIZE);
    const ty = Math.floor(this.state.y / TILE_SIZE);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = tx + dx;
        const ny = ty + dy;
        const key = `${wid}:${nx},${ny}`;
        if (this.gatheredNodes.has(key)) continue;
        const prop = wid === 'mortal' ? getTreeOrPropAt(nx, ny) : getAscendedPropAt(wid, nx, ny);
        if (prop === 'herb' || prop === 'ore' || prop === 'tree' || prop === 'pine') {
          this.gatheredNodes.add(key);
          const itemId = prop === 'herb' ? 'sunherb' : prop === 'ore' ? 'iron_ore' : 'timber_log';
          this.addItemToInventory(itemId, 2);
          if (itemId === 'timber_log') this.state.kingdom.wood += 4;
          if (itemId === 'iron_ore') this.state.kingdom.iron += 3;
          this.advanceQuestObjective('collect', itemId, 2);
          this.spawnText(this.state.x, this.state.y - 24, `+2 ${ITEMS[itemId]?.name}`, '#4ade80', 1);
          audioManager.playPickupOrLevel(false);
          this.autoSaveNow(false);
          return;
        }
      }
    }

    // 6. Toggle/Dismiss existing Personal Guard if no chest/resource/NPC was triggered
    if (nearAgent && nearAgent.guardOwnerId === myId) {
      const res = applyGuardToggle(
        this.worldAgents,
        nearAgent.id,
        myId,
        this.state.customization.name
      );
      if (res.agent) {
        realmSocket.claimWorldAgentGuard(res.agent.id, null, null);
        this.spawnBurst(res.agent.x, res.agent.y, '#38bdf8', 14, 110);
        audioManager.playPickupOrLevel(false);
        this.notify(`Dismissed ${res.agent.name} from Guard duty.`);
        this.emitHud(true);
      }
    }
  }

  private getNearbyNpc(): NpcDef | null {
    if (this.currentDungeon || this.coliseumMode) return null;
    const wid = this.getWorldId();
    for (const npc of NPCS) {
      if ((npc.worldId || 'mortal') !== wid) continue;
      const nx = npc.tileX * TILE_SIZE + 16;
      const ny = npc.tileY * TILE_SIZE + 16;
      if (Math.hypot(this.state.x - nx, this.state.y - ny) < 62) {
        return npc;
      }
    }
    return null;
  }

  public restAtTavern(npc: NpcDef): boolean {
    const cost = Math.max(0, npc.restCost || 0);
    if (cost > 0 && this.state.gold < cost) {
      this.notify(`Need ${cost}g to rest at ${npc.name}'s lobby bar.`);
      return false;
    }
    if (cost > 0) this.state.gold -= cost;
    const derived = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
    this.state.hp = derived.maxHp;
    this.state.stamina = derived.maxStamina;
    this.state.mana = derived.maxMana;
    const activeMount = this.state.activeMountId ? MOUNTS[this.state.activeMountId] : null;
    this.mountStamina = activeMount ? activeMount.maxStamina : 120;
    this.abilityCooldowns = [0, 0, 0, 0];
    this.state.timeOfDay = (this.state.timeOfDay + 2) % 24;
    this.spawnBurst(this.state.x, this.state.y, '#fbbf24', 28, 170);
    this.spawnText(this.state.x, this.state.y - 32, 'RESTED · FULL VITALITY!', '#fde047', 1.15);
    audioManager.playPickupOrLevel(true);
    this.autoSaveNow(false, true);
    this.notify(`Rested at ${npc.name}'s Lobby Bar — HP, Mana & Stamina restored to 100%!`);
    this.emitHud(true);
    return true;
  }

  private getNearbyDungeonLandmark(): Landmark | null {
    if (this.currentDungeon || this.coliseumMode || this.getWorldId() !== 'mortal') return null;
    for (const lm of LANDMARKS) {
      if (!lm.dungeonId) continue;
      const lx = lm.tileX * TILE_SIZE + 16;
      const ly = lm.tileY * TILE_SIZE + 16;
      if (Math.hypot(this.state.x - lx, this.state.y - ly) < 62) {
        return lm;
      }
    }
    return null;
  }

  private getNearbyActiveBoss(): EnemyInstance | null {
    return (
      this.enemies.find(
        (e) => e.isBoss && e.state !== 'dead' && Math.hypot(e.x - this.state.x, e.y - this.state.y) < 420
      ) || null
    );
  }

  // === INVENTORY, EQUIPMENT, QUESTS, MOUNTS, KINGDOM ===

  public addItemToInventory(itemId: string, qty = 1): void {
    const def = ITEMS[itemId];
    if (!def) return;
    if (def.stackable) {
      const existing = this.state.inventory.find((i) => i.itemId === itemId);
      if (existing) {
        existing.quantity += qty;
        return;
      }
    }
    this.state.inventory.push({
      instanceId: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      itemId,
      quantity: qty,
      upgradeLevel: 0,
    });
  }

  public equipItem(instanceId: string): void {
    const idx = this.state.inventory.findIndex((i) => i.instanceId === instanceId);
    if (idx < 0) return;
    const entry = this.state.inventory[idx];
    const def = ITEMS[entry.itemId];
    if (!def || !def.equipSlot) return;

    const prev = this.state.equipment[def.equipSlot];
    this.state.inventory.splice(idx, 1);
    if (prev) this.state.inventory.push(prev);
    this.state.equipment[def.equipSlot] = entry;
    audioManager.playPickupOrLevel(false);
    this.autoSaveNow(false);
    this.emitHud(true);
  }

  public useInventoryItem(instanceId: string): void {
    const idx = this.state.inventory.findIndex((i) => i.instanceId === instanceId);
    if (idx < 0) return;
    const entry = this.state.inventory[idx];
    const def = ITEMS[entry.itemId];
    if (!def || def.category !== 'consumable') return;

    const derived = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
    if (def.healHp) this.state.hp = Math.min(derived.maxHp, this.state.hp + def.healHp);
    if (def.healStamina) this.state.stamina = Math.min(derived.maxStamina, this.state.stamina + def.healStamina);
    if (def.healMana) this.state.mana = Math.min(derived.maxMana, this.state.mana + def.healMana);

    entry.quantity -= 1;
    if (entry.quantity <= 0) this.state.inventory.splice(idx, 1);
    this.spawnBurst(this.state.x, this.state.y, '#4ade80', 12, 100);
    audioManager.playPickupOrLevel(false);
    this.emitHud(true);
  }

  public useQuickPotion(): void {
    const pot = this.state.inventory.find(
      (i) => i.itemId === 'crimson_potion' || i.itemId === 'greater_elixir' || i.itemId === 'roasted_venison'
    );
    if (!pot) {
      this.notify('No healing potions in bag!');
      return;
    }
    this.useInventoryItem(pot.instanceId);
  }

  public toggleMount(): void {
    if (this.currentDungeon) {
      this.notify('Cannot ride mounts inside dungeons.');
      return;
    }
    if (!this.state.activeMountId) return;
    this.state.isMounted = !this.state.isMounted;
    this.squashX = 1.2;
    this.squashY = 0.85;
    this.spawnBurst(this.state.x, this.state.y + 8, '#fbbf24', 10, 90);
    audioManager.playPickupOrLevel(false);
    this.emitHud(true);
  }

  public allocateAttribute(attr: keyof PlayerAttributes, requestedAmount: number): number {
    const res = allocateAttributePoints(
      this.state.attributes,
      this.state.skillPoints,
      attr,
      requestedAmount
    );
    if (res.allocated <= 0) return 0;
    this.state.attributes = res.nextAttributes;
    this.state.skillPoints = res.remainingSkillPoints;
    const derived = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
    this.state.hp = Math.min(derived.maxHp, this.state.hp + (attr === 'vitality' ? res.allocated * 10 : 0));
    this.state.mana = Math.min(derived.maxMana, this.state.mana + (attr === 'intelligence' ? res.allocated * 8 : 0));
    this.state.stamina = Math.min(derived.maxStamina, this.state.stamina + (attr === 'agility' ? res.allocated * 4 : 0));
    audioManager.playPickupOrLevel(false);
    this.notify(`Added +${res.allocated} ${attr.toUpperCase()} (${res.remainingSkillPoints} pts left)`);
    this.autoSaveNow(true, true);
    return res.allocated;
  }

  public buyStoreItem(itemId: string, equipAfter = false): boolean {
    const item = ITEMS[itemId];
    if (!item || item.category === 'quest') return false;
    if (this.state.gold < item.value) {
      this.notify(`Need ${item.value.toLocaleString()} Gold to buy ${item.name}!`);
      return false;
    }
    this.state.gold -= item.value;
    this.addItemToInventory(itemId, 1);
    if (equipAfter && item.equipSlot) {
      const added = [...this.state.inventory].reverse().find((i) => i.itemId === itemId);
      if (added) {
        this.equipItem(added.instanceId);
      }
    }
    audioManager.playPickupOrLevel(true);
    this.notify(`Purchased ${item.name} — saved to Account Vault!`);
    this.autoSaveNow(true, true);
    return true;
  }

  public buyOrEquipMount(mountId: string): boolean {
    const m = MOUNTS[mountId];
    if (!m) return false;
    const { rarity, score } = computeMountAutoRarity(m);
    if (this.state.ownedMounts.includes(mountId)) {
      this.state.activeMountId = mountId;
      this.mountStamina = m.maxStamina;
      audioManager.playPickupOrLevel(false);
      this.notify(`Summoned ${m.name} [${rarity.toUpperCase()} · Score ${score}]!`);
      this.autoSaveNow(true, true);
      return true;
    }
    if (this.state.gold < m.cost) {
      this.notify(`Need ${m.cost.toLocaleString()} Gold to acquire ${m.name}!`);
      return false;
    }
    this.state.gold -= m.cost;
    this.state.ownedMounts.push(mountId);
    this.state.activeMountId = mountId;
    this.mountStamina = m.maxStamina;
    this.spawnBurst(this.state.x, this.state.y, '#fbbf24', 22, 160);
    audioManager.playPickupOrLevel(true);
    this.notify(`Acquired ${m.name} (${rarity.toUpperCase()} · Auto-Rarity ${score})!`);
    this.autoSaveNow(true, true);
    return true;
  }

  public rollMysteryHorseCrate(cost = 450): { mountId: string; alreadyOwned: boolean } | null {
    if (this.state.gold < cost) {
      this.notify(`Need ${cost.toLocaleString()} Gold for Auto-Rarity Horse Summon!`);
      return null;
    }
    const allHorses = Object.values(MOUNTS).filter(
      (m) => m.id !== 'brown_courser' && (m.kind === 'horse' || m.kind === 'warhorse' || m.kind === 'royal_horse')
    );
    const unowned = allHorses.filter((m) => !this.state.ownedMounts.includes(m.id));
    const pool = unowned.length > 0 ? unowned : allHorses;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    if (!picked) return null;

    this.state.gold -= cost;
    const alreadyOwned = this.state.ownedMounts.includes(picked.id);
    if (!alreadyOwned) {
      this.state.ownedMounts.push(picked.id);
    }
    this.state.activeMountId = picked.id;
    this.mountStamina = picked.maxStamina;
    const { rarity, score } = computeMountAutoRarity(picked);
    this.spawnBurst(this.state.x, this.state.y, '#fde047', 26, 175);
    audioManager.playPickupOrLevel(true);
    this.notify(
      alreadyOwned
        ? `Summoned ${picked.name} (${rarity.toUpperCase()} · Score ${score}) — already in stable!`
        : `NEW MODEL HORSE! ${picked.name} [${rarity.toUpperCase()} · Auto-Rarity ${score}] unlocked!`
    );
    this.autoSaveNow(true, true);
    return { mountId: picked.id, alreadyOwned };
  }

  public buyOrSummonCompanion(companionId: string): boolean {
    const comp = COMPANIONS[companionId];
    if (!comp) return false;
    if (!this.state.ownedCompanions) this.state.ownedCompanions = ['flame_sprite'];
    if (this.state.ownedCompanions.includes(companionId)) {
      this.state.activeCompanionId = this.state.activeCompanionId === companionId ? null : companionId;
      audioManager.playPickupOrLevel(false);
      this.notify(
        this.state.activeCompanionId
          ? `Summoned ${comp.name} (${comp.buffDescription})!`
          : `Dismissed ${comp.name}.`
      );
      this.autoSaveNow(true, true);
      return true;
    }
    if (this.state.gold < comp.tamingCostGold) {
      this.notify(`Need ${comp.tamingCostGold.toLocaleString()} Gold to tame ${comp.name}!`);
      return false;
    }
    this.state.gold -= comp.tamingCostGold;
    this.state.ownedCompanions.push(companionId);
    this.state.activeCompanionId = companionId;
    this.spawnBurst(this.state.x, this.state.y, comp.colorAccent, 20, 140);
    audioManager.playPickupOrLevel(true);
    this.notify(`Tamed & Summoned ${comp.name}! Saved forever.`);
    this.autoSaveNow(true, true);
    return true;
  }

  public unlockGrimoireSkill(skillId: string, pointCost: number): void {
    if (!this.state.unlockedSkills) this.state.unlockedSkills = [];
    if (this.state.unlockedSkills.includes(skillId)) return;
    this.state.skillPoints = Math.max(0, this.state.skillPoints - Math.max(0, pointCost));
    this.state.unlockedSkills.push(skillId);
    this.autoSaveNow(true, true);
  }

  public updateGrimoireSkillProgress(skillId: string, delta: number): void {
    if (!this.state.skillProgress) this.state.skillProgress = {};
    const cur = this.state.skillProgress[skillId] || { current: 0, completed: false, mastery: 0 };
    const nextCur = cur.current + delta;
    this.state.skillProgress[skillId] = {
      current: nextCur,
      completed: nextCur >= 3,
      mastery: Math.min(5, cur.mastery + 1),
    };
    this.autoSaveNow(true, true);
  }

  public fastTravelTo(landmarkId: string): void {
    const lm = LANDMARKS.find((l) => l.id === landmarkId);
    if (!lm || !this.state.discoveredLandmarks.includes(lm.id)) return;
    this.currentDungeon = null;
    this.state.currentDungeonId = null;
    this.state.x = lm.tileX * TILE_SIZE + 16;
    this.state.y = (lm.tileY + 2) * TILE_SIZE + 16;
    this.camX = this.state.x;
    this.camY = this.state.y;
    this.seedWorldEntities();
    this.setDrawer(null);
    this.notify(`Fast traveled to ${lm.name}`);
    this.autoSaveNow(false);
  }

  public gainXp(amount: number): void {
    const cap = this.getMaxLevelCap();
    if (this.state.level >= cap) {
      this.state.xp = 0;
      return;
    }
    const mult = this.activeServer?.rules.xpRate || 1;
    this.state.xp += Math.round(amount * mult);
    let needed = getXpToNext(this.state.level, cap);
    let leveledUp = false;
    while (this.state.level < cap && needed > 0 && this.state.xp >= needed) {
      this.state.xp -= needed;
      const oldLevel = this.state.level;
      this.state.level += 1;
      this.state.skillPoints += 2;
      leveledUp = true;
      const derived = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
      this.state.hp = derived.maxHp;
      this.state.stamina = derived.maxStamina;
      this.state.mana = derived.maxMana;
      audioManager.playPickupOrLevel(true);
      this.spawnBurst(this.state.x, this.state.y, '#fde047', 28, 190);
      if (oldLevel < 350 && this.state.level >= 350) {
        this.notify('LEVEL 350 REACHED! You can go to Inferno World via the Worlds Gate!');
      } else {
        this.notify(
          this.state.level >= cap
            ? `REALM CAP LEVEL ${cap} REACHED! Enter the next Ascended World to progress further!`
            : `LEVEL UP! Reached Level ${this.state.level} (+2 Attribute Points)`
        );
      }
      if (this.state.level >= cap) {
        this.state.xp = 0;
        break;
      }
      needed = getXpToNext(this.state.level, cap);
    }
    if (leveledUp) {
      this.autoSaveNow(true, true);
    }
  }

  public acceptQuest(questId: string): void {
    const def = QUESTS[questId];
    if (!def) return;
    if (this.state.quests.some((q) => q.questId === questId)) return;
    this.state.quests.push({
      questId,
      status: 'active',
      objectives: def.objectives.map((o) => ({ ...o, current: 0 })),
    });
    this.notify(`Quest Accepted: ${def.title}`);
    audioManager.playPickupOrLevel(false);
    this.autoSaveNow(false);
  }

  public completeQuest(questId: string): void {
    const prog = this.state.quests.find((q) => q.questId === questId);
    const def = QUESTS[questId];
    if (!prog || !def || prog.status !== 'ready') return;
    prog.status = 'completed';
    this.state.gold += def.rewardGold;
    this.gainXp(def.rewardXp);
    if (def.rewardRep) {
      this.state.factionRep[def.rewardRep.factionId] =
        (this.state.factionRep[def.rewardRep.factionId] || 0) + def.rewardRep.amount;
    }
    for (const itemId of def.rewardItems || []) {
      this.addItemToInventory(itemId, 1);
    }
    this.notify(`Quest Completed: ${def.title}!`);
    audioManager.playPickupOrLevel(true);
    this.autoSaveNow(false);
    this.emitHud(true);
  }

  private advanceQuestObjective(type: string, targetId: string, amount: number): void {
    for (const q of this.state.quests) {
      if (q.status !== 'active') continue;
      let allDone = true;
      for (const obj of q.objectives) {
        if (obj.type === type && obj.targetId.split('|').includes(targetId)) {
          obj.current = Math.min(obj.required, obj.current + amount);
        }
        if (obj.current < obj.required) allDone = false;
      }
      if (allDone) {
        q.status = 'ready';
        const def = QUESTS[q.questId];
        if (def) this.notify(`Quest Ready to Turn In: ${def.title}`);
      }
    }
  }

  private chunkCache = new Map<
    string,
    {
      canvas: HTMLCanvasElement;
      props: { tx: number; ty: number; key: string; kind: NonNullable<ReturnType<typeof getTreeOrPropAt>> }[];
      features: { tx: number; ty: number; key: string; kind: NonNullable<ReturnType<typeof getWorldFeatureAt>> }[];
      waterTiles: { tx: number; ty: number }[];
    }
  >();

  private getOrBuildChunk(worldId: GameWorldId, cx: number, cy: number) {
    const key = `${worldId}_${cx}_${cy}`;
    const cached = this.chunkCache.get(key);
    if (cached) return cached;

    const chunkTiles = 16;
    const c = document.createElement('canvas');
    c.width = chunkTiles * TILE_SIZE;
    c.height = chunkTiles * TILE_SIZE;
    const cctx = c.getContext('2d')!;
    cctx.imageSmoothingEnabled = false;

    const props: { tx: number; ty: number; key: string; kind: NonNullable<ReturnType<typeof getTreeOrPropAt>> }[] = [];
    const features: { tx: number; ty: number; key: string; kind: NonNullable<ReturnType<typeof getWorldFeatureAt>> }[] = [];
    const waterTiles: { tx: number; ty: number }[] = [];

    const startTx = cx * chunkTiles;
    const startTy = cy * chunkTiles;
    for (let ly = 0; ly < chunkTiles; ly++) {
      const ty = startTy + ly;
      if (ty < 0 || ty >= WORLD_TILES) continue;
      for (let lx = 0; lx < chunkTiles; lx++) {
        const tx = startTx + lx;
        if (tx < 0 || tx >= WORLD_TILES) continue;
        const tile = worldId === 'mortal' ? getTileAt(tx, ty) : getAscendedTileAt(worldId, tx, ty);
        const variant = (tx * 7 + ty * 13) & 3;
        const img = getTileSprite(tile, variant, 0);
        cctx.drawImage(img, lx * TILE_SIZE, ly * TILE_SIZE);

        if ((tx & 1) === 0 && (ty & 1) === 0 && (tile === 'water' || tile === 'shallow_water' || tile === 'lava')) {
          waterTiles.push({ tx, ty });
        }
        const prop = worldId === 'mortal' ? getTreeOrPropAt(tx, ty) : getAscendedPropAt(worldId, tx, ty);
        if (prop) {
          props.push({ tx, ty, key: `${tx},${ty}`, kind: prop });
        } else {
          const feat = worldId === 'mortal' ? getWorldFeatureAt(tx, ty) : getAscendedFeatureAt(worldId, tx, ty);
          if (feat) {
            features.push({ tx, ty, key: `${tx},${ty}`, kind: feat });
          }
        }
      }
    }

    if (this.chunkCache.size > 48) {
      const firstKey = this.chunkCache.keys().next().value;
      if (firstKey) this.chunkCache.delete(firstKey);
    }
    const entry = { canvas: c, props, features, waterTiles };
    this.chunkCache.set(key, entry);
    return entry;
  }

  // === RENDERING ===

  private render(): void {
    const w = this.canvas.clientWidth || 1280;
    const h = this.canvas.clientHeight || 720;
    const ctx = this.ctx;

    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, w, h);

    const shakeMag = this.shakeTrauma * this.shakeTrauma * 12;
    const sx = (Math.random() - 0.5) * shakeMag;
    const sy = (Math.random() - 0.5) * shakeMag;

    ctx.save();
    ctx.translate(w / 2 + sx, h / 2 + sy);
    ctx.scale(this.camZoom, this.camZoom);
    ctx.translate(-Math.round(this.camX), -Math.round(this.camY));

    const viewHalfW = w / 2 / this.camZoom + 96;
    const viewHalfH = h / 2 / this.camZoom + 96;
    const mapMaxTx = this.coliseumMode
      ? COLISEUM_WIDTH
      : this.currentDungeon
      ? this.currentDungeon.width
      : WORLD_TILES;
    const mapMaxTy = this.coliseumMode
      ? COLISEUM_HEIGHT
      : this.currentDungeon
      ? this.currentDungeon.height
      : WORLD_TILES;
    const minTx = Math.max(0, Math.floor((this.camX - viewHalfW) / TILE_SIZE));
    const maxTx = Math.min(mapMaxTx - 1, Math.ceil((this.camX + viewHalfW) / TILE_SIZE));
    const minTy = Math.max(0, Math.floor((this.camY - viewHalfH) / TILE_SIZE));
    const maxTy = Math.min(mapMaxTy - 1, Math.ceil((this.camY + viewHalfH) / TILE_SIZE));

    const waterFrame = Math.floor(this.totalTime * 3) % 4;
    const worldId = this.getWorldId();

    // 1. Tilemap Layer
    if (this.coliseumMode) {
      for (let ty = minTy; ty <= maxTy; ty++) {
        for (let tx = minTx; tx <= maxTx; tx++) {
          const tile = getColiseumTile(tx, ty);
          const variant = (tx * 7 + ty * 13) & 3;
          const img = getTileSprite(tile, variant, waterFrame);
          ctx.drawImage(img, tx * TILE_SIZE, ty * TILE_SIZE);
        }
      }
      // Imperial Arena Golden Crest Ring
      const cxPx = COLISEUM_CENTER_X * TILE_SIZE + 16;
      const cyPx = COLISEUM_CENTER_Y * TILE_SIZE + 16;
      ctx.save();
      ctx.strokeStyle = 'rgba(200, 157, 84, 0.45)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(cxPx, cyPx, 22.8 * TILE_SIZE, 16.8 * TILE_SIZE, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cxPx, cyPx, 118, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cxPx, cyPx, 46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Flickering Coliseum Braziers
      for (const b of COLISEUM_BRAZIERS) {
        const bx = b.tx * TILE_SIZE + 16;
        const by = b.ty * TILE_SIZE + 16;
        const flick = 1 + Math.sin(this.totalTime * 11 + b.tx) * 0.14;
        ctx.fillStyle = '#334155';
        ctx.fillRect(bx - 7, by - 4, 14, 12);
        ctx.fillStyle = 'rgba(249, 115, 22, 0.24)';
        ctx.beginPath();
        ctx.arc(bx, by - 6, 36 * flick, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(bx, by - 8, 7 * flick, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(bx, by - 9, 3.5 * flick, 0, Math.PI * 2);
        ctx.fill();
      }

      // Interactive Coliseum Power Runes
      for (const r of COLISEUM_RUNES) {
        const rx = r.tx * TILE_SIZE + 16;
        const ry = r.ty * TILE_SIZE + 16;
        const ready = (this.runeCooldowns.get(r.id) || 0) <= 0;
        const col = r.kind === 'fury' ? '#ef4444' : r.kind === 'vitality' ? '#4ade80' : '#38bdf8';
        ctx.fillStyle = ready ? `${col}33` : 'rgba(30, 41, 59, 0.45)';
        ctx.beginPath();
        ctx.arc(rx, ry, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ready ? col : '#475569';
        ctx.lineWidth = 2;
        ctx.stroke();
        if (ready) {
          const bob = Math.sin(this.totalTime * 4) * 3;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(rx, ry - 11 + bob);
          ctx.lineTo(rx + 8, ry + bob);
          ctx.lineTo(rx, ry + 11 + bob);
          ctx.lineTo(rx - 8, ry + bob);
          ctx.closePath();
          ctx.fill();
          ctx.font = 'bold 9px Cinzel, serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fef3c7';
          ctx.fillText(r.kind.toUpperCase(), rx, ry - 16 + bob);
        }
      }
    } else if (this.currentDungeon) {
      for (let ty = minTy; ty <= maxTy; ty++) {
        for (let tx = minTx; tx <= maxTx; tx++) {
          const tile = this.currentDungeon.tiles[ty][tx];
          const variant = (tx * 7 + ty * 13) & 3;
          const img = getTileSprite(tile, variant, waterFrame);
          ctx.drawImage(img, tx * TILE_SIZE, ty * TILE_SIZE);
        }
      }
      // Glowing exit portal
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(this.currentDungeon.exitX, this.currentDungeon.exitY, 16 + Math.sin(this.totalTime * 4) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 11px Cinzel, serif';
      ctx.textAlign = 'center';
      ctx.fillText('EXIT PORTAL [E]', this.currentDungeon.exitX, this.currentDungeon.exitY - 24);
    } else {
      const minCx = Math.floor(minTx / 16);
      const maxCx = Math.floor(maxTx / 16);
      const minCy = Math.floor(minTy / 16);
      const maxCy = Math.floor(maxTy / 16);
      const visibleChunks = [];
      for (let cy = minCy; cy <= maxCy; cy++) {
        for (let cx = minCx; cx <= maxCx; cx++) {
          const chunk = this.getOrBuildChunk(worldId, cx, cy);
          visibleChunks.push(chunk);
          ctx.drawImage(chunk.canvas, cx * 16 * TILE_SIZE, cy * 16 * TILE_SIZE);
        }
      }

      // 2. Props, Interactive World Features & Water Shimmer from cached chunks
      const opened = this.state.openedFeatures;
      const openedSet = opened && opened.length > 0 ? new Set(opened) : null;
      for (const chunk of visibleChunks) {
        for (const wt of chunk.waterTiles) {
          if (wt.tx >= minTx && wt.tx <= maxTx && wt.ty >= minTy && wt.ty <= maxTy) {
            const sx = wt.tx * TILE_SIZE + (Math.sin(this.totalTime * 2 + wt.tx) + 1) * 10;
            const sy = wt.ty * TILE_SIZE + 14;
            ctx.fillStyle = worldId === 'inferno' || worldId === 'chaos' ? 'rgba(253, 224, 71, 0.5)' : 'rgba(219, 234, 254, 0.45)';
            ctx.fillRect(sx, sy, 10, 2);
          }
        }
        for (const p of chunk.props) {
          if (p.tx >= minTx && p.tx <= maxTx && p.ty >= minTy && p.ty <= maxTy && !this.gatheredNodes.has(p.key)) {
            drawProp(ctx, p.kind, p.tx * TILE_SIZE + 16, p.ty * TILE_SIZE + 16, this.totalTime);
          }
        }
        for (const f of chunk.features) {
          if (
            f.tx >= minTx &&
            f.tx <= maxTx &&
            f.ty >= minTy &&
            f.ty <= maxTy &&
            (!openedSet || !openedSet.has(f.key))
          ) {
            drawWorldFeature(ctx, f.kind, f.tx * TILE_SIZE + 16, f.ty * TILE_SIZE + 16, this.totalTime);
          }
        }
      }

      if (worldId === 'mortal') {
        // Major Castles, Villages, Dungeons
        for (const lm of LANDMARKS) {
          if (lm.tileX >= minTx - 5 && lm.tileX <= maxTx + 5 && lm.tileY >= minTy - 5 && lm.tileY <= maxTy + 5) {
            drawLandmark(ctx, lm, lm.tileX * TILE_SIZE + 16, lm.tileY * TILE_SIZE + 16, this.totalTime);
            if (lm.id === 'dawnkeep_castle' || lm.id === 'shadow_barrow') {
              drawIronGate(ctx, lm.tileX * TILE_SIZE + 16, (lm.tileY + 3) * TILE_SIZE + 16);
            }
            if (lm.id === 'dawnkeep_castle' || lm.id === 'oakhaven_village' || lm.id === 'dreadspire_fortress') {
              drawCarriage(ctx, (lm.tileX + 5) * TILE_SIZE + 16, (lm.tileY + 1) * TILE_SIZE + 16);
            }
            const labelY = lm.kind === 'castle' || lm.kind === 'citadel' ? lm.tileY * TILE_SIZE - 166 : lm.tileY * TILE_SIZE - 68;
            ctx.font = 'bold 11px Cinzel, serif';
            ctx.textAlign = 'center';
            ctx.strokeStyle = '#090d16';
            ctx.lineWidth = 4;
            ctx.strokeText(lm.name, lm.tileX * TILE_SIZE + 16, labelY);
            ctx.fillStyle = '#fef3c7';
            ctx.fillText(lm.name, lm.tileX * TILE_SIZE + 16, labelY);
          }
        }
        // Friendly Dawnkeep Mounted Patrol Guards
        for (let k = 0; k < 2; k++) {
          const patrolAng = this.totalTime * 0.45 + k * Math.PI;
          const px = WORLD_CENTER * TILE_SIZE + Math.cos(patrolAng) * 135;
          const py = (WORLD_CENTER + 3) * TILE_SIZE + Math.sin(patrolAng) * 75;
          if (Math.abs(px - this.camX) < viewHalfW && Math.abs(py - this.camY) < viewHalfH) {
            drawHeroSprite(ctx, {
              x: px,
              y: py,
              facing: patrolAng + Math.PI / 2,
              walkDist: this.totalTime * 75,
              customization: {
                name: 'Royal Lancer',
                gender: 'male',
                hairStyle: 0,
                hairColor: '#78350f',
                skinColor: '#f5d0b5',
                faceStyle: 0,
                tunicColor: k === 0 ? '#1d4ed8' : '#15803d',
                cloakColor: k === 0 ? '#b91c1c' : '#166534',
                originClass: 'knight',
              },
              equipment: {
                helmet: { instanceId: 'g_h', itemId: 'iron_greathelm', quantity: 1, upgradeLevel: 0 },
                shield: { instanceId: 'g_s', itemId: 'oak_kite_shield', quantity: 1, upgradeLevel: 0 },
                mainWeapon: { instanceId: 'g_w', itemId: 'cavalry_spear', quantity: 1, upgradeLevel: 0 },
              },
              attackProgress: 0,
              blocking: false,
              rolling: false,
              hitFlash: 0,
              isMounted: true,
              mountId: k === 0 ? 'royal_destrier' : 'brown_courser',
            });
          }
        }
        // NPCs in Mortal Aetheria
        for (const npc of NPCS) {
          if ((npc.worldId || 'mortal') !== 'mortal') continue;
          const nx = npc.tileX * TILE_SIZE + 16;
          const ny = npc.tileY * TILE_SIZE + 16;
          if (Math.abs(nx - this.camX) < viewHalfW && Math.abs(ny - this.camY) < viewHalfH) {
            this.drawNpc(ctx, npc, nx, ny);
          }
        }
      } else {
        // Ascended World Architecture: Sanctuaries, Villages, Lobby Bars, Fortresses, Ruins & Boss Lairs
        const ascDef = ASCENDED_WORLDS[worldId];
        for (const place of ascDef.places) {
          if (
            place.tileX >= minTx - 6 &&
            place.tileX <= maxTx + 6 &&
            place.tileY >= minTy - 6 &&
            place.tileY <= maxTy + 6
          ) {
            const px = place.tileX * TILE_SIZE + 16;
            const py = place.tileY * TILE_SIZE + 16;
            drawAscendedPlaceStructure(ctx, place, ascDef.themeColor, worldId, px, py, this.totalTime);

            const labelOffset =
              place.kind === 'sanctuary' || place.kind === 'fortress'
                ? 118
                : place.kind === 'tavern' || place.kind === 'village'
                ? 86
                : 62;
            const kindTag =
              place.kind === 'tavern'
                ? ' · LOBBY BAR'
                : place.kind === 'village'
                ? ' · VILLAGE'
                : '';
            ctx.font = 'bold 11px Cinzel, serif';
            ctx.textAlign = 'center';
            ctx.strokeStyle = '#090d16';
            ctx.lineWidth = 4;
            ctx.strokeText(`${place.name}${kindTag} (Lv ${place.recommendedLevel})`, px, py - labelOffset);
            ctx.fillStyle = place.kind === 'tavern' ? '#fde047' : '#fef3c7';
            ctx.fillText(`${place.name}${kindTag} (Lv ${place.recommendedLevel})`, px, py - labelOffset);
          }
        }
        // Ascended World NPCs (Bartenders, Village Elders, Smiths, Commanders)
        for (const npc of NPCS) {
          if (npc.worldId !== worldId) continue;
          const nx = npc.tileX * TILE_SIZE + 16;
          const ny = npc.tileY * TILE_SIZE + 16;
          if (Math.abs(nx - this.camX) < viewHalfW && Math.abs(ny - this.camY) < viewHalfH) {
            this.drawNpc(ctx, npc, nx, ny);
          }
        }

        // Heaven Exclusive Golden Throne at Grand Owner Castle
        if (worldId === 'heaven') {
          const tx = HEAVEN_THRONE_TILE.tx * TILE_SIZE + 16;
          const ty = HEAVEN_THRONE_TILE.ty * TILE_SIZE + 16;
          if (Math.abs(tx - this.camX) < viewHalfW + 100 && Math.abs(ty - this.camY) < viewHalfH + 100) {
            drawHeavenGoldenThrone(ctx, tx, ty, this.isSittingOnThrone, this.totalTime);
          }
        }
      }
    }

    // 3. Loot Drops
    for (const l of this.lootDrops) {
      const by = Math.sin(l.bobPhase) * 3;
      ctx.fillStyle = 'rgba(250, 204, 21, 0.32)';
      ctx.beginPath();
      ctx.arc(l.x, l.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b45309';
      ctx.fillRect(l.x - 6, l.y - 5 + by, 12, 9);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(l.x - 6, l.y - 1 + by, 12, 2);
    }

    // 4. Boss / Enemy Telegraph Ground Rings
    for (const e of this.enemies) {
      if (e.state === 'windup' && e.telegraphRadius) {
        const pulse = 0.35 + Math.sin(this.totalTime * 22) * 0.15;
        ctx.fillStyle = `rgba(239, 68, 68, ${pulse * 0.45})`;
        ctx.strokeStyle = `rgba(248, 113, 113, 0.9)`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.telegraphRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 5. Allied Soldiers
    for (const a of this.allies) {
      ctx.save();
      ctx.translate(a.x, a.y + Math.sin(a.walkDist * 0.3) * 1.5);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(0, 9, 8, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = a.color;
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-5, -6, 10, 12);
      ctx.strokeRect(-5, -6, 10, 12);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-4, -14, 8, 8);
      ctx.strokeRect(-4, -14, 8, 8);
      ctx.restore();
    }

    // 5b. White-Gold Heaven Royal Guards & Grand PvP Arena Bots
    if (worldId === 'heaven' && !this.currentDungeon && !this.coliseumMode) {
      for (const guard of this.heavenGuards) {
        if (guard.hp <= 0 || guard.reviveTimer > 0) continue;
        if (Math.abs(guard.x - this.camX) < viewHalfW + 80 && Math.abs(guard.y - this.camY) < viewHalfH + 80) {
          drawHeavenGuardSprite(ctx, guard, this.totalTime);
        }
      }
      for (const bot of this.heavenArenaBots) {
        if (bot.hp <= 0 || bot.reviveTimer > 0) continue;
        if (Math.abs(bot.x - this.camX) < viewHalfW + 80 && Math.abs(bot.y - this.camY) < viewHalfH + 80) {
          drawHeroSprite(ctx, {
            x: bot.x,
            y: bot.y,
            facing: bot.facing,
            walkDist: bot.walkDist,
            customization: {
              name: bot.name,
              gender: 'male',
              hairStyle: 1,
              hairColor: bot.hairColor,
              skinColor: '#f5d0b5',
              faceStyle: 0,
              tunicColor: bot.tunicColor,
              cloakColor: bot.cloakColor,
              originClass: 'knight',
              race: bot.race,
            },
            equipment: {
              mainWeapon: { instanceId: `ab_${bot.id}`, itemId: bot.weaponId, quantity: 1, upgradeLevel: 0 },
            },
            attackProgress: bot.attackProgress,
            blocking: false,
            rolling: false,
            hitFlash: bot.hitFlash,
            isMounted: false,
            mountId: null,
          });
          const barW = 32;
          const pct = Math.max(0, Math.min(1, bot.hp / Math.max(1, bot.maxHp)));
          ctx.fillStyle = '#090d16';
          ctx.fillRect(bot.x - barW / 2 - 1, bot.y - 31, barW + 2, 4);
          ctx.fillStyle = '#f97316';
          ctx.fillRect(bot.x - barW / 2, bot.y - 30, barW * pct, 2);
          ctx.font = 'bold 9px Plus Jakarta Sans, sans-serif';
          ctx.textAlign = 'center';
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 3;
          const lbl = `[PVP BOT] ${bot.name}`;
          ctx.strokeText(lbl, bot.x, bot.y - 35);
          ctx.fillStyle = '#fde047';
          ctx.fillText(lbl, bot.x, bot.y - 35);
          if (bot.speechBubble) {
            ctx.fillStyle = 'rgba(255, 251, 235, 0.94)';
            ctx.fillRect(bot.x - 52, bot.y - 54, 104, 14);
            ctx.fillStyle = '#78350f';
            ctx.fillText(bot.speechBubble, bot.x, bot.y - 44);
          }
        }
      }
    }

    // 6. Enemies & Bosses
    for (const e of this.enemies) {
      if (Math.abs(e.x - this.camX) < viewHalfW && Math.abs(e.y - this.camY) < viewHalfH) {
        drawEnemySprite(ctx, e, this.totalTime);
      }
    }

    // 6b. Remote Realm Server Players (Live Sprite, Weapon, Facing, HP Bar & Role Badge!)
    if (this.activeServer && this.remotePlayers.length > 0 && !this.currentDungeon) {
      const myId = getClientOwnerId();
      for (const rp of this.remotePlayers) {
        if (rp.clientId === myId) continue;
        if (!this.coliseumMode && (rp.worldId || 'mortal') !== worldId) continue;
        if (Math.abs(rp.x - this.camX) < viewHalfW && Math.abs(rp.y - this.camY) < viewHalfH) {
          const isPartyMember = Boolean(this.party?.members.some((m) => m.id === rp.clientId));
          if (isPartyMember) {
            ctx.save();
            ctx.strokeStyle = '#06b6d4';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.ellipse(rp.x, rp.y + 12, 14, 7, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          drawHeroSprite(ctx, {
            x: rp.x,
            y: rp.y,
            facing: rp.facing || 0,
            walkDist: this.totalTime * 10,
            customization: rp.customization,
            equipment: rp.weaponId
              ? { mainWeapon: { instanceId: 'rm_w', itemId: rp.weaponId, quantity: 1, upgradeLevel: 0 } }
              : {},
            attackProgress: rp.isAttacking ? 0.45 : 0,
            blocking: Boolean(rp.isBlocking),
            rolling: Boolean(rp.isRolling),
            hitFlash: 0,
            isMounted: Boolean(rp.isMounted),
            mountId: rp.mountId ?? null,
            hasVoidPurpleAura: Boolean(rp.hasVoidPurpleAura),
            isDevilGiant: Boolean(rp.isDevilGiant),
            isSitting: Boolean(rp.isSittingOnThrone),
          });
          // HP bar above rival
          if (typeof rp.maxHp === 'number' && rp.maxHp > 0 && typeof rp.hp === 'number') {
            const barW = 34;
            const pct = Math.max(0, Math.min(1, rp.hp / rp.maxHp));
            ctx.fillStyle = '#090d16';
            ctx.fillRect(rp.x - barW / 2 - 1, rp.y - 30, barW + 2, 5);
            ctx.fillStyle = this.coliseumMode ? '#ef4444' : '#4ade80';
            ctx.fillRect(rp.x - barW / 2, rp.y - 29, barW * pct, 3);
          }
          ctx.font = 'bold 10px Plus Jakarta Sans, sans-serif';
          ctx.textAlign = 'center';
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 3;
          const prefix =
            rp.roleBadge === 'admin'
              ? '[ADMIN] '
              : rp.roleBadge === 'moderator'
              ? '[MOD] '
              : rp.roleBadge === 'vip'
              ? '[VIP] '
              : '';
          const partyPrefix = isPartyMember ? '[PARTY] ' : '';
          const label = `${partyPrefix}${prefix}${rp.name} (Lv ${rp.level})`;
          ctx.strokeText(label, rp.x, rp.y - 35);
          ctx.fillStyle =
            isPartyMember
              ? '#67e8f9'
              : rp.roleBadge === 'admin'
              ? '#fde047'
              : this.coliseumMode
              ? '#fca5a5'
              : '#38bdf8';
          ctx.fillText(label, rp.x, rp.y - 35);
        }
      }
    }

    // 6c. Party Companions (Summoned Tavern Mercenaries)
    if (this.party && !this.currentDungeon) {
      const partyCompanions = this.party.members.filter((m) => m.isCompanion);
      for (const comp of partyCompanions) {
        if (Math.abs(comp.x - this.camX) < viewHalfW && Math.abs(comp.y - this.camY) < viewHalfH) {
          ctx.save();
          ctx.strokeStyle = '#06b6d4';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(comp.x, comp.y + 12, 14, 7, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          const compDef = TAVERN_COMPANIONS.find((c) => c.id === comp.id);
          drawHeroSprite(ctx, {
            x: comp.x,
            y: comp.y,
            facing: Math.atan2(this.state.y - comp.y, this.state.x - comp.x),
            walkDist: this.totalTime * 8,
            customization: {
              name: comp.name,
              gender: 'male',
              hairStyle: 1,
              hairColor: compDef?.hairColor || '#451a03',
              skinColor: compDef?.skinColor || '#fed7aa',
              faceStyle: 0,
              tunicColor: compDef?.tunicColor || '#1e3a8a',
              cloakColor: compDef?.cloakColor || '#991b1b',
              originClass: comp.originClass,
              hideHelmet: false,
            },
            equipment: {},
            attackProgress: 0,
            blocking: false,
            rolling: false,
            hitFlash: 0,
            isMounted: false,
            mountId: null,
          });

          // Companion HP bar
          const barW = 32;
          const pct = Math.max(0, Math.min(1, comp.hp / Math.max(1, comp.maxHp)));
          ctx.fillStyle = '#090d16';
          ctx.fillRect(comp.x - barW / 2 - 1, comp.y - 28, barW + 2, 4);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(comp.x - barW / 2, comp.y - 27, barW * pct, 2);

          ctx.font = 'bold 9px Plus Jakarta Sans, sans-serif';
          ctx.textAlign = 'center';
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 3;
          const compLabel = `[COMPANION] ${comp.name} (Lv ${comp.level})`;
          ctx.strokeText(compLabel, comp.x, comp.y - 32);
          ctx.fillStyle = '#67e8f9';
          ctx.fillText(compLabel, comp.x, comp.y - 32);
        }
      }
    }

    // 6d. Living World Adventurers (4 Races, Player-Brain AI, Personal Guards)
    if (!this.currentDungeon && !this.coliseumMode && this.worldAgents.length > 0) {
      const myId = getClientOwnerId();
      for (const ag of this.worldAgents) {
        if (ag.worldId !== worldId) continue;
        if (Math.abs(ag.x - this.camX) < viewHalfW + 80 && Math.abs(ag.y - this.camY) < viewHalfH + 80) {
          drawWorldAgentSprite(ctx, ag, ag.guardOwnerId === myId, this.totalTime);
        }
      }
    }

    // 7. Player Hero (drawn in world unless in title camera tour or awaiting Coliseum respawn)
    if (this.screen !== 'title' && this.coliseumRespawnTimer <= 0) {
      if (this.party) {
        ctx.save();
        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(this.state.x, this.state.y + 12, 14, 7, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      const attackProg = this.attackTimer > 0 ? 1 - this.attackTimer / this.attackDuration : 0;
      drawHeroSprite(ctx, {
        x: this.state.x,
        y: this.state.y,
        facing: this.facing,
        walkDist: this.walkDist,
        customization: this.state.customization,
        equipment: this.state.equipment,
        attackProgress: attackProg,
        blocking: this.blocking,
        rolling: this.rollTimer > 0,
        hitFlash: this.hitFlash,
        isMounted: this.state.isMounted,
        mountId: this.state.activeMountId,
        squashX: this.squashX,
        squashY: this.squashY,
        hasVoidPurpleAura: this.isSuperAdminMode,
        isDevilGiant: this.isSuperAdminMode && this.devilGiantTimer > 0,
        isSitting: this.isSittingOnThrone,
      });

      if (this.parryFlash > 0) {
        ctx.strokeStyle = `rgba(253, 224, 71, ${this.parryFlash * 2.5})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(this.state.x, this.state.y, 26, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Active Tamed Companion following beside hero
      if (this.state.activeCompanionId && COMPANIONS[this.state.activeCompanionId]) {
        const comp = COMPANIONS[this.state.activeCompanionId];
        const compX = this.state.x - Math.cos(this.facing) * 22 + Math.sin(this.totalTime * 2) * 5;
        const compY = this.state.y - 14 - Math.sin(this.facing) * 14;
        drawTamedCompanion(ctx, comp, compX, compY, this.totalTime);
      }
    }

    // 8. Projectiles (Glowing Elemental Orbs & Feathered Arrows)
    for (const p of this.projectiles) {
      ctx.save();
      const ang = Math.atan2(p.vy, p.vx);
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      if (p.element === 'physical' && p.fromPlayer) {
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(-10, -1.5, 16, 3);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(5, -2.5, 4, 5);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-12, -3, 4, 6);
      } else {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 1.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 9. Weapon Slash Arcs, Skill Shows & Additive Magic Effects!
    this.renderVfx(ctx);

    // 10. Pooled Particles
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // 10. Floating Damage & XP Text
    ctx.textAlign = 'center';
    for (let i = 0; i < TEXT_POOL_SIZE; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      ctx.globalAlpha = Math.min(1, ft.life * 2);
      if (ft.fontStyle === 'scary') {
        ctx.save();
        ctx.font = `900 ${Math.round(16 * ft.scale)}px Nosifer, Creepster, serif`;
        ctx.shadowColor = '#dc2626';
        ctx.shadowBlur = 14;
        ctx.strokeStyle = '#040205';
        ctx.lineWidth = 5;
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      } else {
        ctx.font = `bold ${Math.round(12 * ft.scale)}px JetBrains Mono, monospace`;
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 3;
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // 11. Screen-space Biome / World & Day/Night Atmospheric Tint
    const biome = this.getCurrentBiome();
    const darkness = this.coliseumMode || worldId === 'heaven' ? 0 : this.computeNightAlpha();
    if (this.coliseumMode) {
      ctx.fillStyle = 'rgba(217, 119, 6, 0.05)';
      ctx.fillRect(0, 0, w, h);
    } else if (darkness > 0.02 || this.currentDungeon) {
      ctx.fillStyle = `rgba(8, 12, 26, ${this.currentDungeon ? 0.36 : darkness})`;
      ctx.fillRect(0, 0, w, h);
    } else if (worldId !== 'mortal') {
      ctx.fillStyle = ASCENDED_WORLDS[worldId].ambientColor;
      ctx.fillRect(0, 0, w, h);
    } else if (BIOME_META[biome].ambientColor) {
      ctx.fillStyle = BIOME_META[biome].ambientColor;
      ctx.fillRect(0, 0, w, h);
    }

    // Nuke Screen Flash & Devil Giant Crimson Edge Vignette
    if (this.nukeFlashTimer > 0) {
      const nf = Math.min(1, this.nukeFlashTimer / 0.85);
      ctx.fillStyle = `rgba(254, 240, 138, ${nf * 0.58})`;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = `rgba(234, 88, 12, ${nf * 0.35})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (this.screen === 'playing' && this.isSuperAdminMode && this.devilGiantTimer > 0) {
      const dgGrad = ctx.createRadialGradient(w / 2, h / 2, w * 0.34, w / 2, h / 2, w * 0.72);
      dgGrad.addColorStop(0, 'rgba(153, 27, 27, 0)');
      dgGrad.addColorStop(1, 'rgba(153, 27, 27, 0.28)');
      ctx.fillStyle = dgGrad;
      ctx.fillRect(0, 0, w, h);
    }

    // Low HP critical vignette
    const derived = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
    if (this.screen === 'playing' && this.state.hp / derived.maxHp < 0.28) {
      const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.25, w / 2, h / 2, w * 0.65);
      grad.addColorStop(0, 'rgba(185, 28, 28, 0)');
      grad.addColorStop(1, 'rgba(185, 28, 28, 0.38)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // Uchiha Sharingan "Erora" Player Locator Overlay (Admin Only)
    if (this.screen === 'playing' && this.eroraActive) {
      const eroraGrad = ctx.createRadialGradient(w / 2, h / 2, w * 0.36, w / 2, h / 2, w * 0.72);
      eroraGrad.addColorStop(0, 'rgba(220, 38, 38, 0)');
      eroraGrad.addColorStop(1, 'rgba(185, 28, 28, 0.24)');
      ctx.fillStyle = eroraGrad;
      ctx.fillRect(0, 0, w, h);

      const targets = this.getEroraTargets().filter((t) => t.worldId === worldId);
      for (const tgt of targets) {
        const sx = (tgt.x - this.camX) * this.camZoom + w / 2;
        const sy = (tgt.y - this.camY) * this.camZoom + h / 2;
        const margin = 48;
        const inView = sx >= margin && sx <= w - margin && sy >= margin && sy <= h - margin;

        if (inView) {
          drawSharinganEmblem(ctx, sx, sy - 58, 9, this.totalTime * 3.5);
        } else {
          // Edge compass arrow + Sharingan emblem pointing directly to player/target
          const ang = Math.atan2(sy - h / 2, sx - w / 2);
          const rx = Math.max(margin, Math.min(w - margin, w / 2 + Math.cos(ang) * (w * 0.42)));
          const ry = Math.max(margin + 24, Math.min(h - margin - 24, h / 2 + Math.sin(ang) * (h * 0.38)));
          drawSharinganEmblem(ctx, rx, ry, 11, this.totalTime * 4);

          ctx.font = 'bold 10px JetBrains Mono, monospace';
          ctx.textAlign = 'center';
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 3;
          const lbl = `${tgt.name} (${tgt.distanceTiles}m)`;
          ctx.strokeText(lbl, rx, ry + 20);
          ctx.fillStyle = '#fca5a5';
          ctx.fillText(lbl, rx, ry + 20);
        }
      }
    }
  }

  private drawNpc(ctx: CanvasRenderingContext2D, npc: NpcDef, x: number, y: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.36)';
    ctx.beginPath();
    ctx.ellipse(0, 11, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2;
    // Flowing cloak
    ctx.fillStyle = npc.colorCloak;
    ctx.fillRect(-8, -8, 16, 16);
    ctx.strokeRect(-8, -8, 16, 16);
    // Armor trim
    ctx.fillStyle = npc.colorArmor;
    ctx.fillRect(-9, -8, 4, 6);
    ctx.strokeRect(-9, -8, 4, 6);
    ctx.fillRect(5, -8, 4, 6);
    ctx.strokeRect(5, -8, 4, 6);

    // Expressive Head
    ctx.fillStyle = '#f5d0b5';
    ctx.fillRect(-7, -22, 14, 14);
    ctx.strokeRect(-7, -22, 14, 14);
    ctx.fillStyle = '#090d16';
    ctx.fillRect(-3, -17, 2, 2.5);
    ctx.fillRect(2, -17, 2, 2.5);

    if (npc.role === 'ruler') {
      // Golden Crown (Screenshot #1!)
      ctx.fillStyle = '#eab308';
      ctx.fillRect(-8, -28, 16, 6);
      ctx.strokeRect(-8, -28, 16, 6);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-1, -26, 2.5, 2.5);
    } else if (npc.role === 'innkeeper') {
      // Bartender apron + glowing lobby bar mug sign
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(-5, -2, 10, 10);
      ctx.strokeRect(-5, -2, 10, 10);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(10, -18, 6, 8);
      ctx.strokeRect(10, -18, 6, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(10, -19, 6, 2);
    } else {
      ctx.fillStyle = npc.colorArmor;
      ctx.fillRect(-8, -25, 16, 5);
      ctx.strokeRect(-8, -25, 16, 5);
    }

    // Quest availability marker
    const hasQuest = (npc.questIds || []).some((qid) => {
      const p = this.state.quests.find((q) => q.questId === qid);
      return !p || p.status === 'ready';
    });
    if (hasQuest) {
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 15px Cinzel, serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 3;
      const qy = -32 + Math.sin(this.totalTime * 5) * 2;
      ctx.strokeText('!', 0, qy);
      ctx.fillText('!', 0, qy);
    }

    ctx.font = '600 10px Plus Jakarta Sans, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 3;
    ctx.strokeText(npc.name, 0, 22);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(npc.name, 0, 22);
    ctx.restore();
  }

  private computeNightAlpha(): number {
    const t = this.state.timeOfDay;
    if (t >= 7 && t <= 18) return 0;
    if (t > 18 && t <= 21) return ((t - 18) / 3) * 0.34;
    if (t >= 4 && t < 7) return ((7 - t) / 3) * 0.34;
    return 0.34;
  }

  public renderMinimap(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, w, h);

    if (this.coliseumMode) {
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, w * 0.42, h * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c89d54';
      ctx.lineWidth = 2;
      ctx.stroke();

      const scaleX = w / COLISEUM_WIDTH;
      const scaleY = h / COLISEUM_HEIGHT;
      const myId = getClientOwnerId();
      for (const rp of this.remotePlayers) {
        if (rp.clientId === myId) continue;
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc((rp.x / TILE_SIZE) * scaleX, (rp.y / TILE_SIZE) * scaleY, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc((this.state.x / TILE_SIZE) * scaleX, (this.state.y / TILE_SIZE) * scaleY, 3.8, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (this.currentDungeon) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(6, 6, w - 12, h - 12);
      const px = (this.state.x / (this.currentDungeon.width * TILE_SIZE)) * w;
      const py = (this.state.y / (this.currentDungeon.height * TILE_SIZE)) * h;
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(px, py, 3.5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    const scaleX = w / WORLD_TILES;
    const scaleY = h / WORLD_TILES;
    const wid = this.getWorldId();

    if (wid !== 'mortal') {
      const ascDef = ASCENDED_WORLDS[wid];
      ctx.fillStyle =
        wid === 'heaven'
          ? '#fef9e7'
          : wid === 'inferno'
          ? '#451a03'
          : wid === 'abyss'
          ? '#1e1b4b'
          : wid === 'celestial'
          ? '#0c4a6e'
          : '#4c0519';
      ctx.fillRect(0, 0, w, h);
      for (const p of ascDef.places) {
        ctx.fillStyle =
          p.kind === 'boss_lair'
            ? '#ef4444'
            : p.kind === 'owner_castle'
            ? '#ca8a04'
            : p.kind === 'pvp_arena'
            ? '#f97316'
            : '#fde047';
        ctx.fillRect(p.tileX * scaleX - 2.5, p.tileY * scaleY - 2.5, 5, 5);
      }
      if (wid === 'heaven') {
        for (const e of this.enemies) {
          if (e.state === 'dead') continue;
          ctx.fillStyle = '#dc2626';
          ctx.fillRect((e.x / TILE_SIZE) * scaleX - 2, (e.y / TILE_SIZE) * scaleY - 2, 4, 4);
        }
      }
    } else {
      // Sample world biome grid cheaply (every 6 tiles)
      const step = 6;
      const biomeColors: Record<BiomeId, string> = {
        green_kingdom: '#3c7a36',
        wild_forests: '#14532d',
        darklands: '#272d3d',
        frozen_north: '#cbd5e1',
        desert_empire: '#d9a452',
        volcanic_lands: '#7f1d1d',
        coastal_kingdom: '#1d4ed8',
      };
      for (let ty = 0; ty < WORLD_TILES; ty += step) {
        for (let tx = 0; tx < WORLD_TILES; tx += step) {
          ctx.fillStyle = biomeColors[getBiomeAt(tx, ty)];
          ctx.fillRect(tx * scaleX, ty * scaleY, step * scaleX + 1, step * scaleY + 1);
        }
      }

      // Landmarks
      for (const lm of LANDMARKS) {
        const discovered = this.state.discoveredLandmarks.includes(lm.id);
        ctx.fillStyle = lm.kind === 'dungeon' ? '#a855f7' : discovered ? '#fde047' : '#94a3b8';
        ctx.fillRect(lm.tileX * scaleX - 2, lm.tileY * scaleY - 2, 4, 4);
      }
    }

    // Remote Players on Minimap
    if (this.activeServer) {
      const myId = getClientOwnerId();
      for (const rp of this.remotePlayers) {
        if (rp.clientId === myId || (rp.worldId || 'mortal') !== wid) continue;
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect((rp.x / TILE_SIZE) * scaleX - 2, (rp.y / TILE_SIZE) * scaleY - 2, 4, 4);
      }
    }

    // Player Marker
    const px = (this.state.x / TILE_SIZE) * scaleX;
    const py = (this.state.y / TILE_SIZE) * scaleY;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // === POOL HELPERS ===

  private spawnParticle(x: number, y: number, vx: number, vy: number, life: number, size: number, color: string): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.life = life;
    p.maxLife = life;
    p.size = size;
    p.color = color;
  }

  private spawnBurst(x: number, y: number, color: string, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (0.3 + Math.random() * 0.7) * speed;
      this.spawnParticle(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.25 + Math.random() * 0.35, 3 + Math.random() * 2, color);
    }
  }

  private spawnWeatherParticles(): void {
    if (this.weather === 'clear' || this.currentDungeon) return;
    if (Math.random() > 0.65) return;
    const rx = this.camX + (Math.random() - 0.5) * 900;
    const ry = this.camY - 380;
    if (this.weather === 'rain' || this.weather === 'storm') {
      this.spawnParticle(rx, ry, -80, 420, 1.2, 2, 'rgba(147, 197, 253, 0.6)');
    } else if (this.weather === 'snow') {
      this.spawnParticle(rx, ry, -25 + Math.random() * 50, 90, 2.5, 3, 'rgba(248, 250, 252, 0.75)');
    } else if (this.weather === 'ash') {
      this.spawnParticle(rx, ry + 600, (Math.random() - 0.5) * 40, -60, 2.2, 3, 'rgba(249, 115, 22, 0.7)');
    }
  }

  private spawnText(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1,
    fontStyle: 'normal' | 'scary' = 'normal',
    duration = 0.85
  ): void {
    const ft = this.floatingTexts[this.textCursor];
    this.textCursor = (this.textCursor + 1) % TEXT_POOL_SIZE;
    ft.active = true;
    ft.x = x;
    ft.y = y;
    ft.vy = fontStyle === 'scary' ? -18 : -34;
    ft.text = text;
    ft.color = color;
    ft.life = duration;
    ft.scale = scale;
    ft.fontStyle = fontStyle;
  }

  private spawnLightningBolt(x1: number, y1: number, x2: number, y2: number, color: string, color2: string): void {
    const segs = 7;
    const pts: { x: number; y: number }[] = [{ x: x1, y: y1 }];
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      pts.push({
        x: x1 + (x2 - x1) * t + (Math.random() - 0.5) * 26,
        y: y1 + (y2 - y1) * t + (Math.random() - 0.5) * 26,
      });
    }
    pts.push({ x: x2, y: y2 });
    this.vfxEffects.push({
      kind: 'lightning_bolt',
      x: x1,
      y: y1,
      x2,
      y2,
      angle: 0,
      radius: 16,
      life: 0.40,
      maxLife: 0.40,
      color,
      color2,
      points: pts,
    });
    this.spawnBurst(x2, y2, color2, 12, 160);
  }

  private updateVfx(dt: number): void {
    for (let i = this.vfxEffects.length - 1; i >= 0; i--) {
      this.vfxEffects[i].life -= dt;
      if (this.vfxEffects[i].life <= 0) {
        this.vfxEffects.splice(i, 1);
      }
    }
  }

  private renderVfx(ctx: CanvasRenderingContext2D): void {
    if (this.vfxEffects.length === 0) return;
    ctx.save();
    for (const fx of this.vfxEffects) {
      const t = 1 - Math.max(0, fx.life / fx.maxLife);
      const alpha = Math.max(0, 1 - t * t);
      ctx.globalAlpha = alpha;

      if (fx.kind === 'slash_arc') {
        ctx.save();
        ctx.translate(fx.x, fx.y);
        ctx.globalCompositeOperation = 'lighter';
        const span = fx.isHeavy ? 1.35 : 1.05;
        const start = fx.angle - span;
        const end = fx.angle + span;
        // Outer glowing crescent ribbon
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = (fx.isHeavy ? 18 : 12) * (1 - t * 0.65);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, fx.radius * (0.88 + t * 0.22), start, end);
        ctx.stroke();
        // Inner white-hot blade trail
        ctx.strokeStyle = fx.color2;
        ctx.lineWidth = (fx.isHeavy ? 8 : 5) * (1 - t * 0.7);
        ctx.beginPath();
        ctx.arc(0, 0, fx.radius * (0.94 + t * 0.22), start + 0.15, end - 0.15);
        ctx.stroke();
        ctx.restore();
      } else if (fx.kind === 'thrust_cone') {
        ctx.save();
        ctx.translate(fx.x, fx.y);
        ctx.rotate(fx.angle);
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = fx.color;
        ctx.beginPath();
        ctx.moveTo(10, -5);
        ctx.lineTo(fx.radius * (0.75 + t * 0.35), 0);
        ctx.lineTo(10, 5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = fx.color2;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.lineTo(fx.radius * (0.85 + t * 0.35), 0);
        ctx.stroke();
        ctx.restore();
      } else if (fx.kind === 'shockwave') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const r = fx.radius * (0.25 + t * 0.85);
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 6 * (1 - t * 0.7);
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = fx.color2;
        ctx.lineWidth = 2.5 * (1 - t * 0.7);
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, r * 0.85, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (fx.kind === 'whirlwind') {
        ctx.save();
        ctx.translate(fx.x, fx.y);
        ctx.globalCompositeOperation = 'lighter';
        const spin = fx.angle + t * Math.PI * 4.5;
        for (let ring = 0; ring < 2; ring++) {
          const r = fx.radius * (0.55 + ring * 0.32);
          ctx.strokeStyle = ring === 0 ? fx.color : fx.color2;
          ctx.lineWidth = 9 * (1 - t * 0.6);
          ctx.beginPath();
          ctx.arc(0, 0, r, spin + ring, spin + ring + Math.PI * 1.45);
          ctx.stroke();
        }
        ctx.restore();
      } else if (fx.kind === 'fire_pillar') {
        ctx.save();
        ctx.translate(fx.x, fx.y);
        ctx.globalCompositeOperation = 'lighter';
        const h = (52 + Math.sin(t * Math.PI) * 32) * (1 - t * 0.3);
        const w = 18 * (1 - t * 0.4);
        ctx.fillStyle = fx.color;
        ctx.beginPath();
        ctx.moveTo(-w, 4);
        ctx.quadraticCurveTo(-w * 0.4, -h * 0.6, 0, -h);
        ctx.quadraticCurveTo(w * 0.4, -h * 0.6, w, 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = fx.color2;
        ctx.beginPath();
        ctx.moveTo(-w * 0.5, 4);
        ctx.lineTo(0, -h * 0.72);
        ctx.lineTo(w * 0.5, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (fx.kind === 'ice_spike') {
        ctx.save();
        ctx.translate(fx.x, fx.y);
        const h = 42 * Math.sin(Math.min(1, t * 2.2) * (Math.PI / 2));
        ctx.fillStyle = fx.color;
        ctx.strokeStyle = fx.color2;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-10, 4);
        ctx.lineTo(-2, -h);
        ctx.lineTo(10, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (fx.kind === 'lightning_bolt' && fx.points) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 7 * (1 - t * 0.5);
        ctx.beginPath();
        fx.points.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
        ctx.strokeStyle = fx.color2;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      } else if (fx.kind === 'holy_beam') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
        ctx.fillRect(fx.x - 24, fx.y - 240, 48, 248);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.fillRect(fx.x - 9, fx.y - 240, 18, 248);
        ctx.strokeStyle = fx.color2;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, 34 + t * 24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (fx.kind === 'afterimage') {
        ctx.save();
        ctx.fillStyle = fx.color;
        ctx.fillRect(fx.x - 8, fx.y - 22, 16, 28);
        ctx.strokeStyle = fx.color2;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(fx.x - 8, fx.y - 22, 16, 28);
        ctx.restore();
      } else if (fx.kind === 'erora_vortex') {
        ctx.save();
        ctx.translate(fx.x, fx.y);
        const r = fx.radius * (1 - t * 0.28);
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 5 * (1 - t * 0.5);
        for (let k = 0; k < 3; k++) {
          const rot = t * 8 + (k * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(4, r * (0.45 + k * 0.25)), rot, rot + Math.PI * 1.15);
          ctx.stroke();
        }
        drawSharinganEmblem(ctx, 0, 0, Math.max(8, 22 * (1 - t * 0.45)), t * 9);
        ctx.restore();
      } else if (fx.kind === 'nuke_blast') {
        ctx.save();
        ctx.translate(fx.x, fx.y);
        ctx.globalCompositeOperation = 'lighter';
        const r = fx.radius * (0.12 + Math.pow(t, 0.65) * 0.92);
        const blastGrad = ctx.createRadialGradient(0, 0, r * 0.05, 0, 0, r);
        blastGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
        blastGrad.addColorStop(0.28, 'rgba(253, 224, 71, 0.72)');
        blastGrad.addColorStop(0.62, 'rgba(234, 88, 12, 0.42)');
        blastGrad.addColorStop(1, 'rgba(153, 27, 27, 0)');
        ctx.fillStyle = blastGrad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        // Mushroom Fire Column
        const colH = 260 * Math.sin(Math.min(1, t * 1.4) * Math.PI * 0.65);
        ctx.fillStyle = 'rgba(249, 115, 22, 0.55)';
        ctx.fillRect(-38 * (1 - t * 0.35), -colH, 76 * (1 - t * 0.35), colH);
        ctx.beginPath();
        ctx.ellipse(0, -colH, 110 * (0.6 + t * 0.6), 44 * (0.6 + t * 0.5), 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = fx.color2;
        ctx.lineWidth = 10 * (1 - t * 0.65);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (fx.kind === 'devil_roar') {
        ctx.save();
        ctx.translate(fx.x, fx.y);
        ctx.globalCompositeOperation = 'lighter';
        for (let ring = 0; ring < 3; ring++) {
          const r = fx.radius * Math.max(0.08, t * 1.05 - ring * 0.14);
          ctx.strokeStyle = ring % 2 === 0 ? '#ef4444' : '#c084fc';
          ctx.lineWidth = 9 * (1 - t * 0.6);
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Active Devil Death Holes (Smooth Black & Dark-Red Swirling Abyss)
    for (const hole of this.deathHoles) {
      const fade = Math.min(1, hole.life * 2.2) * Math.min(1, (hole.maxLife - hole.life) * 5 + 0.25);
      const r = hole.radius * (0.85 + Math.sin(this.totalTime * 6) * 0.05);
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(hole.x, hole.y);

      const outerGrad = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r);
      outerGrad.addColorStop(0, 'rgba(3, 4, 8, 0.98)');
      outerGrad.addColorStop(0.45, 'rgba(69, 10, 10, 0.88)');
      outerGrad.addColorStop(0.8, 'rgba(185, 28, 28, 0.52)');
      outerGrad.addColorStop(1, 'rgba(127, 29, 29, 0)');
      ctx.fillStyle = outerGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Rotating dark-red spiral vortex arms
      for (let arm = 0; arm < 4; arm++) {
        const baseA = this.totalTime * 5.2 + (arm * Math.PI) / 2;
        ctx.strokeStyle = arm % 2 === 0 ? '#dc2626' : '#7f1d1d';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.62, baseA, baseA + 1.05);
        ctx.stroke();
      }

      // Inner pitch-black singularity core
      ctx.fillStyle = '#030407';
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Active Shark Jaw Clamp Indicator on Held Enemy
    if (this.sharkGrabTimer > 0 && this.sharkGrabEnemyUid) {
      const held = this.enemies.find((e) => e.uid === this.sharkGrabEnemyUid && e.state !== 'dead');
      if (held) {
        ctx.save();
        ctx.globalAlpha = 0.92;
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(held.x, held.y, held.size + 7 + Math.sin(this.totalTime * 16) * 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.font = 'bold 10px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fca5a5';
        ctx.fillText(`[RMB] CRUSH (${this.sharkGrabTimer.toFixed(1)}s)`, held.x, held.y - held.size - 12);
        ctx.restore();
      }
    }

    // Active Owner Justice Arm-Lock Indicator
    if (this.isSuperAdminMode && this.justiceGrabTimer > 0 && this.justiceGrabTarget) {
      const handX = this.state.x + Math.cos(this.facing) * 28;
      const handY = this.state.y + Math.sin(this.facing) * 28 - 8;
      let tx = handX;
      let ty = handY;
      if (this.justiceGrabTarget.kind === 'player') {
        const rp = this.remotePlayers.find((p) => p.clientId === this.justiceGrabTarget?.id);
        if (rp) {
          tx = rp.x;
          ty = rp.y;
          ctx.save();
          ctx.strokeStyle = '#c084fc';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(handX, handY);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.save();
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(tx, ty, 20 + Math.sin(this.totalTime * 18) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(tx, ty, 25, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = 'bold 10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fecaca';
      ctx.fillText(
        `JUSTICE LOCK · [RMB] DESTROY (${this.justiceGrabTimer.toFixed(1)}s)`,
        tx,
        ty - 28
      );
      ctx.restore();
    }

    // Active Descending Celestial Heaven Birds
    for (const b of this.heavenBirds) {
      ctx.save();
      ctx.globalAlpha = 1;
      const diveAng = Math.atan2(b.targetY - b.startY, b.targetX - b.x || 0.05);
      drawHeavenBirdSprite(ctx, b.x, b.y, diveAng, this.totalTime, 1.25);
      ctx.restore();
    }

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = 0; i < TEXT_POOL_SIZE; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.y += ft.vy * dt;
    }
  }

  private screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const w = this.canvas.clientWidth || 1280;
    const h = this.canvas.clientHeight || 720;
    return {
      x: (sx - w / 2) / this.camZoom + this.camX,
      y: (sy - h / 2) / this.camZoom + this.camY,
    };
  }

  public setPartyState(party: PartyState | null): void {
    this.party = party;
    if (party?.activeRally) {
      this.activePartyRally = party.activeRally;
    } else if (!party) {
      this.activePartyRally = null;
    }
    this.emitHud(true);
  }

  public setPendingPartyInvites(invites: PartyInvite[]): void {
    this.pendingPartyInvites = invites;
    this.emitHud(true);
  }

  public setActivePartyRally(rally: PartyRallyCoordination | null): void {
    this.activePartyRally = rally;
    if (this.party) this.party.activeRally = rally;
    this.emitHud(true);
  }

  public createParty(): void {
    if (this.party) return;
    const myId = getClientOwnerId();
    const derived = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
    const myMember: PartyMember = {
      id: myId,
      name: this.state.customization.name || 'Sovereign',
      originClass: this.state.customization.originClass,
      level: this.state.level,
      hp: Math.round(this.state.hp),
      maxHp: Math.round(derived.maxHp),
      mana: Math.round(this.state.mana),
      maxMana: Math.round(derived.maxMana),
      biomeId: this.getCurrentBiome(),
      worldId: this.getWorldId(),
      x: Math.round(this.state.x),
      y: Math.round(this.state.y),
      isLeader: true,
      status: 'exploring',
    };
    const partyId = `party_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const p: PartyState = {
      partyId,
      leaderId: myId,
      leaderName: myMember.name,
      members: [myMember],
      activeRally: null,
    };
    this.party = p;
    realmSocket.createParty(p);
    audioManager.playPickupOrLevel(false);
    this.notify('Formed adventuring party! Press [P] to coordinate kingdom marches.');
    this.emitHud(true);
  }

  public invitePlayerToParty(targetPlayerId: string, targetPlayerName: string): void {
    if (!this.party) {
      this.createParty();
    }
    if (!this.party) return;
    realmSocket.sendPartyInvite({
      partyId: this.party.partyId,
      fromId: getClientOwnerId(),
      fromName: this.state.customization.name,
      fromClass: this.state.customization.originClass,
      fromLevel: this.state.level,
      targetKingdom: BIOME_META[this.getCurrentBiome()]?.name || 'The Green Kingdom',
      timestamp: Date.now(),
      toId: targetPlayerId,
    });
    this.notify(`Sent party invitation to ${targetPlayerName}`);
  }

  public recruitCompanionToParty(companionId: string): void {
    const comp = TAVERN_COMPANIONS.find((c) => c.id === companionId);
    if (!comp) return;

    if (this.party && this.party.members.length >= 4) {
      this.notify('Party is full (maximum 4 adventurers)!');
      return;
    }
    if (this.state.gold < comp.costGold) {
      this.notify(`Requires ${comp.costGold} Gold to recruit ${comp.name}.`);
      return;
    }

    this.state.gold -= comp.costGold;
    if (!this.party) {
      this.createParty();
    }
    if (!this.party) return;

    const compMember: PartyMember = {
      id: comp.id,
      name: comp.name,
      originClass: comp.originClass,
      level: comp.level,
      hp: comp.hp,
      maxHp: comp.maxHp,
      mana: comp.mana,
      maxMana: comp.maxMana,
      biomeId: this.getCurrentBiome(),
      worldId: this.getWorldId(),
      x: Math.round(this.state.x + (Math.random() - 0.5) * 40),
      y: Math.round(this.state.y + (Math.random() - 0.5) * 40),
      isLeader: false,
      isCompanion: true,
      status: 'ready',
    };
    this.party.members.push(compMember);
    realmSocket.syncPartyMember(this.party.partyId, compMember);
    audioManager.playPickupOrLevel(true);
    this.spawnBurst(this.state.x, this.state.y, '#38bdf8', 24, 170);
    this.notify(`${comp.name} (${comp.title}) joined your party!`);
    this.emitHud(true);
  }

  public dismissCompanionFromParty(companionId: string): void {
    if (!this.party) return;
    this.party.members = this.party.members.filter((m) => m.id !== companionId);
    realmSocket.createParty(this.party);
    this.notify('Dismissed companion from the party.');
    this.emitHud(true);
  }

  public respondPartyInvite(partyId: string, accept: boolean): void {
    this.pendingPartyInvites = this.pendingPartyInvites.filter((i) => i.partyId !== partyId);
    if (accept) {
      const derived = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
      const myMember: PartyMember = {
        id: getClientOwnerId(),
        name: this.state.customization.name,
        originClass: this.state.customization.originClass,
        level: this.state.level,
        hp: Math.round(this.state.hp),
        maxHp: Math.round(derived.maxHp),
        mana: Math.round(this.state.mana),
        maxMana: Math.round(derived.maxMana),
        biomeId: this.getCurrentBiome(),
        worldId: this.getWorldId(),
        x: Math.round(this.state.x),
        y: Math.round(this.state.y),
        isLeader: false,
        status: 'exploring',
      };
      realmSocket.respondPartyInvite({
        partyId,
        accepted: true,
        member: myMember,
      });
      audioManager.playPickupOrLevel(false);
      this.notify('Accepted party invitation!');
    } else {
      realmSocket.respondPartyInvite({
        partyId,
        accepted: false,
      });
      this.notify('Declined party invitation.');
    }
    this.emitHud(true);
  }

  public initiateKingdomMarch(destinationId: string, note?: string): void {
    const dest = KINGDOM_DESTINATIONS.find((d) => d.id === destinationId) || KINGDOM_DESTINATIONS[0];
    if (!this.party) {
      this.createParty();
    }
    if (!this.party) return;

    const rally: PartyRallyCoordination = {
      partyId: this.party.partyId,
      leaderName: this.state.customization.name,
      targetKingdom: dest.name,
      targetWorldId: dest.worldId,
      targetBiomeId: dest.biomeId,
      targetX: dest.tileX * TILE_SIZE + 16,
      targetY: dest.tileY * TILE_SIZE + 16,
      initiatedAt: Date.now(),
    };
    this.activePartyRally = rally;
    this.party.activeRally = rally;
    realmSocket.initiatePartyRally(rally);
    audioManager.playAbility('arcane');
    this.notify(`Kingdom March declared to ${dest.name}! Rally active.`);
    this.emitHud(true);
  }

  public acceptKingdomMarch(): void {
    if (!this.activePartyRally) return;
    const rally = this.activePartyRally;
    if (this.getWorldId() !== rally.targetWorldId) {
      this.enterWorld(rally.targetWorldId);
    }
    this.currentDungeon = null;
    this.state.currentDungeonId = null;
    this.state.x = rally.targetX;
    this.state.y = rally.targetY;
    this.camX = this.state.x;
    this.camY = this.state.y;

    // Reposition player party entry and companions near player at rally destination
    if (this.party) {
      const myId = getClientOwnerId();
      const me = this.party.members.find((m) => m.id === myId);
      if (me) {
        me.x = Math.round(this.state.x);
        me.y = Math.round(this.state.y);
        me.biomeId = this.getCurrentBiome();
        me.worldId = this.getWorldId();
        realmSocket.syncPartyMember(this.party.partyId, me);
      }
      const companions = this.party.members.filter((m) => m.isCompanion);
      companions.forEach((comp, idx) => {
        comp.x = this.state.x + (idx + 1) * 32;
        comp.y = this.state.y;
        comp.biomeId = rally.targetBiomeId;
        comp.worldId = rally.targetWorldId;
      });
    }

    this.activePartyRally = null;
    this.spawnBurst(this.state.x, this.state.y, '#fde047', 28, 190);
    audioManager.playPickupOrLevel(true);
    this.seedWorldEntities();
    this.notify(`Marched to ${rally.targetKingdom} with your party!`);
    this.emitHud(true);
  }

  public cancelKingdomMarch(): void {
    if (this.party) {
      realmSocket.clearPartyRally(this.party.partyId);
    }
    this.activePartyRally = null;
    if (this.party) this.party.activeRally = null;
    this.notify('Kingdom March cancelled.');
    this.emitHud(true);
  }

  public leaveParty(): void {
    if (!this.party) return;
    realmSocket.leaveParty(this.party.partyId, getClientOwnerId());
    this.party = null;
    this.activePartyRally = null;
    this.notify('You left the party.');
    this.emitHud(true);
  }

  public emitHud(force = false): void {
    if (!force && this.screen === 'title') return;
    const derived = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
    const biomeId = this.getCurrentBiome();
    const mainWep = this.state.equipment.mainWeapon ? ITEMS[this.state.equipment.mainWeapon.itemId] : null;
    const activeMount = this.state.activeMountId ? MOUNTS[this.state.activeMountId] : null;
    const boss = this.getNearbyActiveBoss();

    const activeQ = this.state.quests.find((q) => q.status === 'active' || q.status === 'ready');
    const activeQDef = activeQ ? QUESTS[activeQ.questId] : null;
    const activeQObj = activeQ
      ? activeQ.status === 'ready'
        ? 'Return to quest giver!'
        : activeQ.objectives.map((o) => `${o.description} (${o.current}/${o.required})`).join(' · ')
      : null;

    let interactPrompt: string | null = null;
    const npc = this.getNearbyNpc();
    const portal = this.getNearbyDungeonLandmark();
    const feat = this.getNearbyWorldFeature();
    const nearAgent = this.getNearbyWorldAgent();
    const myId = getClientOwnerId();
    const heldEnemy =
      this.sharkGrabTimer > 0 && this.sharkGrabEnemyUid
        ? this.enemies.find((e) => e.uid === this.sharkGrabEnemyUid && e.state !== 'dead') || null
        : null;

    if (this.isSuperAdminMode && this.justiceGrabTimer > 0 && this.justiceGrabTarget) {
      interactPrompt = `[RMB] JUSTICE DESTROY ${this.justiceGrabTarget.name.toUpperCase()}! (${this.justiceGrabTimer.toFixed(1)}s)`;
    } else if (heldEnemy) {
      interactPrompt = `[RMB] DESTROY ${heldEnemy.name.toUpperCase()}'S NECK! (${this.sharkGrabTimer.toFixed(1)}s)`;
    } else if (
      !this.currentDungeon &&
      !this.coliseumMode &&
      this.getWorldId() === 'heaven' &&
      Math.hypot(
        this.state.x - (HEAVEN_THRONE_TILE.tx * TILE_SIZE + 16),
        this.state.y - (HEAVEN_THRONE_TILE.ty * TILE_SIZE + 16)
      ) < 54
    ) {
      interactPrompt = this.isSittingOnThrone
        ? "[E] Stand Up from Owner's Golden Throne"
        : "[E] Sit on Owner's Golden Throne";
    } else if (this.currentDungeon && Math.hypot(this.state.x - this.currentDungeon.exitX, this.state.y - this.currentDungeon.exitY) < 55) {
      interactPrompt = '[E] Exit Dungeon';
    } else if (npc) {
      interactPrompt = npc.canRest
        ? `[E] Talk & Rest at Lobby Bar — ${npc.name}`
        : `[E] Speak with ${npc.name}`;
    } else if (nearAgent && nearAgent.guardOwnerId !== myId) {
      interactPrompt = `[E] Recruit ${nearAgent.name} as Personal Guard`;
    } else if (portal) {
      interactPrompt = `[E] Enter ${portal.name}`;
    } else if (feat) {
      interactPrompt =
        feat.kind === 'chest'
          ? '[E] Open Treasure Chest'
          : feat.kind === 'shrine'
          ? '[E] Activate Blessing Shrine'
          : '[E] Harvest Arcane Crystal';
    } else if (nearAgent && nearAgent.guardOwnerId === myId) {
      interactPrompt = `[E] Dismiss Guard ${nearAgent.name}`;
    }

    const potionCount = this.state.inventory
      .filter((i) => i.itemId === 'crimson_potion' || i.itemId === 'greater_elixir' || i.itemId === 'roasted_venison')
      .reduce((acc, i) => acc + i.quantity, 0);

    const worldId = this.getWorldId();
    const maxLevelCap = this.getMaxLevelCap();
    const unlockedWorlds = this.state.unlockedWorlds || ['mortal'];
    const nextAscendWorldId = getNextAscendWorld(
      worldId,
      this.state.level,
      this.state.defeatedBosses,
      unlockedWorlds
    );
    const infernoPromptReady =
      !this.coliseumMode &&
      worldId === 'mortal' &&
      this.state.level >= 350 &&
      !unlockedWorlds.includes('inferno');

    let regionName = this.currentDungeon ? this.currentDungeon.name : BIOME_META[biomeId].name;
    if (this.coliseumMode) {
      regionName = 'Imperial Coliseum';
    } else if (!this.currentDungeon && worldId !== 'mortal') {
      const tx = Math.floor(this.state.x / TILE_SIZE);
      const ty = Math.floor(this.state.y / TILE_SIZE);
      const nearPlace = getAscendedPlaces(worldId).find(
        (p) => Math.hypot(tx - p.tileX, ty - p.tileY) <= 14
      );
      regionName = nearPlace ? nearPlace.name : getWorldName(worldId);
    }

    this.onHudUpdate({
      screen: this.screen,
      hp: Math.round(this.state.hp),
      maxHp: Math.round(derived.maxHp),
      stamina: Math.round(this.state.stamina),
      maxStamina: Math.round(derived.maxStamina),
      mana: Math.round(this.state.mana),
      maxMana: Math.round(derived.maxMana),
      xp: Math.round(this.state.xp),
      xpToNext: getXpToNext(this.state.level, maxLevelCap),
      level: this.state.level,
      maxLevelCap,
      gold: Math.round(this.state.gold),
      skillPoints: this.state.skillPoints,
      biomeId,
      regionName,
      currentWorldId: worldId,
      currentWorldName: getWorldName(worldId),
      unlockedWorlds,
      infernoPromptReady,
      nextAscendWorldId,
      timeOfDay: this.state.timeOfDay,
      weather: this.weather,
      isMounted: this.state.isMounted,
      activeMountName: activeMount ? activeMount.name : null,
      mountStamina: Math.round(this.mountStamina),
      mountMaxStamina: activeMount ? activeMount.maxStamina : 120,
      equippedWeaponName: mainWep ? mainWep.name : 'Unarmed',
      equippedWeaponRarity: mainWep ? mainWep.rarity : 'common',
      abilityCooldowns: [...this.abilityCooldowns] as [number, number, number, number],
      abilityMaxCooldowns: this.state.equippedAbilities.map((id) => ABILITIES[id]?.cooldown || 5) as [
        number,
        number,
        number,
        number,
      ],
      equippedAbilities: [...this.state.equippedAbilities] as [string, string, string, string],
      potionCount,
      parryFlash: this.parryFlash,
      blocking: this.blocking,
      interactPrompt,
      activeBoss: boss
        ? {
            name: boss.name,
            title: boss.title || 'World Boss',
            hp: Math.round(boss.hp),
            maxHp: Math.round(boss.maxHp),
            phase: boss.phase,
            maxPhases: boss.maxPhases,
            enraged: boss.enraged,
            element: boss.element,
          }
        : null,
      activeQuestTitle: activeQDef ? activeQDef.title : null,
      activeQuestObj: activeQObj,
      playerTileX: Math.floor(this.state.x / TILE_SIZE),
      playerTileY: Math.floor(this.state.y / TILE_SIZE),
      currentDungeonId: this.state.currentDungeonId,
      isColiseum: this.coliseumMode,
      killsTotal: this.state.killsTotal,
      pvpKills: this.pvpKills,
      pvpDeaths: this.pvpDeaths,
      outcome: this.outcome,
      outcomeReason: this.outcomeReason,
      playTimeSec: Math.round(this.state.playTimeSec),
      notification: this.notificationText,
      lastSavedAt: this.lastSavedAt,
      activeServerName: this.activeServer?.name || null,
      activeServerPlayers: this.activeServer
        ? Math.max(this.activeServer.currentPlayers, this.remotePlayers.length + this.activeServer.reservedPlayers)
        : 0,
      activePermissions: [...this.activePermissions],
      roleBadge: this.roleBadge,
      targetFps: this.targetFps,
      measuredFps: this.measuredFps,
      dailyRewardAvailable: this.isDailyRewardAvailable(),
      loginStreak: this.getLoginStreak(),
      party: this.party,
      pendingPartyInvites: [...this.pendingPartyInvites],
      activePartyRally: this.activePartyRally,
      eroraActive: this.eroraActive,
      eroraTargets: this.isSuperAdminMode || this.eroraActive ? this.getEroraTargets() : [],
      activeGuardName: this.getMyGuard()?.name ?? null,
      activeGuardRace: this.getMyGuard()?.race ?? null,
      activeGuardHp: Math.round(this.getMyGuard()?.hp ?? 0),
      activeGuardMaxHp: Math.round(this.getMyGuard()?.maxHp ?? 0),
      playerRace: this.getPlayerRace(),
      raceSkillCooldowns: [...this.raceCooldowns] as [number, number, number],
      raceSkillMaxCooldowns: [
        RACE_ADVANTAGES[this.getPlayerRace()].skills[0]?.cooldown || 8,
        RACE_ADVANTAGES[this.getPlayerRace()].skills[1]?.cooldown || 12,
        RACE_ADVANTAGES[this.getPlayerRace()].skills[2]?.cooldown || 15,
      ] as [number, number, number],
      sharkHoldingName: heldEnemy ? heldEnemy.name : null,
      sharkGrabRemaining: Number(this.sharkGrabTimer.toFixed(1)),
      raceActiveTimers: {
        lightningRain: Number(this.lightningRainTimer.toFixed(1)),
        rabbitShock: Number(this.rabbitShockTimer.toFixed(1)),
        deathHole: this.deathHoles.length > 0 ? Number(Math.max(...this.deathHoles.map((d) => d.life)).toFixed(1)) : 0,
      },
      ownedCompanions: this.state.ownedCompanions || ['flame_sprite'],
      activeCompanionId: this.state.activeCompanionId || null,
      activeCompanionName:
        this.state.activeCompanionId && COMPANIONS[this.state.activeCompanionId]
          ? COMPANIONS[this.state.activeCompanionId].name
          : null,
      activeCompanionBuffDesc:
        this.state.activeCompanionId && COMPANIONS[this.state.activeCompanionId]
          ? COMPANIONS[this.state.activeCompanionId].buffDescription
          : null,
      ownerSkillCooldowns: [...this.ownerCooldowns] as [number, number, number],
      ownerSkillMaxCooldowns: [5, 10, 20],
      justiceHoldingName:
        this.isSuperAdminMode && this.justiceGrabTimer > 0 && this.justiceGrabTarget
          ? this.justiceGrabTarget.name
          : null,
      justiceGrabRemaining: this.isSuperAdminMode ? Number(this.justiceGrabTimer.toFixed(1)) : 0,
      devilGiantActive: this.isSuperAdminMode && this.devilGiantTimer > 0,
      devilGiantRemaining: this.isSuperAdminMode ? Number(this.devilGiantTimer.toFixed(1)) : 0,
      devilGiantRoarCooldown: this.isSuperAdminMode ? Number(this.devilGiantRoarCooldown.toFixed(1)) : 0,
      ownerKillBanner: this.ownerKillBanner,
      isHeavenWorld: worldId === 'heaven' && !this.currentDungeon && !this.coliseumMode,
      isSittingOnThrone: this.isSittingOnThrone,
      heavenCastleWelcomed: this.heavenCastleWelcomed,
      heavenInvasionCountdown: Math.max(0, Math.ceil(this.heavenInvasionCountdown)),
      heavenInvasionState: this.heavenInvasionState,
      heavenDevilsAlive:
        worldId === 'heaven'
          ? this.enemies.filter((e) => e.state !== 'dead' && e.summoned).length
          : 0,
      heavenGuardsAlive: this.heavenGuards.filter((g) => g.hp > 0 && g.reviveTimer <= 0).length,
      heavenInvasionTimeLeft: Math.max(0, Math.ceil(this.heavenInvasionBattleTimer)),
      heavenOneTimeZReady: worldId === 'heaven' && this.heavenOneTimeZReady,
    });
  }

  // === WHITE-GOLD HEAVEN (VOID) REALM SIMULATION ===

  private initHeavenWorldResidents(): void {
    this.heavenInvasionCountdown = 300;
    this.heavenInvasionState = 'peace';
    this.heavenInvasionBattleTimer = 0;
    this.heavenOneTimeZReady = false;

    const guardSpots: { name: string; roleTitle: string; tx: number; ty: number }[] = [
      { name: 'Seraph Captain Aurelius', roleTitle: 'Castle Honor Guard', tx: 177, ty: 165 },
      { name: 'Seraph Sentinel Valen', roleTitle: 'Castle Honor Guard', tx: 183, ty: 165 },
      { name: 'Arch-Guard Cassian', roleTitle: 'Throne Defender', tx: 177, ty: 161 },
      { name: 'Arch-Guard Leander', roleTitle: 'Throne Defender', tx: 183, ty: 161 },
      { name: 'Paladin Gatekeeper Sol', roleTitle: 'Royal Gate Guard', tx: 177, ty: 171 },
      { name: 'Paladin Gatekeeper Orion', roleTitle: 'Royal Gate Guard', tx: 183, ty: 171 },
      { name: 'Vanguard Protector Helios', roleTitle: 'Admin Escort', tx: 174, ty: 180 },
      { name: 'Vanguard Protector Cyrus', roleTitle: 'Admin Escort', tx: 186, ty: 180 },
      { name: 'Bastion Warden Gabriel', roleTitle: 'Sanctuary Guard', tx: 196, ty: 174 },
      { name: 'Bastion Warden Raphael', roleTitle: 'Sanctuary Guard', tx: 164, ty: 174 },
    ];

    this.heavenGuards = guardSpots.map((g, i) => {
      const gx = g.tx * TILE_SIZE + 16;
      const gy = g.ty * TILE_SIZE + 16;
      return {
        id: `hg_${i}`,
        name: g.name,
        roleTitle: g.roleTitle,
        x: gx,
        y: gy,
        homeX: gx,
        homeY: gy,
        hp: 4200,
        maxHp: 4200,
        facing: Math.PI / 2,
        walkDist: 0,
        attackCooldown: 0,
        attackProgress: 0,
        hitFlash: 0,
        saluteTimer: 0,
        speechBubble: null,
        speechTimer: 0,
        reviveTimer: 0,
      };
    });

    const arenaBotSpecs: {
      name: string;
      race: PlayerRace;
      tx: number;
      ty: number;
      tunic: string;
      cloak: string;
      hair: string;
      weapon: string;
    }[] = [
      { name: 'Ares', race: 'human', tx: 217, ty: 174, tunic: '#eab308', cloak: '#ffffff', hair: '#fef08a', weapon: 'celestial_seraph_spear' },
      { name: 'Zephyr', race: 'rabbit', tx: 231, ty: 174, tunic: '#38bdf8', cloak: '#f8fafc', hair: '#e2e8f0', weapon: 'knights_longsword' },
      { name: 'Kaelen', race: 'shark', tx: 217, ty: 182, tunic: '#0284c7', cloak: '#fde047', hair: '#94a3b8', weapon: 'knights_longsword' },
      { name: 'Malkor', race: 'devil', tx: 231, ty: 182, tunic: '#dc2626', cloak: '#7f1d1d', hair: '#090d16', weapon: 'inferno_hellblade' },
      { name: 'Theron', race: 'human', tx: 224, ty: 171, tunic: '#ffffff', cloak: '#ca8a04', hair: '#b45309', weapon: 'celestial_seraph_spear' },
      { name: 'Nyx', race: 'devil', tx: 224, ty: 185, tunic: '#7c3aed', cloak: '#1e1b4b', hair: '#c084fc', weapon: 'abyssal_void_scythe' },
    ];

    this.heavenArenaBots = arenaBotSpecs.map((b, i) => {
      const bx = b.tx * TILE_SIZE + 16;
      const by = b.ty * TILE_SIZE + 16;
      return {
        id: `hab_${i}`,
        name: b.name,
        race: b.race,
        level: 800,
        x: bx,
        y: by,
        homeX: bx,
        homeY: by,
        hp: 3600,
        maxHp: 3600,
        facing: (i % 2 === 0 ? 0 : Math.PI),
        walkDist: 0,
        attackCooldown: 0.4 + i * 0.15,
        attackProgress: 0,
        hitFlash: 0,
        reviveTimer: 0,
        speechBubble: null,
        speechTimer: 0,
        tunicColor: b.tunic,
        cloakColor: b.cloak,
        hairColor: b.hair,
        weaponId: b.weapon,
      };
    });
  }

  private toggleSitOnHeavenThrone(): void {
    const throneX = HEAVEN_THRONE_TILE.tx * TILE_SIZE + 16;
    const throneY = HEAVEN_THRONE_TILE.ty * TILE_SIZE + 14;
    if (this.isSittingOnThrone) {
      this.isSittingOnThrone = false;
      this.notify('Stood up from the Sovereign Golden Throne.');
      this.emitHud(true);
      return;
    }

    this.state.isMounted = false;
    this.isSittingOnThrone = true;
    this.state.x = throneX;
    this.state.y = throneY;
    this.facing = Math.PI / 2;

    const derived = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
    this.state.hp = derived.maxHp;
    this.state.mana = derived.maxMana;
    this.state.stamina = derived.maxStamina;

    audioManager.playThroneSit();
    this.spawnBurst(throneX, throneY, '#fde047', 28, 175);
    this.spawnBurst(throneX, throneY, '#ffffff', 18, 140);
    this.spawnText(throneX, throneY - 38, 'ALL HAIL THE SOVEREIGN OWNER!', '#fde047', 1.25);

    this.heavenGuards.forEach((g, idx) => {
      if (idx < 6) {
        g.saluteTimer = 3.5;
        g.facing = Math.atan2(throneY - g.y, throneX - g.x);
        g.speechBubble = idx % 2 === 0 ? 'Long live our Sovereign!' : 'At your command, Owner!';
        g.speechTimer = 3.5;
      }
    });
    this.notify("Seated on Owner's Golden Throne — Full Vitality Restored!");
    this.emitHud(true);
  }

  public triggerHeavenDevilInvasionNow(): void {
    if (this.getWorldId() !== 'heaven') return;
    if (this.heavenInvasionState === 'active') {
      this.notify('A Devil Invasion is already underway in White-Gold Heaven!');
      return;
    }
    this.startHeavenDevilInvasion();
  }

  private startHeavenDevilInvasion(): void {
    this.heavenInvasionState = 'active';
    this.heavenInvasionCountdown = 0;
    this.heavenInvasionBattleTimer = 50;
    this.heavenOneTimeZReady = false;

    audioManager.playDevilInvasionHorn();
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.8);

    const invasionRing: { id: string; tx: number; ty: number }[] = [
      { id: 'fire_demon', tx: 164, ty: 186 },
      { id: 'fire_demon', tx: 196, ty: 186 },
      { id: 'inferno_hellhound', tx: 168, ty: 192 },
      { id: 'inferno_hellhound', tx: 192, ty: 192 },
      { id: 'inferno_pyro_titan', tx: 176, ty: 196 },
      { id: 'inferno_pyro_titan', tx: 184, ty: 196 },
      { id: 'fire_demon', tx: 162, ty: 172 },
      { id: 'fire_demon', tx: 198, ty: 172 },
      { id: 'abyss_stalker', tx: 172, ty: 190 },
      { id: 'abyss_stalker', tx: 188, ty: 190 },
      { id: 'inferno_hellhound', tx: 204, ty: 178 },
      { id: 'boss_inferno_overlord', tx: 180, ty: 194 },
    ];

    for (const sp of invasionRing) {
      const wx = sp.tx * TILE_SIZE + 16;
      const wy = sp.ty * TILE_SIZE + 16;
      this.spawnEnemy(sp.id, wx, wy, true);
      this.vfxEffects.push({
        kind: 'shockwave',
        x: wx,
        y: wy,
        angle: 0,
        radius: 64,
        life: 0.5,
        maxLife: 0.5,
        color: '#dc2626',
        color2: '#090d16',
      });
      this.spawnBurst(wx, wy, '#ef4444', 18, 160);
    }

    for (const g of this.heavenGuards) {
      g.speechBubble = 'DEVILS INVADING! PROTECT THE OWNER!';
      g.speechTimer = 4.0;
    }

    this.spawnText(this.state.x, this.state.y - 44, 'DEVIL LEGION INVASION!', '#ef4444', 1.45, 'scary', 2.8);
    this.notify('ALERT: Devil Legion has invaded White-Gold Heaven! Royal Guards are engaging!');
    this.emitHud(true);
  }

  public triggerHeavenOneTimeZ(): void {
    if (this.getWorldId() !== 'heaven' || !this.heavenOneTimeZReady) return;
    if (!isHeavenWorldAuthorized(this.roleBadge, this.activePermissions, this.isSuperAdminMode)) return;

    this.heavenOneTimeZReady = false;
    this.heavenInvasionState = 'peace';
    this.heavenInvasionCountdown = 300;
    this.heavenInvasionBattleTimer = 0;

    audioManager.playHeavenPurgeZ();
    this.nukeFlashTimer = 0.95;
    this.hitstopTimer = 0.09;
    this.shakeTrauma = 1.0;

    let purifiedCount = 0;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      purifiedCount += 1;
      e.hp = 0;
      this.vfxEffects.push({
        kind: 'holy_beam',
        x: e.x,
        y: e.y,
        angle: 0,
        radius: 95,
        life: 0.85,
        maxLife: 0.85,
        color: '#ffffff',
        color2: '#fde047',
      });
      this.spawnBurst(e.x, e.y, '#fde047', 26, 220);
      this.spawnBurst(e.x, e.y, '#ffffff', 18, 180);
      this.spawnText(e.x, e.y - 32, 'HEAVEN PURGE!', '#fde047', 1.25);
      this.handleEnemyDefeat(e);
    }

    // Revive fallen Heaven Guards & restore realm radiance
    for (const g of this.heavenGuards) {
      g.hp = g.maxHp;
      g.reviveTimer = 0;
      g.saluteTimer = 3.0;
      g.speechBubble = 'GLORY TO THE OWNER!';
      g.speechTimer = 3.5;
    }

    this.vfxEffects.push({
      kind: 'shockwave',
      x: this.state.x,
      y: this.state.y,
      angle: 0,
      radius: 560,
      life: 0.9,
      maxLife: 0.9,
      color: '#ffffff',
      color2: '#fde047',
      isHeavy: true,
    });
    this.spawnText(this.state.x, this.state.y - 50, `SUPREME PURGE [Z] · ${purifiedCount} DEVILS OBLITERATED!`, '#fef08a', 1.45);
    this.notify(`One-Time Heaven Judgment [Z] purified all ${purifiedCount} invading Devils!`);
    this.emitHud(true);
  }

  private damageHeavenArenaBot(
    bot: GameEngine['heavenArenaBots'][number],
    rawDamage: number,
    critChance: number,
    critMult: number,
    isHeavy: boolean
  ): void {
    const res = calculateCombatDamage({
      baseDamage: rawDamage,
      critChance,
      critMultiplier: critMult,
      targetDefense: 12,
      isHeavy,
      isParryCounter: false,
      isBlocked: false,
    });
    bot.hp = Math.max(0, bot.hp - res.damage);
    bot.hitFlash = 0.1;
    this.spawnBurst(bot.x, bot.y, res.isCrit ? '#fde047' : '#fb923c', 10, 130);
    this.spawnText(bot.x, bot.y - 26, `${res.damage}`, res.isCrit ? '#fde047' : '#f8fafc', res.isCrit ? 1.18 : 1.0);
    audioManager.playHitImpact(isHeavy, res.isCrit, false);
    if (bot.hp <= 0) {
      bot.reviveTimer = 3.2;
      this.gainXp(180);
      this.state.gold += 85;
      this.spawnText(bot.x, bot.y - 40, 'ARENA KO!', '#fde047', 1.15);
    }
  }

  private updateHeavenWorld(dt: number, _derived: ReturnType<typeof computeDerivedStats>): void {
    // 1. Check Owner Entering Big Owner Castle -> Professional Guard Welcome Ceremony!
    const castleX = HEAVEN_CASTLE_CENTER.tx * TILE_SIZE + 16;
    const castleY = (HEAVEN_CASTLE_CENTER.ty + 2) * TILE_SIZE + 16;
    if (!this.heavenCastleWelcomed && Math.hypot(this.state.x - castleX, this.state.y - castleY) < 220) {
      this.heavenCastleWelcomed = true;
      audioManager.playRoyalWelcomeFanfare();
      this.spawnBurst(this.state.x, this.state.y, '#fde047', 34, 210);
      this.spawnBurst(HEAVEN_THRONE_TILE.tx * TILE_SIZE + 16, HEAVEN_THRONE_TILE.ty * TILE_SIZE + 16, '#ffffff', 24, 150);

      const welcomeLines = [
        'Welcome Home, Sovereign Owner!',
        'Royal Guards Present Arms!',
        'Your Golden Throne Awaits Ahead!',
        'Honor & Glory to the Owner!',
        'All Sanctuary Guards Stand Ready!',
        'Proceed North to Your Throne [E]!',
      ];
      this.heavenGuards.forEach((g, idx) => {
        if (idx < 6) {
          g.saluteTimer = 5.0;
          g.facing = Math.atan2(this.state.y - g.y, this.state.x - g.x);
          g.speechBubble = welcomeLines[idx % welcomeLines.length];
          g.speechTimer = 5.0;
        }
      });
      this.spawnText(this.state.x, this.state.y - 44, 'ROYAL WELCOME — THRONESIDE AHEAD!', '#fef08a', 1.3);
      this.notify('Guards: "Welcome Sovereign Owner! Walk north to your Golden Throne and press [E] to sit!"');
    }

    // 2. 5-Minute (300s) Automatic Devil Invasion Cycle + Battle Resolution
    if (this.heavenInvasionState === 'peace') {
      this.heavenInvasionCountdown = Math.max(0, this.heavenInvasionCountdown - dt);
      if (this.heavenInvasionCountdown <= 0) {
        this.startHeavenDevilInvasion();
      }
    } else if (this.heavenInvasionState === 'active') {
      this.heavenInvasionBattleTimer = Math.max(0, this.heavenInvasionBattleTimer - dt);
      const devilsAlive = this.enemies.filter((e) => e.state !== 'dead' && e.summoned);
      const guardsAlive = this.heavenGuards.filter((g) => g.hp > 0 && g.reviveTimer <= 0);

      if (devilsAlive.length === 0) {
        this.heavenInvasionState = 'peace';
        this.heavenInvasionCountdown = 300;
        audioManager.playRoyalWelcomeFanfare();
        this.spawnText(this.state.x, this.state.y - 44, 'HEAVEN DEFENSE VICTORIOUS!', '#fde047', 1.35);
        this.notify('Royal Guards repelled the Devil Invasion! Next assault in 5 minutes.');
      } else if (this.heavenInvasionBattleTimer <= 0 || guardsAlive.length <= 2) {
        // Devils overwhelmed or won the siege battle -> Unlock One-Time [Z] Skill for Admin/Owner!
        this.heavenInvasionState = 'devils_won';
        this.heavenOneTimeZReady = true;
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.65);
        this.spawnText(this.state.x, this.state.y - 48, 'DEVILS BREACHED! PRESS [Z] ONE TIME!', '#ef4444', 1.4, 'scary', 3.0);
        this.notify('DEVILS WON THE SIEGE! One-Time [Z] "Heaven Judgment" unlocked — Press [Z] to wipe them all!');
      }
    }

    // 3. Update Royal Heaven Protector Guards (Always defend Admins & Owners!)
    const devils = this.enemies.filter((e) => e.state !== 'dead');
    for (let i = 0; i < this.heavenGuards.length; i++) {
      const g = this.heavenGuards[i];
      if (g.hitFlash > 0) g.hitFlash = Math.max(0, g.hitFlash - dt);
      if (g.saluteTimer > 0) g.saluteTimer = Math.max(0, g.saluteTimer - dt);
      if (g.attackCooldown > 0) g.attackCooldown = Math.max(0, g.attackCooldown - dt);
      if (g.attackProgress > 0) g.attackProgress = Math.max(0, g.attackProgress - dt * 3.4);
      if (g.speechTimer > 0) {
        g.speechTimer -= dt;
        if (g.speechTimer <= 0) g.speechBubble = null;
      }
      if (g.hp <= 0 || g.reviveTimer > 0) {
        if (g.reviveTimer <= 0) g.reviveTimer = 8.0;
        g.reviveTimer -= dt;
        if (g.reviveTimer <= 0 && this.heavenInvasionState !== 'active') {
          g.hp = g.maxHp;
          g.reviveTimer = 0;
        }
        continue;
      }

      // Prioritize nearest Devil invader to Admin or to the Guard!
      let targetEnemy: EnemyInstance | null = null;
      let bestDist = 720;
      for (const d of devils) {
        const distToPlayer = Math.hypot(d.x - this.state.x, d.y - this.state.y);
        const distToGuard = Math.hypot(d.x - g.x, d.y - g.y);
        const score = Math.min(distToGuard, distToPlayer + 40);
        if (score < bestDist) {
          bestDist = score;
          targetEnemy = d;
        }
      }

      if (targetEnemy) {
        const dx = targetEnemy.x - g.x;
        const dy = targetEnemy.y - g.y;
        const d = Math.hypot(dx, dy);
        g.facing = Math.atan2(dy, dx);
        if (d > 38) {
          const step = Math.min(d - 30, 155 * dt);
          const res = resolveCircleTileCollision(g.x + (dx / d) * step, g.y + (dy / d) * step, 10, (tx, ty) =>
            this.getWalkableAt(tx, ty)
          );
          g.walkDist += Math.hypot(res.x - g.x, res.y - g.y);
          g.x = res.x;
          g.y = res.y;
        } else if (g.attackCooldown <= 0) {
          g.attackCooldown = 0.88;
          g.attackProgress = 1;
          const strikeDmg = 195 + Math.floor(Math.random() * 65);
          targetEnemy.hp = Math.max(0, targetEnemy.hp - strikeDmg);
          targetEnemy.hitFlash = 0.08;
          this.spawnBurst(targetEnemy.x, targetEnemy.y, '#fde047', 8, 120);
          this.spawnText(targetEnemy.x, targetEnemy.y - 24, `${strikeDmg}`, '#fef08a', 0.95);
          if (targetEnemy.hp <= 0) {
            this.handleEnemyDefeat(targetEnemy);
          }
        }
        // Devil retaliation damage against guards so Devil Invasion is a real battle!
        if (d <= targetEnemy.attackRange + 14 && Math.random() < dt * 1.45) {
          const taken = Math.max(40, Math.round(targetEnemy.damage * 0.65));
          g.hp = Math.max(0, g.hp - taken);
          g.hitFlash = 0.1;
          if (g.hp <= 0) {
            g.reviveTimer = 10.0;
            this.spawnBurst(g.x, g.y, '#ef4444', 14, 130);
          }
        }
      } else {
        // Escorts stay near Owner/Admin outside castle or return to Honor Guard post
        const isEscort = i >= 6;
        const anchorX = isEscort ? this.state.x + (i === 6 ? -54 : i === 7 ? 54 : i === 8 ? -74 : 74) : g.homeX;
        const anchorY = isEscort ? this.state.y + (i <= 7 ? 24 : -24) : g.homeY;
        const dx = anchorX - g.x;
        const dy = anchorY - g.y;
        const d = Math.hypot(dx, dy);
        if (d > 22) {
          const step = Math.min(d, (d > 240 ? 220 : 128) * dt);
          const res = resolveCircleTileCollision(g.x + (dx / d) * step, g.y + (dy / d) * step, 10, (tx, ty) =>
            this.getWalkableAt(tx, ty)
          );
          g.walkDist += Math.hypot(res.x - g.x, res.y - g.y);
          g.x = res.x;
          g.y = res.y;
          g.facing = Math.atan2(dy, dx);
        } else if (g.saluteTimer > 0) {
          g.facing = Math.atan2(this.state.y - g.y, this.state.x - g.x);
        }
      }
    }

    // 4. Grand White-Gold PvP Arena: Bots Fight Each Other Continuously!
    const arenaCenterPxX = HEAVEN_PVP_ARENA.cx * TILE_SIZE + 16;
    const arenaCenterPxY = HEAVEN_PVP_ARENA.cy * TILE_SIZE + 16;
    const playerInArena =
      Math.abs(Math.floor(this.state.x / TILE_SIZE) - HEAVEN_PVP_ARENA.cx) <= HEAVEN_PVP_ARENA.halfW - 1 &&
      Math.abs(Math.floor(this.state.y / TILE_SIZE) - HEAVEN_PVP_ARENA.cy) <= HEAVEN_PVP_ARENA.halfH - 1;

    for (const bot of this.heavenArenaBots) {
      if (bot.hitFlash > 0) bot.hitFlash = Math.max(0, bot.hitFlash - dt);
      if (bot.attackCooldown > 0) bot.attackCooldown = Math.max(0, bot.attackCooldown - dt);
      if (bot.attackProgress > 0) bot.attackProgress = Math.max(0, bot.attackProgress - dt * 3.4);
      if (bot.speechTimer > 0) {
        bot.speechTimer -= dt;
        if (bot.speechTimer <= 0) bot.speechBubble = null;
      }

      if (bot.hp <= 0 || bot.reviveTimer > 0) {
        bot.reviveTimer -= dt;
        if (bot.reviveTimer <= 0) {
          bot.hp = bot.maxHp;
          bot.reviveTimer = 0;
          bot.x = bot.homeX;
          bot.y = bot.homeY;
          this.spawnBurst(bot.x, bot.y, '#fde047', 14, 130);
          bot.speechBubble = 'Back in the Arena!';
          bot.speechTimer = 2.0;
        }
        continue;
      }

      // First priority if Devils invade close by: defend Heaven! Otherwise duel rival Arena Bots (or challenger inside Arena)
      let targetX = arenaCenterPxX;
      let targetY = arenaCenterPxY;
      let targetDist = 9999;
      let targetRival: GameEngine['heavenArenaBots'][number] | null = null;
      let targetDevil: EnemyInstance | null = null;

      for (const d of devils) {
        const dist = Math.hypot(d.x - bot.x, d.y - bot.y);
        if (dist < 420 && dist < targetDist) {
          targetDist = dist;
          targetDevil = d;
          targetX = d.x;
          targetY = d.y;
        }
      }

      if (!targetDevil) {
        for (const other of this.heavenArenaBots) {
          if (other.id === bot.id || other.hp <= 0 || other.reviveTimer > 0) continue;
          const dist = Math.hypot(other.x - bot.x, other.y - bot.y);
          if (dist < targetDist) {
            targetDist = dist;
            targetRival = other;
            targetX = other.x;
            targetY = other.y;
          }
        }
        if (playerInArena && Math.hypot(this.state.x - bot.x, this.state.y - bot.y) < targetDist) {
          targetRival = null;
          targetDist = Math.hypot(this.state.x - bot.x, this.state.y - bot.y);
          targetX = this.state.x;
          targetY = this.state.y;
        }
      }

      if (targetDevil || targetRival || playerInArena) {
        const dx = targetX - bot.x;
        const dy = targetY - bot.y;
        const d = Math.hypot(dx, dy);
        bot.facing = Math.atan2(dy, dx);
        if (d > 38) {
          const speed = bot.race === 'rabbit' ? 195 : 155;
          const step = Math.min(d - 30, speed * dt);
          const res = resolveCircleTileCollision(bot.x + (dx / d) * step, bot.y + (dy / d) * step, 10, (tx, ty) =>
            this.getWalkableAt(tx, ty)
          );
          bot.walkDist += Math.hypot(res.x - bot.x, res.y - bot.y);
          bot.x = res.x;
          bot.y = res.y;
        } else if (bot.attackCooldown <= 0) {
          bot.attackCooldown = 0.72 + Math.random() * 0.28;
          bot.attackProgress = 1;
          const strike = 240 + Math.floor(Math.random() * 140);
          if (targetDevil) {
            targetDevil.hp = Math.max(0, targetDevil.hp - strike);
            targetDevil.hitFlash = 0.08;
            this.spawnBurst(targetDevil.x, targetDevil.y, '#fde047', 8, 120);
            if (targetDevil.hp <= 0) this.handleEnemyDefeat(targetDevil);
          } else if (targetRival) {
            targetRival.hp = Math.max(0, targetRival.hp - strike);
            targetRival.hitFlash = 0.1;
            this.vfxEffects.push({
              kind: 'slash_arc',
              x: bot.x,
              y: bot.y - 4,
              angle: bot.facing,
              radius: 36,
              life: 0.18,
              maxLife: 0.18,
              color: '#fde047',
              color2: '#ffffff',
            });
            this.spawnBurst(targetRival.x, targetRival.y, '#fb923c', 7, 110);
            this.spawnText(targetRival.x, targetRival.y - 22, `${strike}`, '#fef08a', 0.9);
            if (targetRival.hp <= 0) {
              targetRival.reviveTimer = 3.2;
              bot.speechBubble = 'Champion Duel Won!';
              bot.speechTimer = 2.0;
              this.spawnText(targetRival.x, targetRival.y - 36, 'BOT KO!', '#f97316', 1.1);
            }
          }
        }
      }
    }
  }
}
