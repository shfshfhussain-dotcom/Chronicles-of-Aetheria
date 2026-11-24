import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Backpack,
  BookOpen,
  Check,
  Compass,
  Crown,
  Download,
  Feather,
  Flame,
  FlaskConical,
  Gift,
  Globe,
  Hammer,
  MapPin,
  Navigation,
  Pause,
  Radiation,
  Shield,
  ShieldAlert,
  ShoppingBag,
  Skull,
  Snowflake,
  Sparkles,
  Swords,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { ABILITIES, BIOME_META } from '../game/data';
import { GameEngine } from '../game/engine';
import { MAX_LEVEL, RACE_ADVANTAGES, sanitizePlayerRace } from '../game/rules';
import { ActiveDrawer, GameWorldId, HudSnapshot, PvpKillfeedEntry } from '../game/types';
import { getWorldName } from '../game/worlds';
import { EroraSharinganIcon } from './EroraSharinganIcon';
import { useFirebase } from './FirebaseProvider';

interface GameHUDProps {
  hud: HudSnapshot;
  engine: GameEngine | null;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onOpenDrawer: (d: ActiveDrawer) => void;
  onUseAbility: (slot: number) => void;
  onUseRaceSkill?: (slot: 0 | 1 | 2) => void;
  onUsePotion: () => void;
  onToggleMount: () => void;
  onToggleArmy: () => void;
  onOpenUpdates: () => void;
  onOpenAdmin?: () => void;
  onOpenWorldAtlas: () => void;
  onOpenDailyRewards: () => void;
  onTravelWorld: (worldId: GameWorldId) => void;
  onRespondPartyInvite?: (partyId: string, accept: boolean) => void;
  onJoinKingdomMarch?: () => void;
  onDismissKingdomMarch?: () => void;
  onToggleErora?: () => void;
  onEroraTeleport?: (targetId: string) => void;
  onUseOwnerSkill?: (slot: 0 | 1 | 2) => void;
  onDevilGiantRoar?: () => void;
  onOpenGrimoire?: () => void;
  onTeleportToHeaven?: () => void;
  onTriggerHeavenInvasion?: () => void;
  onUseHeavenOneTimeZ?: () => void;
  onReturnMortal?: () => void;
  killfeed?: PvpKillfeedEntry[];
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
  onUseRaceSkill,
  onUsePotion,
  onToggleMount,
  onToggleArmy,
  onOpenUpdates,
  onOpenAdmin,
  onOpenWorldAtlas,
  onOpenDailyRewards,
  onTravelWorld,
  onRespondPartyInvite,
  onJoinKingdomMarch,
  onDismissKingdomMarch,
  onToggleErora,
  onEroraTeleport,
  onUseOwnerSkill,
  onDevilGiantRoar,
  onOpenGrimoire,
  onTeleportToHeaven,
  onTriggerHeavenInvasion,
  onUseHeavenOneTimeZ,
  onReturnMortal,
  killfeed = [],
}) => {
  const { isSuperAdmin } = useFirebase();
  const canAccessHeaven =
    isSuperAdmin || hud.roleBadge === 'admin' || (hud.activePermissions || []).includes('admin_crown');
  const minimapRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = minimapRef.current;
    if (!c || !engine) return;
    const ctx = c.getContext('2d');
    if (ctx) engine.renderMinimap(ctx, c.width, c.height);
  }, [hud.playerTileX, hud.playerTileY, hud.currentDungeonId, hud.currentWorldId, hud.isColiseum, engine]);

  const maxCap = hud.maxLevelCap || MAX_LEVEL;
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const stamPct = Math.max(0, Math.min(100, (hud.stamina / Math.max(1, hud.maxStamina)) * 100));
  const manaPct = Math.max(0, Math.min(100, (hud.mana / Math.max(1, hud.maxMana)) * 100));
  const xpPct =
    hud.level >= maxCap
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
                  LV {hud.level} / {maxCap}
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
                  {hud.level >= maxCap ? 'MAX RANK' : `${formatCompact(hud.xp)} / ${formatCompact(hud.xpToNext)}`}
                </span>
              </div>
              <div className="relative h-1.5 bg-[#1e293b] rounded-[1px] overflow-hidden">
                <div
                  className="relative h-full bg-[#eab308] bar-shimmer transition-[width] duration-200"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
            </div>

            {((hud.roleBadge && hud.roleBadge !== 'player') ||
              (hud.activePermissions && hud.activePermissions.length > 0) ||
              hud.playerRace) && (
              <div className="mt-1.5 pt-1 border-t border-[#c89d54]/20 flex flex-wrap items-center gap-1 text-[9px] font-mono-num">
                {(() => {
                  const r = RACE_ADVANTAGES[sanitizePlayerRace(hud.playerRace)];
                  return (
                    <span
                      className="px-1.5 py-0.5 rounded-[2px] uppercase font-bold border"
                      style={{
                        color: r.accentColor,
                        borderColor: `${r.accentColor}55`,
                        backgroundColor: r.badgeBg,
                      }}
                    >
                      {r.name}
                      {r.id === 'rabbit' ? ' +35% SPD' : ''}
                    </span>
                  );
                })()}
                {hud.roleBadge && hud.roleBadge !== 'player' && (
                  <span className="px-1.5 py-0.5 bg-[#78350f]/60 text-[#fde047] border border-[#fbbf24]/50 rounded-[2px] uppercase font-bold">
                    {hud.roleBadge}
                  </span>
                )}
                {hud.activePermissions?.includes('god_mode') && (
                  <span className="px-1.5 py-0.5 bg-[#14532d]/70 text-[#86efac] border border-[#22c55e]/50 rounded-[2px] font-bold">
                    GOD
                  </span>
                )}
                {hud.activePermissions?.includes('infinite_mana') && (
                  <span className="px-1.5 py-0.5 bg-[#1e3a8a]/70 text-[#93c5fd] border border-[#3b82f6]/50 rounded-[2px] font-bold">
                    INF MP
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Inferno World Unlock Prompt Banner (Lv 350+) */}
          {hud.infernoPromptReady && !hud.isColiseum && (
            <div className="hud-glass border border-[#f97316]/80 px-3 py-2 rounded-sm flex items-center justify-between gap-2 bg-[#230e08]/95">
              <div className="min-w-0">
                <div className="text-[11px] font-display font-bold text-[#fed7aa]">
                  You can go to Inferno World!
                </div>
                <div className="text-[10px] text-[#fdba74]/90">Ascended Realm Unlocked</div>
              </div>
              <button
                type="button"
                onClick={() => onTravelWorld('inferno')}
                className="px-2.5 py-1 bg-[#ea580c] hover:bg-[#f97316] text-white text-[10px] font-bold rounded-sm cursor-pointer whitespace-nowrap shrink-0"
              >
                Go Inferno World
              </button>
            </div>
          )}

          {/* Active Realm Server Tag (when joined via Realm Servers) */}
          {hud.activeServerName && (
            <div className="hud-glass px-3 py-1 rounded-sm text-[11px] text-[#cbd5e1] flex items-center justify-between gap-2">
              <span className="truncate font-semibold text-[#38bdf8]">{hud.activeServerName}</span>
              <span className="font-mono-num text-[#4ade80] shrink-0">
                {hud.activeServerPlayers || 1} Online
              </span>
            </div>
          )}

          {/* Coliseum PvP Scoreboard & Live Killfeed */}
          {hud.isColiseum && (
            <div className="hud-glass border border-[#ef4444]/55 px-3 py-2 rounded-sm space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-display font-bold text-[#fca5a5]">
                <span>IMPERIAL COLISEUM</span>
                <span className="font-mono-num text-[#fde047]">
                  K {hud.pvpKills} / D {hud.pvpDeaths}
                </span>
              </div>
              {killfeed.length > 0 && (
                <div className="space-y-0.5 pt-1 border-t border-[#ef4444]/25">
                  {killfeed.slice(0, 4).map((entry) => (
                    <div key={entry.id} className="text-[10px] font-mono-num text-[#cbd5e1] truncate">
                      <span className="text-[#fde047]">{entry.killerName}</span>
                      <span className="text-[#ef4444] mx-1">⚔</span>
                      <span className="text-[#fca5a5]">{entry.victimName}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Minimal 2-Line Quest Tracker */}
          {hud.activeQuestTitle && !hud.isColiseum && (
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

          {/* Shared Party Status Panel in HUD */}
          {hud.party && hud.party.members.length > 0 && (
            <div
              onClick={() => onOpenDrawer('party')}
              className="hud-glass border border-[#38bdf8]/45 hover:border-[#38bdf8] px-3 py-2 rounded-sm space-y-1.5 cursor-pointer transition-colors"
            >
              <div className="flex items-center justify-between text-[10px] font-display font-bold text-[#7dd3fc]">
                <span className="flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  PARTY ({hud.party.members.length}/4)
                </span>
                <span className="text-[9px] font-mono-num text-[#94a3b8]">[P] Manage</span>
              </div>
              <div className="space-y-1.5">
                {hud.party.members.map((m) => {
                  const mHpPct = Math.max(0, Math.min(100, (m.hp / Math.max(1, m.maxHp)) * 100));
                  const mMpPct = Math.max(0, Math.min(100, (m.mana / Math.max(1, m.maxMana)) * 100));
                  const kingdomLabel = BIOME_META[m.biomeId]?.name?.replace('The ', '') || 'Dawnkeep';
                  return (
                    <div key={m.id} className="space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="font-semibold text-[#f1f5f9] truncate flex items-center gap-1">
                          {m.isLeader && <Crown className="w-2.5 h-2.5 text-[#fde047] shrink-0" />}
                          <span className="truncate max-w-[100px]">{m.name}</span>
                          <span className="text-[#94a3b8] font-mono-num">Lv{m.level}</span>
                        </span>
                        <span className="text-[9px] text-[#38bdf8] truncate max-w-[95px] flex items-center gap-0.5">
                          <MapPin className="w-2.5 h-2.5 shrink-0" />
                          {kingdomLabel}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <div className="col-span-2 h-1 bg-[#1e1b22] rounded-full overflow-hidden">
                          <div className="h-full bg-[#ef4444]" style={{ width: `${mHpPct}%` }} />
                        </div>
                        <div className="h-1 bg-[#111726] rounded-full overflow-hidden">
                          <div className="h-full bg-[#3b82f6]" style={{ width: `${mMpPct}%` }} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Active Personal Guard Badge (Bound with [E]) */}
          {hud.activeGuardName && (
            <div className="hud-glass border border-[#fde047]/65 px-3 py-1.5 rounded-sm space-y-1">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-display font-bold text-[#fde047] flex items-center gap-1">
                  <Shield className="w-3 h-3" />
                  GUARD · {hud.activeGuardName}
                </span>
                <span className="text-[9px] font-mono-num uppercase text-[#94a3b8]">
                  {hud.activeGuardRace} · [E] Dismiss
                </span>
              </div>
              <div className="h-1 bg-[#1e1b22] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#4ade80] transition-[width] duration-150"
                  style={{
                    width: `${Math.max(0, Math.min(100, (hud.activeGuardHp / Math.max(1, hud.activeGuardMaxHp)) * 100))}%`,
                  }}
                />
              </div>
            </div>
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
              <HudIconBtn label="Grimoire Books [BK]" onClick={onOpenGrimoire || (() => {})}>
                <Feather className="w-4 h-4 text-amber-300" />
              </HudIconBtn>
              <HudIconBtn label="Pixel Store [U]" onClick={() => onOpenDrawer('store')}>
                <ShoppingBag className="w-4 h-4 text-[#fde047]" />
              </HudIconBtn>
              <HudIconBtn label="Bestiary & Bosses" onClick={() => onOpenDrawer('bestiary')}>
                <Skull className="w-4 h-4" />
              </HudIconBtn>
              <HudIconBtn label="Crafting [V / C]" onClick={() => onOpenDrawer('crafting')}>
                <Hammer className="w-4 h-4" />
              </HudIconBtn>
              <HudIconBtn
                label="Party & March [P]"
                onClick={() => onOpenDrawer('party')}
                className={hud.pendingPartyInvites.length > 0 ? 'relative ring-2 ring-[#38bdf8] animate-pulse' : 'relative'}
              >
                <Users className={`w-4 h-4 ${hud.party ? 'text-[#38bdf8]' : ''}`} />
                {hud.party && (
                  <span className="absolute -top-1 -right-1 px-1 min-w-[14px] h-[14px] bg-[#0284c7] text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                    {hud.party.members.length}
                  </span>
                )}
              </HudIconBtn>
              <HudIconBtn label="Ascended Worlds Atlas" onClick={onOpenWorldAtlas}>
                <Globe className="w-4 h-4 text-[#f97316]" />
              </HudIconBtn>
              <HudIconBtn
                label="Daily Login Rewards"
                onClick={onOpenDailyRewards}
                className={hud.dailyRewardAvailable ? 'relative ring-2 ring-yellow-400 animate-pulse' : ''}
              >
                <Gift className="w-4 h-4 text-yellow-400" />
                {hud.dailyRewardAvailable && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-yellow-400 rounded-full animate-ping" />
                )}
              </HudIconBtn>
              <HudIconBtn label="Game Updates" onClick={onOpenUpdates}>
                <Download className="w-4 h-4 text-[#38bdf8]" />
              </HudIconBtn>
              {isSuperAdmin && onOpenAdmin && (
                <HudIconBtn label="Super Admin Panel" onClick={onOpenAdmin}>
                  <ShieldAlert className="w-4 h-4 text-[#fbbf24]" />
                </HudIconBtn>
              )}
              {canAccessHeaven && onTeleportToHeaven && hud.currentWorldId !== 'heaven' && (
                <HudIconBtn
                  label="Teleport to Void (White-Gold Heaven)"
                  onClick={onTeleportToHeaven}
                  className="bg-[#fef9c3]/15 border border-[#fde047]/60"
                >
                  <Sparkles className="w-4 h-4 text-[#fef08a]" />
                </HudIconBtn>
              )}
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
            <HudIconBtn label="Worlds" onClick={onOpenWorldAtlas}>
              <Globe className="w-4 h-4 text-[#f97316]" />
            </HudIconBtn>
            <HudIconBtn label="Party" onClick={() => onOpenDrawer('party')}>
              <Users className={`w-4 h-4 ${hud.party ? 'text-[#38bdf8]' : ''}`} />
            </HudIconBtn>
            <HudIconBtn label="Store" onClick={() => onOpenDrawer('store')}>
              <ShoppingBag className="w-4 h-4 text-[#fde047]" />
            </HudIconBtn>
            <HudIconBtn label="Inventory" onClick={() => onOpenDrawer('inventory')}>
              <Backpack className="w-4 h-4" />
            </HudIconBtn>
            <HudIconBtn label="Kingdom" onClick={() => onOpenDrawer('kingdom')}>
              <Crown className="w-4 h-4" />
            </HudIconBtn>
            {isSuperAdmin && onOpenAdmin && (
              <HudIconBtn label="Admin Panel" onClick={onOpenAdmin}>
                <ShieldAlert className="w-4 h-4 text-[#fbbf24]" />
              </HudIconBtn>
            )}
            {canAccessHeaven && onTeleportToHeaven && hud.currentWorldId !== 'heaven' && (
              <HudIconBtn label="Void Heaven" onClick={onTeleportToHeaven}>
                <Sparkles className="w-4 h-4 text-[#fef08a]" />
              </HudIconBtn>
            )}
            <HudIconBtn label="Pause" onClick={onPause}>
              <Pause className="w-4 h-4" />
            </HudIconBtn>
          </div>

          {/* Floating Erora Sharingan Quick Player Radar (When Erora Sight Active) */}
          {isSuperAdmin && hud.eroraActive && (
            <div className="hud-glass border border-[#dc2626]/75 bg-[#19090d]/95 p-2.5 rounded-sm w-64 space-y-1.5">
              <div className="flex items-center justify-between border-b border-[#dc2626]/40 pb-1">
                <span className="flex items-center gap-1.5 text-[11px] font-display font-bold text-[#fca5a5]">
                  <EroraSharinganIcon size={15} active />
                  ERORA SIGHT ({hud.eroraTargets.length})
                </span>
                {onToggleErora && (
                  <button
                    type="button"
                    onClick={onToggleErora}
                    className="text-[10px] text-[#94a3b8] hover:text-white cursor-pointer"
                  >
                    [X] Hide
                  </button>
                )}
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1">
                {hud.eroraTargets.length === 0 ? (
                  <div className="text-[10px] text-[#94a3b8]">No active targets located.</div>
                ) : (
                  hud.eroraTargets.slice(0, 6).map((tgt) => (
                    <div
                      key={tgt.id}
                      className="flex items-center justify-between gap-2 text-[10px] bg-[#0b0e14]/85 px-2 py-1 rounded-sm border border-[#334155]"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#f3ead8] truncate">
                          {tgt.name} <span className="text-[#fde047]">Lv{tgt.level}</span>
                        </div>
                        <div className="text-[9px] text-[#94a3b8] truncate">
                          {tgt.worldId === hud.currentWorldId ? `${tgt.distanceTiles}m` : getWorldName(tgt.worldId)} · ({tgt.tileX},{tgt.tileY})
                        </div>
                      </div>
                      {onEroraTeleport && (
                        <button
                          type="button"
                          onClick={() => onEroraTeleport(tgt.id)}
                          className="px-2 py-0.5 bg-[#dc2626] hover:bg-[#ef4444] text-white text-[9px] font-bold rounded-sm cursor-pointer shrink-0"
                        >
                          Warp
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </motion.div>
      </div>

      {/* TOP-ANCHORED NOTIFICATIONS (Never obstructs center playfield) */}
      <div className="flex flex-col items-center gap-2 pointer-events-none mb-auto mt-2">
        {/* VOID · WHITE-GOLD HEAVEN SANCTUARY BANNER */}
        {hud.isHeavenWorld && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            data-testid="heaven-sanctuary-banner"
            className="pointer-events-auto px-4 py-2 rounded-sm border-2 border-[#eab308] bg-gradient-to-r from-[#fffef5]/95 via-[#fef9c3]/95 to-[#fffef5]/95 text-[#451a03] shadow-[0_4px_24px_rgba(234,179,8,0.45)] flex flex-wrap items-center justify-center gap-3 max-w-3xl"
          >
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-[#ca8a04] shrink-0" />
              <div className="text-xs font-display font-extrabold tracking-wide text-[#713f12]">
                VOID · WHITE-GOLD HEAVEN
              </div>
              <span className="px-1.5 py-0.5 text-[10px] font-mono-num font-bold bg-[#eab308]/25 border border-[#ca8a04]/50 rounded-sm text-[#854d0e]">
                {hud.heavenGuardsAlive ?? 0} Royal Guards
              </span>
              {hud.isSittingOnThrone && (
                <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#166534] text-white rounded-sm">
                  ON GOLDEN THRONE
                </span>
              )}
            </div>

            <div className="h-4 w-px bg-[#ca8a04]/35 hidden sm:block" />

            {hud.heavenInvasionState === 'active' ? (
              <div className="flex items-center gap-2 text-xs font-bold text-[#b91c1c] animate-pulse">
                <Flame className="w-4 h-4 text-[#dc2626]" />
                <span>
                  DEVIL SIEGE! {hud.heavenDevilsAlive ?? 0} Devils · {hud.heavenInvasionTimeLeft ?? 0}s
                </span>
              </div>
            ) : hud.heavenOneTimeZReady ? (
              <button
                type="button"
                data-testid="heaven-one-time-z-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onUseHeavenOneTimeZ?.();
                }}
                className="px-3 py-1 bg-gradient-to-r from-[#dc2626] via-[#b91c1c] to-[#eab308] hover:brightness-110 text-white font-display font-extrabold text-xs tracking-wider rounded-sm border border-[#fef08a] shadow-lg animate-pulse cursor-pointer flex items-center gap-1.5"
              >
                <Zap className="w-3.5 h-3.5 text-[#fef08a]" />
                <span>PRESS [Z] · ONE-TIME PURGE ALL DEVILS</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 text-[11px] font-mono-num font-bold text-[#854d0e]">
                <span>
                  Devil Attack in{' '}
                  {String(Math.floor((hud.heavenInvasionCountdown ?? 300) / 60)).padStart(2, '0')}:
                  {String((hud.heavenInvasionCountdown ?? 300) % 60).padStart(2, '0')}
                </span>
                {onTriggerHeavenInvasion && (
                  <button
                    type="button"
                    data-testid="heaven-trigger-invasion-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onTriggerHeavenInvasion();
                    }}
                    className="px-2 py-0.5 bg-[#991b1b] hover:bg-[#b91c1c] text-white text-[10px] font-bold rounded-sm cursor-pointer"
                  >
                    Launch Devil Attack
                  </button>
                )}
              </div>
            )}

            {onReturnMortal && (
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onReturnMortal();
                }}
                className="px-2 py-0.5 bg-[#451a03]/15 hover:bg-[#451a03]/25 border border-[#854d0e]/40 text-[#713f12] text-[10px] font-bold rounded-sm cursor-pointer"
              >
                Leave Heaven
              </button>
            )}
          </motion.div>
        )}

        {/* Coordinated Kingdom March Banner */}
        <AnimatePresence>
          {hud.activePartyRally && (
            <motion.div
              key={hud.activePartyRally.initiatedAt}
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="pointer-events-auto hud-glass border border-[#38bdf8] bg-[#0c233a]/95 px-4 py-2 rounded-sm flex items-center gap-3 shadow-lg"
            >
              <Navigation className="w-4 h-4 text-[#fde047] animate-pulse shrink-0" />
              <div className="text-xs text-[#f1f5f9]">
                <span className="font-bold text-[#7dd3fc]">Kingdom March:</span>{' '}
                {hud.activePartyRally.leaderName} rallied to{' '}
                <strong className="text-[#fef08a]">{hud.activePartyRally.targetKingdom}</strong>
              </div>
              {onJoinKingdomMarch && (
                <button
                  type="button"
                  onClick={onJoinKingdomMarch}
                  className="px-2.5 py-1 bg-[#16a34a] hover:bg-[#22c55e] text-white text-[11px] font-bold rounded-sm cursor-pointer transition"
                >
                  Join March
                </button>
              )}
              {onDismissKingdomMarch && (
                <button
                  type="button"
                  onClick={onDismissKingdomMarch}
                  className="p-1 text-[#94a3b8] hover:text-white cursor-pointer"
                  title="Dismiss"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Incoming Party Invites */}
        <AnimatePresence>
          {hud.pendingPartyInvites.length > 0 && (
            <motion.div
              key={hud.pendingPartyInvites[0].partyId}
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="pointer-events-auto hud-glass border border-[#c89d54] bg-[#171c28]/95 px-4 py-2 rounded-sm flex items-center gap-3 shadow-lg"
            >
              <Users className="w-4 h-4 text-[#fde047] shrink-0" />
              <div className="text-xs text-[#f1f5f9]">
                <strong>{hud.pendingPartyInvites[0].fromName}</strong> (Lv {hud.pendingPartyInvites[0].fromLevel}) invites you to party in{' '}
                <span className="text-[#7dd3fc]">{hud.pendingPartyInvites[0].targetKingdom}</span>
              </div>
              {onRespondPartyInvite && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onRespondPartyInvite(hud.pendingPartyInvites[0].partyId, true)}
                    className="px-2 py-1 bg-[#16a34a] hover:bg-[#22c55e] text-white text-[11px] font-bold rounded-sm cursor-pointer flex items-center gap-1"
                  >
                    <Check className="w-3 h-3" /> Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => onRespondPartyInvite(hud.pendingPartyInvites[0].partyId, false)}
                    className="px-2 py-1 bg-[#7f1d1d] hover:bg-[#991b1b] text-[#fca5a5] text-[11px] font-bold rounded-sm cursor-pointer flex items-center gap-1"
                  >
                    <X className="w-3 h-3" /> Decline
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {hud.ownerKillBanner && (
            <motion.div
              key={`owner-banner-${hud.ownerKillBanner.id}`}
              initial={{ opacity: 0, scale: 0.85, y: -12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: -10 }}
              transition={{ duration: 0.22 }}
              className={`px-6 py-3 rounded-sm border-2 shadow-2xl text-center ${
                hud.ownerKillBanner.style === 'scary'
                  ? 'bg-[#090205]/92 border-[#dc2626] shadow-[0_0_32px_rgba(220,38,38,0.65)]'
                  : 'bg-[#120709]/92 border-[#f97316] shadow-[0_0_32px_rgba(249,115,22,0.55)]'
              }`}
            >
              {hud.ownerKillBanner.style === 'scary' ? (
                <>
                  <div className="font-scary text-lg md:text-2xl text-[#ef4444] uppercase">
                    {hud.ownerKillBanner.title}
                  </div>
                  <div className="mt-1 text-xs font-semibold text-[#fca5a5] tracking-wider uppercase">
                    {hud.ownerKillBanner.subtitle}
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-center gap-2 font-display font-extrabold text-sm md:text-base text-[#fef08a] tracking-wider">
                    <Radiation className="w-5 h-5 text-[#f97316] animate-spin" />
                    <span>{hud.ownerKillBanner.title}</span>
                  </div>
                  {hud.ownerKillBanner.stats && (
                    <div className="mt-2 grid grid-cols-3 gap-2 text-xs font-mono-num">
                      <div className="bg-[#1b1014] border border-[#ef4444]/40 px-2.5 py-1 rounded-sm">
                        <div className="text-[10px] text-[#fca5a5]">ENEMIES</div>
                        <div className="text-sm font-bold text-[#fef08a]">
                          {hud.ownerKillBanner.stats.enemies}
                        </div>
                      </div>
                      <div className="bg-[#1b1014] border border-[#c084fc]/40 px-2.5 py-1 rounded-sm">
                        <div className="text-[10px] text-[#d8b4fe]">BOTS</div>
                        <div className="text-sm font-bold text-[#fef08a]">
                          {hud.ownerKillBanner.stats.bots}
                        </div>
                      </div>
                      <div className="bg-[#1b1014] border border-[#38bdf8]/40 px-2.5 py-1 rounded-sm">
                        <div className="text-[10px] text-[#7dd3fc]">PLAYERS</div>
                        <div className="text-sm font-bold text-[#fef08a]">
                          {hud.ownerKillBanner.stats.players}
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>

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

      {/* RIGHT-SIDE OWNER EXCLUSIVE SKILLS PANEL (shfshfhussain@gmail.com ONLY — NOT on bottom hotbar) */}
      {isSuperAdmin && (
        <motion.div
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2 }}
          data-testid="owner-right-skills-panel"
          className="fixed right-3 md:right-4 top-1/2 -translate-y-1/2 z-20 pointer-events-auto flex flex-col items-center gap-2 hud-glass border border-[#a855f7]/70 bg-[#0b0614]/92 p-2 rounded-sm shadow-[0_0_24px_rgba(168,85,247,0.32)]"
        >
          <div className="text-[9px] font-display font-bold uppercase tracking-widest text-[#d8b4fe] border-b border-[#a855f7]/35 pb-1 w-full text-center">
            Owner
          </div>

          {/* 1. JUSTICE [K] */}
          {(() => {
            const cd = hud.ownerSkillCooldowns?.[0] ?? 0;
            const maxCd = hud.ownerSkillMaxCooldowns?.[0] || 5;
            const cdPct = Math.max(0, Math.min(100, (cd / maxCd) * 100));
            const holding = (hud.justiceGrabRemaining ?? 0) > 0;
            return (
              <motion.button
                type="button"
                data-testid="owner-skill-justice"
                whileHover={{ x: -2 }}
                whileTap={{ scale: 0.94 }}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onUseOwnerSkill?.(0);
                }}
                title="Justice [K] — Lock enemy/bot/player by neck on arm, then Right-Click to destroy"
                className={`relative w-14 h-14 rounded-sm border flex flex-col items-center justify-center cursor-pointer overflow-hidden transition-colors ${
                  holding
                    ? 'bg-[#450a0a]/90 border-[#ef4444] ring-2 ring-[#ef4444]/70 animate-pulse'
                    : 'bg-[#120b20] hover:bg-[#1e1136] border-[#c084fc]/70'
                }`}
              >
                <span className="text-[9px] font-mono-num font-bold text-[#e9d5ff] absolute top-0.5 left-1">
                  K
                </span>
                <Skull className={`w-5 h-5 mt-1 ${holding ? 'text-[#f87171]' : 'text-[#c084fc]'}`} />
                <span className="text-[9px] font-bold text-[#f3e8ff] mt-0.5">
                  {holding ? 'RMB!' : 'Justice'}
                </span>
                {cd > 0 && !holding && (
                  <div className="absolute inset-0 bg-[#07030e]/85 flex items-center justify-center">
                    <div
                      className="absolute bottom-0 left-0 right-0 bg-[#a855f7]/25"
                      style={{ height: `${cdPct}%` }}
                    />
                    <span className="relative text-xs font-mono-num font-bold text-[#e9d5ff]">
                      {cd.toFixed(1)}
                    </span>
                  </div>
                )}
              </motion.button>
            );
          })()}

          {/* 2. NUKE [L] */}
          {(() => {
            const cd = hud.ownerSkillCooldowns?.[1] ?? 0;
            const maxCd = hud.ownerSkillMaxCooldowns?.[1] || 10;
            const cdPct = Math.max(0, Math.min(100, (cd / maxCd) * 100));
            return (
              <motion.button
                type="button"
                data-testid="owner-skill-nuke"
                whileHover={{ x: -2 }}
                whileTap={{ scale: 0.94 }}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onUseOwnerSkill?.(1);
                }}
                title="Nuke [L] — Massive world explosion showing Enemies, Bots & Players killed"
                className="relative w-14 h-14 bg-[#1c0c09] hover:bg-[#33130c] border border-[#f97316]/80 rounded-sm flex flex-col items-center justify-center cursor-pointer overflow-hidden"
              >
                <span className="text-[9px] font-mono-num font-bold text-[#fed7aa] absolute top-0.5 left-1">
                  L
                </span>
                <Radiation className="w-5 h-5 text-[#fb923c] mt-1" />
                <span className="text-[9px] font-bold text-[#fef08a] mt-0.5">Nuke</span>
                {cd > 0 && (
                  <div className="absolute inset-0 bg-[#090d16]/85 flex items-center justify-center">
                    <div
                      className="absolute bottom-0 left-0 right-0 bg-[#f97316]/25"
                      style={{ height: `${cdPct}%` }}
                    />
                    <span className="relative text-xs font-mono-num font-bold text-[#fed7aa]">
                      {cd.toFixed(1)}
                    </span>
                  </div>
                )}
              </motion.button>
            );
          })()}

          {/* 3. DEVIL GIANT [O] */}
          {(() => {
            const cd = hud.ownerSkillCooldowns?.[2] ?? 0;
            const maxCd = hud.ownerSkillMaxCooldowns?.[2] || 20;
            const cdPct = Math.max(0, Math.min(100, (cd / maxCd) * 100));
            const giantOn = Boolean(hud.devilGiantActive);
            const rem = hud.devilGiantRemaining ?? 0;
            return (
              <motion.button
                type="button"
                data-testid="owner-skill-devil-giant"
                whileHover={{ x: -2 }}
                whileTap={{ scale: 0.94 }}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onUseOwnerSkill?.(2);
                }}
                title="Devil Giant [O] — Transform into towering Devil Giant with tremor footsteps & Roar"
                className={`relative w-14 h-14 rounded-sm border flex flex-col items-center justify-center cursor-pointer overflow-hidden ${
                  giantOn
                    ? 'bg-[#450a0a]/95 border-[#ef4444] ring-2 ring-[#dc2626]/75'
                    : 'bg-[#1a080d] hover:bg-[#2d0c14] border-[#dc2626]/80'
                }`}
              >
                <span className="text-[9px] font-mono-num font-bold text-[#fca5a5] absolute top-0.5 left-1">
                  O
                </span>
                <Flame className={`w-5 h-5 mt-1 ${giantOn ? 'text-[#fde047] animate-pulse' : 'text-[#ef4444]'}`} />
                <span className="text-[9px] font-bold text-[#fecaca] mt-0.5 leading-tight text-center">
                  {giantOn ? `${rem.toFixed(0)}s` : 'D.Giant'}
                </span>
                {cd > 0 && !giantOn && (
                  <div className="absolute inset-0 bg-[#090d16]/85 flex items-center justify-center">
                    <div
                      className="absolute bottom-0 left-0 right-0 bg-[#dc2626]/25"
                      style={{ height: `${cdPct}%` }}
                    />
                    <span className="relative text-xs font-mono-num font-bold text-[#fca5a5]">
                      {cd.toFixed(1)}
                    </span>
                  </div>
                )}
              </motion.button>
            );
          })()}

          {/* Contextual DEVIL GIANT ROAR [Y] */}
          {hud.devilGiantActive && (
            <motion.button
              type="button"
              data-testid="owner-skill-devil-roar"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              whileHover={{ x: -2 }}
              whileTap={{ scale: 0.94 }}
              onClick={(e) => {
                e.currentTarget.blur();
                onDevilGiantRoar?.();
              }}
              title="Devil Giant Roar [Y] — Unleash earth-shaking sonic roar"
              className="relative w-14 h-12 bg-[#7f1d1d] hover:bg-[#991b1b] border border-[#fde047]/80 rounded-sm flex flex-col items-center justify-center cursor-pointer overflow-hidden"
            >
              <span className="text-[9px] font-mono-num font-bold text-[#fef08a] absolute top-0.5 left-1">
                Y
              </span>
              <Volume2 className="w-4 h-4 text-[#fef08a] mt-1" />
              <span className="text-[9px] font-extrabold text-[#fef08a]">ROAR</span>
              {(hud.devilGiantRoarCooldown ?? 0) > 0 && (
                <div className="absolute inset-0 bg-[#090d16]/80 flex items-center justify-center">
                  <span className="text-[11px] font-mono-num font-bold text-[#fef08a]">
                    {(hud.devilGiantRoarCooldown ?? 0).toFixed(1)}
                  </span>
                </div>
              )}
            </motion.button>
          )}
          {/* Contextual HEAVEN ONE-TIME [Z] PURGE */}
          {hud.heavenOneTimeZReady && (
            <motion.button
              type="button"
              data-testid="owner-skill-heaven-z"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              whileHover={{ x: -2 }}
              whileTap={{ scale: 0.94 }}
              onClick={(e) => {
                e.currentTarget.blur();
                onUseHeavenOneTimeZ?.();
              }}
              title="Heaven One-Time [Z] — Smite & Annihilate all invading Devils in White-Gold Heaven"
              className="relative w-14 h-14 bg-gradient-to-b from-[#fef9c3] to-[#eab308] hover:brightness-105 border-2 border-white rounded-sm flex flex-col items-center justify-center cursor-pointer shadow-[0_0_20px_rgba(250,204,21,0.75)] animate-pulse"
            >
              <span className="text-[9px] font-mono-num font-bold text-[#713f12] absolute top-0.5 left-1">
                Z
              </span>
              <Zap className="w-5 h-5 text-[#713f12] mt-1" />
              <span className="text-[9px] font-extrabold text-[#451a03] leading-tight text-center">
                1x PURGE
              </span>
            </motion.button>
          )}
        </motion.div>
      )}

      {/* Standalone Admin One-Time [Z] Purge Button (for non-SuperAdmin Admins in Heaven) */}
      {!isSuperAdmin && canAccessHeaven && hud.heavenOneTimeZReady && (
        <motion.button
          type="button"
          data-testid="admin-skill-heaven-z"
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          onClick={(e) => {
            e.currentTarget.blur();
            onUseHeavenOneTimeZ?.();
          }}
          className="fixed right-3 md:right-4 top-1/2 -translate-y-1/2 z-20 pointer-events-auto w-16 h-16 bg-gradient-to-b from-[#fef9c3] to-[#eab308] border-2 border-white rounded-sm flex flex-col items-center justify-center cursor-pointer shadow-[0_0_24px_rgba(250,204,21,0.85)] animate-pulse"
        >
          <span className="text-[10px] font-mono-num font-bold text-[#713f12] absolute top-0.5 left-1">Z</span>
          <Zap className="w-6 h-6 text-[#713f12] mt-1" />
          <span className="text-[9px] font-extrabold text-[#451a03] text-center">1x PURGE</span>
        </motion.button>
      )}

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
              className={`hud-glass px-4 py-1.5 rounded-sm text-xs font-semibold ${
                (hud.sharkGrabRemaining ?? 0) > 0 || (hud.justiceGrabRemaining ?? 0) > 0
                  ? 'border-2 border-[#ef4444] bg-[#3b0a0a]/90 text-[#fecaca]'
                  : 'border border-[#c89d54] text-[#fde047]'
              }`}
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

          {/* Race Bloodline Skill Hotbar Slots */}
          {(() => {
            const race = sanitizePlayerRace(hud.playerRace);
            const raceMeta = RACE_ADVANTAGES[race];
            return raceMeta.skills.map((sk, idx) => {
              const slotIdx = (idx === 0 ? 0 : idx === 1 ? 1 : 2) as 0 | 1 | 2;
              const cd = hud.raceSkillCooldowns?.[slotIdx] ?? 0;
              const maxCd = hud.raceSkillMaxCooldowns?.[slotIdx] || sk.cooldown || 8;
              const cdPct = Math.max(0, Math.min(100, (cd / maxCd) * 100));
              const activeSec =
                race === 'human' && slotIdx === 1
                  ? hud.raceActiveTimers?.lightningRain || 0
                  : race === 'rabbit'
                  ? hud.raceActiveTimers?.rabbitShock || 0
                  : race === 'shark'
                  ? hud.sharkGrabRemaining || 0
                  : race === 'devil' && slotIdx === 0
                  ? hud.raceActiveTimers?.deathHole || 0
                  : 0;
              const keyChar =
                race === 'human'
                  ? slotIdx === 0
                    ? 'R'
                    : 'Z'
                  : race === 'rabbit'
                  ? 'R'
                  : race === 'shark'
                  ? 'T'
                  : race === 'devil'
                  ? slotIdx === 0
                    ? 'C'
                    : slotIdx === 1
                    ? 'N'
                    : 'V'
                  : 'R';
              const shortText =
                sk.id === 'heaven_birds'
                  ? 'Birds'
                  : sk.id === 'lightning_rain'
                  ? 'L.Rain'
                  : sk.id === 'blue_shockwave'
                  ? 'B.Shock'
                  : sk.id === 'shark_grab'
                  ? 'Catch'
                  : sk.id === 'devil_gate'
                  ? 'D.Gate'
                  : sk.id === 'inferno_teleport'
                  ? 'Inferno'
                  : 'D.Hole';
              return (
                <motion.button
                  key={sk.id}
                  type="button"
                  data-testid={`race-skill-btn-${sk.id}`}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.94 }}
                  transition={{ duration: 0.12 }}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onUseRaceSkill?.(slotIdx);
                  }}
                  title={`${raceMeta.name} Skill · ${sk.name} [${sk.keyHint}]`}
                  className="relative w-13 h-11 rounded-sm border flex flex-col items-center justify-center cursor-pointer overflow-hidden"
                  style={{
                    backgroundColor: activeSec > 0 ? raceMeta.badgeBg : '#141925',
                    borderColor: activeSec > 0 ? raceMeta.accentColor : `${raceMeta.accentColor}88`,
                  }}
                >
                  <span
                    className="text-[9px] font-mono-num font-bold absolute top-0.5 left-1"
                    style={{ color: raceMeta.accentColor }}
                  >
                    {keyChar}
                  </span>
                  <span className="mt-1" style={{ color: raceMeta.accentColor }}>
                    {sk.id === 'heaven_birds' ? (
                      <Feather className="w-4 h-4" />
                    ) : sk.id === 'lightning_rain' || sk.id === 'blue_shockwave' ? (
                      <Zap className="w-4 h-4" />
                    ) : (
                      <Skull className="w-4 h-4" />
                    )}
                  </span>
                  <span className="text-[9px] font-semibold text-[#f3ead8] whitespace-nowrap px-0.5">
                    {activeSec > 0 ? `${activeSec.toFixed(1)}s` : shortText}
                  </span>
                  {cd > 0 && activeSec <= 0 && (
                    <div className="absolute inset-0 bg-[#090d16]/82 flex items-center justify-center">
                      <div
                        className="absolute bottom-0 left-0 right-0 opacity-25"
                        style={{ height: `${cdPct}%`, backgroundColor: raceMeta.accentColor }}
                      />
                      <span className="relative text-xs font-mono-num font-bold text-[#fde047]">
                        {cd.toFixed(1)}
                      </span>
                    </div>
                  )}
                </motion.button>
              );
            });
          })()}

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

          {isSuperAdmin && onToggleErora && (
            <motion.button
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.94 }}
              transition={{ duration: 0.12 }}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleErora();
              }}
              title="Erora · Uchiha Sharingan Player Sight & Teleport [X]"
              className={`relative w-12 h-11 border rounded-sm flex flex-col items-center justify-center cursor-pointer ${
                hud.eroraActive
                  ? 'bg-[#7f1d1d]/80 border-[#ef4444] text-[#fecaca]'
                  : 'bg-[#1a0b0e] hover:bg-[#311017] border-[#dc2626]/65 text-[#fca5a5]'
              }`}
            >
              <span className="text-[9px] font-mono-num text-[#fca5a5] absolute top-0.5 left-1">X</span>
              <EroraSharinganIcon size={18} active={hud.eroraActive} className="mt-1" />
              <span className="text-[9px] font-bold tracking-tight">Erora</span>
            </motion.button>
          )}
        </div>
      </div>
    </div>
  );
};

const HudIconBtn: React.FC<{ label: string; onClick: () => void; children: React.ReactNode; className?: string }> = ({
  label,
  onClick,
  children,
  className = '',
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
    className={`w-8 h-8 flex items-center justify-center text-[#f3ead8] hover:text-[#c89d54] hover:bg-[#1a2234] rounded-sm transition-colors cursor-pointer ${className}`}
  >
    {children}
  </button>
);
