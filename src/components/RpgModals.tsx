import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Beer, Compass, Home, Pencil, Shield, ShoppingBag, Skull, Sparkles, X } from 'lucide-react';
import { ABILITIES, BIOME_META, ITEMS, LANDMARKS, MOUNTS, QUESTS, WORLD_TILES, computeMountAutoRarity } from '../game/data';
import { GameEngine } from '../game/engine';
import { RACE_ADVANTAGES, computeDerivedStats, getRaceSpeedMultiplier, getXpToNext, sanitizePlayerRace } from '../game/rules';
import { getItemIconUrl, getMountIconUrl } from '../game/sprites';
import { CharacterCustomization, EquipSlot, NpcDef, PlayerAttributes, Rarity } from '../game/types';
import { ASCENDED_WORLDS, COLISEUM_HEIGHT, COLISEUM_WIDTH, getWorldMaxLevelCap, getWorldName } from '../game/worlds';
import { CharacterEditor } from './CharacterEditor';

const RARITY_COLOR: Record<Rarity, string> = {
  common: '#cbd5e1',
  uncommon: '#4ade80',
  rare: '#60a5fa',
  epic: '#c084fc',
  legendary: '#fbbf24',
  mythical: '#f43f5e',
};

function getHeroRankTitle(level: number): string {
  if (level >= 650) return 'Omega Eternal';
  if (level >= 550) return 'Celestial Archon';
  if (level >= 450) return 'Abyssal Sovereign';
  if (level >= 350) return 'Infernal Warlord';
  if (level >= 250) return 'Mythic Ascendant';
  if (level >= 150) return 'Grand Warlord';
  if (level >= 75) return 'Royal Vanguard';
  if (level >= 25) return 'Knight Errant';
  return 'Squire of Dawnkeep';
}

interface RpgModalsProps {
  drawer: 'character' | 'inventory' | 'map' | 'quests' | 'dialogue';
  engine: GameEngine;
  npc: NpcDef | null;
  onClose: () => void;
  onRefresh: () => void;
}

