import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCombatDamage,
  computeArmyPower,
  computeDerivedStats,
  computeKingdomTotals,
  createInitialSave,
  DEFAULT_TARGET_FPS,
  FPS_PROFILES,
  getBiomeAt,
  getFrameIntervalMs,
  getRaceSpeedMultiplier,
  getRaceSpinCost,
  getTileAt,
  getXpToNext,
  isTileWalkable,
  MAX_LEVEL,
  performRaceSpin,
  PLAYER_RACES,
  RACE_ADVANTAGES,
  RACE_SPIN_COST_GOLD,
  resolveCircleTileCollision,
  sanitizeTargetFps,
} from './rules';
import { LANDMARKS, NPCS, TILE_SIZE, WORLD_CENTER } from './data';
import {
  createSeedServers,
  evaluateServerJoin,
  filterRealUserServers,
  sanitizeRules,
  sanitizeServerPayload,
  StoredRealmServer,
  toPublicServerInfo,
} from './serverLogic';
import {
  ASCENDED_WORLDS,
  COLISEUM_HEIGHT,
  COLISEUM_SPAWN_GATES,
  COLISEUM_WIDTH,
  getAscendedTileAt,
  getColiseumTile,
  getNextAscendWorld,
  getWorldMaxLevelCap,
  isWorldUnlocked,
} from './worlds';
import {
  mergeCloudAndLocalSaves,
  pickPrimaryAccountChronicle,
  sanitizeHeroCustomization,
  sanitizeSaveForCloud,
} from './cloudSyncLogic';
import {
  AGENT_RACE_PROFILES,
  applyGuardToggle,
  BRAIN_MODE_LABELS,
  createWorldAgent,
  getAgentXpToNext,
  getWorldSpawnCoords,
  grantAgentXp,
  pickFighterPvpTarget,
  pickMentorLesson,
  resolveEroraTargets,
} from './agentBrain';

test('world generation creates all 7 distinct biomes deterministically', () => {
  const green = getBiomeAt(WORLD_CENTER, WORLD_CENTER);
  const frozen = getBiomeAt(180, 46);
  const dark = getBiomeAt(294, 195);
  const forest = getBiomeAt(78, 186);
  const desert = getBiomeAt(290, 300);
  const volcanic = getBiomeAt(300, 68);
  const coastal = getBiomeAt(78, 300);

  assert.equal(green, 'green_kingdom');
  assert.equal(frozen, 'frozen_north');
  assert.equal(dark, 'darklands');
  assert.equal(forest, 'wild_forests');
  assert.equal(desert, 'desert_empire');
  assert.equal(volcanic, 'volcanic_lands');
  assert.equal(coastal, 'coastal_kingdom');
});

test('player spawn around Dawnkeep has clear walkable corridor (>= 4 tiles)', () => {
  const save = createInitialSave({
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
  const spawnTx = Math.floor(save.x / TILE_SIZE);
  const spawnTy = Math.floor(save.y / TILE_SIZE);

  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const tile = getTileAt(spawnTx + dx, spawnTy + dy);
      assert.equal(isTileWalkable(tile), true, `Tile (${spawnTx + dx}, ${spawnTy + dy}) should be walkable`);
    }
  }
});

test('all major landmarks sit on walkable tiles', () => {
  assert.ok(LANDMARKS.length >= 20);
  for (const lm of LANDMARKS) {
    const t = getTileAt(lm.tileX, lm.tileY);
    assert.equal(isTileWalkable(t), true, `Landmark ${lm.name} tile ${t} must be walkable`);
  }
});

test('circle-tile collision prevents stepping into blocked tiles', () => {
  const resolved = resolveCircleTileCollision(40, 40, 12, (tx, ty) => !(tx === 1 && ty === 1));
  assert.ok(resolved.x >= 32 || resolved.y >= 32);
  // Test pushing out from a wall tile at (2, 1) -> x=[64..96], y=[32..64]
  const pushed = resolveCircleTileCollision(62, 48, 10, (tx, ty) => !(tx === 2 && ty === 1));
  assert.ok(pushed.x <= 54.01, `Expected circle pushed left of x=54, got ${pushed.x}`);
});

