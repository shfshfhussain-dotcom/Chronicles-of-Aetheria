import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Cloud, Gauge, Monitor, RefreshCw, Save, SlidersHorizontal, Sparkles, UploadCloud, X, Zap } from 'lucide-react';
import { audioManager } from '../game/audio';
import {
  ARMY_UNITS,
  BUILDINGS,
  CRAFTING_RECIPES,
  ENEMY_ARCHETYPES,
  FACTIONS,
  ITEMS,
} from '../game/data';
import { GameEngine } from '../game/engine';
import { computeArmyPower, computeKingdomTotals, FPS_PROFILES, MAX_LEVEL } from '../game/rules';
import { getItemIconUrl } from '../game/sprites';
import { ArmyFormation, HudSnapshot, SaveSlotData, TargetFps } from '../game/types';
import { useFirebase } from './FirebaseProvider';

interface KingdomCraftProps {
  drawer: 'kingdom' | 'crafting' | 'factions' | 'bestiary';
  engine: GameEngine;
  onClose: () => void;
  onRefresh: () => void;
}

export const KingdomCraftModals: React.FC<KingdomCraftProps> = ({ drawer, engine, onClose, onRefresh }) => {
  const [tab, setTab] = useState<'buildings' | 'army' | 'factions' | 'bestiary'>(
    drawer === 'factions' ? 'factions' : drawer === 'bestiary' ? 'bestiary' : 'buildings'
  );
  const s = engine.state;
  const kTotals = computeKingdomTotals(s.kingdom);
  const armyPower = computeArmyPower(s.army);

  const constructOrUpgrade = (buildingId: string) => {
    const def = BUILDINGS.find((b) => b.id === buildingId);
    if (!def) return;
    const existing = s.kingdom.buildings.find((b) => b.buildingId === buildingId);
    const curLvl = existing ? existing.level : 0;
    if (curLvl >= def.maxLevel) return;

    const mult = curLvl + 1;
    const cg = def.costGold * mult;
    const cw = def.costWood * mult;
    const cs = def.costStone * mult;
    const ci = def.costIron * mult;

    if (s.kingdom.gold < cg || s.kingdom.wood < cw || s.kingdom.stone < cs || s.kingdom.iron < ci) {
      engine.notify(`Need ${cg}g, ${cw} Wood, ${cs} Stone, ${ci} Iron!`);
      return;
    }

    s.kingdom.gold -= cg;
    s.kingdom.wood -= cw;
    s.kingdom.stone -= cs;
    s.kingdom.iron -= ci;

    if (existing) {
      existing.level += 1;
    } else {
      s.kingdom.buildings.push({ buildingId, level: 1, workers: 3 });
    }
    const updated = computeKingdomTotals(s.kingdom);
    s.kingdom.population = updated.population;
    s.kingdom.security = updated.security;
    s.kingdom.happiness = updated.happiness;
    s.kingdom.rank = updated.rank;
    engine.notify(`${def.name} upgraded to Level ${curLvl + 1}!`);
    audioManager.playPickupOrLevel(true);
    engine.autoSaveNow(false);
    onRefresh();
  };

  const recruitUnit = (unitId: string) => {
    const def = ARMY_UNITS[unitId];
    if (!def) return;
    if (s.gold < def.costGold || s.kingdom.food < def.costFood) {
      engine.notify(`Need ${def.costGold} Hero Gold and ${def.costFood} Food!`);
      return;
    }
    s.gold -= def.costGold;
    s.kingdom.food -= def.costFood;
    const sq = s.army.find((a) => a.unitId === unitId);
    if (sq) sq.count += 1;
    else s.army.push({ unitId, count: 1, level: 1 });
    engine.notify(`Recruited ${def.name}! Press [G] to deploy squad.`);
    engine.autoSaveNow(true);
    onRefresh();
  };

  const craftRecipe = (recipeId: string) => {
    const rec = CRAFTING_RECIPES.find((r) => r.id === recipeId);
    if (!rec) return;
    if (s.gold < rec.goldCost) {
      engine.notify(`Need ${rec.goldCost}g!`);
      return;
    }
    for (const mat of rec.materials) {
      const held = s.inventory.find((i) => i.itemId === mat.itemId);
      if (!held || held.quantity < mat.qty) {
        engine.notify(`Missing ${ITEMS[mat.itemId]?.name || mat.itemId}!`);
        return;
      }
    }
    s.gold -= rec.goldCost;
    for (const mat of rec.materials) {
      const held = s.inventory.find((i) => i.itemId === mat.itemId)!;
      held.quantity -= mat.qty;
      if (held.quantity <= 0) s.inventory = s.inventory.filter((i) => i.instanceId !== held.instanceId);
    }
    engine.addItemToInventory(rec.outputItemId, rec.outputQty);
    engine.notify(`Crafted ${rec.outputQty}x ${ITEMS[rec.outputItemId]?.name}!`);
    audioManager.playPickupOrLevel(false);
    engine.autoSaveNow(true);
    onRefresh();
  };

  const sortedBestiary = Object.values(ENEMY_ARCHETYPES).sort((a, b) => {
    if (a.isBoss !== b.isBoss) return a.isBoss ? -1 : 1;
    return (a.recommendedLevel || 1) - (b.recommendedLevel || 1);
  });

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
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#c89d54]/30 bg-[#121824]">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display font-bold text-lg text-[#f3ead8] whitespace-nowrap">
              {drawer === 'crafting' ? 'Crafting & Professions' : 'Kingdom, Army & Bestiary'}
            </h2>
            {drawer !== 'crafting' && (
              <div className="flex gap-1 bg-[#0b0e14] p-1 rounded-sm border border-[#1e293b]">
                {(['buildings', 'army', 'factions', 'bestiary'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTab(t)}
                    className={`relative px-3 py-1 text-xs capitalize rounded-sm cursor-pointer whitespace-nowrap transition-colors ${
                      tab === t ? 'text-[#0b0e14] font-bold' : 'text-[#cbd5e1] hover:text-white'
                    }`}
                  >
                    {tab === t && (
                      <motion.span
                        layoutId="kingdom-tab-active"
                        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute inset-0 bg-[#c89d54] rounded-sm"
                      />
                    )}
                    <span className="relative z-10">{t}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="p-1.5 text-[#94a3b8] hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {drawer === 'crafting' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {CRAFTING_RECIPES.map((rec) => {
                const out = ITEMS[rec.outputItemId];
                if (!out) return null;
                return (
                  <div key={rec.id} className="bg-[#141a24] border border-[#1e293b] p-3.5 rounded-sm flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img src={getItemIconUrl(out.id)} alt={out.name} className="w-9 h-9 pixelated shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs text-[#c89d54] uppercase font-semibold">{rec.profession}</div>
                        <div className="text-sm font-bold text-[#f3ead8] truncate">
                          {out.name} x{rec.outputQty}
                        </div>
                        <div className="text-[11px] text-[#94a3b8]">
                          {rec.materials.map((m) => `${m.qty}x ${ITEMS[m.itemId]?.name}`).join(', ')} · {rec.goldCost}g
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => craftRecipe(rec.id)}
                      className="px-3.5 py-2 bg-[#c89d54] hover:bg-[#d9b066] text-[#0b0e14] text-xs font-bold rounded-sm cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      Craft
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {drawer !== 'crafting' && tab === 'buildings' && (
            <div className="space-y-4">
              {/* Kingdom Resource Header */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-[#141a24] p-3.5 rounded-sm border border-[#c89d54]/30 font-mono-num text-xs">
                <div>
                  <span className="text-[#94a3b8] block">Realm Rank</span>
                  <span className="text-[#fde047] font-bold">{kTotals.rank}</span>
                </div>
                <div>
                  <span className="text-[#94a3b8] block">Population &amp; Morale</span>
                  <span className="text-[#f3ead8] font-bold">
                    {kTotals.population} · {kTotals.happiness}%
                  </span>
                </div>
                <div>
                  <span className="text-[#94a3b8] block">Treasury &amp; Food</span>
                  <span className="text-[#4ade80] font-bold">
                    {s.kingdom.gold}g · {s.kingdom.food} Food
                  </span>
                </div>
                <div>
                  <span className="text-[#94a3b8] block">Materials</span>
                  <span className="text-[#cbd5e1] font-bold">
                    {s.kingdom.wood}W · {s.kingdom.stone}S · {s.kingdom.iron}I
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {BUILDINGS.map((b) => {
                  const built = s.kingdom.buildings.find((kb) => kb.buildingId === b.id);
                  const lvl = built ? built.level : 0;
                  const mult = lvl + 1;
                  return (
                    <div key={b.id} className="bg-[#141a24] border border-[#1e293b] p-3.5 rounded-sm flex flex-col justify-between gap-2">
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="font-display font-bold text-sm text-[#f3ead8]">{b.name}</span>
                          <span className="text-xs font-mono-num text-[#c89d54]">
                            Lv {lvl}/{b.maxLevel}
                          </span>
                        </div>
                        <p className="text-xs text-[#94a3b8] mt-1">{b.description}</p>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-[#1e293b]">
                        <span className="text-[11px] font-mono-num text-[#cbd5e1]">
                          {lvl >= b.maxLevel
                            ? 'Maximum Level'
                            : `${b.costGold * mult}g · ${b.costWood * mult}W · ${b.costStone * mult}S · ${b.costIron * mult}I`}
                        </span>
                        <button
                          type="button"
                          disabled={lvl >= b.maxLevel}
                          onClick={() => constructOrUpgrade(b.id)}
                          className="px-3 py-1.5 bg-[#c89d54] hover:bg-[#d9b066] disabled:bg-[#334155] text-[#0b0e14] text-xs font-bold rounded-sm cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                        >
                          {lvl === 0 ? 'Construct' : lvl >= b.maxLevel ? 'Max' : 'Upgrade'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {drawer !== 'crafting' && tab === 'army' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#141a24] p-3.5 rounded-sm border border-[#c89d54]/30">
                <div>
                  <div className="text-sm font-display font-bold text-[#f3ead8]">
                    Standing Army Power: <span className="font-mono-num text-[#fde047]">{armyPower}</span>
                  </div>
                  <div className="text-xs text-[#94a3b8]">
                    Deploy your soldiers onto the open world with [G] or click Deploy.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    engine.toggleArmyDeployment();
                    onClose();
                  }}
                  className="px-4 py-2 bg-[#2563eb] hover:bg-[#3b82f6] text-white text-xs font-bold rounded-sm cursor-pointer whitespace-nowrap"
                >
                  Deploy / Recall Squad [G]
                </button>
              </div>

              {/* Formation Picker */}
              <div>
                <span className="block text-xs font-semibold text-[#c89d54] mb-1.5">Tactical Formation</span>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['infantry_line', 'Infantry Line'],
                      ['shield_wall', 'Shield Wall'],
                      ['archer_line', 'Archer Line'],
                      ['cavalry_wedge', 'Cavalry Wedge'],
                      ['surround', 'Surround'],
                    ] as [ArmyFormation, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        s.armyFormation = id;
                        engine.autoSaveNow(false);
                        onRefresh();
                      }}
                      className={`px-3 py-1.5 text-xs rounded-sm border cursor-pointer whitespace-nowrap ${
                        s.armyFormation === id
                          ? 'bg-[#c89d54] text-[#0b0e14] border-[#c89d54] font-bold'
                          : 'bg-[#141a24] text-[#cbd5e1] border-[#334155]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {Object.values(ARMY_UNITS).map((u) => {
                  const sq = s.army.find((a) => a.unitId === u.id);
                  return (
                    <div key={u.id} className="bg-[#141a24] border border-[#1e293b] p-3.5 rounded-sm flex items-center justify-between">
                      <div>
                        <div className="text-sm font-bold text-[#f3ead8]">
                          {u.name} <span className="font-mono-num text-[#fde047]">({sq?.count || 0})</span>
                        </div>
                        <div className="text-[11px] font-mono-num text-[#94a3b8]">
                          HP {u.hp} · ATK {u.attack} · DEF {u.defense} · Cost {u.costGold}g / {u.costFood} Food
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => recruitUnit(u.id)}
                        className="px-3 py-1.5 bg-[#c89d54] hover:bg-[#d9b066] text-[#0b0e14] text-xs font-bold rounded-sm cursor-pointer whitespace-nowrap"
                      >
                        Recruit
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {drawer !== 'crafting' && tab === 'factions' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {FACTIONS.map((f) => {
                const rep = s.factionRep[f.id] ?? 0;
                const status =
                  rep >= 50 ? 'Allied' : rep >= 15 ? 'Friendly' : rep >= -20 ? 'Neutral' : 'Hostile';
                return (
                  <div key={f.id} className="bg-[#141a24] border border-[#1e293b] p-3.5 rounded-sm">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-display font-bold text-sm text-[#f3ead8]">{f.name}</span>
                      <span className="text-xs font-mono-num text-[#fde047]">
                        {status} ({rep})
                      </span>
                    </div>
                    <div className="text-xs text-[#c89d54] mb-1">Leader: {f.leader}</div>
                    <p className="text-xs text-[#94a3b8]">{f.description}</p>
                  </div>
                );
              })}
            </div>
          )}

          {drawer !== 'crafting' && tab === 'bestiary' && (
            <div className="space-y-3">
              <div className="text-xs text-[#cbd5e1] flex items-center justify-between border-b border-[#c89d54]/20 pb-2">
                <span>Realm Bestiary · 10 Multi-Phase Bosses &amp; Regional Creatures</span>
                <span className="font-mono-num text-[#fde047]">
                  Bosses Vanquished: {s.defeatedBosses.length} / 10
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {sortedBestiary.map((arch) => {
                  const slain = arch.isBoss && s.defeatedBosses.includes(arch.id);
                  return (
                    <div
                      key={arch.id}
                      className="bg-[#141a24] border p-3.5 rounded-sm"
                      style={{ borderColor: arch.isBoss ? 'rgba(220, 38, 38, 0.4)' : '#1e293b' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-sm text-[#f3ead8]">
                          {arch.name}
                        </span>
                        <span className={`text-[11px] font-mono-num font-bold ${slain ? 'text-[#4ade80]' : arch.isBoss ? 'text-[#f87171]' : 'text-[#94a3b8]'}`}>
                          {slain ? 'VANQUISHED' : arch.isBoss ? `BOSS · Lv ${arch.recommendedLevel || 1}` : 'CREATURE'}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono-num text-[#c89d54] mt-0.5">
                        HP {arch.maxHp.toLocaleString()} · DMG {arch.damage} · {arch.policy} · {arch.xpReward.toLocaleString()} XP
                      </div>
                      <p className="text-xs text-[#94a3b8] mt-1">{arch.description}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};

interface FrameRateSelectorProps {
  targetFps: TargetFps;
  measuredFps?: number;
  onSelectFps: (fps: TargetFps) => void;
}

export const FrameRateSelector: React.FC<FrameRateSelectorProps> = ({
  targetFps,
  measuredFps,
  onSelectFps,
}) => {
  const activeProfile = FPS_PROFILES.find((p) => p.fps === targetFps) || FPS_PROFILES[1];

  return (
    <div className="space-y-3 bg-[#111722] border border-[#c89d54]/30 p-3.5 rounded-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Monitor className="w-4 h-4 text-[#c89d54]" />
          <div>
            <h3 className="text-xs font-semibold text-[#c89d54] uppercase tracking-wider">
              Display &amp; Frame Rate Cap
            </h3>
            <p className="text-[10px] text-[#94a3b8]">
              Controls combat loop pacing, animations &amp; camera smoothness
            </p>
          </div>
        </div>
        <div
          className="px-2.5 py-1 rounded-sm border text-[11px] font-mono-num font-bold flex items-center gap-1.5"
          style={{
            borderColor: `${activeProfile.accentHex}70`,
            backgroundColor: `${activeProfile.accentHex}16`,
            color: activeProfile.accentHex,
          }}
        >
          <Gauge className="w-3.5 h-3.5" />
          <span>{measuredFps ? `${measuredFps} / ${targetFps} FPS` : `${targetFps} FPS Active`}</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {FPS_PROFILES.map((profile) => {
          const active = profile.fps === targetFps;
          return (
            <button
              key={profile.fps}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectFps(profile.fps)}
              style={{
                borderColor: active ? profile.accentHex : 'rgba(51, 65, 85, 0.7)',
                backgroundColor: active ? `${profile.accentHex}18` : '#141a24',
              }}
              className="relative p-2.5 rounded-sm border text-left transition-all cursor-pointer group hover:border-[#c89d54]/70"
            >
              {/* Top Tier Accent Bar */}
              <div
                className="h-1 w-full rounded-full mb-2 transition-opacity"
                style={{
                  backgroundColor: profile.accentHex,
                  opacity: active ? 1 : 0.28,
                }}
              />
              <div className="flex items-center justify-between gap-1">
                <span
                  className="font-display text-sm font-extrabold tracking-tight"
                  style={{ color: active ? profile.accentHex : '#f3ead8' }}
                >
                  {profile.label}
                </span>
                {profile.fps === 120 ? (
                  <Zap className="w-3.5 h-3.5 shrink-0" style={{ color: profile.accentHex }} />
                ) : profile.fps === 60 ? (
                  <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: profile.accentHex }} />
                ) : (
                  <Gauge className="w-3.5 h-3.5 shrink-0" style={{ color: profile.accentHex }} />
                )}
              </div>
              <div className="text-[11px] font-semibold text-[#e2e8f0] mt-0.5 truncate">
                {profile.tierName}
              </div>
              <div className="text-[10px] font-mono-num text-[#94a3b8] mt-0.5">
                {profile.frameTimeMs} / frame
              </div>
              <div className="text-[10px] text-[#94a3b8] mt-1 leading-snug">
                {profile.description}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface SettingsModalProps {
  targetFps: TargetFps;
  measuredFps?: number;
  onSelectFps: (fps: TargetFps) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  targetFps,
  measuredFps,
  onSelectFps,
  onClose,
}) => {
  const [masterVol, setMasterVol] = useState(audioManager.masterVol);
  const [musicVol, setMusicVol] = useState(audioManager.musicVol);
  const [sfxVol, setSfxVol] = useState(audioManager.sfxVol);

  const updateVol = (m: number, mu: number, sf: number) => {
    setMasterVol(m);
    setMusicVol(mu);
    setSfxVol(sf);
    audioManager.setVolumes(m, mu, sf, audioManager.muted);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Game Settings"
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="ornate-panel w-full max-w-xl p-6 rounded-sm space-y-5 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-[#c89d54]/25 pb-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#c89d54]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#f3ead8]">Realm Display &amp; Audio Settings</h2>
              <p className="text-[11px] text-[#94a3b8]">Saved automatically to your device profile</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Settings"
            onClick={onClose}
            className="p-1 text-[#94a3b8] hover:text-[#f3ead8] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <FrameRateSelector
          targetFps={targetFps}
          measuredFps={measuredFps}
          onSelectFps={onSelectFps}
        />

        <div className="space-y-2.5 bg-[#141a24] border border-[#1e293b] p-3.5 rounded-sm">
          <h3 className="text-xs font-semibold text-[#c89d54]">Sound &amp; Soundtrack</h3>
          <label className="flex items-center justify-between text-xs text-[#cbd5e1]">
            <span>Master Volume</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={masterVol}
              onChange={(e) => updateVol(Number(e.target.value), musicVol, sfxVol)}
              className="w-44 accent-[#c89d54]"
            />
          </label>
          <label className="flex items-center justify-between text-xs text-[#cbd5e1]">
            <span>Music OST</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={musicVol}
              onChange={(e) => updateVol(masterVol, Number(e.target.value), sfxVol)}
              className="w-44 accent-[#c89d54]"
            />
          </label>
          <label className="flex items-center justify-between text-xs text-[#cbd5e1]">
            <span>Combat &amp; Ambience SFX</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={sfxVol}
              onChange={(e) => updateVol(masterVol, musicVol, Number(e.target.value))}
              className="w-44 accent-[#c89d54]"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="btn-sovereign px-5 py-2 text-[#0b0e14] text-xs font-bold rounded-sm cursor-pointer"
          >
            Done
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

interface SystemModalProps {
  hud: HudSnapshot;
  saves: SaveSlotData[];
  cloudSlotIds: string[];
  onResume: () => void;
  onSaveSlot: (slotId: string) => void;
  onLoadSlot: (save: SaveSlotData) => void;
  onReturnTitle: () => void;
  onContinueAfterVictory?: () => void;
  onPlayAgain: () => void;
  onSelectFps: (fps: TargetFps) => void;
}

export const SystemModal: React.FC<SystemModalProps> = ({
  hud,
  saves,
  cloudSlotIds,
  onResume,
  onSaveSlot,
  onLoadSlot,
  onReturnTitle,
  onContinueAfterVictory,
  onPlayAgain,
  onSelectFps,
}) => {
  const { user, signingIn, cloudSyncing, signInWithGoogle, refreshCloudData } = useFirebase();
  const [masterVol, setMasterVol] = useState(audioManager.masterVol);
  const [musicVol, setMusicVol] = useState(audioManager.musicVol);
  const [sfxVol, setSfxVol] = useState(audioManager.sfxVol);

  const updateVol = (m: number, mu: number, sf: number) => {
    setMasterVol(m);
    setMusicVol(mu);
    setSfxVol(sf);
    audioManager.setVolumes(m, mu, sf, audioManager.muted);
  };

  if (hud.screen === 'gameover') {
    const isWin = hud.outcome === 'victory';
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 p-4"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="ornate-panel w-full max-w-md p-7 rounded-sm text-center space-y-5"
        >
          <p className="text-xs tracking-[0.2em] uppercase text-[#c89d54] font-semibold">
            {isWin ? 'Realm United' : 'Fallen in Battle'}
          </p>
          <h2 className="font-display text-3xl font-extrabold text-[#f3ead8]">
            {isWin ? 'Sovereign Victory' : 'Defeat'}
          </h2>
          <p className="text-sm text-[#cbd5e1]">{hud.outcomeReason}</p>

          <div className="grid grid-cols-3 gap-2 bg-[#141a24] border border-[#1e293b] p-3 rounded-sm font-mono-num text-xs">
            <div>
              <span className="text-[#94a3b8] block">Level</span>
              <span className="text-base font-bold text-[#fde047]">
                {hud.level}/{hud.maxLevelCap || MAX_LEVEL}
              </span>
            </div>
            <div>
              <span className="text-[#94a3b8] block">Foes Slain</span>
              <span className="text-base font-bold text-[#f3ead8]">{hud.killsTotal}</span>
            </div>
            <div>
              <span className="text-[#94a3b8] block">Time</span>
              <span className="text-base font-bold text-[#f3ead8]">{hud.playTimeSec}s</span>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            {isWin && onContinueAfterVictory && (
              <button
                type="button"
                onClick={onContinueAfterVictory}
                className="btn-sovereign w-full py-3 text-[#0b0e14] font-display font-bold text-sm tracking-wider rounded-sm cursor-pointer whitespace-nowrap"
              >
                Continue Your Legend
              </button>
            )}
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className={`w-full py-3 font-display font-bold text-sm tracking-wider rounded-sm cursor-pointer whitespace-nowrap ${
                isWin
                  ? 'bg-[#1a2234] hover:bg-[#24304a] text-[#f3ead8] border border-[#c89d54]/45'
                  : 'btn-sovereign text-[#0b0e14]'
              }`}
            >
              Play Again
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="w-full py-2.5 bg-[#141a24] hover:bg-[#1e293b] text-[#cbd5e1] text-xs font-medium rounded-sm cursor-pointer whitespace-nowrap"
            >
              Return to Title
            </button>
          </div>
        </motion.div>
      </motion.div>
    );
  }

  const autoSaveEntry = saves.find((sv) => sv.slotId === 'autosave');

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="ornate-panel w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 rounded-sm space-y-4"
      >
        <div className="flex items-center justify-between border-b border-[#c89d54]/25 pb-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#f3ead8]">Chronicle Paused &amp; Settings</h2>
            <p className="text-[11px] text-[#94a3b8] mt-0.5 flex items-center gap-1.5">
              <Save className="w-3 h-3 text-[#4ade80]" />
              <span>Autosave active · Progress saved on milestones &amp; exit</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onResume}
            className="btn-sovereign px-4 py-1.5 text-[#0b0e14] text-xs font-bold rounded-sm cursor-pointer whitespace-nowrap"
          >
            Resume
          </button>
        </div>

        {/* Display Refresh / Frame Rate Selector (30 / 60 / 120 FPS) */}
        <FrameRateSelector
          targetFps={hud.targetFps}
          measuredFps={hud.measuredFps}
          onSelectFps={onSelectFps}
        />

        {/* Audio Controls */}
        <div className="space-y-2.5 bg-[#141a24] border border-[#1e293b] p-3.5 rounded-sm">
          <h3 className="text-xs font-semibold text-[#c89d54]">Sound &amp; Soundtrack</h3>
          <label className="flex items-center justify-between text-xs text-[#cbd5e1]">
            <span>Master Volume</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={masterVol}
              onChange={(e) => updateVol(Number(e.target.value), musicVol, sfxVol)}
              className="w-40 accent-[#c89d54]"
            />
          </label>
          <label className="flex items-center justify-between text-xs text-[#cbd5e1]">
            <span>Music OST</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={musicVol}
              onChange={(e) => updateVol(masterVol, Number(e.target.value), sfxVol)}
              className="w-40 accent-[#c89d54]"
            />
          </label>
          <label className="flex items-center justify-between text-xs text-[#cbd5e1]">
            <span>Combat &amp; Ambience SFX</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={sfxVol}
              onChange={(e) => updateVol(masterVol, musicVol, Number(e.target.value))}
              className="w-40 accent-[#c89d54]"
            />
          </label>
        </div>

        {/* Google Account Cloud Sync */}
        <div className="bg-[#141a24] border border-[#c89d54]/30 p-3 rounded-sm flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Cloud className={`w-4 h-4 shrink-0 ${user ? 'text-[#4ade80]' : 'text-[#94a3b8]'}`} />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#f3ead8] truncate">
                {user ? `Google Account: ${user.displayName || user.email}` : 'Google Cloud Save'}
              </div>
              <div className="text-[10px] text-[#94a3b8]">
                {user
                  ? cloudSyncing
                    ? 'Syncing character, level & world state...'
                    : 'Progress automatically saved to your Google Account'
                  : 'Sign in to save & load your character and level across devices'}
              </div>
            </div>
          </div>
          {user ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSaveSlot('autosave')}
                className="px-2.5 py-1 bg-[#1e293b] hover:bg-[#334155] border border-[#c89d54]/40 text-[11px] text-[#fde047] rounded-sm flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <UploadCloud className="w-3 h-3" />
                <span>Sync Now</span>
              </button>
              <button
                type="button"
                onClick={() => void refreshCloudData()}
                className="px-2.5 py-1 bg-[#1e293b] hover:bg-[#334155] border border-[#334155] text-[11px] text-[#cbd5e1] rounded-sm flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3 h-3 ${cloudSyncing ? 'animate-spin' : ''}`} />
                <span>Load Cloud</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void signInWithGoogle()}
              className="px-3 py-1.5 bg-[#1e293b] hover:bg-[#334155] border border-[#c89d54]/50 text-xs text-[#fde047] font-semibold rounded-sm cursor-pointer whitespace-nowrap"
            >
              {signingIn ? 'Connecting...' : 'Sign in with Google'}
            </button>
          )}
        </div>

        {/* Save / Load Slots */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#c89d54]">Save &amp; Load Chronicles</h3>
            {autoSaveEntry && (
              <button
                type="button"
                onClick={() => onLoadSlot(autoSaveEntry)}
                className="text-[11px] text-[#38bdf8] hover:text-[#7dd3fc] cursor-pointer whitespace-nowrap"
              >
                Reload Autosave (Lv {autoSaveEntry.level})
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {['slot_1', 'slot_2', 'slot_3'].map((slotId, i) => {
              const existing = saves.find((sv) => sv.slotId === slotId);
              const isCloud = cloudSlotIds.includes(slotId);
              return (
                <div key={slotId} className="bg-[#141a24] border border-[#1e293b] p-2.5 rounded-sm flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#f3ead8]">Slot {i + 1}</span>
                    {isCloud && (
                      <span title="Synced to Google Cloud" aria-label="Synced to Google Cloud">
                        <Cloud className="w-3 h-3 text-[#4ade80]" />
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] font-mono-num text-[#94a3b8] truncate">
                    {existing ? `Lv ${existing.level} · ${existing.customization.name}` : 'Empty'}
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => onSaveSlot(slotId)}
                      className="flex-1 py-1 bg-[#c89d54] hover:bg-[#d9b066] text-[#0b0e14] text-[10px] font-bold rounded-sm cursor-pointer"
                    >
                      Save
                    </button>
                    {existing && (
                      <button
                        type="button"
                        onClick={() => onLoadSlot(existing)}
                        className="flex-1 py-1 bg-[#1e293b] hover:bg-[#334155] text-[#f3ead8] text-[10px] font-bold rounded-sm cursor-pointer"
                      >
                        Load
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex justify-between pt-2">
          <button
            type="button"
            onClick={onReturnTitle}
            className="px-4 py-2 bg-[#141a24] hover:bg-[#1e293b] border border-[#7f1d1d]/50 text-[#f87171] text-xs font-medium rounded-sm cursor-pointer whitespace-nowrap"
          >
            Save &amp; Quit to Title
          </button>
          <button
            type="button"
            onClick={onResume}
            className="btn-sovereign px-5 py-2 text-[#0b0e14] text-xs font-bold rounded-sm cursor-pointer whitespace-nowrap"
          >
            Continue Playing
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};
