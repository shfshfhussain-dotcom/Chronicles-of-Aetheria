import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Search, ShieldCheck, ShoppingBag, Sparkles, X } from 'lucide-react';
import { COMPANIONS, ITEMS, MOUNTS, computeMountAutoRarity } from '../game/data';
import { GameEngine } from '../game/engine';
import { getCompanionIconUrl, getItemIconUrl, getMountIconUrl, renderMountPreview } from '../game/sprites';
import { CompanionDef, GameItem, MountDef, Rarity } from '../game/types';

type StoreCategory = 'all' | 'weapon' | 'mounts' | 'armor' | 'companions' | 'consumable' | 'material' | 'artifact';
type RarityFilter = 'all' | Rarity;
type SortMode = 'featured' | 'rarity_desc' | 'price_asc' | 'price_desc';

const RARITY_COLOR: Record<Rarity, string> = {
  common: '#cbd5e1',
  uncommon: '#4ade80',
  rare: '#60a5fa',
  epic: '#c084fc',
  legendary: '#fbbf24',
  mythical: '#f43f5e',
};

const RARITY_RANK: Record<Rarity, number> = {
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 4,
  legendary: 5,
  mythical: 6,
};

type StoreEntry =
  | {
      key: string;
      kind: 'item';
      name: string;
      category: Exclude<StoreCategory, 'all' | 'mounts' | 'companions'>;
      subLabel: string;
      rarity: Rarity;
      price: number;
      description: string;
      iconUrl: string;
      item: GameItem;
    }
  | {
      key: string;
      kind: 'mount';
      name: string;
      category: 'mounts';
      subLabel: string;
      rarity: Rarity;
      autoScore: number;
      price: number;
      description: string;
      iconUrl: string;
      mount: MountDef;
    }
  | {
      key: string;
      kind: 'companion';
      name: string;
      category: 'companions';
      subLabel: string;
      rarity: Rarity;
      price: number;
      description: string;
      iconUrl: string;
      companion: CompanionDef;
    };

interface FantasyStoreModalProps {
  engine: GameEngine;
  onClose: () => void;
  onRefresh: () => void;
}

