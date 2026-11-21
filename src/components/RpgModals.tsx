import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Compass, Pencil, Skull, Sparkles, X } from 'lucide-react';
import { ABILITIES, BIOME_META, ITEMS, LANDMARKS, MOUNTS, QUESTS, WORLD_TILES } from '../game/data';
import { GameEngine } from '../game/engine';
import { computeDerivedStats, getXpToNext, MAX_LEVEL } from '../game/rules';
import { getItemIconUrl } from '../game/sprites';
import { CharacterCustomization, EquipSlot, NpcDef, PlayerAttributes, Rarity } from '../game/types';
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
  if (level >= 350) return 'Immortal Sovereign';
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
  const s = engine.state;
  const derived = computeDerivedStats(s.level, s.attributes, s.equipment);
  const xpToNext = getXpToNext(s.level);
  const xpPct = s.level >= MAX_LEVEL ? 100 : xpToNext > 0 ? Math.min(100, (s.xp / xpToNext) * 100) : 100;

  const allocateAttr = (key: keyof PlayerAttributes) => {
    if (s.skillPoints <= 0) return;
    s.attributes[key] += 1;
    s.skillPoints -= 1;
    engine.autoSaveNow(true);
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
    const m = MOUNTS[mountId];
    if (!m) return;
    if (s.ownedMounts.includes(mountId)) {
      s.activeMountId = mountId;
      engine.notify(`Selected mount: ${m.name}`);
      engine.autoSaveNow(true);
      onRefresh();
      return;
    }
    if (s.gold < m.cost) {
      engine.notify(`Need ${m.cost}g to acquire ${m.name}`);
      return;
    }
    s.gold -= m.cost;
    s.ownedMounts.push(mountId);
    s.activeMountId = mountId;
    engine.notify(`Acquired ${m.name}! Press [H] to ride.`);
    engine.autoSaveNow(true);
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
                ? 'World Map of Aetheria (360×360)'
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
                      <div className="text-xs text-[#94a3b8]">
                        {getHeroRankTitle(s.level)} · Level {s.level} / {MAX_LEVEL}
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
                        {s.level >= MAX_LEVEL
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
                  {(['strength', 'agility', 'intelligence', 'vitality'] as const).map((attr) => (
                    <div key={attr} className="flex items-center justify-between bg-[#141a24] border border-[#1e293b] px-3 py-2 rounded-sm">
                      <span className="text-sm capitalize text-[#f3ead8]">{attr}</span>
                      <div className="flex items-center gap-3">
                        <span className="font-mono-num text-sm font-bold text-[#c89d54]">
                          {s.attributes[attr]}
                        </span>
                        <button
                          type="button"
                          disabled={s.skillPoints <= 0}
                          onClick={() => allocateAttr(attr)}
                          className="px-2.5 py-1 text-xs bg-[#c89d54] hover:bg-[#d9b066] disabled:bg-[#334155] text-[#0b0e14] font-bold rounded-sm cursor-pointer disabled:cursor-not-allowed transition-colors"
                        >
                          +1
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs bg-[#141a24] border border-[#1e293b] p-3 rounded-sm font-mono-num">
                  <div>Max HP: {derived.maxHp}</div>
                  <div>Attack Power: {derived.attackDamage}</div>
                  <div>Defense: {derived.defense}</div>
                  <div>Crit Chance: {Math.round(derived.critChance * 100)}%</div>
                  <div>Move Speed: {Math.round(derived.moveSpeed)}</div>
                  <div>Attack Speed: {derived.attackSpeed.toFixed(2)}x</div>
                </div>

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
                  <h3 className="text-xs font-semibold text-[#c89d54] mb-2">Mounts &amp; War Steeds [H]</h3>
                  <div className="space-y-2">
                    {Object.values(MOUNTS).map((m) => {
                      const owned = s.ownedMounts.includes(m.id);
                      const active = s.activeMountId === m.id;
                      return (
                        <div key={m.id} className="flex items-center justify-between bg-[#141a24] p-2.5 rounded-sm border border-[#1e293b]">
                          <div className="min-w-0 pr-2">
                            <div className="text-xs font-bold" style={{ color: RARITY_COLOR[m.rarity] }}>
                              {m.name} {active ? '· Active' : ''}
                            </div>
                            <div className="text-[11px] text-[#94a3b8]">
                              {Math.round(m.speedBonus * 100)}% Speed · +{m.armorBonus} Armor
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
                            {active ? 'Equipped' : owned ? 'Summon' : `Buy ${m.cost}g`}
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

          {drawer === 'map' && (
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