test('combat damage scales with crit, heavy, parry, block, and defense', () => {
  const normal = calculateCombatDamage({
    baseDamage: 40,
    critChance: 0,
    critMultiplier: 1.5,
    targetDefense: 0,
    isHeavy: false,
    isParryCounter: false,
    isBlocked: false,
    rng: 0.9,
  });
  assert.equal(normal.damage, 40);
  assert.equal(normal.isCrit, false);

  const parry = calculateCombatDamage({
    baseDamage: 40,
    critChance: 0,
    critMultiplier: 1.5,
    targetDefense: 20,
    isHeavy: false,
    isParryCounter: true,
    isBlocked: false,
    rng: 0.9,
  });
  assert.equal(parry.isCrit, true);
  assert.ok(parry.damage > normal.damage);

  const blocked = calculateCombatDamage({
    baseDamage: 40,
    critChance: 0,
    critMultiplier: 1.5,
    targetDefense: 0,
    isHeavy: false,
    isParryCounter: false,
    isBlocked: true,
    rng: 0.9,
  });
  assert.equal(blocked.damage, 10);
});

test('derived stats & Level 350 XP progression scale progressively harder', () => {
  const save = createInitialSave({
    name: 'Lyra',
    gender: 'female',
    hairStyle: 1,
    hairColor: '#18181b',
    skinColor: '#f5d0b5',
    faceStyle: 0,
    tunicColor: '#15803d',
    cloakColor: '#7e22ce',
    originClass: 'arcanist',
  });
  const lvl1 = computeDerivedStats(1, save.attributes, save.equipment);
  const lvl5 = computeDerivedStats(5, save.attributes, save.equipment);
  assert.ok(lvl5.maxHp > lvl1.maxHp);
  assert.ok(lvl5.attackDamage > lvl1.attackDamage);

  assert.equal(MAX_LEVEL, 350);
  assert.ok(getXpToNext(5) > getXpToNext(1));
  assert.ok(getXpToNext(100) > getXpToNext(50) * 3);
  assert.ok(getXpToNext(349) > getXpToNext(200) * 3);
  assert.equal(getXpToNext(350), 0);
  // Check marginal XP difficulty rises strictly at high ranks
  assert.ok(getXpToNext(300) - getXpToNext(299) > getXpToNext(50) - getXpToNext(49));
});

test('kingdom totals and army power reflect upgrades and squads', () => {
  const save = createInitialSave({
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
  const totals = computeKingdomTotals(save.kingdom);
  assert.ok(totals.population > 30);
  assert.ok(totals.foodRate > 0);
  const p1 = computeArmyPower(save.army);
  save.army.push({ unitId: 'knight_cavalry', count: 3, level: 1 });
  const p2 = computeArmyPower(save.army);
  assert.ok(p2 > p1);
});

test('realm server directory returns zero fake seeds and filters non-user records', () => {
  const seeds = createSeedServers();
  assert.equal(seeds.length, 0);

  const realRec = sanitizeServerPayload({
    name: 'My PvP Arena',
    ownerId: 'uid_real_user',
    ownerName: 'Alden',
    accessMode: 'public',
    rules: sanitizeRules({ mode: 'pvp' }),
  });
  assert.equal(realRec.ok, true);
  if (realRec.ok) {
    assert.equal(realRec.record.rules.pvpEnabled, true);
    const fullRecord: StoredRealmServer = {
      ...realRec.record,
      id: 'srv_real_1',
      reservedPlayers: 0,
      createdAt: '2026-11-22T00:00:00.000Z',
      updatedAt: '2026-11-22T00:00:00.000Z',
    };
    const filtered = filterRealUserServers([
      fullRecord,
      { ...fullRecord, id: 'fake_seed', ownerId: 'crown_registry' },
      { ...fullRecord, id: 'fake_local', ownerId: 'local' },
    ]);
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].id, 'srv_real_1');

    const pub = toPublicServerInfo(fullRecord, []);
    assert.equal(pub.canJoin, true);
    assert.equal(evaluateServerJoin(fullRecord, 0).canJoin, true);
  }

  const blockedOrigin = sanitizeServerPayload({
    name: 'Fake Official Server',
    ownerId: 'crown_registry',
  });
  assert.equal(blockedOrigin.ok, false);
});