export const FantasyStoreModal: React.FC<FantasyStoreModalProps> = ({ engine, onClose, onRefresh }) => {
  const [category, setCategory] = useState<StoreCategory>('all');
  const [rarityFilter, setRarityFilter] = useState<RarityFilter>('all');
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('featured');
  const [selectedKey, setSelectedKey] = useState<string>('mount:white_gold_seraph_steed');

  const mountCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const s = engine.state;

  const catalog = useMemo<StoreEntry[]>(() => {
    const entries: StoreEntry[] = [];

    Object.values(MOUNTS).forEach((m) => {
      const auto = computeMountAutoRarity(m);
      const modelLabel = m.horseModel ? m.horseModel.replace('_', ' ') : m.kind.replace('_', ' ');
      entries.push({
        key: `mount:${m.id}`,
        kind: 'mount',
        name: m.name,
        category: 'mounts',
        subLabel: `Model Horse · ${modelLabel}`,
        rarity: auto.rarity,
        autoScore: auto.score,
        price: m.cost,
        description: m.description,
        iconUrl: getMountIconUrl(m.id),
        mount: { ...m, rarity: auto.rarity, autoRarityScore: auto.score },
      });
    });

    Object.values(ITEMS).forEach((item) => {
      if (item.category === 'quest') return;
      const cat: Exclude<StoreCategory, 'all' | 'mounts' | 'companions'> =
        item.category === 'weapon'
          ? 'weapon'
          : item.category === 'armor'
          ? 'armor'
          : item.category === 'consumable'
          ? 'consumable'
          : item.category === 'material'
          ? 'material'
          : 'artifact';
      const subLabel =
        item.weaponCategory
          ? item.weaponCategory.replace('_', ' ')
          : item.equipSlot
          ? item.equipSlot
          : item.category;
      entries.push({
        key: `item:${item.id}`,
        kind: 'item',
        name: item.name,
        category: cat,
        subLabel,
        rarity: item.rarity,
        price: item.value,
        description: item.description,
        iconUrl: getItemIconUrl(item.id),
        item,
      });
    });

    Object.values(COMPANIONS).forEach((comp) => {
      entries.push({
        key: `companion:${comp.id}`,
        kind: 'companion',
        name: comp.name,
        category: 'companions',
        subLabel: `${comp.element} companion`,
        rarity: comp.rarity,
        price: comp.tamingCostGold,
        description: comp.description,
        iconUrl: getCompanionIconUrl(comp.id),
        companion: comp,
      });
    });

    return entries;
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = catalog.filter((e) => {
      if (category !== 'all' && e.category !== category) return false;
      if (rarityFilter !== 'all' && e.rarity !== rarityFilter) return false;
      if (q && !e.name.toLowerCase().includes(q) && !e.subLabel.toLowerCase().includes(q)) return false;
      return true;
    });

    if (sortMode === 'rarity_desc') {
      return [...list].sort((a, b) => RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity] || b.price - a.price);
    }
    if (sortMode === 'price_asc') {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortMode === 'price_desc') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [catalog, category, rarityFilter, search, sortMode]);

  const selected = useMemo(
    () => catalog.find((e) => e.key === selectedKey) || filtered[0] || catalog[0],
    [catalog, selectedKey, filtered]
  );

  useEffect(() => {
    if (!selected || selected.kind !== 'mount') return;
    let raf = 0;
    let start = performance.now();
    const tick = (now: number) => {
      const c = mountCanvasRef.current;
      if (c) {
        const ctx = c.getContext('2d');
        if (ctx) {
          const walkDist = ((now - start) / 1000) * 65;
          renderMountPreview(ctx, selected.mount.id, c.width, c.height, now, walkDist);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [selected]);

  const isItemOwned = (itemId: string): boolean => {
    const inInv = s.inventory.some((i) => i.itemId === itemId);
    const inEq = Object.values(s.equipment).some((e) => e?.itemId === itemId);
    return inInv || inEq;
  };

  const isItemEquipped = (itemId: string): boolean =>
    Object.values(s.equipment).some((e) => e?.itemId === itemId);

  const countInInventory = (itemId: string): number =>
    s.inventory.reduce((acc, i) => (i.itemId === itemId ? acc + i.quantity : acc), 0);

  const equipExistingItem = (itemId: string) => {
    const entry = s.inventory.find((i) => i.itemId === itemId);
    if (entry) {
      engine.equipItem(entry.instanceId);
      onRefresh();
    }
  };

  const renderQuickStats = (entry: StoreEntry): string => {
    if (entry.kind === 'mount') {
      const m = entry.mount;
      return `Score ${entry.autoScore} · +${Math.round((m.speedBonus - 1) * 100)}% Spd · +${m.armorBonus} Arm`;
    }
    if (entry.kind === 'companion') {
      return entry.companion.buffDescription;
    }
    const st = entry.item.stats;
    const parts: string[] = [];
    if (st?.damage) parts.push(`DMG ${st.damage}`);
    if (st?.defense) parts.push(`DEF ${st.defense}`);
    if (st?.hpBonus) parts.push(`+${st.hpBonus} HP`);
    if (st?.manaBonus) parts.push(`+${st.manaBonus} MP`);
    if (entry.item.healHp) parts.push(`Heal ${entry.item.healHp}`);
    if (st?.attackSpeed) parts.push(`${st.attackSpeed.toFixed(2)}x`);
    return parts.slice(0, 2).join(' · ') || entry.subLabel;
  };

  const categoryTabs: { id: StoreCategory; label: string; count: number }[] = [
    { id: 'all', label: 'All Goods', count: catalog.length },
    { id: 'weapon', label: 'Weapons', count: catalog.filter((c) => c.category === 'weapon').length },
    { id: 'mounts', label: 'Model Horses', count: catalog.filter((c) => c.category === 'mounts').length },
    { id: 'armor', label: 'Armor & Gear', count: catalog.filter((c) => c.category === 'armor').length },
    { id: 'companions', label: 'Companions', count: catalog.filter((c) => c.category === 'companions').length },
    { id: 'consumable', label: 'Potions & Food', count: catalog.filter((c) => c.category === 'consumable').length },
    { id: 'material', label: 'Materials', count: catalog.filter((c) => c.category === 'material').length },
    { id: 'artifact', label: 'Relics', count: catalog.filter((c) => c.category === 'artifact').length },
  ];

  const rarityTabs: RarityFilter[] = ['all', 'common', 'uncommon', 'rare', 'epic', 'legendary', 'mythical'];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-35 flex items-center justify-center bg-black/80 p-3 md:p-5"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        data-testid="fantasy-store-modal"
        className="ornate-panel w-full max-w-6xl h-[88vh] rounded-sm flex flex-col overflow-hidden border-2 border-[#c89d54]/65 shadow-[0_24px_70px_rgba(0,0,0,0.9)]"
      >
        {/* Top Pixel Emporium Header */}
        <div className="px-5 py-3.5 border-b-2 border-[#c89d54]/40 bg-[#101622] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-[#1f2937] border-2 border-[#c89d54] rounded-sm flex items-center justify-center shrink-0">
              <ShoppingBag className="w-5 h-5 text-[#fde047]" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-lg text-[#f3ead8] tracking-wide">
                AETHERIA GRAND EMPORIUM · PIXEL STORE [U]
              </h2>
              <div className="flex items-center gap-2 text-[11px] text-[#94a3b8]">
                <span className="flex items-center gap-1 text-[#4ade80]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Saved Forever to Account Vault
                </span>
                <span>·</span>
                <span className="font-mono-num">
                  {s.ownedMounts.length} Steeds · {s.ownedCompanions?.length || 0} Companions
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              data-testid="mystery-horse-summon-btn"
              onClick={() => {
                const res = engine.rollMysteryHorseCrate(450);
                if (res) {
                  setCategory('mounts');
                  setSelectedKey(`mount:${res.mountId}`);
                }
                onRefresh();
              }}
              className="px-3.5 py-2 bg-[#4c1d95] hover:bg-[#5b21b6] border border-[#c084fc]/80 text-[#f3e8ff] text-xs font-bold rounded-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#fde047]" />
              <span>Summon Model Horse (450g · Auto-Rarity)</span>
            </button>

            <div className="px-3.5 py-2 bg-[#141a24] border border-[#c89d54]/50 rounded-sm font-mono-num text-xs font-bold text-[#fde047] whitespace-nowrap">
              {s.gold.toLocaleString()} Gold
            </div>

            <button
              type="button"
              aria-label="Close Pixel Store"
              onClick={onClose}
              className="p-2 bg-[#141a24] hover:bg-[#1e293b] border border-[#334155] text-[#cbd5e1] hover:text-white rounded-sm cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Category & Rarity Filter Toolbar */}
        <div className="px-5 py-3 bg-[#0d121c] border-b border-[#c89d54]/25 space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {categoryTabs.map((tab) => {
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-sm border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#c89d54] border-[#fde047] text-[#090d16]'
                      : 'bg-[#141a24] border-[#1e293b] text-[#cbd5e1] hover:border-[#c89d54]/60 hover:text-white'
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {rarityTabs.map((r) => {
                const active = rarityFilter === r;
                const col = r === 'all' ? '#f3ead8' : RARITY_COLOR[r];
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRarityFilter(r)}
                    style={{ color: active ? '#090d16' : col }}
                    className={`px-2.5 py-1 text-[11px] font-bold uppercase rounded-sm border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-[#f3ead8] border-white'
                        : 'bg-[#141a24] border-[#1e293b] hover:border-[#475569]'
                    }`}
                  >
                    {r}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#94a3b8] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search weapons, horses..."
                  className="pl-8 pr-3 py-1.5 w-48 bg-[#090d16] border border-[#334155] focus:border-[#c89d54] text-xs text-[#f3ead8] rounded-sm outline-none"
                />
              </div>

              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                aria-label="Sort store items"
                className="px-2.5 py-1.5 bg-[#090d16] border border-[#334155] focus:border-[#c89d54] text-xs text-[#f3ead8] rounded-sm outline-none cursor-pointer"
              >
                <option value="featured">Featured Order</option>
                <option value="rarity_desc">Rarity High to Low</option>
                <option value="price_asc">Price Low to High</option>
                <option value="price_desc">Price High to Low</option>
              </select>
            </div>
          </div>
        </div>

        {/* Main Split View: Catalog Grid + Pixel Inspector */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 bg-[#0b0f18]">
          {/* Catalog Grid */}
          <div className="lg:col-span-2 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 content-start border-b lg:border-b-0 lg:border-r border-[#c89d54]/25">
            {filtered.length === 0 ? (
              <div className="col-span-full py-16 text-center text-sm text-[#94a3b8]">
                No wares match those filters.
              </div>
            ) : (
              filtered.map((entry) => {
                const isSelected = selected?.key === entry.key;
                const rColor = RARITY_COLOR[entry.rarity];
                const mountOwned = entry.kind === 'mount' && s.ownedMounts.includes(entry.mount.id);
                const mountActive = entry.kind === 'mount' && s.activeMountId === entry.mount.id;
                const compOwned =
                  entry.kind === 'companion' && (s.ownedCompanions || []).includes(entry.companion.id);
                const compActive =
                  entry.kind === 'companion' && s.activeCompanionId === entry.companion.id;
                const itemEquipped = entry.kind === 'item' && isItemEquipped(entry.item.id);
                const itemOwned = entry.kind === 'item' && isItemOwned(entry.item.id);

                return (
                  <div
                    key={entry.key}
                    onClick={() => setSelectedKey(entry.key)}
                    style={{
                      borderColor: isSelected ? '#fde047' : `${rColor}45`,
                    }}
                    className={`p-3 rounded-sm border bg-[#131926] hover:bg-[#182030] transition-colors cursor-pointer flex flex-col justify-between gap-2.5 ${
                      isSelected ? 'ring-1 ring-[#fde047]/60' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className="w-12 h-12 rounded-sm bg-[#090d16] border flex items-center justify-center shrink-0 overflow-hidden"
                        style={{ borderColor: `${rColor}66` }}
                      >
                        <img
                          src={entry.iconUrl}
                          alt={entry.name}
                          className="w-10 h-10 pixelated object-contain"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold truncate" style={{ color: rColor }}>
                          {entry.name}
                        </div>
                        <div className="text-[10px] text-[#94a3b8] uppercase font-mono-num truncate">
                          {entry.rarity} · {entry.subLabel}
                        </div>
                        <div className="text-[11px] text-[#cbd5e1] font-mono-num mt-0.5 truncate">
                          {renderQuickStats(entry)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#1e293b]">
                      <span className="font-mono-num text-xs font-bold text-[#fde047]">
                        {entry.price === 0 ? 'Free Starter' : `${entry.price.toLocaleString()}g`}
                      </span>

                      {entry.kind === 'mount' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedKey(entry.key);
                            engine.buyOrEquipMount(entry.mount.id);
                            onRefresh();
                          }}
                          className={`px-2.5 py-1 text-[11px] font-bold rounded-sm cursor-pointer whitespace-nowrap shrink-0 ${
                            mountActive
                              ? 'bg-[#166534] text-white'
                              : mountOwned
                              ? 'bg-[#334155] hover:bg-[#475569] text-[#f3ead8]'
                              : 'bg-[#c89d54] hover:bg-[#d9b066] text-[#0b0e14]'
                          }`}
                        >
                          {mountActive ? 'Equipped' : mountOwned ? 'Summon' : 'Buy Steed'}
                        </button>
                      )}

                      {entry.kind === 'companion' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedKey(entry.key);
                            engine.buyOrSummonCompanion(entry.companion.id);
                            onRefresh();
                          }}
                          className={`px-2.5 py-1 text-[11px] font-bold rounded-sm cursor-pointer whitespace-nowrap shrink-0 ${
                            compActive
                              ? 'bg-[#166534] text-white'
                              : compOwned
                              ? 'bg-[#334155] hover:bg-[#475569] text-[#f3ead8]'
                              : 'bg-[#c89d54] hover:bg-[#d9b066] text-[#0b0e14]'
                          }`}
                        >
                          {compActive ? 'Dismiss' : compOwned ? 'Summon' : 'Tame'}
                        </button>
                      )}

                      {entry.kind === 'item' && (
                        <div className="flex items-center gap-1.5">
                          {itemEquipped && (
                            <span className="text-[10px] font-bold text-[#4ade80] px-1.5">Equipped</span>
                          )}
                          {!itemEquipped && itemOwned && entry.item.equipSlot && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                equipExistingItem(entry.item.id);
                              }}
                              className="px-2 py-1 bg-[#334155] hover:bg-[#475569] text-[#f3ead8] text-[11px] font-bold rounded-sm cursor-pointer whitespace-nowrap"
                            >
                              Equip
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedKey(entry.key);
                              engine.buyStoreItem(entry.item.id, Boolean(entry.item.equipSlot));
                              onRefresh();
                            }}
                            className="px-2.5 py-1 bg-[#c89d54] hover:bg-[#d9b066] text-[#0b0e14] text-[11px] font-bold rounded-sm cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {entry.item.equipSlot ? 'Buy & Equip' : 'Buy'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Right Live Pixel Inspector */}
          <div className="p-5 overflow-y-auto flex flex-col justify-between gap-4 bg-[#0f141e]">
            {selected && (
              <>
                <div className="space-y-4">
                  {/* Live Pixel Canvas / Large Icon Preview */}
                  <div
                    className="w-full h-40 rounded-sm bg-[#090d16] border-2 flex flex-col items-center justify-center relative overflow-hidden"
                    style={{
                      borderColor: `${RARITY_COLOR[selected.rarity]}88`,
                      backgroundImage: `radial-gradient(circle at center, ${RARITY_COLOR[selected.rarity]}1f 0%, #090d16 74%)`,
                    }}
                  >
                    {selected.kind === 'mount' ? (
                      <canvas
                        ref={mountCanvasRef}
                        width={220}
                        height={140}
                        className="pixelated block"
                      />
                    ) : (
                      <img
                        src={selected.iconUrl}
                        alt={selected.name}
                        className="w-24 h-24 pixelated object-contain"
                      />
                    )}
                    <div
                      className="absolute top-2 left-2.5 text-[10px] font-mono-num font-bold uppercase tracking-wider"
                      style={{ color: RARITY_COLOR[selected.rarity] }}
                    >
                      {selected.rarity}
                      {selected.kind === 'mount' ? ` · Auto-Score ${selected.autoScore}` : ''}
                    </div>
                    {selected.kind === 'mount' && (
                      <div className="absolute bottom-2 right-2.5 text-[10px] font-mono-num text-[#94a3b8]">
                        Live Animated Preview
                      </div>
                    )}
                  </div>

                  <div>
                    <h3
                      className="font-display font-extrabold text-lg leading-snug"
                      style={{ color: RARITY_COLOR[selected.rarity] }}
                    >
                      {selected.name}
                    </h3>
                    <div className="text-xs text-[#94a3b8] uppercase font-mono-num mt-0.5">
                      {selected.subLabel}
                    </div>
                    <p className="text-xs text-[#cbd5e1] mt-2 leading-relaxed">{selected.description}</p>
                  </div>

                  {/* Detailed Stats */}
                  {selected.kind === 'mount' && (
                    <div className="bg-[#141a24] border border-[#1e293b] p-3.5 rounded-sm space-y-2.5">
                      <div className="flex items-center justify-between text-xs font-mono-num">
                        <span className="text-[#c89d54] font-bold">Auto-Rarity Score</span>
                        <span className="font-bold" style={{ color: RARITY_COLOR[selected.rarity] }}>
                          {selected.autoScore} ({selected.rarity.toUpperCase()})
                        </span>
                      </div>
                      <div className="h-2 bg-[#090d16] border border-[#334155] rounded-[2px] overflow-hidden">
                        <div
                          className="h-full transition-[width] duration-200"
                          style={{
                            width: `${Math.min(100, selected.autoScore)}%`,
                            backgroundColor: RARITY_COLOR[selected.rarity],
                          }}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs font-mono-num text-[#e2e8f0] pt-1">
                        <div>Speed Bonus: +{Math.round((selected.mount.speedBonus - 1) * 100)}%</div>
                        <div>Armor: +{selected.mount.armorBonus}</div>
                        <div>Steed HP: {selected.mount.maxHp}</div>
                        <div>Stamina: {selected.mount.maxStamina}</div>
                        <div>Model: {selected.mount.horseModel || selected.mount.kind}</div>
                        <div>
                          Traits:{' '}
                          {[
                            selected.mount.hasWings ? 'Wings' : '',
                            selected.mount.hasHorn ? 'Horn' : '',
                          ]
                            .filter(Boolean)
                            .join(', ') || 'Standard'}
                        </div>
                      </div>
                    </div>
                  )}

                  {selected.kind === 'companion' && (
                    <div className="bg-[#141a24] border border-[#1e293b] p-3.5 rounded-sm space-y-1.5 text-xs">
                      <div className="text-[#c89d54] font-bold">Companion Passive Blessing</div>
                      <div className="text-[#4ade80] font-semibold">{selected.companion.buffDescription}</div>
                      <div className="text-[#94a3b8] font-mono-num">
                        Element: {selected.companion.element.toUpperCase()} · Title: {selected.companion.title}
                      </div>
                    </div>
                  )}

                  {selected.kind === 'item' && (
                    <div className="bg-[#141a24] border border-[#1e293b] p-3.5 rounded-sm space-y-2 text-xs font-mono-num text-[#e2e8f0]">
                      <div className="grid grid-cols-2 gap-1.5">
                        {selected.item.stats?.damage && <div>Attack Damage: {selected.item.stats.damage}</div>}
                        {selected.item.stats?.defense && <div>Defense: {selected.item.stats.defense}</div>}
                        {selected.item.stats?.attackSpeed && (
                          <div>Attack Speed: {selected.item.stats.attackSpeed.toFixed(2)}x</div>
                        )}
                        {selected.item.stats?.range && <div>Range: {selected.item.stats.range}px</div>}
                        {selected.item.stats?.critChance && (
                          <div>Crit Chance: +{Math.round(selected.item.stats.critChance * 100)}%</div>
                        )}
                        {selected.item.stats?.hpBonus && <div>Max HP: +{selected.item.stats.hpBonus}</div>}
                        {selected.item.stats?.manaBonus && <div>Max Mana: +{selected.item.stats.manaBonus}</div>}
                        {selected.item.stats?.strBonus && <div>STR Bonus: +{selected.item.stats.strBonus}</div>}
                        {selected.item.stats?.agiBonus && <div>AGI Bonus: +{selected.item.stats.agiBonus}</div>}
                        {selected.item.stats?.intBonus && <div>INT Bonus: +{selected.item.stats.intBonus}</div>}
                        {selected.item.healHp && <div>Restores HP: +{selected.item.healHp}</div>}
                        {selected.item.healMana && <div>Restores MP: +{selected.item.healMana}</div>}
                      </div>
                      {countInInventory(selected.item.id) > 0 && (
                        <div className="text-[#4ade80] pt-1 border-t border-[#1e293b]">
                          In Backpack: x{countInInventory(selected.item.id)}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Primary Inspector CTA */}
                <div className="space-y-2 pt-2 border-t border-[#1e293b]">
                  <div className="flex items-center justify-between text-xs font-mono-num">
                    <span className="text-[#94a3b8]">Emporium Price</span>
                    <span className="text-sm font-bold text-[#fde047]">
                      {selected.price === 0 ? 'Starter Owned' : `${selected.price.toLocaleString()} Gold`}
                    </span>
                  </div>

                  {selected.kind === 'mount' && (
                    <button
                      type="button"
                      onClick={() => {
                        engine.buyOrEquipMount(selected.mount.id);
                        onRefresh();
                      }}
                      className="w-full py-2.5 btn-sovereign text-[#090d16] font-display font-bold text-xs tracking-wider rounded-sm cursor-pointer"
                    >
                      {s.activeMountId === selected.mount.id
                        ? 'Currently Active Mount [H]'
                        : s.ownedMounts.includes(selected.mount.id)
                        ? `Summon ${selected.name}`
                        : `Acquire ${selected.name} (${selected.price.toLocaleString()}g)`}
                    </button>
                  )}

                  {selected.kind === 'companion' && (
                    <button
                      type="button"
                      onClick={() => {
                        engine.buyOrSummonCompanion(selected.companion.id);
                        onRefresh();
                      }}
                      className="w-full py-2.5 btn-sovereign text-[#090d16] font-display font-bold text-xs tracking-wider rounded-sm cursor-pointer"
                    >
                      {s.activeCompanionId === selected.companion.id
                        ? `Dismiss ${selected.name}`
                        : (s.ownedCompanions || []).includes(selected.companion.id)
                        ? `Summon ${selected.name}`
                        : `Tame ${selected.name} (${selected.price.toLocaleString()}g)`}
                    </button>
                  )}

                  {selected.kind === 'item' && (
                    <div className="flex gap-2">
                      {selected.item.equipSlot ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              engine.buyStoreItem(selected.item.id, true);
                              onRefresh();
                            }}
                            className="flex-1 py-2.5 btn-sovereign text-[#090d16] font-display font-bold text-xs tracking-wider rounded-sm cursor-pointer"
                          >
                            Buy &amp; Equip ({selected.price.toLocaleString()}g)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              engine.buyStoreItem(selected.item.id, false);
                              onRefresh();
                            }}
                            className="px-3 py-2.5 bg-[#1e293b] hover:bg-[#334155] text-[#f3ead8] font-bold text-xs rounded-sm cursor-pointer whitespace-nowrap"
                          >
                            Bag Only
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            engine.buyStoreItem(selected.item.id, false);
                            onRefresh();
                          }}
                          className="w-full py-2.5 btn-sovereign text-[#090d16] font-display font-bold text-xs tracking-wider rounded-sm cursor-pointer"
                        >
                          Buy {selected.name} ({selected.price.toLocaleString()}g)
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