export const RpgModals: React.FC<RpgModalsProps> = ({ drawer, engine, npc, onClose, onRefresh }) => {
  const [invFilter, setInvFilter] = useState<'all' | 'weapon' | 'armor' | 'consumable' | 'material'>('all');
  const [editingHero, setEditingHero] = useState(false);
  const [heroDraft, setHeroDraft] = useState<CharacterCustomization>(() => ({ ...engine.state.customization }));
  const [attrBatch, setAttrBatch] = useState<Record<keyof PlayerAttributes, string>>({
    strength: '5',
    agility: '5',
    intelligence: '5',
    vitality: '5',
  });
  const s = engine.state;

  useEffect(() => {
    if (!editingHero) {
      setHeroDraft({ ...s.customization });
    }
  }, [editingHero, s.customization.race, s.customization.name, drawer]);
  const worldId = engine.getWorldId();
  const cap = getWorldMaxLevelCap(worldId, s.unlockedWorlds || ['mortal']);
  const derived = computeDerivedStats(s.level, s.attributes, s.equipment);
  const xpToNext = getXpToNext(s.level, cap);
  const xpPct = s.level >= cap ? 100 : xpToNext > 0 ? Math.min(100, (s.xp / xpToNext) * 100) : 100;

  const allocateAttr = (key: keyof PlayerAttributes, amount: number) => {
    if (s.skillPoints <= 0 || amount <= 0) return;
    engine.allocateAttribute(key, amount);
    onRefresh();
  };

  const assignAbilitySlot = (abilityId: string, slotIdx: number) => {
    const next = [...s.equippedAbilities] as [string, string, string, string];
    const existingIdx = next.indexOf(abilityId);
    if (existingIdx >= 0 && existingIdx !== slotIdx) {
      next[existingIdx] = next[slotIdx];
    }
    next[slotIdx] = abilityId;
    s.equippedAbilities = next;
    engine.autoSaveNow(true);
    onRefresh();
  };

  const upgradeEquippedWeapon = () => {
    const wep = s.equipment.mainWeapon;
    if (!wep) return;
    const costGold = 45 * (wep.upgradeLevel + 1);
    const ore = s.inventory.find((i) => i.itemId === 'iron_ore');
    if (s.gold < costGold || !ore || ore.quantity < 2) {
      engine.notify(`Need ${costGold}g and 2 Ironstone Ore to temper!`);
      return;
    }
    s.gold -= costGold;
    ore.quantity -= 2;
    if (ore.quantity <= 0) s.inventory = s.inventory.filter((i) => i.instanceId !== ore.instanceId);
    wep.upgradeLevel += 1;
    engine.notify(`Tempered ${ITEMS[wep.itemId]?.name} to +${wep.upgradeLevel}!`);
    engine.autoSaveNow(true);
    onRefresh();
  };

  const buyMount = (mountId: string) => {
    engine.buyOrEquipMount(mountId);
    onRefresh();
  };

  const buyShopItem = (itemId: string) => {
    const item = ITEMS[itemId];
    if (!item) return;
    if (s.gold < item.value) {
      engine.notify(`Need ${item.value}g to buy ${item.name}`);
      return;
    }
    s.gold -= item.value;
    engine.addItemToInventory(itemId, 1);
    engine.notify(`Purchased ${item.name}`);
    engine.autoSaveNow(true);
    onRefresh();
  };

  const sellInventoryItem = (instanceId: string) => {
    const idx = s.inventory.findIndex((i) => i.instanceId === instanceId);
    if (idx < 0) return;
    const entry = s.inventory[idx];
    const def = ITEMS[entry.itemId];
    if (!def || def.category === 'quest') return;
    const sellPrice = Math.max(2, Math.round(def.value * 0.5));
    s.gold += sellPrice;
    entry.quantity -= 1;
    if (entry.quantity <= 0) s.inventory.splice(idx, 1);
    engine.autoSaveNow(true);
    onRefresh();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/72 p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="ornate-panel w-full max-w-4xl max-h-[86vh] rounded-sm flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#c89d54]/30 bg-[#121824]">
          <div className="flex items-center gap-4">
            <h2 className="font-display font-bold text-lg text-[#f3ead8] tracking-wide capitalize">
              {drawer === 'dialogue' && npc
                ? `${npc.name} · ${npc.role}`
                : drawer === 'character'
                ? 'Hero, Loadout & Mounts'
                : drawer === 'map'
                ? engine.coliseumMode
                  ? 'Grand Imperial Coliseum · PvP Arena'
                  : worldId !== 'mortal'
                  ? `${getWorldName(worldId)} (360×360)`
                  : 'World Map of Aetheria (360×360)'
                : drawer}
            </h2>
            <span className="font-mono-num text-xs text-[#fde047]">{s.gold.toLocaleString()} Gold</span>
          </div>
          <button
            type="button"
            aria-label="Close panel"
            onClick={onClose}
            className="p-1.5 text-[#94a3b8] hover:text-[#f3ead8] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {drawer === 'character' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Attributes & Combat Readout */}
              <div className="space-y-4">
                <div className="border-b border-[#c89d54]/20 pb-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <div className="font-display font-bold text-base text-[#f3ead8]">
                          {s.customization.name}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setHeroDraft({ ...s.customization });
                            setEditingHero((v) => !v);
                          }}
                          className="px-2 py-0.5 bg-[#141a24] hover:bg-[#1e293b] border border-[#c89d54]/45 text-[11px] text-[#c89d54] rounded-sm flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>{editingHero ? 'Close Editor' : 'Edit Hero'}</span>
                        </button>
                      </div>
                      <div className="text-xs text-[#94a3b8] flex flex-wrap items-center gap-1.5">
                        <span>{getHeroRankTitle(s.level)} · Level {s.level} / {cap}</span>
                        <span
                          className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded-[2px] border"
                          style={{
                            color: RACE_ADVANTAGES[sanitizePlayerRace(s.customization.race)].accentColor,
                            borderColor: `${RACE_ADVANTAGES[sanitizePlayerRace(s.customization.race)].accentColor}66`,
                            backgroundColor: RACE_ADVANTAGES[sanitizePlayerRace(s.customization.race)].badgeBg,
                          }}
                        >
                          {RACE_ADVANTAGES[sanitizePlayerRace(s.customization.race)].name} Race
                        </span>
                      </div>
                    </div>
                    <div className="text-xs font-mono-num text-[#fde047]">
                      Skill Points: {s.skillPoints}
                    </div>
                  </div>
                  {editingHero && (
                    <div className="p-3 bg-[#0f141e] border border-[#c89d54]/35 rounded-sm">
                      <CharacterEditor
                        value={heroDraft}
                        onChange={setHeroDraft}
                        equipment={s.equipment}
                        allowClassSelection={false}
                        availableGold={s.gold}
                        onSpendSpinGold={(cost, next) => {
                          if (cost > 0) {
                            s.gold = Math.max(0, s.gold - cost);
                          }
                          setHeroDraft(next);
                          engine.updateCustomization(next);
                          engine.emitHud(true);
                          onRefresh();
                        }}
                        saveLabel="Apply Hero Changes"
                        onSaveProfile={(next) => {
                          engine.updateCustomization(next);
                          setEditingHero(false);
                          onRefresh();
                        }}
                      />
                    </div>
                  )}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-mono-num text-[#cbd5e1]">
                      <span>Next Rank Progress</span>
                      <span>
                        {s.level >= cap
                          ? 'Maximum Mastery'
                          : `${Math.round(s.xp).toLocaleString()} / ${xpToNext.toLocaleString()} XP`}
                      </span>
                    </div>
                    <div className="relative h-2 bg-[#141a24] border border-[#334155] rounded-[2px] overflow-hidden">
                      <div
                        className="relative h-full bg-gradient-to-r from-[#ca8a04] to-[#fde047] bar-shimmer transition-[width] duration-200"
                        style={{ width: `${xpPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-[#94a3b8]">
                    <span>Select amount or quick-spend Skill Points</span>
                    <span className="font-mono-num text-[#fde047] font-semibold">
                      Available: {s.skillPoints.toLocaleString()}
                    </span>
                  </div>
                  {(['strength', 'agility', 'intelligence', 'vitality'] as const).map((attr) => {
                    const rawQty = Math.max(1, Math.floor(Number(attrBatch[attr]) || 1));
                    return (
                      <div
                        key={attr}
                        className="bg-[#141a24] border border-[#1e293b] px-3 py-2.5 rounded-sm space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold capitalize text-[#f3ead8]">{attr}</span>
                          <span className="font-mono-num text-sm font-bold text-[#c89d54]">
                            {s.attributes[attr].toLocaleString()}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1">
                            {[1, 5, 10, 50].map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                disabled={s.skillPoints <= 0}
                                onClick={() => allocateAttr(attr, preset)}
                                className="px-2 py-1 text-[11px] font-mono-num bg-[#c89d54] hover:bg-[#d9b066] disabled:bg-[#334155] disabled:text-[#64748b] text-[#0b0e14] font-bold rounded-sm cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                              >
                                +{preset}
                              </button>
                            ))}
                            <button
                              type="button"
                              disabled={s.skillPoints <= 0}
                              onClick={() => allocateAttr(attr, s.skillPoints)}
                              className="px-2 py-1 text-[11px] font-mono-num bg-[#eab308] hover:bg-[#facc15] disabled:bg-[#334155] disabled:text-[#64748b] text-[#0b0e14] font-extrabold rounded-sm cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                            >
                              MAX
                            </button>
                          </div>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={1}
                              max={Math.max(1, s.skillPoints)}
                              aria-label={`${attr} points amount`}
                              value={attrBatch[attr]}
                              onChange={(e) =>
                                setAttrBatch((prev) => ({ ...prev, [attr]: e.target.value }))
                              }
                              className="w-16 px-2 py-1 text-xs font-mono-num bg-[#0b0e14] border border-[#334155] focus:border-[#c89d54] text-[#f3ead8] rounded-sm outline-none"
                            />
                            <button
                              type="button"
                              disabled={s.skillPoints <= 0}
                              onClick={() => allocateAttr(attr, rawQty)}
                              className="px-2.5 py-1 text-[11px] font-bold bg-[#1e293b] hover:bg-[#334155] border border-[#c89d54]/50 disabled:opacity-45 text-[#fde047] rounded-sm cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                            >
                              Add
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs bg-[#141a24] border border-[#1e293b] p-3 rounded-sm font-mono-num">
                  <div>Max HP: {derived.maxHp}</div>
                  <div>Attack Power: {derived.attackDamage}</div>
                  <div>Defense: {derived.defense}</div>
                  <div>Crit Chance: {Math.round(derived.critChance * 100)}%</div>
                  <div>Move Speed: {Math.round(derived.moveSpeed * getRaceSpeedMultiplier(s.customization.race))}</div>
                  <div>Attack Speed: {derived.attackSpeed.toFixed(2)}x</div>
                </div>

                {/* Active Race Passive & Skills Summary */}
                {(() => {
                  const curRace = RACE_ADVANTAGES[sanitizePlayerRace(s.customization.race)];
                  return (
                    <div
                      className="p-2.5 rounded-sm border space-y-1 text-xs"
                      style={{
                        borderColor: `${curRace.accentColor}55`,
                        backgroundColor: `${curRace.badgeBg}aa`,
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display font-bold" style={{ color: curRace.accentColor }}>
                          {curRace.name} Bloodline · {curRace.tagline}
                        </span>
                        <span className="text-[10px] text-[#e2e8f0]">{curRace.passiveLabel}</span>
                      </div>
                      {curRace.skills.map((sk) => (
                        <div key={sk.id} className="text-[11px] text-[#cbd5e1]">
                          <span className="font-mono-num font-bold" style={{ color: curRace.accentColor }}>
                            [{sk.keyHint}]
                          </span>{' '}
                          <strong>{sk.name}:</strong> {sk.description}
                        </div>
                      ))}
                    </div>
                  );
                })()}

                {/* Equipped Gear Slots */}
                <div>
                  <h3 className="text-xs font-semibold text-[#c89d54] mb-2">Equipped Gear</h3>
                  <div className="grid grid-cols-2 gap-2">
                    {(['mainWeapon', 'helmet', 'chest', 'shield', 'cloak', 'boots', 'ring', 'amulet'] as EquipSlot[]).map(
                      (slot) => {
                        const eq = s.equipment[slot];
                        const item = eq ? ITEMS[eq.itemId] : null;
                        return (
                          <div
                            key={slot}
                            className="flex items-center gap-2 bg-[#141a24] p-2 rounded-sm border"
                            style={{ borderColor: item ? `${RARITY_COLOR[item.rarity]}55` : '#1e293b' }}
                          >
                            {item ? (
                              <img src={getItemIconUrl(item.id)} alt={item.name} className="w-7 h-7 pixelated shrink-0" />
                            ) : (
                              <div className="w-7 h-7 bg-[#0b0e14] border border-[#334155] shrink-0" />
                            )}
                            <div className="min-w-0">
                              <div className="text-[10px] text-[#94a3b8] uppercase">{slot}</div>
                              <div
                                className="text-xs font-medium truncate"
                                style={{ color: item ? RARITY_COLOR[item.rarity] : '#64748b' }}
                              >
                                {item ? `${item.name}${eq && eq.upgradeLevel > 0 ? ` +${eq.upgradeLevel}` : ''}` : 'Empty'}
                              </div>
                            </div>
                          </div>
                        );
                      }
                    )}
                  </div>
                  {s.equipment.mainWeapon && (
                    <button
                      type="button"
                      onClick={upgradeEquippedWeapon}
                      className="mt-2 w-full py-2 bg-[#1e293b] hover:bg-[#2a3850] border border-[#c89d54]/45 text-xs text-[#fde047] font-semibold rounded-sm cursor-pointer transition-colors"
                    >
                      Temper Main Weapon ({45 * (s.equipment.mainWeapon.upgradeLevel + 1)}g + 2 Ironstone Ore)
                    </button>
                  )}
                </div>
              </div>

              {/* Mounts & Customizable Ability Hotbar */}
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-xs font-semibold text-[#c89d54]">
                      Mounts &amp; Model Horses [H] ({s.ownedMounts.length}/{Object.keys(MOUNTS).length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => engine.setDrawer('store')}
                      className="px-2.5 py-1 bg-[#1e293b] hover:bg-[#2a3850] border border-[#c89d54]/50 text-[11px] font-bold text-[#fde047] rounded-sm flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <ShoppingBag className="w-3 h-3" />
                      <span>Open Pixel Store [U]</span>
                    </button>
                  </div>
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {Object.values(MOUNTS).map((m) => {
                      const owned = s.ownedMounts.includes(m.id);
                      const active = s.activeMountId === m.id;
                      const autoInfo = computeMountAutoRarity(m);
                      return (
                        <div key={m.id} className="flex items-center justify-between bg-[#141a24] p-2 rounded-sm border border-[#1e293b] gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={getMountIconUrl(m.id)}
                              alt={m.name}
                              className="w-10 h-10 pixelated shrink-0 rounded-sm border border-[#c89d54]/30"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate" style={{ color: RARITY_COLOR[autoInfo.rarity] }}>
                                {m.name} {active ? '· Active' : ''}
                              </div>
                              <div className="text-[11px] text-[#94a3b8] font-mono-num truncate">
                                <span className="uppercase">{autoInfo.rarity}</span> ({autoInfo.score}) · {Math.round((m.speedBonus - 1) * 100)}% Spd · +{m.armorBonus} Arm
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => buyMount(m.id)}
                            className={`px-3 py-1.5 text-xs font-bold rounded-sm shrink-0 cursor-pointer whitespace-nowrap transition-colors ${
                              active
                                ? 'bg-[#166534] text-white'
                                : owned
                                ? 'bg-[#334155] hover:bg-[#475569] text-[#f3ead8]'
                                : 'bg-[#c89d54] hover:bg-[#d9b066] text-[#0b0e14]'
                            }`}
                          >
                            {active ? 'Equipped' : owned ? 'Summon' : `Buy ${m.cost.toLocaleString()}g`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-[#c89d54] mb-2">
                    Ability Loadout (Assign to Hotkeys 1–4)
                  </h3>
                  <div className="grid grid-cols-1 gap-1.5">
                    {Object.values(ABILITIES).map((ab) => {
                      const currentSlot = s.equippedAbilities.indexOf(ab.id);
                      return (
                        <div key={ab.id} className="flex items-center justify-between bg-[#141a24] border border-[#1e293b] px-3 py-2 rounded-sm text-xs gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold" style={{ color: ab.color }}>
                              {ab.name}
                            </div>
                            <div className="text-[11px] text-[#94a3b8] truncate">{ab.description}</div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {[0, 1, 2, 3].map((slotIdx) => (
                              <button
                                key={slotIdx}
                                type="button"
                                onClick={() => assignAbilitySlot(ab.id, slotIdx)}
                                className={`w-6 h-6 text-[10px] font-mono-num font-bold rounded-sm border cursor-pointer transition-colors ${
                                  currentSlot === slotIdx
                                    ? 'bg-[#c89d54] border-[#fde047] text-[#0b0e14]'
                                    : 'bg-[#0b0e14] border-[#334155] text-[#cbd5e1] hover:border-[#c89d54]'
                                }`}
                                title={`Bind ${ab.name} to Key ${slotIdx + 1}`}
                              >
                                {slotIdx + 1}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {drawer === 'inventory' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5 bg-[#0b0e14] p-1 rounded-sm border border-[#1e293b] w-fit">
                {(['all', 'weapon', 'armor', 'consumable', 'material'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setInvFilter(f)}
                    className={`relative px-3.5 py-1.5 text-xs font-medium rounded-sm capitalize cursor-pointer whitespace-nowrap transition-colors ${
                      invFilter === f ? 'text-[#0b0e14] font-bold' : 'text-[#cbd5e1] hover:text-white'
                    }`}
                  >
                    {invFilter === f && (
                      <motion.span
                        layoutId="inv-filter-active"
                        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute inset-0 bg-[#c89d54] rounded-sm"
                      />
                    )}
                    <span className="relative z-10">{f}</span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {s.inventory
                  .filter((e) => invFilter === 'all' || ITEMS[e.itemId]?.category === invFilter)
                  .map((entry) => {
                    const item = ITEMS[entry.itemId];
                    if (!item) return null;
                    return (
                      <div
                        key={entry.instanceId}
                        className="flex items-center justify-between bg-[#141a24] border p-3 rounded-sm gap-3"
                        style={{ borderColor: `${RARITY_COLOR[item.rarity]}40` }}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img src={getItemIconUrl(item.id)} alt={item.name} className="w-9 h-9 pixelated shrink-0" />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold truncate" style={{ color: RARITY_COLOR[item.rarity] }}>
                              {item.name} {entry.quantity > 1 ? `x${entry.quantity}` : ''}
                            </div>
                            <div className="text-[11px] text-[#94a3b8] truncate">
                              {item.stats?.damage ? `DMG ${item.stats.damage} · ` : ''}
                              {item.stats?.defense ? `DEF ${item.stats.defense} · ` : ''}
                              {item.description}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.equipSlot && (
                            <button
                              type="button"
                              onClick={() => {
                                engine.equipItem(entry.instanceId);
                                onRefresh();
                              }}
                              className="px-2.5 py-1 bg-[#c89d54] hover:bg-[#d9b066] text-[#0b0e14] text-xs font-bold rounded-sm cursor-pointer whitespace-nowrap"
                            >
                              Equip
                            </button>
                          )}
                          {item.category === 'consumable' && (
                            <button
                              type="button"
                              onClick={() => {
                                engine.useInventoryItem(entry.instanceId);
                                onRefresh();
                              }}
                              className="px-2.5 py-1 bg-[#16a34a] hover:bg-[#22c55e] text-white text-xs font-bold rounded-sm cursor-pointer whitespace-nowrap"
                            >
                              Use
                            </button>
                          )}
                          {item.category !== 'quest' && (
                            <button
                              type="button"
                              onClick={() => sellInventoryItem(entry.instanceId)}
                              className="px-2 py-1 bg-[#1e293b] hover:bg-[#334155] text-[#cbd5e1] text-xs rounded-sm cursor-pointer whitespace-nowrap"
                            >
                              Sell {Math.max(2, Math.round(item.value * 0.5))}g
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {drawer === 'map' && engine.coliseumMode && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="md:col-span-2 relative aspect-[56/44] max-h-[460px] bg-[#1a130d] border border-[#c89d54]/55 rounded-sm overflow-hidden">
                <div
                  className="absolute inset-4 rounded-full border-4 border-[#94a3b8]/40 bg-[#b48352]/25"
                  aria-hidden="true"
                />
                {engine.remotePlayers.map((rp) => (
                  <div
                    key={rp.clientId}
                    style={{
                      left: `${(rp.x / 32 / COLISEUM_WIDTH) * 100}%`,
                      top: `${(rp.y / 32 / COLISEUM_HEIGHT) * 100}%`,
                    }}
                    title={`${rp.name} (Lv ${rp.level})`}
                    className="absolute z-10 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none"
                  >
                    <span className="w-3 h-3 rounded-full bg-[#ef4444] border border-white" />
                    <span className="mt-0.5 px-1 bg-[#0b0e14]/90 text-[9px] text-[#fca5a5] rounded-sm whitespace-nowrap">
                      {rp.name}
                    </span>
                  </div>
                ))}
                <div
                  style={{
                    left: `${(engine.state.x / 32 / COLISEUM_WIDTH) * 100}%`,
                    top: `${(engine.state.y / 32 / COLISEUM_HEIGHT) * 100}%`,
                  }}
                  className="absolute z-20 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#38bdf8] shadow-lg pointer-events-none"
                />
              </div>

              <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                <h3 className="text-xs font-semibold text-[#c89d54]">
                  Gladiators in Arena ({engine.remotePlayers.length + 1})
                </h3>
                <div className="bg-[#141a24] p-2.5 rounded-sm border border-[#38bdf8]/40">
                  <div className="flex items-center justify-between text-xs font-bold text-[#f3ead8]">
                    <span>{s.customization.name} (You)</span>
                    <span className="font-mono-num text-[#fde047]">
                      K {engine.pvpKills} / D {engine.pvpDeaths}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#94a3b8]">Lv {s.level} · HP {Math.round(s.hp)}/{derived.maxHp}</div>
                </div>
                {engine.remotePlayers.map((rp) => (
                  <div key={rp.clientId} className="bg-[#141a24] p-2.5 rounded-sm border border-[#ef4444]/35">
                    <div className="flex items-center justify-between text-xs font-bold text-[#fca5a5]">
                      <span>{rp.name}</span>
                      <span className="font-mono-num text-[#cbd5e1]">
                        K {rp.kills || 0} / D {rp.deaths || 0}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#94a3b8]">
                      Lv {rp.level} · HP {Math.round(rp.hp || 100)}/{Math.round(rp.maxHp || 100)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {drawer === 'map' && !engine.coliseumMode && worldId !== 'mortal' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div
                className="md:col-span-2 relative aspect-square max-h-[500px] bg-[#0b0e14] border rounded-sm overflow-hidden"
                style={{
                  backgroundImage: `radial-gradient(circle at center, ${ASCENDED_WORLDS[worldId].ambientColor}, #0b0e14)`,
                  borderColor: `${ASCENDED_WORLDS[worldId].themeColor}88`,
                }}
              >
                <div className="absolute inset-0 p-3 text-xs font-display font-bold opacity-55 pointer-events-none" style={{ color: ASCENDED_WORLDS[worldId].themeColor }}>
                  {ASCENDED_WORLDS[worldId].name} · {ASCENDED_WORLDS[worldId].subtitle}
                </div>
                {ASCENDED_WORLDS[worldId].places.map((p) => {
                  const isBoss = p.kind === 'boss_lair';
                  const isTavern = p.kind === 'tavern';
                  const isVillage = p.kind === 'village';
                  const isSanctuary = p.kind === 'sanctuary';
                  const labelAbove = isSanctuary
                    ? ASCENDED_WORLDS[worldId].places.some((o) => o.kind === 'tavern' && o.tileY > p.tileY)
                    : isTavern && p.tileY < 180;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        engine.fastTravelToAscendedPlace(p);
                        onRefresh();
                      }}
                      title={`${p.name} (Lv ${p.recommendedLevel}) — Click to Fast Travel`}
                      style={{
                        left: `${(p.tileX / WORLD_TILES) * 100}%`,
                        top: `${(p.tileY / WORLD_TILES) * 100}%`,
                      }}
                      className="absolute z-10 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer"
                    >
                      <span
                        className={`w-5 h-5 rounded-sm border flex items-center justify-center ${
                          isBoss
                            ? 'bg-[#991b1b] border-[#fde047] text-white'
                            : isTavern
                            ? 'bg-[#b45309] border-[#fde047] text-[#fef3c7]'
                            : isVillage
                            ? 'bg-[#15803d] border-[#bbf7d0] text-white'
                            : isSanctuary
                            ? 'bg-[#1d4ed8] border-[#bfdbfe] text-white'
                            : 'bg-[#1e293b] border-[#f3ead8] text-[#fde047]'
                        }`}
                      >
                        {isBoss ? (
                          <Skull className="w-3 h-3" />
                        ) : isTavern ? (
                          <Beer className="w-3 h-3" />
                        ) : isVillage ? (
                          <Home className="w-3 h-3" />
                        ) : isSanctuary ? (
                          <Shield className="w-3 h-3" />
                        ) : (
                          <Compass className="w-3 h-3" />
                        )}
                      </span>
                      <span
                        className={`absolute px-1.5 py-0.5 text-[9px] leading-none rounded-sm whitespace-nowrap bg-[#0d1117]/95 text-[#fde047] border border-[#c89d54]/60 ${
                          isSanctuary ? 'left-0 -ml-1' : 'left-1/2 -translate-x-1/2'
                        } ${labelAbove ? 'bottom-full mb-1' : 'top-full mt-1'}`}
                      >
                        {p.name}
                      </span>
                    </button>
                  );
                })}
                <div
                  style={{
                    left: `${(engine.state.x / 32 / WORLD_TILES) * 100}%`,
                    top: `${(engine.state.y / 32 / WORLD_TILES) * 100}%`,
                  }}
                  className="absolute z-20 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#dc2626] shadow-lg pointer-events-none"
                />
              </div>

              <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                <h3 className="text-xs font-semibold text-[#c89d54]">
                  {ASCENDED_WORLDS[worldId].name} Places ({ASCENDED_WORLDS[worldId].places.length})
                </h3>
                {ASCENDED_WORLDS[worldId].places.map((p) => (
                  <div key={p.id} className="bg-[#141a24] p-2.5 rounded-sm border border-[#1e293b]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#f3ead8] truncate flex items-center gap-1.5">
                        {p.kind === 'tavern' && <Beer className="w-3.5 h-3.5 text-[#fbbf24] shrink-0" />}
                        {p.kind === 'village' && <Home className="w-3.5 h-3.5 text-[#4ade80] shrink-0" />}
                        {p.kind === 'boss_lair' && <Skull className="w-3.5 h-3.5 text-[#f87171] shrink-0" />}
                        <span className="truncate">{p.name}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          engine.fastTravelToAscendedPlace(p);
                          onRefresh();
                        }}
                        className="px-2 py-1 bg-[#c89d54] hover:bg-[#d9b066] text-[#0b0e14] text-[10px] font-bold rounded-sm cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Travel
                      </button>
                    </div>
                    <div className="text-[11px] text-[#94a3b8] mt-0.5">
                      Lv {p.recommendedLevel} · {p.kind === 'tavern' ? 'Lobby Bar & Tavern' : p.kind.replace('_', ' ')}
                    </div>
                    <div className="text-[10px] text-[#64748b] mt-0.5">{p.description}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {drawer === 'map' && !engine.coliseumMode && worldId === 'mortal' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Interactive Spatial Region Map */}
              <div className="md:col-span-2 relative aspect-square max-h-[500px] bg-[#0b0e14] border border-[#c89d54]/45 rounded-sm overflow-hidden">
                <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 text-[11px] text-white/45 pointer-events-none">
                  <div className="border border-white/5 p-2 bg-[#166534]/15">Wild Forests</div>
                  <div className="border border-white/5 p-2 bg-[#7dd3fc]/15">Frozen North</div>
                  <div className="border border-white/5 p-2 bg-[#991b1b]/20">Volcanic Lands</div>
                  <div className="border border-white/5 p-2 bg-[#15803d]/15">Elderwood</div>
                  <div className="border border-white/5 p-2 bg-[#4ade80]/15">Green Kingdom</div>
                  <div className="border border-white/5 p-2 bg-[#4c1d95]/20">Darklands</div>
                  <div className="border border-white/5 p-2 bg-[#1d4ed8]/20">Coastal Kingdom</div>
                  <div className="border border-white/5 p-2 bg-[#eab308]/15">South Pass</div>
                  <div className="border border-white/5 p-2 bg-[#d97706]/20">Desert Empire</div>
                </div>

                {LANDMARKS.map((lm) => {
                  const disc = s.discoveredLandmarks.includes(lm.id);
                  const isDungeon = lm.kind === 'dungeon';
                  const isShrine = lm.kind === 'shrine';
                  const isTavern = lm.kind === 'tavern';
                  return (
                    <button
                      key={lm.id}
                      type="button"
                      disabled={!disc}
                      onClick={() => {
                        engine.fastTravelTo(lm.id);
                        onRefresh();
                      }}
                      title={`${lm.name}${lm.recommendedLevel ? ` (Lv ${lm.recommendedLevel})` : ''} — ${
                        disc ? 'Click to Fast Travel' : 'Undiscovered'
                      }`}
                      style={{
                        left: `${(lm.tileX / WORLD_TILES) * 100}%`,
                        top: `${(lm.tileY / WORLD_TILES) * 100}%`,
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group ${
                        disc ? 'cursor-pointer z-10' : 'cursor-default z-0'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-sm border flex items-center justify-center ${
                          isDungeon
                            ? disc
                              ? 'bg-[#7e22ce] border-[#fde047] text-white'
                              : 'bg-[#3b0764] border-[#6b21a8] text-[#cbd5e1]'
                            : isTavern
                            ? disc
                              ? 'bg-[#b45309] border-[#fde047] text-[#fef3c7]'
                              : 'bg-[#451a03] border-[#78350f] text-[#cbd5e1]'
                            : isShrine
                            ? disc
                              ? 'bg-[#0284c7] border-[#e0f2fe] text-white'
                              : 'bg-[#1e293b] border-[#475569] text-[#94a3b8]'
                            : disc
                            ? 'bg-[#eab308] border-[#090d16] text-[#090d16]'
                            : 'bg-[#334155] border-[#090d16] text-[#cbd5e1]'
                        }`}
                      >
                        {isDungeon ? (
                          <Skull className="w-2.5 h-2.5" />
                        ) : isTavern ? (
                          <Beer className="w-2.5 h-2.5" />
                        ) : isShrine ? (
                          <Sparkles className="w-2.5 h-2.5" />
                        ) : (
                          <Compass className="w-2.5 h-2.5" />
                        )}
                      </span>
                      <span
                        className={`mt-0.5 px-1 py-0.5 text-[9px] leading-none rounded-sm whitespace-nowrap ${
                          disc
                            ? 'bg-[#0d1117]/95 text-[#fde047] border border-[#c89d54]/60'
                            : 'bg-[#0d1117]/70 text-[#94a3b8]'
                        }`}
                      >
                        {lm.name.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}

                {/* Player Pin */}
                <div
                  style={{
                    left: `${(engine.state.x / 32 / WORLD_TILES) * 100}%`,
                    top: `${(engine.state.y / 32 / WORLD_TILES) * 100}%`,
                  }}
                  className="absolute z-20 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#dc2626] shadow-lg pointer-events-none"
                />
              </div>

              {/* Fast Travel & Landmark Directory */}
              <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                <h3 className="text-xs font-semibold text-[#c89d54]">
                  Realms &amp; Waypoints ({s.discoveredLandmarks.length}/{LANDMARKS.length})
                </h3>
                {LANDMARKS.map((lm) => {
                  const disc = s.discoveredLandmarks.includes(lm.id);
                  return (
                    <div key={lm.id} className="bg-[#141a24] p-2.5 rounded-sm border border-[#1e293b]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#f3ead8] truncate">{lm.name}</span>
                        {disc && (
                          <button
                            type="button"
                            onClick={() => {
                              engine.fastTravelTo(lm.id);
                              onRefresh();
                            }}
                            className="px-2 py-1 bg-[#c89d54] hover:bg-[#d9b066] text-[#0b0e14] text-[10px] font-bold rounded-sm cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Travel
                          </button>
                        )}
                      </div>
                      <div className="text-[11px] text-[#94a3b8] mt-0.5">
                        {BIOME_META[lm.biome].name}
                        {lm.recommendedLevel ? ` · Lv ${lm.recommendedLevel}` : ''}
                        {' · '}
                        {disc ? lm.description : 'Explore to unlock waypoint.'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {drawer === 'quests' && (
            <div className="space-y-3">
              {s.quests.length === 0 ? (
                <p className="text-sm text-[#94a3b8]">Speak with rulers and guild leaders [E] to accept quests.</p>
              ) : (
                s.quests.map((qp) => {
                  const def = QUESTS[qp.questId];
                  if (!def) return null;
                  return (
                    <div key={qp.questId} className="bg-[#141a24] border border-[#1e293b] p-4 rounded-sm">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-display font-bold text-sm text-[#f3ead8]">{def.title}</span>
                        <span className="text-xs font-semibold uppercase text-[#c89d54]">{qp.status}</span>
                      </div>
                      <p className="text-xs text-[#cbd5e1] mb-2">{def.summary}</p>
                      <div className="space-y-1 text-xs font-mono-num text-[#94a3b8]">
                        {qp.objectives.map((o) => (
                          <div key={o.id}>
                            • {o.description}: {o.current}/{o.required}
                          </div>
                        ))}
                      </div>
                      <div className="text-[11px] font-mono-num text-[#fde047] mt-2">
                        Rewards: {def.rewardXp.toLocaleString()} XP · {def.rewardGold.toLocaleString()}g
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {drawer === 'dialogue' && npc && (
            <div className="space-y-5">
              <p className="text-sm text-[#f3ead8] bg-[#141a24] border border-[#c89d54]/30 p-4 rounded-sm leading-relaxed">
                “{npc.greeting}”
              </p>

              {(npc.canRest || npc.role === 'innkeeper') && (
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[#451a03]/40 border border-[#fbbf24]/55 p-4 rounded-sm">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-sm bg-[#b45309]/50 border border-[#fbbf24]/60 flex items-center justify-center shrink-0">
                      <Beer className="w-5 h-5 text-[#fde047]" />
                    </div>
                    <div>
                      <div className="font-display text-sm font-bold text-[#fde047]">
                        Lobby Bar &amp; Hearth Rest
                      </div>
                      <div className="text-xs text-[#fed7aa]">
                        Rest inside to restore 100% HP, Stamina, Mana, Mount Stamina &amp; reset Skill cooldowns.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      engine.restAtTavern(npc);
                      onRefresh();
                    }}
                    className="btn-sovereign px-4 py-2 text-[#0b0e14] text-xs font-bold rounded-sm cursor-pointer whitespace-nowrap"
                  >
                    {npc.restCost && npc.restCost > 0
                      ? `Rest at Lobby Bar (${npc.restCost}g)`
                      : 'Rest & Refresh (Free)'}
                  </button>
                </div>
              )}

              {/* NPC Quests */}
              {(npc.questIds || []).length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[#c89d54]">Quests</h3>
                  {npc.questIds!.map((qid) => {
                    const def = QUESTS[qid];
                    if (!def) return null;
                    const prog = s.quests.find((q) => q.questId === qid);
                    return (
                      <div key={qid} className="flex items-center justify-between bg-[#141a24] p-3 rounded-sm border border-[#1e293b]">
                        <div>
                          <div className="text-sm font-bold text-[#f3ead8]">{def.title}</div>
                          <div className="text-xs text-[#94a3b8]">
                            {prog?.status === 'completed'
                              ? 'Completed'
                              : prog?.status === 'ready'
                              ? def.dialogueComplete
                              : prog?.status === 'active'
                              ? def.dialogueAccept
                              : def.dialoguePrompt}
                          </div>
                        </div>
                        {!prog && (
                          <button
                            type="button"
                            onClick={() => {
                              engine.acceptQuest(qid);
                              onRefresh();
                            }}
                            className="px-4 py-2 bg-[#c89d54] hover:bg-[#d9b066] text-[#0b0e14] text-xs font-bold rounded-sm cursor-pointer shrink-0 ml-3 whitespace-nowrap"
                          >
                            Accept
                          </button>
                        )}
                        {prog?.status === 'ready' && (
                          <button
                            type="button"
                            onClick={() => {
                              engine.completeQuest(qid);
                              onRefresh();
                            }}
                            className="px-4 py-2 bg-[#16a34a] hover:bg-[#22c55e] text-white text-xs font-bold rounded-sm cursor-pointer shrink-0 ml-3 whitespace-nowrap"
                          >
                            Claim Reward
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* NPC Merchant Goods */}
              {(npc.shopItems || []).length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[#c89d54]">Merchant Wares</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {npc.shopItems!.map((itemId) => {
                      const item = ITEMS[itemId];
                      if (!item) return null;
                      return (
                        <div key={itemId} className="flex items-center justify-between bg-[#141a24] p-2.5 rounded-sm border border-[#1e293b]">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img src={getItemIconUrl(item.id)} alt={item.name} className="w-8 h-8 pixelated shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate" style={{ color: RARITY_COLOR[item.rarity] }}>
                                {item.name}
                              </div>
                              <div className="text-[11px] text-[#94a3b8] truncate">{item.description}</div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => buyShopItem(itemId)}
                            className="px-3 py-1.5 bg-[#c89d54] hover:bg-[#d9b066] text-[#0b0e14] text-xs font-bold rounded-sm cursor-pointer shrink-0 ml-2 whitespace-nowrap"
                          >
                            Buy {item.value}g
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