test('realm server payload creation and settings editing validate bounds cleanly', () => {
  const created = sanitizeServerPayload({
    name: '  Aether Vanguard  ',
    motd: 'Boosted 3x realm',
    ownerId: 'player_1',
    ownerName: 'Kaelen',
    region: 'NA-East',
    status: 'online',
    accessMode: 'password',
    password: 'sword',
    maxPlayers: 120,
    rules: {
      mode: 'pvp',
      difficultyScale: 99,
      xpRate: 2.5,
      lootRate: 2.0,
      pvpEnabled: false,
      friendlyFire: false,
      keepInventory: false,
      bossesEnabled: true,
      startingLevel: 25,
      startingGold: 2000,
      worldSeed: 'VANGUARD-1',
    },
  });
  assert.equal(created.ok, true);
  if (created.ok) {
    assert.equal(created.record.name, 'Aether Vanguard');
    assert.equal(created.record.maxPlayers, 64);
    assert.equal(created.record.rules.difficultyScale, 3.0);
    assert.equal(created.record.rules.startingLevel, 25);
    assert.equal(created.record.rules.pvpEnabled, true);
  }

  const invalidPass = sanitizeServerPayload({
    name: 'Locked Without Pass',
    ownerId: 'player_1',
    accessMode: 'password',
    password: '',
  });
  assert.equal(invalidPass.ok, false);
});

test('FPS settings helper validates 30 / 60 / 120 options and computes frame intervals', () => {
  assert.equal(DEFAULT_TARGET_FPS, 60);
  assert.deepEqual(
    FPS_PROFILES.map((p) => p.fps),
    [30, 60, 120]
  );
  assert.equal(sanitizeTargetFps(30), 30);
  assert.equal(sanitizeTargetFps('60'), 60);
  assert.equal(sanitizeTargetFps(120), 120);
  assert.equal(sanitizeTargetFps(144), 60);
  assert.equal(sanitizeTargetFps(null), 60);

  assert.ok(Math.abs(getFrameIntervalMs(30) - 33.3333) < 0.01);
  assert.ok(Math.abs(getFrameIntervalMs(60) - 16.6667) < 0.01);
  assert.ok(Math.abs(getFrameIntervalMs(120) - 8.3333) < 0.01);
});

