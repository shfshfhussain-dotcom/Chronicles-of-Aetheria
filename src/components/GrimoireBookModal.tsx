import React, { useState } from 'react';
import { BOOK_VOLUMES, GRIMOIRE_SKILLS, BookVolumeId, SkillDefinition, GrimoireTask } from '../game/grimoireData';
import { audioManager } from '../game/audio';

interface GrimoireBookModalProps {
  isOpen: boolean;
  onClose: () => void;
  playerLevel: number;
  skillPoints: number;
  onSpendSkillPoints: (amount: number) => void;
  unlockedSkills: string[];
  onUnlockSkill: (skillId: string) => void;
  skillProgress: Record<string, { current: number; completed: boolean; mastery: number }>;
  onUpdateTaskProgress: (skillId: string, delta: number) => void;
  onAddNotification: (msg: string) => void;
}

export const GrimoireBookModal: React.FC<GrimoireBookModalProps> = ({
  isOpen,
  onClose,
  playerLevel,
  skillPoints,
  onSpendSkillPoints,
  unlockedSkills,
  onUnlockSkill,
  skillProgress,
  onUpdateTaskProgress,
  onAddNotification,
}) => {
  const [activeVolumeId, setActiveVolumeId] = useState<BookVolumeId>('tome_of_steel');
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>('steel_slash');

  if (!isOpen) return null;

  const activeVolume = BOOK_VOLUMES[activeVolumeId];
  const volumeSkills = GRIMOIRE_SKILLS.filter((s: SkillDefinition) => s.volumeId === activeVolumeId);
  const selectedSkill = GRIMOIRE_SKILLS.find((s: SkillDefinition) => s.id === selectedSkillId) || volumeSkills[0];

  const handleSelectVolume = (volId: BookVolumeId) => {
    if (volId === activeVolumeId) return;
    audioManager.playPageSwipe();
    setActiveVolumeId(volId);
    const firstInVol = GRIMOIRE_SKILLS.find((s: SkillDefinition) => s.volumeId === volId);
    if (firstInVol) setSelectedSkillId(firstInVol.id);
  };

  const handleUnlock = (skill: SkillDefinition) => {
    if (unlockedSkills.includes(skill.id)) return;
    if (playerLevel < skill.levelReq) {
      onAddNotification(`Requires Player Level ${skill.levelReq} to study this lore!`);
      return;
    }
    if (skill.prerequisiteId && !unlockedSkills.includes(skill.prerequisiteId)) {
      const prereq = GRIMOIRE_SKILLS.find((s: SkillDefinition) => s.id === skill.prerequisiteId);
      onAddNotification(`Locked! Requires mastering prerequisite: "${prereq?.name || 'Previous Skill'}"`);
      return;
    }
    if (skillPoints < skill.skillPointReward) {
      onAddNotification(`Need ${skill.skillPointReward} Skill Points (You have ${skillPoints})`);
      return;
    }

    onSpendSkillPoints(skill.skillPointReward);
    onUnlockSkill(skill.id);
    audioManager.playSkillUnlock();
    onAddNotification(`📖 Mastered Grimoire Skill: ${skill.name}! Effect: ${skill.effectBonus}`);
  };

  const handleTrainTask = (skill: SkillDefinition) => {
    const prog = skillProgress[skill.id] || { current: 0, completed: false, mastery: 0 };
    const task = skill.tasks[0];
    if (!task) return;
    if (prog.completed) {
      onAddNotification(`Task already completed for ${skill.name}! Mastery level: ${prog.mastery}`);
      return;
    }

    audioManager.playPageSwipe();
    const nextCurrent = prog.current + 1;
    onUpdateTaskProgress(skill.id, 1);
    if (nextCurrent >= task.requiredCount) {
      onAddNotification(`🎉 Training Trial Passed! Completed ${task.description} for ${skill.name}!`);
      audioManager.playPickupOrLevel(true);
    } else {
      onAddNotification(`Training Progress: ${nextCurrent} / ${task.requiredCount} for ${skill.name}`);
    }
  };

  const getRarityBadgeStyle = (rarity: SkillDefinition['rarity']) => {
    switch (rarity) {
      case 'common':
        return 'bg-stone-800 text-stone-200 border-stone-600';
      case 'rare':
        return 'bg-blue-950 text-blue-300 border-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.3)]';
      case 'epic':
        return 'bg-purple-950 text-purple-300 border-purple-500 shadow-[0_0_12px_rgba(168,85,247,0.4)]';
      case 'legendary':
        return 'bg-amber-950 text-amber-300 border-amber-500 shadow-[0_0_15px_rgba(245,158,11,0.5)]';
      case 'mythic':
        return 'bg-rose-950 text-rose-300 border-rose-400 shadow-[0_0_18px_rgba(244,63,94,0.6)] animate-pulse';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-fadeIn">
      {/* Pixel Grimoire Book Shell */}
      <div className="relative w-full max-w-5xl h-[85vh] bg-[#2b1810] border-8 border-[#452211] rounded-2xl shadow-[0_25px_60px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden font-mono">
        
        {/* Book Cover Header with Golden Runes & Bookmarks */}
        <div className="bg-gradient-to-r from-[#1a0f0a] via-[#3d2114] to-[#1a0f0a] px-6 py-4 border-b-4 border-[#5c2c16] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="text-3xl animate-bounce">📖</div>
            <div>
              <h1 className="text-2xl font-extrabold text-amber-200 tracking-wider drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
                AETHERIA GRIMOIRE OF AGES
              </h1>
              <p className="text-xs text-amber-400/80 tracking-widest uppercase">
                45 Sacred Tomes & Masterable Lore Trials
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="bg-amber-950/80 border-2 border-amber-500/60 px-3 py-1.5 rounded text-amber-300 text-xs flex items-center gap-2">
              <span>⭐ Skill Points:</span>
              <strong className="text-amber-200 text-sm">{skillPoints}</strong>
            </div>
            <div className="bg-stone-900/80 border-2 border-stone-600 px-3 py-1.5 rounded text-stone-300 text-xs flex items-center gap-2">
              <span>🛡️ Player LVL:</span>
              <strong className="text-white text-sm">{playerLevel}</strong>
            </div>
            <button
              onClick={() => {
                audioManager.playPageSwipe();
                onClose();
              }}
              className="px-4 py-2 bg-red-900 hover:bg-red-800 border-2 border-red-600 text-red-100 font-bold rounded shadow transition-transform active:scale-95"
            >
              ✕ Close Tome
            </button>
          </div>
        </div>

        {/* Volume Bookmarks Bar */}
        <div className="bg-[#1f100a] px-4 py-2 border-b-2 border-[#3d2114] flex gap-2 overflow-x-auto">
          {(Object.keys(BOOK_VOLUMES) as BookVolumeId[]).map((volId: BookVolumeId) => {
            const vol = BOOK_VOLUMES[volId];
            const isActive = activeVolumeId === volId;
            const volSkills = GRIMOIRE_SKILLS.filter((s: SkillDefinition) => s.volumeId === volId);
            const unlockedCount = volSkills.filter((s: SkillDefinition) => unlockedSkills.includes(s.id)).length;

            return (
              <button
                key={volId}
                onClick={() => handleSelectVolume(volId)}
                className={`px-4 py-2 rounded-t-lg text-xs font-bold transition-all border-t-2 border-x-2 flex items-center gap-2 shrink-0 ${
                  isActive
                    ? 'bg-[#f4eedb] text-[#2b1810] border-amber-400 shadow-[0_-4px_12px_rgba(251,191,36,0.3)] translate-y-[-2px]'
                    : 'bg-[#2b1810] text-amber-200/70 border-[#452211] hover:bg-[#3d2114] hover:text-amber-200'
                }`}
              >
                <span
                  className="w-3 h-3 rounded-full inline-block"
                  style={{ backgroundColor: vol.coverColor }}
                />
                <span>{vol.title}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/30 text-amber-300">
                  {unlockedCount}/{volSkills.length}
                </span>
              </button>
            );
          })}
        </div>

        {/* Book Open Spread (Left: Skills Index, Right: Skill Detailed Parchment) */}
        <div className="flex-1 bg-[#f4eedb] text-[#2b1810] flex overflow-hidden border-t-4 border-[#3d2114] relative">
          
          {/* Subtle center binding crease */}
          <div className="absolute inset-y-0 left-1/2 w-8 -translate-x-1/2 bg-gradient-to-r from-transparent via-[#d4c39f]/70 to-transparent pointer-events-none z-10" />

          {/* LEFT PAGE: Volume Index & Skills List */}
          <div className="w-1/2 p-6 overflow-y-auto flex flex-col border-r-2 border-[#d4c39f] bg-[#f7f2e3]">
            <div className="mb-4 border-b-2 border-[#8c7355] pb-3">
              <h2 className="text-lg font-black text-[#452211] tracking-wide">
                {activeVolume.title}
              </h2>
              <p className="text-xs text-[#6e533b] italic">{activeVolume.subtitle}</p>
              <p className="text-xs text-[#5c4028] mt-1">{activeVolume.description}</p>
            </div>

            <div className="space-y-2.5">
              {volumeSkills.map((skill: SkillDefinition) => {
                const isUnlocked = unlockedSkills.includes(skill.id);
                const isSelected = selectedSkill?.id === skill.id;
                const canUnlock = playerLevel >= skill.levelReq && (!skill.prerequisiteId || unlockedSkills.includes(skill.prerequisiteId));

                return (
                  <div
                    key={skill.id}
                    onClick={() => {
                      audioManager.playPageSwipe();
                      setSelectedSkillId(skill.id);
                    }}
                    className={`p-3 rounded-lg border-2 cursor-pointer transition-all flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-[#e9dac1] border-[#78593a] shadow-md scale-[1.01]'
                        : isUnlocked
                        ? 'bg-[#eae3d0]/80 border-[#b59e7a] hover:bg-[#e4dac3]'
                        : 'bg-[#dfd4be]/60 border-[#c4b59b] opacity-80 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded bg-[#3d2114] text-amber-200 flex items-center justify-center text-xl shadow-inner shrink-0">
                        {skill.icon}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-black text-sm text-[#3d2114]">{skill.name}</span>
                          <span
                            className={`text-[9px] px-1.5 py-0.5 rounded font-bold border uppercase tracking-wider ${getRarityBadgeStyle(
                              skill.rarity
                            )}`}
                          >
                            {skill.rarity}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#6e533b] line-clamp-1">{skill.effectBonus}</p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      {isUnlocked ? (
                        <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300">
                          ✓ Mastered
                        </span>
                      ) : canUnlock ? (
                        <span className="text-xs font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded border border-amber-300">
                          Req LVL {skill.levelReq}
                        </span>
                      ) : (
                        <span className="text-xs text-rose-800 bg-rose-100 px-2 py-0.5 rounded border border-rose-300">
                          Locked (LVL {skill.levelReq})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* RIGHT PAGE: Selected Skill Codex Details & Training Trials */}
          <div className="w-1/2 p-6 overflow-y-auto flex flex-col justify-between bg-[#f4eedb]">
            {selectedSkill ? (
              <div className="space-y-6">
                
                {/* Header of Selected Skill */}
                <div className="border-b-2 border-[#d4c39f] pb-4 flex items-start gap-4">
                  <div className="w-16 h-16 rounded-xl bg-[#2b1810] text-amber-300 flex items-center justify-center text-3xl shadow-lg border-2 border-amber-500/50 shrink-0">
                    {selectedSkill.icon}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-xl font-black text-[#2b1810]">{selectedSkill.name}</h3>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-bold border uppercase tracking-wider ${getRarityBadgeStyle(
                          selectedSkill.rarity
                        )}`}
                      >
                        {selectedSkill.rarity}
                      </span>
                    </div>
                    <p className="text-xs text-[#5c4028] mt-1">{selectedSkill.description}</p>
                    <div className="mt-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded inline-block">
                      ✨ Passive Effect: {selectedSkill.effectBonus}
                    </div>
                  </div>
                </div>

                {/* Requirements & Costs */}
                <div className="grid grid-cols-2 gap-4 bg-[#eadcc3] p-4 rounded-xl border border-[#d0bc97]">
                  <div>
                    <span className="text-[11px] text-[#78593a] block uppercase font-bold">Player Level Req</span>
                    <span className="text-sm font-black text-[#3d2114]">
                      Level {selectedSkill.levelReq} (You: {playerLevel})
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#78593a] block uppercase font-bold">Skill Point Cost</span>
                    <span className="text-sm font-black text-[#3d2114]">
                      {selectedSkill.skillPointReward} Points
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#78593a] block uppercase font-bold">Prerequisite Lore</span>
                    <span className="text-sm font-bold text-[#3d2114]">
                      {selectedSkill.prerequisiteId
                        ? GRIMOIRE_SKILLS.find((s: SkillDefinition) => s.id === selectedSkill.prerequisiteId)?.name || 'None'
                        : 'None (Root Skill)'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#78593a] block uppercase font-bold">XP Reward</span>
                    <span className="text-sm font-bold text-[#3d2114]">+{selectedSkill.xpReward} XP</span>
                  </div>
                </div>

                {/* Training Trials & Tasks */}
                <div className="space-y-3">
                  <h4 className="text-xs font-black uppercase text-[#6e533b] tracking-wider">
                    📜 Grimoire Training Trials & Tasks
                  </h4>
                  {selectedSkill.tasks.map((task: GrimoireTask) => {
                    const prog = skillProgress[selectedSkill.id] || { current: 0, completed: false, mastery: 0 };
                    const pct = Math.min(100, Math.floor((prog.current / task.requiredCount) * 100));

                    return (
                      <div
                        key={task.id}
                        className="bg-[#eadcc3] p-4 rounded-xl border border-[#d0bc97] space-y-3 shadow-inner"
                      >
                        <div className="flex justify-between items-center text-xs">
                          <span className="font-bold text-[#3d2114]">{task.description}</span>
                          <span className="font-mono text-[#5c4028]">
                            {prog.current} / {task.requiredCount} ({pct}%)
                          </span>
                        </div>

                        {/* Progress Bar */}
                        <div className="w-full h-3 bg-[#d5c29f] rounded-full overflow-hidden border border-[#b8a078]">
                          <div
                            className="h-full bg-gradient-to-r from-amber-600 to-amber-500 transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>

                        <div className="flex justify-between items-center pt-1">
                          <span className="text-[11px] text-[#78593a] italic">
                            Mastery Level: ⭐ {prog.mastery} / 5
                          </span>
                          <button
                            onClick={() => handleTrainTask(selectedSkill)}
                            className="px-3 py-1.5 bg-[#452211] hover:bg-[#5c2c16] text-amber-200 text-xs font-bold rounded shadow transition-transform active:scale-95"
                          >
                            ⚔️ Practice Task (+1 Progress)
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Action Unlock Button */}
                <div className="pt-2">
                  {unlockedSkills.includes(selectedSkill.id) ? (
                    <div className="w-full py-3 bg-emerald-800 text-emerald-100 font-bold rounded-xl text-center shadow border-2 border-emerald-600">
                      ✓ Skill Mastered & Active in Grimoire
                    </div>
                  ) : (
                    <button
                      onClick={() => handleUnlock(selectedSkill)}
                      className="w-full py-3.5 bg-gradient-to-r from-amber-700 via-amber-600 to-amber-700 hover:from-amber-600 hover:to-amber-600 text-amber-100 font-black rounded-xl text-sm shadow-[0_4px_15px_rgba(217,119,6,0.4)] border-2 border-amber-400 transition-transform active:scale-[0.98]"
                    >
                      📖 Unlock & Master Skill ({selectedSkill.skillPointReward} Skill Points)
                    </button>
                  )}
                </div>

              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center text-stone-500 italic">
                Select a skill from the left page to read its sacred codex
              </div>
            )}
          </div>

        </div>

        {/* Footer info */}
        <div className="bg-[#1f100a] px-6 py-2.5 border-t-2 border-[#3d2114] flex justify-between items-center text-xs text-amber-200/70">
          <span>Tip: Complete training tasks to increase mastery and unlock legendary mythic abilities.</span>
          <span>Aetheria Grimoire Codex v2.5 · 45 Skills Total</span>
        </div>

      </div>
    </div>
  );
};
