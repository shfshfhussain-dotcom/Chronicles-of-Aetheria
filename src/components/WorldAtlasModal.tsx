import React from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Compass, Crown, Flame, Lock, MapPin, Skull, Sparkles, X } from 'lucide-react';
import { ASCENDED_WORLDS, isHeavenWorldAuthorized, isWorldUnlocked } from '../game/worlds';
import { GameWorldId } from '../game/types';

interface WorldAtlasModalProps {
  currentWorldId: GameWorldId;
  level: number;
  defeatedBosses: string[];
  unlockedWorlds: GameWorldId[];
  activePermissions: string[];
  roleBadge?: string;
  isSuperAdmin?: boolean;
  onSelectWorld: (worldId: GameWorldId) => void;
  onClose: () => void;
}

export const WorldAtlasModal: React.FC<WorldAtlasModalProps> = ({
  currentWorldId,
  level,
  defeatedBosses,
  unlockedWorlds,
  activePermissions,
  roleBadge,
  isSuperAdmin = false,
  onSelectWorld,
  onClose,
}) => {
  const canAccessHeaven = isHeavenWorldAuthorized(roleBadge, activePermissions, isSuperAdmin);

  const worldIds: ('inferno' | 'abyss' | 'celestial' | 'chaos' | 'heaven')[] = canAccessHeaven
    ? ['inferno', 'abyss', 'celestial', 'chaos', 'heaven']
    : ['inferno', 'abyss', 'celestial', 'chaos'];

  const worlds = [
    {
      id: 'mortal' as GameWorldId,
      name: 'Aetheria (Mortal Kingdoms)',
      subtitle: 'Lv 1–350 · 7 Biomes & Dawnkeep Capital',
      diff: '1.0x',
      xp: '1.0x',
      cap: 350,
      req: 'Starting Realm',
      color: '#c89d54',
      places: ['Dawnkeep Citadel', 'Elderwood Sanctuary', 'Dreadspire Fortress', 'Frosthold Citadel', 'Dragon Caldera'],
      description: 'The home continent of seven kingdoms. Reach Level 350 here to unlock Inferno World.',
    },
    ...worldIds.map((wid) => {
      const w = ASCENDED_WORLDS[wid];
      return {
        id: w.id as GameWorldId,
        name: w.name,
        subtitle: w.subtitle,
        diff: `${w.difficultyMult}x`,
        xp: `${w.xpMult}x`,
        cap: w.maxLevelCap,
        req:
          wid === 'heaven'
            ? 'Admin & Owner Exclusive'
            : w.requiredBossId
            ? `Lv ${w.unlockLevel} or defeat preceding Realm Boss`
            : `Reach Level ${w.unlockLevel}`,
        color: wid === 'heaven' ? '#facc15' : w.themeColor,
        places: w.places.map((p) => `${p.name} (Lv ${p.recommendedLevel})`),
        description: w.description,
      };
    }),
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.2 }}
        className="ornate-panel w-full max-w-4xl max-h-[86vh] rounded-sm flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#121824] border-b border-[#c89d54]/35">
          <div className="flex items-center gap-2.5">
            <Compass className="w-5 h-5 text-[#fde047]" />
            <div>
              <h2 className="font-display font-bold text-lg text-[#f3ead8]">
                Dimensional World Atlas
              </h2>
              <p className="text-[11px] text-[#94a3b8]">
                Ascend beyond Level 350 into Inferno World and the 3 Higher Realms up to Level 800
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close World Atlas"
            onClick={onClose}
            className="p-1.5 text-[#94a3b8] hover:text-[#f3ead8] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3.5">
          {worlds.map((w) => {
            const unlocked =
              w.id === 'heaven'
                ? canAccessHeaven
                : isWorldUnlocked(
                    w.id,
                    level,
                    defeatedBosses,
                    unlockedWorlds,
                    activePermissions
                  );
            const isCurrent = currentWorldId === w.id;
            const isHeaven = w.id === 'heaven';
            return (
              <div
                key={w.id}
                className={`border p-4 rounded-sm flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  isHeaven ? 'bg-gradient-to-r from-[#221c0e] via-[#1c1a14] to-[#141a24]' : 'bg-[#141a24]'
                }`}
                style={{ borderColor: isCurrent ? w.color : unlocked ? `${w.color}66` : '#1e293b' }}
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-sm bg-[#0b0e14] border border-[#334155]">
                      {isHeaven ? (
                        <Crown className="w-3.5 h-3.5 text-[#fde047]" />
                      ) : w.id === 'inferno' ? (
                        <Flame className="w-3.5 h-3.5" style={{ color: w.color }} />
                      ) : w.id === 'chaos' ? (
                        <Skull className="w-3.5 h-3.5" style={{ color: w.color }} />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" style={{ color: w.color }} />
                      )}
                    </span>
                    <h3 className="font-display font-bold text-base" style={{ color: isHeaven ? '#fef9c3' : w.color }}>
                      {w.name}
                    </h3>
                    {isHeaven && (
                      <span className="px-2 py-0.5 text-[10px] font-bold bg-[#fef08a] text-[#713f12] rounded-sm">
                        ADMIN / OWNER SANCTUARY
                      </span>
                    )}
                    {isCurrent && (
                      <span className="px-2 py-0.5 text-[10px] font-bold bg-[#166534] text-white rounded-sm">
                        CURRENT REALM
                      </span>
                    )}
                    {!unlocked && (
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-[#1e293b] text-[#94a3b8] rounded-sm flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        {w.req}
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-[#cbd5e1]">{w.subtitle}</div>
                  <p className="text-xs text-[#94a3b8]">{w.description}</p>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {w.places.map((pl) => (
                      <span
                        key={pl}
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0b0e14] border border-[#334155] text-[10px] text-[#e2e8f0] rounded-sm"
                      >
                        <MapPin className="w-2.5 h-2.5" style={{ color: w.color }} />
                        {pl}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex md:flex-col items-center md:items-end justify-between gap-2 shrink-0">
                  <div className="text-right font-mono-num text-xs space-y-0.5">
                    <div className="text-[#f87171]">Difficulty {w.diff}</div>
                    <div className="text-[#fde047]">XP Rate {w.xp}</div>
                    <div className="text-[#38bdf8]">Cap Lv {w.cap}</div>
                  </div>
                  {isCurrent ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#4ade80]">
                      <CheckCircle2 className="w-4 h-4" /> Active
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!unlocked}
                      onClick={() => onSelectWorld(w.id)}
                      className={`px-4 py-2 text-xs font-display font-bold tracking-wider rounded-sm whitespace-nowrap transition-colors ${
                        unlocked
                          ? isHeaven
                            ? 'bg-gradient-to-r from-[#fef9c3] to-[#facc15] text-[#451a03] border border-[#fde047] cursor-pointer hover:brightness-105'
                            : 'btn-sovereign text-[#0b0e14] cursor-pointer'
                          : 'bg-[#1e293b] text-[#64748b] cursor-not-allowed'
                      }`}
                    >
                      {unlocked ? (isHeaven ? 'Teleport to Void' : `Enter ${w.name.split(' ')[0]}`) : 'Locked'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </motion.div>
    </motion.div>
  );
};