test('ascended worlds unlock progression, expanded villages/taverns/NPCs, and Coliseum arena geometry', () => {
  const worldIds = ['inferno', 'abyss', 'celestial', 'chaos'] as const;
  for (const wid of worldIds) {
    const def = ASCENDED_WORLDS[wid];
    assert.ok(def.places.length >= 9, `${wid} must have at least 9 places`);
    assert.ok(def.places.some((p) => p.kind === 'village'), `${wid} must have at least one village`);
    assert.ok(def.places.some((p) => p.kind === 'tavern'), `${wid} must have a tavern lobby bar`);
    assert.ok(def.places.some((p) => p.kind === 'boss_lair'), `${wid} must have a boss lair`);
    for (const p of def.places) {
      assert.equal(
        isTileWalkable(getAscendedTileAt(wid, p.tileX, p.tileY)),
        true,
        `${wid} place ${p.name} plaza must be walkable`
      );
    }

    const worldNpcs = NPCS.filter((n) => n.worldId === wid);
    assert.ok(worldNpcs.length >= 3, `${wid} must have at least 3 NPCs`);
    assert.ok(
      worldNpcs.some((n) => n.role === 'innkeeper' && n.canRest === true),
      `${wid} must have a restable lobby bar innkeeper`
    );
    for (const n of worldNpcs) {
      assert.equal(
        isTileWalkable(getAscendedTileAt(wid, n.tileX, n.tileY)),
        true,
        `${wid} NPC ${n.name} must stand on walkable tile`
      );
    }
    assert.ok(def.difficultyMult > 1);
    assert.ok(def.xpMult > 1);
  }

  assert.equal(isWorldUnlocked('inferno', 349, [], ['mortal'], []), false);
  assert.equal(isWorldUnlocked('inferno', 350, [], ['mortal'], []), true);
  assert.equal(isWorldUnlocked('chaos', 10, [], ['mortal'], ['unlock_all_worlds']), true);
  assert.equal(getNextAscendWorld('mortal', 350, [], ['mortal']), 'inferno');
  assert.equal(getWorldMaxLevelCap('mortal', ['mortal']), 350);
  assert.equal(getWorldMaxLevelCap('inferno', ['mortal', 'inferno']), 450);
  assert.equal(getWorldMaxLevelCap('chaos', ['mortal', 'chaos']), 800);

  assert.equal(COLISEUM_WIDTH, 56);
  assert.equal(COLISEUM_HEIGHT, 44);
  assert.equal(isTileWalkable(getColiseumTile(0, 0)), false);
  assert.equal(isTileWalkable(getColiseumTile(28, 22)), true);
  for (const gate of COLISEUM_SPAWN_GATES) {
    assert.equal(isTileWalkable(getColiseumTile(gate.tx, gate.ty)), true);
  }
});

test('cloud hero customization sanitizer clamps bounds and strips invalid enums', () => {
  const sanitized = sanitizeHeroCustomization({
    name: '   VeryLongHeroNameExceedingEighteenCharacters   ',
    gender: 'other' as never,
    hairStyle: 99,
    faceStyle: -4,
    originClass: 'necromancer' as never,
    hideHelmet: true,
  });

  assert.equal(sanitized.name.length, 18);
  assert.equal(sanitized.gender, 'male');
  assert.equal(sanitized.hairStyle, 3);
  assert.equal(sanitized.faceStyle, 0);
  assert.equal(sanitized.originClass, 'knight');
  assert.equal(sanitized.hideHelmet, true);
});

test('cloud save sanitizer enforces Firestore security bounds and strips undefined fields', () => {
  const base = createInitialSave(sanitizeHeroCustomization({ name: 'Kaelen' }));
  base.slotId = 'invalid_slot';
  base.level = 999;
  base.xp = -500;
  base.hp = -10;
  base.gold = -250;
  base.attributes = { strength: 12.6, agility: 0, intelligence: 20000, vitality: 7.4 };
  base.exploredChunks = Array.from({ length: 700 }, (_, i) => `${i},0`);
  base.openedFeatures = Array.from({ length: 550 }, (_, i) => `feat_${i}`);
  base.quests = [
    {
      ...base.quests[0],
      optionalHint: undefined,
    } as typeof base.quests[number],
  ];

  const payload = sanitizeSaveForCloud(base, 'uid_google_123');
  assert.equal(payload.ownerId, 'uid_google_123');
  assert.equal(payload.slotId, 'autosave');
  assert.equal(payload.level, 800);
  assert.equal(payload.xp, 0);
  assert.equal(payload.hp, 0);
  assert.equal(payload.gold, 0);
  assert.deepEqual(payload.attributes, {
    strength: 13,
    agility: 1,
    intelligence: 9999,
    vitality: 7,
  });
  assert.equal(payload.exploredChunks.length, 650);
  assert.equal((payload.openedFeatures ?? []).length, 500);
  assert.equal('optionalHint' in payload.quests[0], false);

  const lowLevel = createInitialSave(sanitizeHeroCustomization({ name: 'Bram' }));
  lowLevel.level = 0;
  lowLevel.skillPoints = -0.2;
  lowLevel.discoveredLandmarks = ['', 'dawnkeep_castle'];
  lowLevel.defeatedBosses = ['  ', 'boss_goblin_king'];
  (lowLevel.army as unknown[]) = [null, 'bad-entry', ...lowLevel.army];
  const lowPayload = sanitizeSaveForCloud(lowLevel, 'uid_1');
  assert.equal(lowPayload.level, 1);
  assert.equal(Object.is(lowPayload.skillPoints, -0), false);
  assert.deepEqual(lowPayload.discoveredLandmarks, ['dawnkeep_castle']);
  assert.deepEqual(lowPayload.defeatedBosses, ['boss_goblin_king']);
  assert.equal(lowPayload.army.length, lowLevel.army.length - 2);
  assert.equal(Object.keys(lowPayload).length, 39);
});

