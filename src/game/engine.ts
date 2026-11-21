import { audioManager, MusicSituation } from './audio';
import {
  ABILITIES,
  ARMY_UNITS,
  BIOME_META,
  ENEMY_ARCHETYPES,
  ITEMS,
  LANDMARKS,
  MOUNTS,
  NPCS,
  QUESTS,
  TILE_SIZE,
  WORLD_CENTER,
  WORLD_TILES,
} from './data';
import {
  calculateCombatDamage,
  computeDerivedStats,
  computeKingdomTotals,
  createInitialSave,
  getBiomeAt,
  getTileAt,
  getTreeOrPropAt,
  getWorldFeatureAt,
  getXpToNext,
  isTileWalkable,
  MAX_LEVEL,
  resolveCircleTileCollision,
} from './rules';
import {
  drawCarriage,
  drawEnemySprite,
  drawHeroSprite,
  drawIronGate,
  drawLandmark,
  drawProp,
  drawWorldFeature,
  getTileSprite,
} from './sprites';
import { getClientOwnerId, realmSocket, saveHeroProfile } from './serverClient';
import { saveGameSlot, saveGameSlotSync } from './storage';
import {
  ActiveDrawer,
  ArmyFormation,
  BiomeId,
  CharacterCustomization,
  EnemyInstance,
  EquipSlot,
  GameScreenState,
  HudSnapshot,
  InventoryEntry,
  Landmark,
  NpcDef,
  RealmServerInfo,
  RealmServerPlayer,
  SaveSlotData,
  TileType,
  WeatherType,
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
    | 'afterimage';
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
  private lastTime = 0;
  private totalTime = 0;
  private resizeObs: ResizeObserver | null = null;
  private canvasRect: DOMRect | null = null;

  public state: SaveSlotData;
  public screen: GameScreenState = 'title';
  public activeDrawer: ActiveDrawer = null;
  public activeDialogueNpc: NpcDef | null = null;
  public activeServer: RealmServerInfo | null = null;
  public remotePlayers: RealmServerPlayer[] = [];

  private onHudUpdate: (hud: HudSnapshot) => void;
  private onDrawerChange: (drawer: ActiveDrawer, npc: NpcDef | null) => void;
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
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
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
    if (code === 'KeyC') {
      this.setDrawer(this.activeDrawer === 'crafting' ? null : 'crafting');
      return;
    }
    if (code === 'KeyP') {
      this.setScreen('paused');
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
    let lastIdleRender = 0;
    const loop = (now: number) => {
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);
      if (this.screen === 'paused' || this.screen === 'gameover' || this.activeDrawer !== null) {
        if (!this.pausedFrameRendered) {
          this.render();
          this.pausedFrameRendered = true;
        }
      } else if (this.screen === 'title') {
        if (!lastIdleRender || now - lastIdleRender >= 80) {
          const idleDt = lastIdleRender ? Math.min(0.08, (now - lastIdleRender) / 1000) : dt;
          lastIdleRender = now;
          this.update(idleDt);
          this.render();
        }
      } else {
        this.pausedFrameRendered = false;
        this.update(dt);
        this.render();
      }
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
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
  }

  private syncDocumentState(): void {
    if (typeof document !== 'undefined') {
      document.body.dataset.state = this.screen;
    }
  }

  public startNewAdventure(customization: CharacterCustomization): void {
    audioManager.unlock();
    this.activeServer = null;
    this.remotePlayers = [];
    this.state = createInitialSave(customization);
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
    this.notify('Welcome to Dawnkeep! Speak with King Aldric [E] or explore the Seven Realms.');
    this.autoSaveNow(false);
  }

  public startInRealm(server: RealmServerInfo, customization: CharacterCustomization): void {
    audioManager.unlock();
    this.activeServer = server;
    this.remotePlayers = server.players || [];
    this.state = createInitialSave(customization);
    const startLvl = Math.max(1, Math.min(MAX_LEVEL, server.rules.startingLevel || 1));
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
    this.camX = this.state.x;
    this.camY = this.state.y;
    this.seedWorldEntities();
    this.setDrawer(null);
    this.setScreen('playing');
    this.notify(`Joined Realm: ${server.name} (${server.rules.xpRate}x XP · ${server.region})`);
    this.autoSaveNow(false);
  }

  public setCloudCallbacks(
    onCloudSave?: (save: SaveSlotData, immediate: boolean) => void,
    onCloudHeroSave?: (custom: CharacterCustomization) => void
  ): void {
    this.onCloudSave = onCloudSave;
    this.onCloudHeroSave = onCloudHeroSave;
  }

  public updateCustomization(next: CharacterCustomization): void {
    const clean = saveHeroProfile(next);
    this.state.customization = clean;
    this.onCloudHeroSave?.(clean);
    this.autoSaveNow(true, true);
    this.notify(`Updated hero: ${clean.name}`);
  }

  public loadFromSave(save: SaveSlotData): void {
    audioManager.unlock();
    this.state = JSON.parse(JSON.stringify(save)) as SaveSlotData;
    if (!this.state.openedFeatures) this.state.openedFeatures = [];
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
    this.notify(`Loaded chronicle: ${this.state.customization.name} (Lv ${this.state.level})`);
  }

  public continueAfterVictory(): void {
    const derived = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
    this.outcome = null;
    this.outcomeReason = '';
    if (this.state.hp <= 0) this.state.hp = derived.maxHp;
    this.setScreen('playing');
    this.autoSaveNow(true);
    this.notify('Your legend endures! Journey onward to Level 350 and the Aether Nexus.');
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
    if (this.currentDungeon) return;
    const nonBossCount = this.enemies.filter((e) => !e.isBoss && e.state !== 'dead').length;
    if (nonBossCount >= targetCount) return;

    for (let attempt = 0; attempt < 25 && this.enemies.length < targetCount + 6; attempt++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 340 + Math.random() * 620;
      const wx = cx + Math.cos(ang) * dist;
      const wy = cy + Math.sin(ang) * dist;
      const tx = Math.floor(wx / TILE_SIZE);
      const ty = Math.floor(wy / TILE_SIZE);
      if (tx < 4 || ty < 4 || tx >= WORLD_TILES - 4 || ty >= WORLD_TILES - 4) continue;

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
    if (this.currentDungeon) return 1;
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
    if (this.currentDungeon) {
      if (tx < 0 || ty < 0 || tx >= this.currentDungeon.width || ty >= this.currentDungeon.height) return false;
      return isTileWalkable(this.currentDungeon.tiles[ty][tx]);
    }
    if (tx < 0 || ty < 0 || tx >= WORLD_TILES || ty >= WORLD_TILES) return false;
    const isDragon = this.state.isMounted && this.state.activeMountId === 'ember_drake';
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
      realmSocket.syncPlayer({
        clientId: getClientOwnerId(),
        name: this.state.customization.name,
        level: this.state.level,
        originClass: this.state.customization.originClass,
        customization: this.state.customization,
        x: Math.round(this.state.x),
        y: Math.round(this.state.y),
        biomeId: this.getCurrentBiome(),
      });
    }

    // Dynamic Weather cycle
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = 35 + Math.random() * 35;
      const biome = this.getCurrentBiome();
      if (biome === 'frozen_north') this.weather = Math.random() < 0.7 ? 'snow' : 'clear';
      else if (biome === 'volcanic_lands') this.weather = Math.random() < 0.75 ? 'ash' : 'clear';
      else if (biome === 'darklands') this.weather = Math.random() < 0.6 ? 'fog' : 'rain';
      else if (biome === 'desert_empire') this.weather = 'clear';
      else this.weather = Math.random() < 0.25 ? 'rain' : 'clear';
    }
    this.spawnWeatherParticles();

    const derived = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);

    // Passive Regen
    this.state.stamina = Math.min(derived.maxStamina, this.state.stamina + (this.blocking ? 6 : 22) * dt);
    this.state.mana = Math.min(derived.maxMana, this.state.mana + 6.5 * dt);
    if (this.state.isMounted && this.state.activeMountId) {
      const m = MOUNTS[this.state.activeMountId];
      if (m) this.mountStamina = Math.min(m.maxStamina, this.mountStamina + 16 * dt);
    }

    for (let i = 0; i < 4; i++) {
      if (this.abilityCooldowns[i] > 0) this.abilityCooldowns[i] = Math.max(0, this.abilityCooldowns[i] - dt);
    }

    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.rollCooldown > 0) this.rollCooldown -= dt;
    if (this.parryWindow > 0) this.parryWindow -= dt;

    this.handlePlayerControls(dt, derived);
    this.updateEnemies(dt, derived);
    this.updateAllies(dt);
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

  private updateMusicSituation(): void {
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
    if (this.currentDungeon) {
      audioManager.setMusicSituation('dark');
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

    // Special Abilities [1-4]
    const abKeys = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
    for (let i = 0; i < 4; i++) {
      if (this.justPressed.has(abKeys[i])) {
        this.triggerAbility(i, derived);
      }
    }

    // Block / Parry (Right click or K)
    const wantBlock = this.mouseDownRight || this.keysHeld.has('KeyK');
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

    // Compute velocity
    let speed = derived.moveSpeed;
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

    if (this.rollTimer > 0) {
      this.rollTimer -= dt;
      this.vx = this.rollDirX * 360;
      this.vy = this.rollDirY * 360;
    } else {
      this.vx = mx * speed;
      this.vy = my * speed;
    }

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
    }
  }

  private startPlayerAttack(derived: ReturnType<typeof computeDerivedStats>, isHeavy: boolean): void {
    const wep = this.state.equipment.mainWeapon ? ITEMS[this.state.equipment.mainWeapon.itemId] : null;
    const cat = wep?.weaponCategory || 'shortsword';
    const staminaCost = isHeavy ? 20 : 8;
    if (this.state.stamina < staminaCost && !cat.includes('staff')) {
      this.notify('Low Stamina!');
      return;
    }
    if (cat.includes('staff') && wep?.stats?.manaCost) {
      if (this.state.mana < wep.stats.manaCost) {
        this.notify('Insufficient Mana!');
        return;
      }
      this.state.mana -= wep.stats.manaCost;
    } else {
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
        damage: derived.attackDamage * (this.attackIsHeavy ? 1.45 : 1),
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
    const range = derived.weaponRange + (this.attackIsHeavy ? 16 : 0);
    const arcCol = wep?.colorPrimary || '#e2e8f0';
    const arcCol2 = wep?.colorSecondary || '#fde047';

    if (cat === 'spear' || cat === 'halberd' || cat === 'dagger') {
      this.vfxEffects.push({
        kind: 'thrust_cone',
        x: this.state.x,
        y: this.state.y - 4,
        angle: this.facing,
        radius: range + 14,
        life: 0.22,
        maxLife: 0.22,
        color: arcCol,
        color2: arcCol2,
        isHeavy: this.attackIsHeavy,
      });
    } else {
      this.vfxEffects.push({
        kind: 'slash_arc',
        x: this.state.x,
        y: this.state.y - 4,
        angle: this.facing,
        radius: range + 10,
        life: this.attackIsHeavy ? 0.3 : 0.22,
        maxLife: this.attackIsHeavy ? 0.3 : 0.22,
        color: arcCol,
        color2: arcCol2,
        sweepDir: this.comboStep % 2 === 0 ? 1 : -1,
        isHeavy: this.attackIsHeavy,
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
          this.damageEnemy(e, derived.attackDamage, derived.critChance, derived.critMultiplier, this.attackIsHeavy, false);
          hitAny = true;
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
    if (this.state.mana < ab.manaCost || this.state.stamina < ab.staminaCost) {
      this.notify('Not enough Mana or Stamina!');
      return;
    }

    const stats = derived || computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
    this.state.mana -= ab.manaCost;
    this.state.stamina -= ab.staminaCost;
    this.abilityCooldowns[slotIdx] = ab.cooldown;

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

    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      if (Math.hypot(e.x - this.state.x, e.y - this.state.y) <= ab.radius + e.size) {
        this.damageEnemy(e, stats.attackDamage * ab.damageMult, stats.critChance, stats.critMultiplier, true, false);
      }
    }
    this.emitHud(true);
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

    const rewardScale = e.isBoss ? 1 : this.getBiomeDifficultyMult(e.x, e.y);
    const xpGain = Math.round(arch.xpReward * rewardScale);
    const goldGain = Math.round(arch.goldReward * Math.sqrt(rewardScale));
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
      this.notify(`VICTORY! ${e.name} has been vanquished!`);
      this.autoSaveNow(false);

      // Victory screen when Ignis Aurelius or Void Sovereign Aetheron is slain!
      if (e.archetypeId === 'boss_ancient_dragon' || e.archetypeId === 'boss_void_sovereign') {
        this.outcome = 'victory';
        this.outcomeReason =
          e.archetypeId === 'boss_void_sovereign'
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
    if (this.invulnTimer > 0) return;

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

  private updateProjectiles(dt: number, derived: ReturnType<typeof computeDerivedStats>): void {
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
    if (!this.currentDungeon) {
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
    if (this.currentDungeon) return null;
    const tx = Math.floor(this.state.x / TILE_SIZE);
    const ty = Math.floor(this.state.y / TILE_SIZE);
    const opened = this.state.openedFeatures || [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = tx + dx;
        const ny = ty + dy;
        const key = `${nx},${ny}`;
        if (opened.includes(key)) continue;
        const feat = getWorldFeatureAt(nx, ny);
        if (feat) return { key, kind: feat, tx: nx, ty: ny };
      }
    }
    return null;
  }

  private tryInteract(): void {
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

    // 3. Dungeon Entrance Portal
    const nearPortal = this.getNearbyDungeonLandmark();
    if (nearPortal && nearPortal.dungeonId) {
      this.enterDungeon(nearPortal.dungeonId);
      return;
    }

    // 4. Interactive World Chests, Shrines, and Arcane Crystals
    const feat = this.getNearbyWorldFeature();
    if (feat) {
      if (!this.state.openedFeatures) this.state.openedFeatures = [];
      this.state.openedFeatures.push(feat.key);
      const wx = feat.tx * TILE_SIZE + 16;
      const wy = feat.ty * TILE_SIZE + 16;

      if (feat.kind === 'chest') {
        const bonusGold = 90 + Math.round(this.state.level * 14);
        const lootPool = ['greater_elixir', 'crimson_potion', 'sunstone_ring', 'knights_longsword', 'crimson_cloak'];
        const itemId = lootPool[(feat.tx + feat.ty) % lootPool.length];
        this.state.gold += bonusGold;
        this.addItemToInventory(itemId, 1);
        this.gainXp(120 + this.state.level * 10);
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
        const shardId = getBiomeAt(feat.tx, feat.ty) === 'volcanic_lands' ? 'dragon_scale' : 'shadow_shard';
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
        const key = `${nx},${ny}`;
        if (this.gatheredNodes.has(key)) continue;
        const prop = getTreeOrPropAt(nx, ny);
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
  }

  private getNearbyNpc(): NpcDef | null {
    if (this.currentDungeon) return null;
    for (const npc of NPCS) {
      const nx = npc.tileX * TILE_SIZE + 16;
      const ny = npc.tileY * TILE_SIZE + 16;
      if (Math.hypot(this.state.x - nx, this.state.y - ny) < 58) {
        return npc;
      }
    }
    return null;
  }

  private getNearbyDungeonLandmark(): Landmark | null {
    if (this.currentDungeon) return null;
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
    if (this.state.level >= MAX_LEVEL) {
      this.state.xp = 0;
      return;
    }
    const mult = this.activeServer?.rules.xpRate || 1;
    this.state.xp += Math.round(amount * mult);
    let needed = getXpToNext(this.state.level);
    let leveledUp = false;
    while (this.state.level < MAX_LEVEL && needed > 0 && this.state.xp >= needed) {
      this.state.xp -= needed;
      this.state.level += 1;
      this.state.skillPoints += 2;
      leveledUp = true;
      const derived = computeDerivedStats(this.state.level, this.state.attributes, this.state.equipment);
      this.state.hp = derived.maxHp;
      this.state.stamina = derived.maxStamina;
      this.state.mana = derived.maxMana;
      audioManager.playPickupOrLevel(true);
      this.spawnBurst(this.state.x, this.state.y, '#fde047', 28, 190);
      this.notify(
        this.state.level >= MAX_LEVEL
          ? `MAX LEVEL ${MAX_LEVEL} REACHED! You are an Immortal Sovereign of Aetheria!`
          : `LEVEL UP! Reached Level ${this.state.level} (+2 Attribute Points)`
      );
      if (this.state.level >= MAX_LEVEL) {
        this.state.xp = 0;
        break;
      }
      needed = getXpToNext(this.state.level);
    }
    if (leveledUp) {
      this.autoSaveNow(false, true);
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

  private getOrBuildChunk(cx: number, cy: number) {
    const key = `${cx}_${cy}`;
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
        const tile = getTileAt(tx, ty);
        const variant = (tx * 7 + ty * 13) & 3;
        const img = getTileSprite(tile, variant, 0);
        cctx.drawImage(img, lx * TILE_SIZE, ly * TILE_SIZE);

        if ((tx & 1) === 0 && (ty & 1) === 0 && (tile === 'water' || tile === 'shallow_water')) {
          waterTiles.push({ tx, ty });
        }
        const prop = getTreeOrPropAt(tx, ty);
        if (prop) {
          props.push({ tx, ty, key: `${tx},${ty}`, kind: prop });
        } else {
          const feat = getWorldFeatureAt(tx, ty);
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
    const minTx = Math.max(0, Math.floor((this.camX - viewHalfW) / TILE_SIZE));
    const maxTx = Math.min(
      (this.currentDungeon ? this.currentDungeon.width : WORLD_TILES) - 1,
      Math.ceil((this.camX + viewHalfW) / TILE_SIZE)
    );
    const minTy = Math.max(0, Math.floor((this.camY - viewHalfH) / TILE_SIZE));
    const maxTy = Math.min(
      (this.currentDungeon ? this.currentDungeon.height : WORLD_TILES) - 1,
      Math.ceil((this.camY + viewHalfH) / TILE_SIZE)
    );

    const waterFrame = Math.floor(this.totalTime * 3) % 4;

    // 1. Tilemap Layer (Chunk-cached in open world, direct in small dungeon)
    if (this.currentDungeon) {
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
          const chunk = this.getOrBuildChunk(cx, cy);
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
            ctx.fillStyle = 'rgba(219, 234, 254, 0.45)';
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
      // Friendly Dawnkeep Mounted Patrol Guards (gives life to Title Tour & Capital!)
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
      // NPCs
      for (const npc of NPCS) {
        const nx = npc.tileX * TILE_SIZE + 16;
        const ny = npc.tileY * TILE_SIZE + 16;
        if (Math.abs(nx - this.camX) < viewHalfW && Math.abs(ny - this.camY) < viewHalfH) {
          this.drawNpc(ctx, npc, nx, ny);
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

    // 6. Enemies & Bosses
    for (const e of this.enemies) {
      if (Math.abs(e.x - this.camX) < viewHalfW && Math.abs(e.y - this.camY) < viewHalfH) {
        drawEnemySprite(ctx, e, this.totalTime);
      }
    }

    // 6b. Remote Realm Server Players
    if (this.activeServer && this.remotePlayers.length > 0 && !this.currentDungeon) {
      const myId = getClientOwnerId();
      for (const rp of this.remotePlayers) {
        if (rp.clientId === myId) continue;
        if (Math.abs(rp.x - this.camX) < viewHalfW && Math.abs(rp.y - this.camY) < viewHalfH) {
          drawHeroSprite(ctx, {
            x: rp.x,
            y: rp.y,
            facing: 0,
            walkDist: this.totalTime * 10,
            customization: rp.customization,
            equipment: {},
            attackProgress: 0,
            blocking: false,
            rolling: false,
            hitFlash: 0,
            isMounted: false,
            mountId: null,
          });
          ctx.font = 'bold 10px Plus Jakarta Sans, sans-serif';
          ctx.textAlign = 'center';
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 3;
          const label = `${rp.name} (Lv ${rp.level})`;
          ctx.strokeText(label, rp.x, rp.y - 32);
          ctx.fillStyle = '#38bdf8';
          ctx.fillText(label, rp.x, rp.y - 32);
        }
      }
    }

    // 7. Player Hero (drawn in world unless in title camera tour)
    if (this.screen !== 'title') {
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
      });

      if (this.parryFlash > 0) {
        ctx.strokeStyle = `rgba(253, 224, 71, ${this.parryFlash * 2.5})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(this.state.x, this.state.y, 26, 0, Math.PI * 2);
        ctx.stroke();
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
      ctx.font = `bold ${Math.round(12 * ft.scale)}px JetBrains Mono, monospace`;
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 3;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // 11. Screen-space Biome & Day/Night Atmospheric Tint
    const biome = this.getCurrentBiome();
    const darkness = this.computeNightAlpha();
    if (darkness > 0.02 || this.currentDungeon) {
      ctx.fillStyle = `rgba(8, 12, 26, ${this.currentDungeon ? 0.36 : darkness})`;
      ctx.fillRect(0, 0, w, h);
    } else if (BIOME_META[biome].ambientColor) {
      ctx.fillStyle = BIOME_META[biome].ambientColor;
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

  private spawnText(x: number, y: number, text: string, color: string, scale = 1): void {
    const ft = this.floatingTexts[this.textCursor];
    this.textCursor = (this.textCursor + 1) % TEXT_POOL_SIZE;
    ft.active = true;
    ft.x = x;
    ft.y = y;
    ft.vy = -34;
    ft.text = text;
    ft.color = color;
    ft.life = 0.85;
    ft.scale = scale;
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
      }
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
    if (this.currentDungeon && Math.hypot(this.state.x - this.currentDungeon.exitX, this.state.y - this.currentDungeon.exitY) < 55) {
      interactPrompt = '[E] Exit Dungeon';
    } else if (npc) {
      interactPrompt = `[E] Speak with ${npc.name}`;
    } else if (portal) {
      interactPrompt = `[E] Enter ${portal.name}`;
    } else if (feat) {
      interactPrompt =
        feat.kind === 'chest'
          ? '[E] Open Treasure Chest'
          : feat.kind === 'shrine'
          ? '[E] Activate Blessing Shrine'
          : '[E] Harvest Arcane Crystal';
    }

    const potionCount = this.state.inventory
      .filter((i) => i.itemId === 'crimson_potion' || i.itemId === 'greater_elixir' || i.itemId === 'roasted_venison')
      .reduce((acc, i) => acc + i.quantity, 0);

    this.onHudUpdate({
      screen: this.screen,
      hp: Math.round(this.state.hp),
      maxHp: Math.round(derived.maxHp),
      stamina: Math.round(this.state.stamina),
      maxStamina: Math.round(derived.maxStamina),
      mana: Math.round(this.state.mana),
      maxMana: Math.round(derived.maxMana),
      xp: Math.round(this.state.xp),
      xpToNext: getXpToNext(this.state.level),
      level: this.state.level,
      gold: Math.round(this.state.gold),
      biomeId,
      regionName: this.currentDungeon ? this.currentDungeon.name : BIOME_META[biomeId].name,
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
      killsTotal: this.state.killsTotal,
      outcome: this.outcome,
      outcomeReason: this.outcomeReason,
      playTimeSec: Math.round(this.state.playTimeSec),
      notification: this.notificationText,
      lastSavedAt: this.lastSavedAt,
      activeServerName: this.activeServer?.name || null,
      activeServerPlayers: this.activeServer
        ? Math.max(this.activeServer.currentPlayers, this.remotePlayers.length + this.activeServer.reservedPlayers)
        : 0,
    });
  }
}
