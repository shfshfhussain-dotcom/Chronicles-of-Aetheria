import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Compass, Crown, Flame, Skull, Sparkles } from 'lucide-react';
import { ASCENDED_WORLDS, getWorldName } from '../game/worlds';
import { GameWorldId } from '../game/types';

interface WorldTransitionOverlayProps {
  targetWorldId: GameWorldId;
  onComplete: () => void;
}

export const WorldTransitionOverlay: React.FC<WorldTransitionOverlayProps> = ({
  targetWorldId,
  onComplete,
}) => {
  const [progress, setProgress] = useState(0);
  const [tipIndex, setTipIndex] = useState(0);

  const ascendedDef = targetWorldId !== 'mortal' ? ASCENDED_WORLDS[targetWorldId] : null;
  const isHeaven = targetWorldId === 'heaven';
  const tips = ascendedDef
    ? ascendedDef.tips
    : [
        'Explore the Seven Kingdoms of Aetheria across a 360x360 open world.',
        'Challenge Dungeon Bosses and Level Up toward Rank 350 to unseal the Inferno World Gate.',
        'Upgrade your Kingdom buildings and deploy your Army Squad with [G].',
      ];

  const worldName = getWorldName(targetWorldId);
  const subtitle = ascendedDef
    ? ascendedDef.subtitle
    : 'Return to Dawnkeep Citadel · Seven Kingdoms Sanctuary';
  const themeColor = isHeaven ? '#eab308' : ascendedDef ? ascendedDef.themeColor : '#c89d54';

  useEffect(() => {
    const start = performance.now();
    const durationMs = 2400;
    const progressTimer = window.setInterval(() => {
      const elapsed = performance.now() - start;
      const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
      setProgress(pct);
      if (pct >= 100) {
        window.clearInterval(progressTimer);
        onComplete();
      }
    }, 55);

    const tipTimer = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % tips.length);
    }, 1150);

    return () => {
      window.clearInterval(progressTimer);
      window.clearInterval(tipTimer);
    };
  }, [targetWorldId, onComplete, tips.length]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between p-6 md:p-12 ${
        isHeaven ? 'bg-[#1c170b]' : 'bg-[#07090f]'
      }`}
      style={{
        backgroundImage: isHeaven
          ? 'radial-gradient(circle at 50% 42%, rgba(255,252,232,0.28) 0%, rgba(234,179,8,0.16) 35%, rgba(16,13,7,0.96) 72%)'
          : `radial-gradient(circle at 50% 42%, ${themeColor}2b 0%, rgba(7,9,15,0.96) 65%)`,
      }}
    >
      {/* Top World Classification Header */}
      <div className="text-center">
        <p
          className="text-xs font-mono-num tracking-[0.28em] uppercase font-bold"
          style={{ color: isHeaven ? '#fef08a' : themeColor }}
        >
          {isHeaven
            ? 'Admin & Owner Exclusive Sanctuary · White-Gold Heaven'
            : ascendedDef
            ? `Ascended Realm ${ascendedDef.order} of 4`
            : 'Mortal Heartland'}
        </p>
      </div>

      {/* Center World Emblem, Title, Multiplier Pills & Progress Bar */}
      <div className="w-full max-w-2xl text-center space-y-6 my-auto">
        <div
          className={`w-20 h-20 mx-auto rounded-sm border-2 flex items-center justify-center ${
            isHeaven ? 'bg-[#fffbeb]' : 'bg-[#0d1119]'
          }`}
          style={{ borderColor: themeColor, boxShadow: `0 0 36px ${themeColor}55` }}
        >
          {isHeaven ? (
            <Crown className="w-10 h-10 text-[#ca8a04]" />
          ) : targetWorldId === 'inferno' ? (
            <Flame className="w-10 h-10" style={{ color: themeColor }} />
          ) : targetWorldId === 'mortal' ? (
            <Compass className="w-10 h-10" style={{ color: themeColor }} />
          ) : targetWorldId === 'chaos' ? (
            <Skull className="w-10 h-10" style={{ color: themeColor }} />
          ) : (
            <Sparkles className="w-10 h-10" style={{ color: themeColor }} />
          )}
        </div>

        <div className="space-y-2">
          <h1
            className={`font-display text-3xl md:text-5xl font-extrabold tracking-wide ${
              isHeaven ? 'text-[#fefce8] drop-shadow-[0_2px_18px_rgba(250,204,21,0.5)]' : 'text-[#f3ead8]'
            }`}
          >
            {worldName}
          </h1>
          <p className="text-sm text-[#cbd5e1]">{subtitle}</p>
        </div>

        {ascendedDef && (
          <div className="grid grid-cols-3 gap-3 max-w-lg mx-auto text-xs font-mono-num">
            <div className="bg-[#111622] border border-[#334155] px-3 py-2 rounded-sm">
              <span className="block text-[10px] text-[#94a3b8]">
                {isHeaven ? 'Royal Guards' : 'Enemy Power'}
              </span>
              <span className="text-sm font-bold text-[#f87171]">
                {isHeaven ? '10 Immortal' : `${ascendedDef.difficultyMult}x`}
              </span>
            </div>
            <div className="bg-[#111622] border border-[#334155] px-3 py-2 rounded-sm">
              <span className="block text-[10px] text-[#94a3b8]">XP &amp; Gold</span>
              <span className="text-sm font-bold text-[#fde047]">
                {ascendedDef.xpMult}x / {ascendedDef.goldMult}x
              </span>
            </div>
            <div className="bg-[#111622] border border-[#334155] px-3 py-2 rounded-sm">
              <span className="block text-[10px] text-[#94a3b8]">Locations</span>
              <span className="text-sm font-bold text-[#38bdf8]">{ascendedDef.places.length} Regions</span>
            </div>
          </div>
        )}

        {/* Loading Bar */}
        <div className="space-y-2 max-w-xl mx-auto">
          <div className="flex justify-between text-xs font-mono-num text-[#cbd5e1]">
            <span>
              {progress < 35
                ? `Opening Dimensional Gate to ${worldName}...`
                : progress < 75
                ? isHeaven
                  ? 'Summoning Owner Castle, Golden Throne & Royal Protector Guards...'
                  : 'Generating 5 Regional Strongholds & Monster Populations...'
                : 'Synchronizing Sanctuary Beacon...'}
            </span>
            <span style={{ color: isHeaven ? '#fde047' : themeColor }}>{progress}%</span>
          </div>
          <div className="h-3 bg-[#121722] border border-[#334155] rounded-sm overflow-hidden">
            <div
              className="h-full transition-[width] duration-75"
              style={{ width: `${progress}%`, backgroundColor: isHeaven ? '#fde047' : themeColor }}
            />
          </div>
        </div>
      </div>

      {/* Prominent Strategy Tips Underneath */}
      <div className="w-full max-w-2xl bg-[#111622] border border-[#c89d54]/45 p-4 rounded-sm space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-display font-bold uppercase tracking-wider text-[#fde047]">
          <span>Traveler Tips · What To Do in {worldName}</span>
          <span className="font-mono-num text-[#94a3b8]">
            Tip {tipIndex + 1}/{tips.length}
          </span>
        </div>
        <p className="text-xs md:text-sm text-[#e2e8f0] leading-relaxed">{tips[tipIndex]}</p>
      </div>
    </motion.div>
  );
};