test('cloud and local save merge prioritizes newer timestamps and tracks cloud slots', () => {
  const baseHero = sanitizeHeroCustomization({ name: 'Alden' });
  const localAuto = {
    ...createInitialSave(baseHero),
    slotId: 'autosave',
    level: 4,
    savedAt: '2026-11-20T10:00:00.000Z',
  };
  const localSlot1 = {
    ...createInitialSave(baseHero),
    slotId: 'slot_1',
    level: 12,
    savedAt: '2026-11-21T12:00:00.000Z',
  };
  const cloudAuto = {
    ...createInitialSave(baseHero),
    slotId: 'autosave',
    level: 42,
    savedAt: '2026-11-21T15:00:00.000Z',
  };
  const cloudSlot1Older = {
    ...createInitialSave(baseHero),
    slotId: 'slot_1',
    level: 8,
    savedAt: '2026-11-19T08:00:00.000Z',
  };

  const { merged, cloudSlotIds } = mergeCloudAndLocalSaves(
    [localAuto, localSlot1],
    [cloudAuto, cloudSlot1Older]
  );

  assert.deepEqual(cloudSlotIds.sort(), ['autosave', 'slot_1']);
  const mergedAuto = merged.find((s) => s.slotId === 'autosave');
  const mergedSlot1 = merged.find((s) => s.slotId === 'slot_1');
  assert.equal(mergedAuto?.level, 42);
  assert.equal(mergedSlot1?.level, 12);

  const primary = pickPrimaryAccountChronicle(merged);
  assert.equal(primary?.slotId, 'autosave');
  assert.equal(primary?.level, 42);
});

test('world agents support 4 races, 3 brains, persistent stats, and dynamic leveling up to 800', () => {
  const races = ['human', 'rabbit', 'devil', 'shark'] as const;
  for (const race of races) {
    assert.ok(AGENT_RACE_PROFILES[race]);
    const agent = createWorldAgent({
      name: '',
      race,
      brainMode: 'grind',
      worldId: 'mortal',
      level: 20,
    });
    assert.equal(agent.race, race);
    assert.ok(agent.name.length > 0);
    assert.ok(agent.maxHp >= 500);
    assert.equal(agent.hp, agent.maxHp);
    assert.equal(agent.guardOwnerId, null);
    assert.equal(agent.reviveTimer, 0);
  }

  assert.ok(BRAIN_MODE_LABELS.grind);
  assert.ok(BRAIN_MODE_LABELS.pvp_hunt);
  assert.ok(BRAIN_MODE_LABELS.mentor);

  const infernoSpawn = getWorldSpawnCoords('inferno');
  assert.ok(infernoSpawn.x > 0 && infernoSpawn.y > 0);

  const shark = createWorldAgent({
    id: 'ag_shark_1',
    name: 'Kisame',
    race: 'shark',
    brainMode: 'grind',
    worldId: 'abyss',
    level: 798,
  });
  const leveled = grantAgentXp(shark, 50_000_000);
  assert.equal(leveled, true);
  assert.equal(shark.level, 800);
  assert.equal(shark.hp, shark.maxHp);
  // Never exceeds 800
  const excess = grantAgentXp(shark, 1_000_000);
  assert.equal(excess, false);
  assert.equal(shark.level, 800);
});

