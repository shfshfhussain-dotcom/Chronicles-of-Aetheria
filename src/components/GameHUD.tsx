import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Backpack,
  BookOpen,
  Compass,
  Crown,
  Flame,
  FlaskConical,
  Hammer,
  Pause,
  Shield,
  Skull,
  Snowflake,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { ABILITIES } from '../game/data';
import { GameEngine } from '../game/engine';
import { MAX_LEVEL } from '../game/rules';
import { ActiveDrawer, HudSnapshot } from '../game/types';

interface GameHUDProps {
  hud: HudSnapshot;
  engine: GameEngine | null;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onOpenDrawer: (d: ActiveDrawer) => void;
  onUseAbility: (slot: number) => void;
  onUsePotion: () => void;
  onToggleMount: () => void;
  onToggleArmy: () => void;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  engine,
  muted,
  onToggleMute,
  onPause,
  onOpenDrawer,
  onUseAbility,
  onUsePotion,
  onToggleMount,
  onToggleArmy,
}) => {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = minimapRef.current;
    if (!c || !engine) return;
    const ctx = c.getContext('2d');
    if (ctx) engine.renderMinimap(ctx, c.width, c.height);
  }, [hud.playerTileX, hud.playerTileY, hud.currentDungeonId, engine]);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const stamPct = Math.max(0, Math.min(100, (hud.stamina / Math.max(1, hud.maxStamina)) * 100));
  const manaPct = Math.max(0, Math.min(100, (hud.mana / Math.max(1, hud.maxMana)) * 100));
  const xpPct =
    hud.level >= MAX_LEVEL
      ? 100
      : hud.xpToNext > 0
      ? Math.max(0, Math.min(100, (hud.xp / hud.xpToNext) * 100))
      : 100;

  const hours = Math.floor(hud.timeOfDay);
  const mins = Math.floor((hud.timeOfDay - hours) * 60);
  const timeStr = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 md:p-4">
      {/* TOP ROW: Left Vitality Cluster | Center Boss Health Bar | Right Minimap & Controls */}
      <div className="flex items-start justify-between gap-4">
        {/* TOP-LEFT: Hero Vitality & Active Gear + Quest Tracker */}
        <motion.div
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2 }}
          className="flex flex-col gap-2 max-w-xs pointer-events-auto"
        >
          <div className="hud-glass px-3.5 py-2.5 rounded-sm min-w-[280px]">
            <div className="flex items-center justify-between gap-3 mb-2">
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-display font-bold text-xs tracking-wider text-[#c89d54] whitespace-nowrap">
                  LV {hud.level} / {MAX_LEVEL}
                </span>
                <span className="text-[11px] text-[#94a3b8]">·</span>
                <span className="font-mono-num text-xs text-[#fde047] font-semibold">
                  {formatCompact(hud.gold)}g
                </span>
              </div>
              <span className="text-[11px] text-[#cbd5e1] truncate max-w-[132px]" title={hud.equippedWeaponName}>
                {hud.equippedWeaponName}
              </span>
            </div>

            {/* HP Bar */}
            <div className="mb-1.5">
              <div className="flex justify-between text-[10px] font-mono-num text-[#f3ead8] mb-0.5">
                <span className="text-[#fca5a5] font-semibold">HP</span>
                <span>
                  {hud.hp}/{hud.maxHp}
                </span>
              </div>
              <div className="relative h-2.5 bg-[#1e1b22] border border-[#451a1a] rounded-[2px] overflow-hidden">
                <div
                  className="relative h-full bg-gradient-to-r from-[#991b1b] to-[#ef4444] bar-shimmer transition-[width] duration-150"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>

            {/* Stamina & Mana Side-by-Side */}
            <div className="grid grid-cols-2 gap-2 mb-1.5">
              <div>
                <div className="flex justify-between text-[9px] font-mono-num text-[#bbf7d0] mb-0.5">
                  <span>STA</span>
                  <span>{hud.stamina}</span>
                </div>
                <div className="h-1.5 bg-[#111c17] rounded-[2px] overflow-hidden">
                  <div
                    className="h-full bg-[#16a34a] transition-[width] duration-100"
                    style={{ width: `${stamPct}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[9px] font-mono-num text-[#bfdbfe] mb-0.5">
                  <span>MP</span>
                  <span>{hud.mana}</span>
                </div>
                <div className="h-1.5 bg-[#111726] rounded-[2px] overflow-hidden">
                  <div
                    className="h-full bg-[#2563eb] transition-[width] duration-100"
                    style={{ width: `${manaPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* XP Bar */}
            <div>
              <div className="flex justify-between text-[9px] font-mono-num text-[#cbd5e1] mb-0.5">
                <span className="text-[#eab308]">XP</span>
                <span>
                  {hud.level >= MAX_LEVEL ? 'MAX RANK' : `${formatCompact(hud.xp)} / ${formatCompact(hud.xpToNext)}`}
                </span>
              </div>
              <div className="relative h-1.5 bg-[#1e293b] rounded-[1px] overflow-hidden">
                <div
                  className="relative h-full bg-[#eab308] bar-shimmer transition-[width] duration-200"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Active Realm Server Tag (when joined via Realm Servers) */}
          {hud.activeServerName && (
            <div className="hud-glass px-3 py-1 rounded-sm text-[11px] text-[#cbd5e1] flex items-center justify-between gap-2">
              <span className="truncate font-semibold text-[#38bdf8]">{hud.activeServerName}</span>
              <span className="font-mono-num text-[#4ade80] shrink-0">
                {hud.activeServerPlayers || 1} Online
              </span>
            </div>
          )}

          {/* Minimal 2-Line Quest Tracker */}
          {hud.activeQuestTitle && (
            <button
              type="button"
              onClick={() => onOpenDrawer('quests')}
              className="text-left hud-glass hover:border-[#c89d54]/80 px-3 py-1.5 rounded-sm transition-colors cursor-pointer"
            >
              <div className="text-[11px] font-display font-bold text-[#c89d54] truncate">
                {hud.activeQuestTitle}
              </div>
              <div className="text-[11px] text-[#cbd5e1] truncate">{hud.activeQuestObj}</div>
            </button>
          )}
        </motion.div>

        {/* TOP-CENTER: Multi-Phase Boss Health Bar */}
        <AnimatePresence>
          {hud.activeBoss && (
            <motion.div
              key={hud.activeBoss.name}
              initial={{ opacity: 0, y: -14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.96 }}
              transition={{ duration: 0.2 }}
              className="hidden md:flex flex-col items-center w-full max-w-lg mx-auto bg-[#0d1117]/95 border border-[#dc2626]/70 px-5 py-2.5 rounded-sm shadow-[0_8px_30px_rgba(0,0,0,0.85)]"
            >
              <div className="w-full flex items-baseline justify-between mb-1">
                <div>
                  <span className="font-display font-bold text-base text-[#f3ead8] tracking-wide">
                    {hud.activeBoss.name}
                  </span>
                  <span className="text-xs text-[#94a3b8] ml-2">{hud.activeBoss.title}</span>
                </div>
                <div className="text-xs font-mono-num text-[#f87171] font-semibold whitespace-nowrap">
                  Phase {hud.activeBoss.phase}/{hud.activeBoss.maxPhases}
                  {hud.activeBoss.enraged ? ' · ENRAGED' : ''}
                </div>
              </div>
              <div className="w-full h-3.5 bg-[#1c1014] border border-[#7f1d1d] rounded-[2px] overflow-hidden relative">
                <div
                  className="relative h-full bg-gradient-to-r from-[#991b1b] via-[#dc2626] to-[#f97316] bar-shimmer transition-[width] duration-150"
                  style={{ width: `${Math.max(0, (hud.activeBoss.hp / hud.activeBoss.maxHp) * 100)}%` }}
                />
                {hud.activeBoss.maxPhases >= 3 && (
                  <>
                    <div className="absolute top-0 bottom-0 left-1/3 w-0.5 bg-[#090d16]" />
                    <div className="absolute top-0 bottom-0 left-2/3 w-0.5 bg-[#090d16]" />
                  </>
                )}
              </div>
              <div className="w-full flex justify-between text-[10px] font-mono-num text-[#cbd5e1] mt-1">
                <span className="uppercase">{hud.activeBoss.element}</span>
                <span>
                  {hud.activeBoss.hp} / {hud.activeBoss.maxHp}
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* TOP-RIGHT: Minimap + Region/Weather + Compact Menu Bar */}
        <motion.div
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2 }}
          className="flex flex-col items-end gap-2 pointer-events-auto"
        >
          <div className="flex items-start gap-2">
            {/* Compact Menu Icon Strip */}
            <div className="hidden sm:flex items-center gap-1 hud-glass p-1 rounded-sm">
              <HudIconBtn label="Character [Tab]" onClick={() => onOpenDrawer('character')}>
                <Shield className="w-4 h-4" />
              </HudIconBtn>
              <HudIconBtn label="Inventory [I]" onClick={() => onOpenDrawer('inventory')}>
                <Backpack className="w-4 h-4" />
              </HudIconBtn>
              <HudIconBtn label="World Map [M]" onClick={() => onOpenDrawer('map')}>
                <Compass className="w-4 h-4" />
              </HudIconBtn>
              <HudIconBtn label="Quests [J]" onClick={() => onOpenDrawer('quests')}>
                <BookOpen className="w-4 h-4" />
              </HudIconBtn>
              <HudIconBtn label="Kingdom & Army [B]" onClick={() => onOpenDrawer('kingdom')}>
                <Crown className="w-4 h-4" />
              </HudIconBtn>
              <HudIconBtn label="Bestiary & Bosses" onClick={() => onOpenDrawer('bestiary')}>
                <Skull className="w-4 h-4" />
              </HudIconBtn>
              <HudIconBtn label="Crafting [C]" onClick={() => onOpenDrawer('crafting')}>
                <Hammer className="w-4 h-4" />
              </HudIconBtn>
              <HudIconBtn label={muted ? 'Unmute Audio' : 'Mute Audio'} onClick={onToggleMute}>
                {muted ? <VolumeX className="w-4 h-4 text-[#f87171]" /> : <Volume2 className="w-4 h-4" />}
              </HudIconBtn>
              <HudIconBtn label="Pause [Esc]" onClick={onPause}>
                <Pause className="w-4 h-4" />
              </HudIconBtn>
            </div>

            {/* Live World Minimap */}
            <button
              type="button"
              onClick={() => onOpenDrawer('map')}
              aria-label="Open Full World Map"
              className="hud-glass p-1 rounded-sm cursor-pointer group hover:border-[#c89d54]/80 transition-colors"
            >
              <canvas ref={minimapRef} width={152} height={124} className="block pixelated rounded-[1px]" />
              <div className="mt-1 px-1 flex items-center justify-between gap-2 text-[10px] text-[#cbd5e1] font-mono-num">
                <span className="truncate max-w-[112px] text-[#c89d54] font-semibold">{hud.regionName}</span>
                <span className="shrink-0">{timeStr}</span>
              </div>
            </button>
          </div>

          <div className="sm:hidden flex items-center gap-1 hud-glass p-1 rounded-sm">
            <HudIconBtn label="Inventory" onClick={() => onOpenDrawer('inventory')}>
              <Backpack className="w-4 h-4" />
            </HudIconBtn>
            <HudIconBtn label="Kingdom" onClick={() => onOpenDrawer('kingdom')}>
              <Crown className="w-4 h-4" />
            </HudIconBtn>
            <HudIconBtn label="Pause" onClick={onPause}>
              <Pause className="w-4 h-4" />
            </HudIconBtn>
          </div>
        </motion.div>
      </div>

      {/* TOP-ANCHORED NOTIFICATIONS (Never obstructs center playfield) */}
      <div className="flex flex-col items-center gap-2 pointer-events-none mb-auto mt-2">
        <AnimatePresence>
          {hud.notification && (
            <motion.div
              key={hud.notification}
              initial={{ opacity: 0, y: -10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="hud-glass border border-[#c89d54]/70 px-5 py-1.5 rounded-sm text-xs md:text-sm font-display text-[#fef08a] tracking-wide"
            >
              {hud.notification}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* BOTTOM-CENTER: Interact Prompt + Compact Ability & Mount Hotbar */}
      <div className="flex flex-col items-center gap-2">
        <AnimatePresence>
          {hud.interactPrompt && (
            <motion.div
              key={hud.interactPrompt}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.14 }}
              className="hud-glass border border-[#c89d54] px-4 py-1.5 rounded-sm text-xs font-semibold text-[#fde047]"
            >
              {hud.interactPrompt}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="pointer-events-auto flex items-center gap-1.5 hud-glass px-2.5 py-1.5 rounded-sm">
          {hud.equippedAbilities.map((abId, idx) => {
            const ab = ABILITIES[abId];
            const cd = hud.abilityCooldowns[idx];
            const maxCd = hud.abilityMaxCooldowns[idx] || 5;
            const cdPct = Math.max(0, Math.min(100, (cd / maxCd) * 100));
            const shortLabel = ab ? ab.name.split(' ').slice(-1)[0] : 'Skill';
            return (
              <motion.button
                key={`${abId}_${idx}`}
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.94 }}
                transition={{ duration: 0.12 }}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onUseAbility(idx);
                }}
                title={ab ? `${ab.name} (${ab.manaCost || ab.staminaCost} cost)` : 'Ability'}
                className="relative w-13 h-11 bg-[#161c29] hover:bg-[#1f293d] border border-[#c89d54]/45 rounded-sm flex flex-col items-center justify-center cursor-pointer overflow-hidden"
              >
                <span className="text-[9px] font-mono-num text-[#94a3b8] absolute top-0.5 left-1">
                  {idx + 1}
                </span>
                <span className="mt-1" style={{ color: ab?.color || '#c89d54' }}>
                  {ab?.school === 'fire' ? (
                    <Flame className="w-4 h-4" />
                  ) : ab?.school === 'ice' ? (
                    <Snowflake className="w-4 h-4" />
                  ) : ab?.school === 'lightning' ? (
                    <Zap className="w-4 h-4" />
                  ) : ab?.school === 'shadow' || ab?.school === 'holy' ? (
                    <Sparkles className="w-4 h-4" />
                  ) : (
                    <Swords className="w-4 h-4" />
                  )}
                </span>
                <span className="text-[9px] text-[#f3ead8] whitespace-nowrap px-0.5">
                  {shortLabel}
                </span>
                {cd > 0 && (
                  <div className="absolute inset-0 bg-[#090d16]/82 flex items-center justify-center">
                    <div
                      className="absolute bottom-0 left-0 right-0 bg-[#c89d54]/20"
                      style={{ height: `${cdPct}%` }}
                    />
                    <span className="relative text-xs font-mono-num font-bold text-[#fde047]">
                      {cd.toFixed(1)}
                    </span>
                  </div>
                )}
              </motion.button>
            );
          })}

          <div className="w-px h-8 bg-[#c89d54]/25 mx-1" />

          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.94 }}
            transition={{ duration: 0.12 }}
            onClick={(e) => {
              e.currentTarget.blur();
              onUsePotion();
            }}
            className="relative w-11 h-11 bg-[#161c29] hover:bg-[#1f293d] border border-[#ef4444]/50 rounded-sm flex flex-col items-center justify-center cursor-pointer"
          >
            <span className="text-[9px] font-mono-num text-[#94a3b8] absolute top-0.5 left-1">Q</span>
            <FlaskConical className="w-4 h-4 text-[#ef4444] mt-1" />
            <span className="text-[10px] font-mono-num text-[#fca5a5] font-bold">x{hud.potionCount}</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.94 }}
            transition={{ duration: 0.12 }}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMount();
            }}
            className={`relative w-11 h-11 border rounded-sm flex flex-col items-center justify-center cursor-pointer ${
              hud.isMounted
                ? 'bg-[#c89d54]/25 border-[#c89d54] text-[#fde047]'
                : 'bg-[#161c29] hover:bg-[#1f293d] border-[#c89d54]/40 text-[#cbd5e1]'
            }`}
          >
            <span className="text-[9px] font-mono-num text-[#94a3b8] absolute top-0.5 left-1">H</span>
            <span className="text-[10px] font-semibold mt-2 whitespace-nowrap">Mount</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.94 }}
            transition={{ duration: 0.12 }}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleArmy();
            }}
            className="relative w-11 h-11 bg-[#161c29] hover:bg-[#1f293d] border border-[#3b82f6]/50 rounded-sm flex flex-col items-center justify-center cursor-pointer text-[#bfdbfe]"
          >
            <span className="text-[9px] font-mono-num text-[#94a3b8] absolute top-0.5 left-1">G</span>
            <span className="text-[10px] font-semibold mt-2 whitespace-nowrap">Army</span>
          </motion.button>
        </div>
      </div>
    </div>
  );
};

const HudIconBtn: React.FC<{ label: string; onClick: () => void; children: React.ReactNode }> = ({
  label,
  onClick,
  children,
}) => (
  <button
    type="button"
    tabIndex={-1}
    aria-label={label}
    title={label}
    onClick={(e) => {
      e.currentTarget.blur();
      onClick();
    }}
    className="w-8 h-8 flex items-center justify-center text-[#f3ead8] hover:text-[#c89d54] hover:bg-[#1a2234] rounded-sm transition-colors cursor-pointer"
  >
    {children}
  </button>
);
