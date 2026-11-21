import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCombatDamage,
  computeArmyPower,
  computeDerivedStats,
  computeKingdomTotals,
  createInitialSave,
  getBiomeAt,
  getTileAt,
  getXpToNext,
  isTileWalkable,
  MAX_LEVEL,
  resolveCircleTileCollision,
} from './rules';
import { LANDMARKS, TILE_SIZE, WORLD_CENTER } from './data';
import {
  createSeedServers,
  evaluateServerJoin,
  sanitizeServerPayload,
  toPublicServerInfo,
} from './serverLogic';
import {
  mergeCloudAndLocalSaves,
  pickPrimaryAccountChronicle,
  sanitizeHeroCustomization,
  sanitizeSaveForCloud,
} from './cloudSyncLogic';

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

test('realm server seed directory covers joinable, full, password, and offline states', () => {
  const seeds = createSeedServers();
  assert.ok(seeds.length >= 6);

  const publicJoinable = toPublicServerInfo(seeds[0], []);
  assert.equal(publicJoinable.canJoin, true);
  assert.equal(publicJoinable.joinBlockedReason, null);

  const fullServer = seeds.find((s) => s.reservedPlayers >= s.maxPlayers);
  assert.ok(fullServer);
  const fullPub = toPublicServerInfo(fullServer!, []);
  assert.equal(fullPub.canJoin, false);
  assert.equal(fullPub.joinBlockedReason, 'full');

  const passServer = seeds.find((s) => s.accessMode === 'password');
  assert.ok(passServer);
  const passPub = toPublicServerInfo(passServer!, []);
  assert.equal(passPub.hasPassword, true);
  assert.equal('password' in passPub, false);
  assert.equal(evaluateServerJoin(passServer!, 0, 'wrong').reason, 'invalid_password');
  assert.equal(evaluateServerJoin(passServer!, 0, passServer!.password || '').canJoin, true);

  const offlineServer = seeds.find((s) => s.status === 'offline');
  assert.ok(offlineServer);
  assert.equal(evaluateServerJoin(offlineServer!, 0).reason, 'offline');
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
      pvpEnabled: true,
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
  }

  const invalidPass = sanitizeServerPayload({
    name: 'Locked Without Pass',
    accessMode: 'password',
    password: '',
  });
  assert.equal(invalidPass.ok, false);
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
  assert.equal(payload.level, 350);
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
  assert.equal(sanitizeSaveForCloud(lowLevel, 'uid_1').level, 1);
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