test('personal guard recruitment ([E]) switches exclusively between guards and supports dismissal', () => {
  const rabbit = createWorldAgent({
    id: 'ag_rabbit',
    name: 'Lumi',
    race: 'rabbit',
    brainMode: 'mentor',
    worldId: 'mortal',
    level: 15,
  });
  const devil = createWorldAgent({
    id: 'ag_devil',
    name: 'Dante',
    race: 'devil',
    brainMode: 'pvp_hunt',
    worldId: 'mortal',
    level: 40,
  });
  const roster = [rabbit, devil];

  const r1 = applyGuardToggle(roster, 'ag_rabbit', 'player_1', 'Alden');
  assert.equal(r1.action, 'recruited');
  assert.equal(rabbit.guardOwnerId, 'player_1');
  assert.equal(rabbit.combatState, 'guarding');

  // Recruiting a second guard releases the first one back to its natural brain
  const r2 = applyGuardToggle(roster, 'ag_devil', 'player_1', 'Alden');
  assert.equal(r2.action, 'recruited');
  assert.equal(devil.guardOwnerId, 'player_1');
  assert.equal(rabbit.guardOwnerId, null);
  assert.equal(rabbit.combatState, 'teaching');

  // Pressing E on current guard dismisses it
  const r3 = applyGuardToggle(roster, 'ag_devil', 'player_1', 'Alden');
  assert.equal(r3.action, 'dismissed');
  assert.equal(devil.guardOwnerId, null);
  assert.equal(devil.combatState, 'roaming');
});

test('mentor brain picks contextual coaching advice and Erora resolves live player/agent coordinates', () => {
  const lowHpTip = pickMentorLesson({
    playerHpRatio: 0.25,
    playerLevel: 12,
    worldId: 'mortal',
    hasMounted: false,
    nearbyEnemies: 2,
    seedIndex: 0,
  });
  assert.ok(lowHpTip.includes('Potion'));

  const ascendTip = pickMentorLesson({
    playerHpRatio: 1,
    playerLevel: 350,
    worldId: 'mortal',
    hasMounted: true,
    nearbyEnemies: 0,
    seedIndex: 0,
  });
  assert.ok(ascendTip.includes('Inferno'));

  const guardAgent = createWorldAgent({
    id: 'ag_human',
    name: 'Arthur',
    race: 'human',
    brainMode: 'grind',
    worldId: 'mortal',
    level: 50,
    x: (WORLD_CENTER + 10) * TILE_SIZE,
    y: WORLD_CENTER * TILE_SIZE,
  });
  const remoteAgent = createWorldAgent({
    id: 'ag_chaos',
    name: 'Nero',
    race: 'devil',
    brainMode: 'pvp_hunt',
    worldId: 'chaos',
    level: 720,
  });

  const targets = resolveEroraTargets({
    adminX: WORLD_CENTER * TILE_SIZE,
    adminY: WORLD_CENTER * TILE_SIZE,
    adminWorldId: 'mortal',
    localClientId: 'admin_me',
    remotePlayers: [
      {
        clientId: 'admin_me',
        name: 'Admin',
        level: 100,
        originClass: 'knight',
        customization: {
          name: 'Admin',
          gender: 'male',
          hairStyle: 0,
          hairColor: '#111',
          skinColor: '#f5d0b5',
          faceStyle: 0,
          tunicColor: '#1d4ed8',
          cloakColor: '#b91c1c',
          originClass: 'knight',
        },
        x: WORLD_CENTER * TILE_SIZE,
        y: WORLD_CENTER * TILE_SIZE,
        biomeId: 'green_kingdom',
        worldId: 'mortal',
        hp: 500,
        maxHp: 500,
        facing: 0,
      },
      {
        clientId: 'player_far',
        name: 'Lyra',
        level: 44,
        originClass: 'arcanist',
        customization: {
          name: 'Lyra',
          gender: 'female',
          hairStyle: 1,
          hairColor: '#111',
          skinColor: '#f5d0b5',
          faceStyle: 0,
          tunicColor: '#15803d',
          cloakColor: '#7e22ce',
          originClass: 'arcanist',
        },
        x: (WORLD_CENTER + 25) * TILE_SIZE,
        y: WORLD_CENTER * TILE_SIZE,
        biomeId: 'green_kingdom',
        worldId: 'mortal',
        hp: 320,
        maxHp: 400,
        facing: 0,
      },
    ],
    agents: [remoteAgent, guardAgent],
  });

  assert.equal(targets.length, 3);
  assert.equal(targets[0].id, 'player_far');
  assert.equal(targets[0].kind, 'player');
  assert.equal(targets[0].distanceTiles, 25);
  assert.equal(targets[1].id, 'ag_human');
  assert.equal(targets[1].distanceTiles, 10);
  assert.equal(targets[2].id, 'ag_chaos');
  assert.equal(targets[2].distanceTiles, 9999);
});

