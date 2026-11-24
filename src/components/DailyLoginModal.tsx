import React from 'react';
import { Sparkles, Gift, CheckCircle2, ShieldCheck, Coins, Package, X } from 'lucide-react';
import { DAILY_LOGIN_REWARDS, DailyRewardDefinition } from '../game/rules';
import { ITEMS } from '../game/data';
import { audioManager } from '../game/audio';

interface DailyLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  loginStreak: number;
  canClaim: boolean;
  onClaim: () => void;
}

export const DailyLoginModal: React.FC<DailyLoginModalProps> = ({
  isOpen,
  onClose,
  loginStreak,
  canClaim,
  onClaim,
}) => {
  if (!isOpen) return null;

  const currentStreakDay = Math.min(7, Math.max(1, loginStreak || 1));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fadeIn">
      <div className="relative w-full max-w-2xl bg-amber-950/95 border-4 border-amber-600 rounded-xl shadow-2xl overflow-hidden flex flex-col text-amber-100 font-serif">
        {/* Ornate Header */}
        <div className="relative bg-gradient-to-r from-amber-900 via-yellow-900 to-amber-900 px-6 py-4 border-b-2 border-amber-600 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500/20 border border-amber-400 rounded-lg shadow-inner">
              <Gift className="w-7 h-7 text-yellow-400 animate-bounce" />
            </div>
            <div>
              <h2 className="text-2xl font-black text-yellow-300 tracking-wide drop-shadow">
                Realm Daily Login Blessings
              </h2>
              <p className="text-xs text-amber-300/80 tracking-wider">
                Log in daily to claim royal gold, rare crafting materials, and legendary hoards!
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              audioManager.playPickupOrLevel(false);
              onClose();
            }}
            className="p-1.5 bg-amber-900/80 hover:bg-amber-800 text-amber-200 border border-amber-600 rounded-lg transition"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Streak banner */}
        <div className="bg-amber-900/60 px-6 py-3 border-b border-amber-800/80 flex items-center justify-between text-sm">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-yellow-400" />
            <span>
              Current Login Streak: <strong className="text-yellow-300 font-bold">{loginStreak} Days</strong>
            </span>
          </div>
          <div className="text-xs text-amber-300/70">
            {canClaim ? '✨ Today’s reward is ready to claim!' : '✅ Already claimed today. Return tomorrow!'}
          </div>
        </div>

        {/* 7 Days Grid */}
        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 bg-black/40">
          {DAILY_LOGIN_REWARDS.map((rew: DailyRewardDefinition) => {
            const isToday = rew.day === currentStreakDay;
            const isPassed = rew.day < currentStreakDay || (rew.day === currentStreakDay && !canClaim);
            const itemDef = rew.itemId ? ITEMS[rew.itemId] : null;

            return (
              <div
                key={rew.day}
                className={`relative rounded-xl p-3.5 border-2 flex flex-col items-center justify-between text-center transition-all ${
                  isToday && canClaim
                    ? 'bg-gradient-to-b from-yellow-900/90 to-amber-950 border-yellow-400 shadow-lg shadow-yellow-500/20 scale-105 ring-2 ring-yellow-400/50'
                    : isPassed
                    ? 'bg-amber-950/40 border-amber-800/60 opacity-80'
                    : 'bg-amber-950/70 border-amber-700/80'
                }`}
              >
                {/* Day Badge */}
                <div
                  className={`px-3 py-0.5 rounded-full text-xs font-bold mb-2 shadow ${
                    isToday && canClaim
                      ? 'bg-yellow-500 text-black animate-pulse'
                      : isPassed
                      ? 'bg-amber-900 text-amber-300 border border-amber-700'
                      : 'bg-amber-800 text-amber-200 border border-amber-600'
                  }`}
                >
                  Day {rew.day}
                </div>

                {/* Reward Icon / Graphic */}
                <div className="my-2 p-3 bg-black/40 rounded-xl border border-amber-600/40 shadow-inner flex flex-col items-center justify-center w-full">
                  <div className="flex items-center gap-1.5 text-yellow-400 font-bold text-sm mb-1">
                    <Coins className="w-4 h-4 text-yellow-400" />
                    <span>+{rew.gold.toLocaleString()}</span>
                  </div>
                  {itemDef && (
                    <div className="flex items-center gap-1 text-xs text-amber-200/90 mt-1">
                      <Package className="w-3.5 h-3.5 text-amber-400" />
                      <span className="truncate max-w-[110px]">
                        {rew.itemQty}x {itemDef.name}
                      </span>
                    </div>
                  )}
                </div>

                <div className="text-[11px] text-amber-300/80 font-medium mb-1 line-clamp-1">{rew.title}</div>

                {/* Status Indicator */}
                {isPassed ? (
                  <div className="flex items-center gap-1 text-[10px] text-emerald-400 font-bold mt-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Claimed
                  </div>
                ) : isToday && canClaim ? (
                  <div className="text-[10px] text-yellow-300 font-extrabold uppercase tracking-widest mt-1 animate-bounce">
                    Ready!
                  </div>
                ) : (
                  <div className="text-[10px] text-amber-400/50 mt-1">Locked</div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-amber-950 border-t-2 border-amber-800 flex items-center justify-between">
          <div className="text-xs text-amber-300/70 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-yellow-400" />
            <span>Consecutive login bonuses scale up to Day 7!</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                audioManager.playPickupOrLevel(false);
                onClose();
              }}
              className="px-4 py-2 bg-amber-900/80 hover:bg-amber-800 text-amber-200 border border-amber-700 rounded-lg text-sm font-bold transition shadow"
            >
              Close
            </button>
            {canClaim && (
              <button
                onClick={() => {
                  audioManager.playPickupOrLevel(true);
                  onClaim();
                }}
                className="px-6 py-2.5 bg-gradient-to-r from-yellow-500 via-amber-500 to-yellow-600 hover:from-yellow-400 hover:to-amber-500 text-black font-black rounded-lg text-sm shadow-lg shadow-yellow-500/30 flex items-center gap-2 transition transform hover:scale-105"
              >
                <Sparkles className="w-4 h-4" />
                Claim Today's Reward!
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