test('admin guard assignment, grinder incremental XP leveling, and fighter PvP player targeting work cleanly', () => {
  // 1. Direct Guard creation via Admin Panel
  const directGuard = createWorldAgent({
    name: 'ShadowGuard',
    race: 'rabbit',
    brainMode: 'grind',
    worldId: 'mortal',
    level: 45,
    guardOwnerId: 'admin_client_1',
    guardOwnerName: 'Sovereign',
  });
  assert.equal(directGuard.guardOwnerId, 'admin_client_1');
  assert.equal(directGuard.guardOwnerName, 'Sovereign');
  assert.equal(directGuard.combatState, 'guarding');

  // 2. Grinding level earns partial XP cleanly until threshold, then levels up & refills HP
  const grinder = createWorldAgent({
    name: 'GrindHero',
    race: 'shark',
    brainMode: 'grind',
    worldId: 'mortal',
    level: 10,
  });
  const req10 = getAgentXpToNext(10);
  assert.ok(req10 > 200);
  const leveledEarly = grantAgentXp(grinder, 50);
  assert.equal(leveledEarly, false);
  assert.equal(grinder.level, 10);
  assert.equal(grinder.xp, 50);
  const leveledNow = grantAgentXp(grinder, req10);
  assert.equal(leveledNow, true);
  assert.equal(grinder.level, 11);
  assert.equal(grinder.hp, grinder.maxHp);

  // 3. Fighter ('pvp_hunt') prioritizes attacking other multiplayer players in the same world
  const fighter = createWorldAgent({
    id: 'fighter_1',
    name: 'Dante',
    race: 'devil',
    brainMode: 'pvp_hunt',
    worldId: 'mortal',
    level: 50,
    x: 5000,
    y: 5000,
  });
  const rivalFighter = createWorldAgent({
    id: 'fighter_2',
    name: 'Nero',
    race: 'human',
    brainMode: 'pvp_hunt',
    worldId: 'mortal',
    level: 48,
    x: 5040,
    y: 5000,
  });

  const remoteTarget = pickFighterPvpTarget({
    fighter,
    remotePlayers: [
      {
        clientId: 'other_player_1',
        name: 'Challenger',
        level: 40,
        originClass: 'knight',
        customization: {
          name: 'Challenger',
          gender: 'male',
          hairStyle: 0,
          hairColor: '#111',
          skinColor: '#f5d0b5',
          faceStyle: 0,
          tunicColor: '#1d4ed8',
          cloakColor: '#b91c1c',
          originClass: 'knight',
        },
        x: 5220,
        y: 5000,
        biomeId: 'green_kingdom',
        worldId: 'mortal',
        hp: 300,
        maxHp: 300,
        facing: 0,
      },
    ],
    localPlayer: {
      clientId: 'admin_client_1',
      name: 'Sovereign',
      x: 5030,
      y: 5000,
      hp: 999,
      worldId: 'mortal',
      canAttackLocal: false, // god_mode enabled
    },
    otherAgents: [fighter, rivalFighter],
  });
  assert.equal(remoteTarget?.kind, 'remote_player');
  if (remoteTarget?.kind === 'remote_player') {
    assert.equal(remoteTarget.clientId, 'other_player_1');
  }

  // Fallback to rival fighter duel when no non-god-mode or remote players nearby
  const rivalTarget = pickFighterPvpTarget({
    fighter,
    remotePlayers: [],
    localPlayer: {
      clientId: 'admin_client_1',
      name: 'Sovereign',
      x: 5030,
      y: 5000,
      hp: 999,
      worldId: 'mortal',
      canAttackLocal: false,
    },
    otherAgents: [fighter, rivalFighter],
  });
  assert.equal(rivalTarget?.kind, 'rival_agent');
  if (rivalTarget?.kind === 'rival_agent') {
    assert.equal(rivalTarget.agentId, 'fighter_2');
  }
});

test('race spin-to-unlock is free on 1st spin, costs 150M thereafter, prevents duplicates, and preserves skills/speed bonuses', () => {
  assert.equal(RACE_SPIN_COST_GOLD, 150_000_000);
  assert.equal(getRaceSpinCost(0), 0);
  assert.equal(getRaceSpinCost(1), 150_000_000);
  assert.equal(getRaceSpinCost(3), 150_000_000);

  // 1st spin succeeds even at 0 Gold
  const spin1 = performRaceSpin([], 0, 0, 0.3);
  assert.equal(spin1.ok, true);
  assert.equal(spin1.cost, 0);
  assert.equal(spin1.nextGold, 0);
  assert.equal(spin1.nextSpinsUsed, 1);
  assert.equal(spin1.nextUnlocked.length, 1);

  // 2nd spin rejected if Gold < 150M
  const blocked = performRaceSpin(spin1.nextUnlocked, spin1.nextSpinsUsed, 149_999_999, 0.5);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.nextUnlocked.length, 1);
  assert.equal(blocked.nextGold, 149_999_999);

  // 2nd spin succeeds when Gold >= 150M and unlocks a different race
  const spin2 = performRaceSpin(spin1.nextUnlocked, spin1.nextSpinsUsed, 200_000_000, 0.5);
  assert.equal(spin2.ok, true);
  assert.equal(spin2.cost, 150_000_000);
  assert.equal(spin2.nextGold, 50_000_000);
  assert.equal(spin2.nextUnlocked.length, 2);
  assert.notEqual(spin2.wonRace, spin1.wonRace);

  // Once all 4 are unlocked, further spin stops cleanly
  const full = performRaceSpin([...PLAYER_RACES], 4, 999_000_000, 0.2);
  assert.equal(full.ok, false);

  // Speed multiplier & skills metadata
  assert.equal(getRaceSpeedMultiplier('rabbit'), 1.35);
  assert.equal(getRaceSpeedMultiplier('human'), 1.0);
  assert.equal(getRaceSpeedMultiplier('shark'), 1.0);
  assert.equal(getRaceSpeedMultiplier('devil'), 1.0);
  assert.deepEqual(RACE_ADVANTAGES.human.skills.map((s) => s.id), ['heaven_birds', 'lightning_rain']);
  assert.deepEqual(RACE_ADVANTAGES.rabbit.skills.map((s) => s.id), ['blue_shockwave']);
  assert.deepEqual(RACE_ADVANTAGES.shark.skills.map((s) => s.id), ['shark_grab']);
  assert.deepEqual(RACE_ADVANTAGES.devil.skills.map((s) => s.id), ['death_hole']);

  // Cloud hero sanitizer preserves valid race data & strips invalid entries
  const cleanHero = sanitizeHeroCustomization({
    name: 'Shiro',
    race: 'shark',
    unlockedRaces: ['shark', 'rabbit', 'alien' as never, 'shark'],
    raceSpinsUsed: 2,
  });
  assert.equal(cleanHero.race, 'shark');
  assert.deepEqual(cleanHero.unlockedRaces, ['shark', 'rabbit']);
  assert.equal(cleanHero.raceSpinsUsed, 2);
});



