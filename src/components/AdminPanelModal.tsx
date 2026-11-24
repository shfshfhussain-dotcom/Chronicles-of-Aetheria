import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Ban,
  Coins,
  Crown,
  Download,
  Lock,
  MapPin,
  Navigation,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Send,
  Shield,
  ShieldAlert,
  Sparkles,
  Swords,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  AVAILABLE_ADMIN_PERMISSIONS,
  deleteSystemUpdate,
  fetchPlayerAdminGrants,
  fetchUserRoster,
  isVerifiedSuperAdmin,
  publishSystemUpdate,
  setGlobalGamePause,
  writePlayerAdminGrants,
} from '../game/adminService';
import {
  AGENT_RACE_PROFILES,
  BRAIN_MODE_LABELS,
  getAgentXpToNext,
} from '../game/agentBrain';
import { ABILITIES, ITEMS } from '../game/data';
import {
  createWorldAgentApi,
  deleteWorldAgentApi,
  fetchWorldAgents,
  getClientOwnerId,
  updateWorldAgentApi,
} from '../game/serverClient';
import {
  AgentBrainMode,
  AgentRace,
  EroraTargetInfo,
  GameWorldId,
  PlayerAdminGrants,
  PlayerRace,
  PlayerRole,
  UserRosterEntry,
  WorldAgentState,
} from '../game/types';
import { getWorldName } from '../game/worlds';
import { EroraSharinganIcon } from './EroraSharinganIcon';
import { useFirebase } from './FirebaseProvider';

interface AdminPanelModalProps {
  onClose: () => void;
  onApplySelfLive?: (grants: PlayerAdminGrants) => void;
  eroraActive?: boolean;
  eroraTargets?: EroraTargetInfo[];
  onToggleErora?: () => void;
  onEroraTeleport?: (targetId: string) => void;
  adminWorldId?: GameWorldId;
  adminX?: number;
  adminY?: number;
  adminHeroName?: string;
  localClientId?: string;
  onAgentsChanged?: (agents: WorldAgentState[]) => void;
  onTeleportToHeaven?: () => void;
}

const DEFAULT_GRANT_DRAFT: PlayerAdminGrants = {
  grantSeq: 1,
  setGold: null,
  setLevel: null,
  bonusSkillPoints: 0,
  grantedWeapons: [],
  grantedAbilities: [],
  role: 'player',
  permissions: [],
  playBlocked: false,
  assignedRace: null,
  updatedBy: ADMIN_EMAIL,
};

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  onClose,
  onApplySelfLive,
  eroraActive = false,
  eroraTargets = [],
  onToggleErora,
  onEroraTeleport,
  adminWorldId = 'mortal',
  adminX,
  adminY,
  adminHeroName = 'Sovereign',
  localClientId,
  onAgentsChanged,
  onTeleportToHeaven,
}) => {
  const { user, isSuperAdmin, systemConfig, systemUpdates, myAdminGrants } = useFirebase();
  const [tab, setTab] = useState<'maintenance' | 'updates' | 'players' | 'self' | 'erora'>('erora');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Tab 1: Global Maintenance / Game Paused
  const [pausedDraft, setPausedDraft] = useState(systemConfig.gamePaused);
  const [pauseMessageDraft, setPauseMessageDraft] = useState(systemConfig.pauseMessage);

  // Tab 2: Publish Updates with Upload/Download Sizes
  const [updVersion, setUpdVersion] = useState('v4.1 Ascended');
  const [updTitle, setUpdTitle] = useState('');
  const [updMessage, setUpdMessage] = useState('');
  const [updUploadMb, setUpdUploadMb] = useState('24.5');
  const [updDownloadMb, setUpdDownloadMb] = useState('21.0');

  // Tab 3: Players Roster & Grants
  const [roster, setRoster] = useState<UserRosterEntry[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [selectedUid, setSelectedUid] = useState<string>('');
  const [playerGrantDraft, setPlayerGrantDraft] = useState<PlayerAdminGrants>(DEFAULT_GRANT_DRAFT);

  // Tab 4: Self Grants
  const [selfGrantDraft, setSelfGrantDraft] = useState<PlayerAdminGrants>(() => ({
    ...DEFAULT_GRANT_DRAFT,
    role: 'admin',
    permissions: ['god_mode', 'infinite_mana', 'unlock_all_worlds', 'admin_crown'],
    ...(myAdminGrants || {}),
  }));

  // Tab 5: Erora Sharingan Skill & Persistent World Adventurers
  const [worldAgents, setWorldAgents] = useState<WorldAgentState[]>([]);
  const [agentName, setAgentName] = useState('');
  const [agentRace, setAgentRace] = useState<AgentRace>('human');
  const [agentRoleChoice, setAgentRoleChoice] = useState<'guard_follow' | AgentBrainMode>('grind');
  const [agentWorld, setAgentWorld] = useState<GameWorldId>(adminWorldId);
  const [agentLevel, setAgentLevel] = useState<string>('35');
  const [spawnBesideMe, setSpawnBesideMe] = useState(true);
  const ownerClientId = localClientId || getClientOwnerId();

  const loadWorldAgents = async () => {
    try {
      const list = await fetchWorldAgents();
      setWorldAgents(list);
      onAgentsChanged?.(list);
    } catch {
      // keep existing list
    }
  };

  useEffect(() => {
    if (tab === 'erora') {
      void loadWorldAgents();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const weaponList = useMemo(
    () => Object.values(ITEMS).filter((it) => it.category === 'weapon'),
    []
  );
  const abilityList = useMemo(() => Object.values(ABILITIES), []);

  useEffect(() => {
    setPausedDraft(systemConfig.gamePaused);
    setPauseMessageDraft(systemConfig.pauseMessage);
  }, [systemConfig.gamePaused, systemConfig.pauseMessage]);

  useEffect(() => {
    if (myAdminGrants) {
      setSelfGrantDraft((prev) => ({
        ...prev,
        ...myAdminGrants,
      }));
    }
  }, [myAdminGrants]);

  const loadRoster = async () => {
    if (!user || !isVerifiedSuperAdmin(user)) return;
    setRosterLoading(true);
    setErrorMsg(null);
    try {
      const list = await fetchUserRoster(user);
      setRoster(list);
      if (list.length > 0 && !selectedUid) {
        const first = list[0].uid;
        setSelectedUid(first);
        const existing = await fetchPlayerAdminGrants(user, first);
        setPlayerGrantDraft(existing || { ...DEFAULT_GRANT_DRAFT });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load players.');
    } finally {
      setRosterLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'players' && roster.length === 0) {
      void loadRoster();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  if (!user || !isSuperAdmin) {
    return null;
  }

  const handleSelectPlayer = async (uid: string) => {
    setSelectedUid(uid);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const existing = await fetchPlayerAdminGrants(user, uid);
      setPlayerGrantDraft(existing || { ...DEFAULT_GRANT_DRAFT });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to fetch player permissions.');
    }
  };

  const handleSavePause = async () => {
    setBusy(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await setGlobalGamePause(user, systemConfig, pausedDraft, pauseMessageDraft);
      setFeedback(
        pausedDraft
          ? 'Global Game Paused enabled! Non-admin players now see "Can\'t Play Now".'
          : 'Game Resumed! All players may enter Aetheria again.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update maintenance state.');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updTitle.trim() || !updMessage.trim()) {
      setErrorMsg('Please enter both an update title and changelog message.');
      return;
    }
    setBusy(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await publishSystemUpdate(user, systemConfig, {
        version: updVersion.trim() || 'v4.1',
        title: updTitle.trim(),
        message: updMessage.trim(),
        uploadSizeMb: Number(updUploadMb) || 0,
        downloadSizeMb: Number(updDownloadMb) || 0,
      });
      setUpdTitle('');
      setUpdMessage('');
      setFeedback(`Published update ${updVersion} with ${updUploadMb} MB upload / ${updDownloadMb} MB download.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to publish update.');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePlayerGrants = async () => {
    if (!selectedUid) return;
    setBusy(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const saved = await writePlayerAdminGrants(user, selectedUid, playerGrantDraft);
      setPlayerGrantDraft(saved);
      if (selectedUid === user.uid) {
        onApplySelfLive?.(saved);
      }
      const targetUser = roster.find((r) => r.uid === selectedUid);
      setFeedback(`Applied grants, coins, weapons & role to ${targetUser?.displayName || selectedUid}!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to apply player grants.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSelfGrants = async () => {
    setBusy(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const saved = await writePlayerAdminGrants(user, user.uid, {
        ...selfGrantDraft,
        grantSeq: (selfGrantDraft.grantSeq || 0) + 1,
      });
      setSelfGrantDraft(saved);
      onApplySelfLive?.(saved);
      setFeedback('Sovereign Admin powers, coins, weapons & permissions applied immediately!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save self admin grants.');
    } finally {
      setBusy(false);
    }
  };

  const toggleArrItem = (arr: string[], id: string): string[] =>
    arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id];

  const handleSpawnWorldAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const assignAsMyGuard = agentRoleChoice === 'guard_follow';
      const resolvedWorld: GameWorldId = assignAsMyGuard ? adminWorldId : agentWorld;
      const resolvedBrain: AgentBrainMode = assignAsMyGuard ? 'grind' : agentRoleChoice;
      const useBeside =
        (assignAsMyGuard || (spawnBesideMe && resolvedWorld === adminWorldId)) &&
        typeof adminX === 'number' &&
        typeof adminY === 'number';
      const created = await createWorldAgentApi({
        name: agentName.trim() || undefined,
        race: agentRace,
        brainMode: resolvedBrain,
        worldId: resolvedWorld,
        level: Math.max(1, Math.min(800, Number(agentLevel) || 25)),
        x: useBeside ? (adminX as number) + (assignAsMyGuard ? -42 : 46) : undefined,
        y: useBeside ? (adminY as number) + 12 : undefined,
        guardOwnerId: assignAsMyGuard ? ownerClientId : null,
        guardOwnerName: assignAsMyGuard ? adminHeroName : null,
        createdBy: user.email || ADMIN_EMAIL,
      });
      const updatedList = worldAgents.map((a) =>
        assignAsMyGuard && a.guardOwnerId === ownerClientId
          ? { ...a, guardOwnerId: null, guardOwnerName: null }
          : a
      );
      updatedList.push(created);
      setWorldAgents(updatedList);
      onAgentsChanged?.(updatedList);
      setAgentName('');
      setFeedback(
        assignAsMyGuard
          ? `${created.name} (${AGENT_RACE_PROFILES[created.race].label} · Lv ${created.level}) is now following you as your Personal Guard!`
          : `${created.name} (${AGENT_RACE_PROFILES[created.race].label} · Lv ${created.level}) awakened in ${getWorldName(created.worldId)}!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to summon world adventurer.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAgentFollowGuard = async (ag: WorldAgentState) => {
    try {
      const isFollowingMe = ag.guardOwnerId === ownerClientId;
      const patch: Partial<WorldAgentState> = isFollowingMe
        ? {
            guardOwnerId: null,
            guardOwnerName: null,
          }
        : {
            guardOwnerId: ownerClientId,
            guardOwnerName: adminHeroName,
            worldId: adminWorldId,
            ...(typeof adminX === 'number' && typeof adminY === 'number'
              ? { x: adminX - 42, y: adminY + 12 }
              : {}),
          };
      const updated = await updateWorldAgentApi(ag.id, patch);
      const nextList = worldAgents.map((a) => {
        if (a.id === ag.id) return updated;
        if (!isFollowingMe && a.guardOwnerId === ownerClientId) {
          return {
            ...a,
            guardOwnerId: null,
            guardOwnerName: null,
            combatState: a.brainMode === 'mentor' ? 'teaching' : 'roaming',
          } as WorldAgentState;
        }
        return a;
      });
      setWorldAgents(nextList);
      onAgentsChanged?.(nextList);
      setFeedback(
        isFollowingMe
          ? `${updated.name} stopped following you.`
          : `${updated.name} is now following you as your Personal Guard!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update guard assignment.');
    }
  };

  const handleUpdateAgentBrain = async (ag: WorldAgentState, nextBrain: AgentBrainMode) => {
    try {
      const updated = await updateWorldAgentApi(ag.id, { brainMode: nextBrain });
      const nextList = worldAgents.map((a) => (a.id === ag.id ? updated : a));
      setWorldAgents(nextList);
      onAgentsChanged?.(nextList);
      setFeedback(`${updated.name} behavior switched to ${BRAIN_MODE_LABELS[nextBrain].label}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update behavior.');
    }
  };

  const handleDeleteAgent = async (ag: WorldAgentState) => {
    try {
      await deleteWorldAgentApi(ag.id);
      const nextList = worldAgents.filter((a) => a.id !== ag.id);
      setWorldAgents(nextList);
      onAgentsChanged?.(nextList);
      setFeedback(`${ag.name} removed from world.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to remove adventurer.');
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/84 p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.2 }}
        className="ornate-panel w-full max-w-5xl max-h-[88vh] rounded-sm flex flex-col overflow-hidden"
      >
        {/* Sovereign Admin Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-[#121824] border-b border-[#eab308]/40">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-sm bg-[#eab308]/20 border border-[#eab308]/60 flex items-center justify-center">
              <Crown className="w-4 h-4 text-[#fde047]" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base md:text-lg text-[#fef08a] tracking-wide">
                Sovereign Admin Citadel
              </h2>
              <p className="text-[11px] font-mono-num text-[#94a3b8]">
                Verified Super-Admin: <span className="text-[#4ade80]">{user.email}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {onTeleportToHeaven && (
              <button
                type="button"
                data-testid="admin-teleport-heaven-btn"
                onClick={() => {
                  onTeleportToHeaven();
                  onClose();
                }}
                className="px-3.5 py-1.5 rounded-sm bg-gradient-to-r from-[#fef9c3] via-[#ffffff] to-[#fde047] hover:brightness-105 border border-[#eab308] text-[#713f12] font-display font-extrabold text-xs tracking-wide flex items-center gap-1.5 shadow-[0_0_18px_rgba(250,204,21,0.45)] cursor-pointer transition-transform active:scale-95"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#ca8a04]" />
                <span>Teleport to Void (Heaven)</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Close Admin Panel"
              onClick={onClose}
              className="p-1.5 text-[#94a3b8] hover:text-[#f3ead8] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 px-5 py-2.5 bg-[#0e131e] border-b border-[#1e293b]">
          <button
            type="button"
            onClick={() => {
              setTab('erora');
              setFeedback(null);
              setErrorMsg(null);
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm flex items-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'erora'
                ? 'bg-[#dc2626] text-white border border-[#fca5a5]/70'
                : 'bg-[#1a0b0e] text-[#fecaca] border border-[#dc2626]/50 hover:border-[#ef4444]'
            }`}
          >
            <EroraSharinganIcon size={15} active={eroraActive} />
            <span>Erora &amp; World Souls</span>
          </button>
          {(
            [
              ['maintenance', 'Game Paused / Lock', PauseCircle],
              ['updates', 'Publish Updates & Sizes', Upload],
              ['players', 'Edit Players', Users],
              ['self', 'Edit Self & Powers', Sparkles],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setFeedback(null);
                setErrorMsg(null);
              }}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm flex items-center gap-1.5 cursor-pointer transition-colors ${
                tab === id
                  ? 'bg-[#c89d54] text-[#0b0e14]'
                  : 'bg-[#141a24] text-[#cbd5e1] border border-[#334155] hover:border-[#c89d54]/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Alerts */}
        {(feedback || errorMsg) && (
          <div className="px-5 pt-3">
            {feedback && (
              <div className="px-3 py-2 bg-[#166534]/40 border border-[#4ade80]/60 text-xs text-[#bbf7d0] rounded-sm">
                {feedback}
              </div>
            )}
            {errorMsg && (
              <div className="px-3 py-2 bg-[#7f1d1d]/55 border border-[#ef4444]/60 text-xs text-[#fecaca] rounded-sm">
                {errorMsg}
              </div>
            )}
          </div>
        )}

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {tab === 'maintenance' && (
            <div className="space-y-4 max-w-2xl">
              <div className="bg-[#141a24] border border-[#c89d54]/30 p-4 rounded-sm space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="font-display font-bold text-sm text-[#f3ead8] flex items-center gap-2">
                      {pausedDraft ? (
                        <Lock className="w-4 h-4 text-[#f87171]" />
                      ) : (
                        <PlayCircle className="w-4 h-4 text-[#4ade80]" />
                      )}
                      <span>Global Game Access Control</span>
                    </h3>
                    <p className="text-xs text-[#94a3b8] mt-1">
                      When paused, all non-admin players see a locked &ldquo;Game Paused — Can&apos;t Play Now&rdquo; screen until you resume.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPausedDraft((v) => !v)}
                    className={`px-4 py-2 text-xs font-bold rounded-sm border cursor-pointer whitespace-nowrap transition-colors ${
                      pausedDraft
                        ? 'bg-[#dc2626] border-[#f87171] text-white'
                        : 'bg-[#166534] border-[#4ade80] text-white'
                    }`}
                  >
                    {pausedDraft ? 'GAME PAUSED (LOCKED)' : 'GAME LIVE (OPEN)'}
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#c89d54] mb-1">
                    Maintenance Lock Message Shown to Players
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={pauseMessageDraft}
                    onChange={(e) => setPauseMessageDraft(e.target.value)}
                    placeholder="Can't play now — Sovereign server upgrade in progress..."
                    className="w-full px-3 py-2 bg-[#0b0e14] border border-[#334155] focus:border-[#c89d54] rounded-sm text-xs text-[#f3ead8] outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSavePause()}
                    className="btn-sovereign px-5 py-2 text-[#0b0e14] font-display font-bold text-xs tracking-wider rounded-sm cursor-pointer disabled:opacity-60"
                  >
                    {busy ? 'Saving...' : 'Apply Global Lock Setting'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setPausedDraft(true);
                      setPauseMessageDraft("Game Paused — Can't Play Now. Maintenance in progress.");
                    }}
                    className="px-3.5 py-2 bg-[#7f1d1d]/60 hover:bg-[#991b1b] border border-[#ef4444]/60 text-xs text-[#fecaca] rounded-sm cursor-pointer"
                  >
                    Preset: Can&apos;t Play Now
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'updates' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <form
                onSubmit={(e) => void handlePublishUpdate(e)}
                className="bg-[#141a24] border border-[#c89d54]/30 p-4 rounded-sm space-y-3.5"
              >
                <h3 className="font-display font-bold text-sm text-[#f3ead8]">
                  Publish New Game Update &amp; Patch Sizes
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#cbd5e1] mb-1">Version Tag</label>
                    <input
                      type="text"
                      maxLength={32}
                      value={updVersion}
                      onChange={(e) => setUpdVersion(e.target.value)}
                      className="w-full px-3 py-1.5 bg-[#0b0e14] border border-[#334155] rounded-sm text-xs text-[#f3ead8]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#cbd5e1] mb-1">Update Headline</label>
                    <input
                      type="text"
                      maxLength={100}
                      placeholder="e.g. Inferno Citadel Expansion"
                      value={updTitle}
                      onChange={(e) => setUpdTitle(e.target.value)}
                      className="w-full px-3 py-1.5 bg-[#0b0e14] border border-[#334155] rounded-sm text-xs text-[#f3ead8]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#cbd5e1] mb-1 flex items-center gap-1">
                      <Upload className="w-3 h-3 text-[#38bdf8]" />
                      <span>Upload Size (MB)</span>
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100000"
                      value={updUploadMb}
                      onChange={(e) => setUpdUploadMb(e.target.value)}
                      className="w-full px-3 py-1.5 bg-[#0b0e14] border border-[#334155] rounded-sm text-xs font-mono-num text-[#38bdf8]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#cbd5e1] mb-1 flex items-center gap-1">
                      <Download className="w-3 h-3 text-[#4ade80]" />
                      <span>Download Size (MB)</span>
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100000"
                      value={updDownloadMb}
                      onChange={(e) => setUpdDownloadMb(e.target.value)}
                      className="w-full px-3 py-1.5 bg-[#0b0e14] border border-[#334155] rounded-sm text-xs font-mono-num text-[#4ade80]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-[#cbd5e1] mb-1">Patch Notes / Update Message</label>
                  <textarea
                    rows={4}
                    maxLength={2000}
                    placeholder="Describe new arenas, balance changes, weapons, and bug fixes..."
                    value={updMessage}
                    onChange={(e) => setUpdMessage(e.target.value)}
                    className="w-full px-3 py-2 bg-[#0b0e14] border border-[#334155] rounded-sm text-xs text-[#f3ead8]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="btn-sovereign w-full py-2.5 text-[#0b0e14] font-display font-bold text-xs tracking-wider rounded-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{busy ? 'Publishing...' : 'Publish Update to All Players'}</span>
                </button>
              </form>

              <div className="bg-[#141a24] border border-[#1e293b] p-4 rounded-sm space-y-2.5 max-h-[420px] overflow-y-auto">
                <h3 className="font-display font-bold text-sm text-[#c89d54]">
                  Published Updates History ({systemUpdates.length})
                </h3>
                {systemUpdates.length === 0 ? (
                  <p className="text-xs text-[#94a3b8]">No published update entries yet. Current config: {systemConfig.latestVersion}</p>
                ) : (
                  systemUpdates.map((u) => (
                    <div key={u.id} className="bg-[#0b0e14] border border-[#334155] p-3 rounded-sm space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-xs text-[#fde047]">
                          {u.version} · {u.title}
                        </span>
                        <button
                          type="button"
                          aria-label={`Delete update ${u.version}`}
                          onClick={() => void deleteSystemUpdate(user, u.id)}
                          className="p-1 text-[#94a3b8] hover:text-[#f87171] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-xs text-[#cbd5e1] whitespace-pre-wrap">{u.message}</p>
                      <div className="flex items-center gap-3 text-[11px] font-mono-num text-[#94a3b8] pt-1">
                        <span className="text-[#38bdf8]">Upload: {u.uploadSizeMb} MB</span>
                        <span className="text-[#4ade80]">Download: {u.downloadSizeMb} MB</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'players' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Roster column */}
              <div className="bg-[#141a24] border border-[#1e293b] p-3 rounded-sm space-y-2 max-h-[460px] overflow-y-auto">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[#c89d54]">Registered Google Accounts</h3>
                  <button
                    type="button"
                    onClick={() => void loadRoster()}
                    className="p-1 text-[#cbd5e1] hover:text-[#fde047] cursor-pointer"
                    aria-label="Refresh player list"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${rosterLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>
                {roster.length === 0 ? (
                  <p className="text-xs text-[#94a3b8]">No player accounts found yet.</p>
                ) : (
                  roster.map((r) => (
                    <button
                      key={r.uid}
                      type="button"
                      onClick={() => void handleSelectPlayer(r.uid)}
                      className={`w-full text-left px-2.5 py-2 rounded-sm border text-xs cursor-pointer transition-colors ${
                        selectedUid === r.uid
                          ? 'bg-[#c89d54]/20 border-[#c89d54] text-[#fef08a]'
                          : 'bg-[#0b0e14] border-[#1e293b] text-[#cbd5e1] hover:border-[#475569]'
                      }`}
                    >
                      <div className="font-semibold truncate">{r.displayName}</div>
                      <div className="text-[10px] text-[#94a3b8] truncate">{r.email}</div>
                    </button>
                  ))
                )}
              </div>

              {/* Player editor */}
              <div className="lg:col-span-2 bg-[#141a24] border border-[#c89d54]/30 p-4 rounded-sm space-y-4">
                {selectedUid ? (
                  <>
                    <GrantEditorFields
                      draft={playerGrantDraft}
                      onChange={setPlayerGrantDraft}
                      weaponList={weaponList}
                      abilityList={abilityList}
                      toggleArrItem={toggleArrItem}
                      showPlayBlock
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSavePlayerGrants()}
                      className="btn-sovereign w-full py-2.5 text-[#0b0e14] font-display font-bold text-xs tracking-wider rounded-sm cursor-pointer disabled:opacity-60"
                    >
                      {busy ? 'Applying...' : 'Save Coins, Weapons, Powers & Role to Player'}
                    </button>
                  </>
                ) : (
                  <p className="text-xs text-[#94a3b8]">Select a player on the left to edit their coins, weapons, level, or permissions.</p>
                )}
              </div>
            </div>
          )}

          {tab === 'self' && (
            <div className="bg-[#141a24] border border-[#eab308]/40 p-4 rounded-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e293b] pb-2">
                <div>
                  <h3 className="font-display font-bold text-sm text-[#fde047]">
                    Sovereign Self-Grant Controls ({user.email})
                  </h3>
                  <p className="text-xs text-[#94a3b8]">
                    Modify your own Coins, Level (up to 800), Weapons, Abilities, and Permissions live right now.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSelfGrantDraft({
                      ...selfGrantDraft,
                      setGold: 9999999,
                      setLevel: 800,
                      bonusSkillPoints: 200,
                      grantedWeapons: ['chaos_omega_blade', 'celestial_seraph_spear', 'abyssal_void_scythe', 'inferno_hellblade'],
                      grantedAbilities: abilityList.map((a) => a.id),
                      role: 'admin',
                      permissions: AVAILABLE_ADMIN_PERMISSIONS.map((p) => p.id),
                      playBlocked: false,
                    })
                  }
                  className="px-3 py-1.5 bg-[#eab308]/20 hover:bg-[#eab308]/35 border border-[#eab308]/60 text-xs font-bold text-[#fde047] rounded-sm cursor-pointer"
                >
                  Preset: Max Sovereign Lv 800 + All Mythic Weapons
                </button>
              </div>

              <GrantEditorFields
                draft={selfGrantDraft}
                onChange={setSelfGrantDraft}
                weaponList={weaponList}
                abilityList={abilityList}
                toggleArrItem={toggleArrItem}
                showPlayBlock={false}
              />

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveSelfGrants()}
                className="btn-sovereign w-full py-3 text-[#0b0e14] font-display font-bold text-xs tracking-wider rounded-sm cursor-pointer disabled:opacity-60"
              >
                {busy ? 'Applying...' : 'Apply Powers, Coins & Weapons to My Hero Now'}
              </button>
            </div>
          )}

          {tab === 'erora' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* LEFT: Uchiha Sharingan "Erora" Skill — Locate Players & Instant Teleport */}
              <div className="bg-[#141a24] border border-[#dc2626]/55 p-4 rounded-sm space-y-4">
                <div className="flex items-center justify-between gap-3 border-b border-[#dc2626]/30 pb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-full bg-[#1f090d] border border-[#ef4444]/70 flex items-center justify-center shrink-0">
                      <EroraSharinganIcon size={34} active={eroraActive} />
                    </div>
                    <div>
                      <h3 className="font-display font-bold text-sm text-[#fecaca] tracking-wide">
                        Erora · Uchiha All-Seeing Eye
                      </h3>
                      <p className="text-[11px] text-[#94a3b8]">
                        Locate any player or living adventurer across all worlds and warp directly to them.
                      </p>
                    </div>
                  </div>
                  {onToggleErora && (
                    <button
                      type="button"
                      onClick={onToggleErora}
                      className={`px-3 py-1.5 text-xs font-bold rounded-sm border cursor-pointer shrink-0 transition-colors ${
                        eroraActive
                          ? 'bg-[#dc2626] border-[#fca5a5] text-white'
                          : 'bg-[#0b0e14] border-[#dc2626]/60 text-[#fca5a5] hover:bg-[#450a0a]'
                      }`}
                    >
                      {eroraActive ? 'ERORA SIGHT ON [X]' : 'ACTIVATE ERORA [X]'}
                    </button>
                  )}
                </div>

                <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#fca5a5]">
                    <span>Detected Players &amp; Living Adventurers ({eroraTargets.length})</span>
                    <span className="font-mono-num text-[#94a3b8]">
                      Your World: {getWorldName(adminWorldId)}
                    </span>
                  </div>

                  {eroraTargets.length === 0 ? (
                    <div className="bg-[#0b0e14] border border-[#1e293b] p-4 rounded-sm text-xs text-[#94a3b8] text-center">
                      No other players or summoned souls detected yet. Summon an adventurer on the right or join a multiplayer realm!
                    </div>
                  ) : (
                    eroraTargets.map((tgt) => (
                      <div
                        key={tgt.id}
                        className="bg-[#0b0e14] border border-[#334155] hover:border-[#ef4444]/70 px-3 py-2.5 rounded-sm flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-1.5 py-0.5 text-[9px] font-bold uppercase rounded-[2px] ${
                                tgt.kind === 'player'
                                  ? 'bg-[#0284c7]/30 text-[#7dd3fc] border border-[#38bdf8]/50'
                                  : 'bg-[#7c2d12]/40 text-[#fdba74] border border-[#f97316]/50'
                              }`}
                            >
                              {tgt.kind === 'player' ? 'Player' : tgt.race}
                            </span>
                            <span className="font-bold text-xs text-[#f3ead8] truncate">{tgt.name}</span>
                            <span className="text-[10px] font-mono-num text-[#fde047]">Lv {tgt.level}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[10px] text-[#94a3b8] font-mono-num">
                            <span className="flex items-center gap-0.5 text-[#38bdf8]">
                              <MapPin className="w-3 h-3" />
                              {tgt.biomeName}
                            </span>
                            <span>({tgt.tileX}, {tgt.tileY})</span>
                            <span>
                              {tgt.worldId === adminWorldId ? `${tgt.distanceTiles} tiles away` : `${getWorldName(tgt.worldId)}`}
                            </span>
                            <span className="text-[#4ade80]">
                              HP {tgt.hp}/{tgt.maxHp}
                            </span>
                          </div>
                        </div>

                        {onEroraTeleport && (
                          <button
                            type="button"
                            onClick={() => {
                              onEroraTeleport(tgt.id);
                              onClose();
                            }}
                            className="px-2.5 py-1.5 bg-[#dc2626] hover:bg-[#ef4444] text-white text-[11px] font-bold rounded-sm flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <Navigation className="w-3 h-3" />
                            <span>Teleport</span>
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* RIGHT: Summon Never-End Persistent Living World Adventurers (4 Races, 3 Brains) */}
              <div className="bg-[#141a24] border border-[#c89d54]/40 p-4 rounded-sm space-y-4">
                <div>
                  <h3 className="font-display font-bold text-sm text-[#fde047] flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-[#fde047]" />
                    <span>Summon Living World Adventurer (Immortal · All Players)</span>
                  </h3>
                  <p className="text-[11px] text-[#94a3b8] mt-0.5">
                    Creates a persistent player-minded adventurer who lives forever on the server, never wears a bot label, and can be recruited as a Personal Guard with <strong className="text-[#fde047]">[E]</strong>.
                  </p>
                </div>

                <form onSubmit={(e) => void handleSpawnWorldAgent(e)} className="space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-[#cbd5e1] mb-1">Adventurer Name</label>
                      <input
                        type="text"
                        maxLength={22}
                        placeholder="Auto fantasy name..."
                        value={agentName}
                        onChange={(e) => setAgentName(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-[#0b0e14] border border-[#334155] rounded-sm text-xs text-[#f3ead8]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#cbd5e1] mb-1">Starting Level (1–800)</label>
                      <input
                        type="number"
                        min={1}
                        max={800}
                        value={agentLevel}
                        onChange={(e) => setAgentLevel(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-[#0b0e14] border border-[#334155] rounded-sm text-xs font-mono-num text-[#f3ead8]"
                      />
                    </div>
                  </div>

                  {/* Race Selector (Human / Rabbit / Devil / Shark) */}
                  <div>
                    <label className="block text-[11px] text-[#c89d54] font-semibold mb-1">Race</label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['human', 'rabbit', 'devil', 'shark'] as AgentRace[]).map((r) => {
                        const prof = AGENT_RACE_PROFILES[r];
                        const active = agentRace === r;
                        return (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setAgentRace(r)}
                            className={`px-2 py-1.5 rounded-sm border text-center cursor-pointer transition-colors ${
                              active
                                ? 'bg-[#c89d54]/25 border-[#fde047] text-[#fef08a]'
                                : 'bg-[#0b0e14] border-[#334155] text-[#cbd5e1] hover:border-[#64748b]'
                            }`}
                          >
                            <div className="text-xs font-bold">{prof.label}</div>
                            <div className="text-[9px] text-[#94a3b8] truncate">{prof.title}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Role / Brain Selector (Follow Guard / Grind XP / Fighter PvP / Mentor) */}
                  <div>
                    <label className="block text-[11px] text-[#c89d54] font-semibold mb-1">
                      Brain &amp; Assignment Choice
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['guard_follow', 'Follow Me · My Guard', 'Follows beside you & fights threats'],
                          ['grind', 'Grind Levels & XP', 'Hunts monsters, earns XP & levels up'],
                          ['pvp_hunt', 'Fighter · Attack Players', 'Chases & attacks other players'],
                          ['mentor', 'Teach & Guide Players', 'Stops & teaches players tips'],
                        ] as const
                      ).map(([id, title, desc]) => {
                        const active = agentRoleChoice === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setAgentRoleChoice(id)}
                            className={`px-2.5 py-1.5 rounded-sm border text-left cursor-pointer transition-colors ${
                              active
                                ? id === 'guard_follow'
                                  ? 'bg-[#854d0e]/45 border-[#fde047] text-[#fef08a]'
                                  : id === 'pvp_hunt'
                                  ? 'bg-[#7f1d1d]/45 border-[#f87171] text-[#fecaca]'
                                  : 'bg-[#0369a1]/35 border-[#38bdf8] text-[#e0f2fe]'
                                : 'bg-[#0b0e14] border-[#334155] text-[#cbd5e1] hover:border-[#64748b]'
                            }`}
                          >
                            <div className="text-[11px] font-bold flex items-center gap-1">
                              {id === 'guard_follow' && <Shield className="w-3 h-3 text-[#fde047]" />}
                              {id === 'pvp_hunt' && <Swords className="w-3 h-3 text-[#f87171]" />}
                              <span>{title}</span>
                            </div>
                            <div className="text-[9px] text-[#94a3b8] truncate">{desc}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Target World & Spawn Anchor */}
                  {agentRoleChoice !== 'guard_follow' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                      <div>
                        <label className="block text-[11px] text-[#cbd5e1] mb-1">Place in World</label>
                        <select
                          value={agentWorld}
                          onChange={(e) => setAgentWorld(e.target.value as GameWorldId)}
                          className="w-full px-2.5 py-1.5 bg-[#0b0e14] border border-[#334155] rounded-sm text-xs text-[#f3ead8]"
                        >
                          <option value="mortal">Mortal Aetheria</option>
                          <option value="inferno">World 1 · Inferno Citadel</option>
                          <option value="abyss">World 2 · Abyssal Void</option>
                          <option value="celestial">World 3 · Celestial Aetherium</option>
                          <option value="chaos">World 4 · Chaos Omega</option>
                          <option value="heaven">Void · White-Gold Heaven (Admin Only)</option>
                        </select>
                      </div>
                      {agentWorld === adminWorldId && typeof adminX === 'number' && (
                        <label className="flex items-center gap-2 text-xs text-[#cbd5e1] cursor-pointer pb-1.5">
                          <input
                            type="checkbox"
                            checked={spawnBesideMe}
                            onChange={(e) => setSpawnBesideMe(e.target.checked)}
                          />
                          <span>Spawn beside my hero</span>
                        </label>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="btn-sovereign w-full py-2 text-[#0b0e14] font-display font-bold text-xs tracking-wider rounded-sm cursor-pointer disabled:opacity-60"
                  >
                    {busy
                      ? 'Summoning...'
                      : agentRoleChoice === 'guard_follow'
                      ? 'Summon Personal Guard Following Me Now'
                      : 'Summon Eternal World Adventurer'}
                  </button>
                </form>

                {/* Active Persistent Adventurers Roster */}
                <div className="space-y-1.5 max-h-[210px] overflow-y-auto pt-2 border-t border-[#1e293b]">
                  <div className="text-[11px] font-semibold text-[#c89d54]">
                    Active World Adventurers ({worldAgents.length})
                  </div>
                  {worldAgents.map((ag) => {
                    const isMyGuard = ag.guardOwnerId === ownerClientId;
                    const reqXp = getAgentXpToNext(ag.level);
                    const xpPct = reqXp > 0 ? Math.min(100, Math.round((ag.xp / reqXp) * 100)) : 100;
                    return (
                      <div
                        key={ag.id}
                        className="bg-[#0b0e14] border border-[#334155] px-2.5 py-2 rounded-sm flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-[#f3ead8] truncate flex items-center gap-1.5">
                            <span>{ag.name}</span>
                            <span className="text-[10px] font-mono-num text-[#fde047]">Lv {ag.level}</span>
                            <span className="text-[10px] text-[#38bdf8] uppercase">{ag.race}</span>
                            {ag.guardOwnerName && (
                              <span className="px-1 py-0.5 text-[9px] bg-[#166534]/50 text-[#86efac] rounded-[2px] flex items-center gap-0.5">
                                <Shield className="w-2.5 h-2.5" /> Guard: {ag.guardOwnerName}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#94a3b8] flex flex-wrap items-center gap-2">
                            <span>{getWorldName(ag.worldId)}</span>
                            <span>Kills: {ag.kills}</span>
                            <span className="font-mono-num text-[#38bdf8]">
                              {ag.level >= 800 ? 'MAX LV' : `XP ${ag.xp}/${reqXp} (${xpPct}%)`}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleToggleAgentFollowGuard(ag)}
                            className={`px-2 py-1 rounded-sm text-[10px] font-bold border cursor-pointer flex items-center gap-1 ${
                              isMyGuard
                                ? 'bg-[#854d0e]/50 border-[#fde047] text-[#fef08a]'
                                : 'bg-[#141a24] border-[#334155] text-[#cbd5e1] hover:border-[#fde047]/60'
                            }`}
                          >
                            <Shield className="w-2.5 h-2.5" />
                            <span>{isMyGuard ? 'Following You' : 'Follow Me'}</span>
                          </button>
                          <select
                            aria-label={`Behavior for ${ag.name}`}
                            value={ag.brainMode}
                            onChange={(e) => void handleUpdateAgentBrain(ag, e.target.value as AgentBrainMode)}
                            className="px-1.5 py-1 bg-[#141a24] border border-[#334155] rounded-sm text-[10px] text-[#cbd5e1]"
                          >
                            <option value="grind">Grind XP</option>
                            <option value="pvp_hunt">Fight Players</option>
                            <option value="mentor">Teach Players</option>
                          </select>
                          <button
                            type="button"
                            aria-label={`Remove ${ag.name}`}
                            onClick={() => void handleDeleteAgent(ag)}
                            className="p-1 text-[#94a3b8] hover:text-[#f87171] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};

interface GrantEditorFieldsProps {
  draft: PlayerAdminGrants;
  onChange: React.Dispatch<React.SetStateAction<PlayerAdminGrants>>;
  weaponList: { id: string; name: string; rarity: string }[];
  abilityList: { id: string; name: string }[];
  toggleArrItem: (arr: string[], id: string) => string[];
  showPlayBlock: boolean;
}

const GrantEditorFields: React.FC<GrantEditorFieldsProps> = ({
  draft,
  onChange,
  weaponList,
  abilityList,
  toggleArrItem,
  showPlayBlock,
}) => (
  <div className="space-y-4">
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      <div>
        <label className="block text-[11px] text-[#fde047] mb-1 flex items-center gap-1">
          <Coins className="w-3 h-3" />
          <span>Set Coins (Gold)</span>
        </label>
        <input
          type="number"
          min={0}
          max={1000000000}
          placeholder="Keep current"
          value={draft.setGold ?? ''}
          onChange={(e) =>
            onChange((p) => ({
              ...p,
              setGold: e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
            }))
          }
          className="w-full px-2.5 py-1.5 bg-[#0b0e14] border border-[#334155] rounded-sm text-xs font-mono-num text-[#f3ead8]"
        />
      </div>
      <div>
        <label className="block text-[11px] text-[#38bdf8] mb-1">Set Level (1–800)</label>
        <input
          type="number"
          min={1}
          max={800}
          placeholder="Keep current"
          value={draft.setLevel ?? ''}
          onChange={(e) =>
            onChange((p) => ({
              ...p,
              setLevel: e.target.value === '' ? null : Math.max(1, Math.min(800, Number(e.target.value))),
            }))
          }
          className="w-full px-2.5 py-1.5 bg-[#0b0e14] border border-[#334155] rounded-sm text-xs font-mono-num text-[#f3ead8]"
        />
      </div>
      <div>
        <label className="block text-[11px] text-[#4ade80] mb-1">Bonus Skill Points</label>
        <input
          type="number"
          min={0}
          max={5000}
          value={draft.bonusSkillPoints}
          onChange={(e) =>
            onChange((p) => ({
              ...p,
              bonusSkillPoints: Math.max(0, Math.min(5000, Number(e.target.value) || 0)),
            }))
          }
          className="w-full px-2.5 py-1.5 bg-[#0b0e14] border border-[#334155] rounded-sm text-xs font-mono-num text-[#f3ead8]"
        />
      </div>
      <div>
        <label className="block text-[11px] text-[#c89d54] mb-1">Player Role</label>
        <select
          value={draft.role}
          onChange={(e) => onChange((p) => ({ ...p, role: e.target.value as PlayerRole }))}
          className="w-full px-2.5 py-1.5 bg-[#0b0e14] border border-[#334155] rounded-sm text-xs text-[#f3ead8]"
        >
          <option value="player">Player</option>
          <option value="vip">VIP</option>
          <option value="moderator">Moderator</option>
          <option value="admin">Admin</option>
        </select>
      </div>
      <div>
        <label className="block text-[11px] text-[#38bdf8] mb-1">Assigned Race</label>
        <select
          value={draft.assignedRace || ''}
          onChange={(e) =>
            onChange((p) => ({
              ...p,
              assignedRace: (e.target.value ? e.target.value : null) as PlayerRace | null,
            }))
          }
          className="w-full px-2.5 py-1.5 bg-[#0b0e14] border border-[#334155] rounded-sm text-xs text-[#f3ead8]"
        >
          <option value="">Keep Player&apos;s Race</option>
          <option value="human">Human</option>
          <option value="rabbit">Rabbit</option>
          <option value="devil">Devil</option>
          <option value="shark">Shark</option>
        </select>
      </div>
    </div>

    {/* Special Powers & Permissions */}
    <div>
      <div className="text-[11px] font-semibold text-[#c89d54] mb-1.5 flex items-center gap-1">
        <ShieldAlert className="w-3.5 h-3.5" />
        <span>Powers &amp; Special Permissions</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {AVAILABLE_ADMIN_PERMISSIONS.map((perm) => {
          const active = draft.permissions.includes(perm.id);
          return (
            <button
              key={perm.id}
              type="button"
              onClick={() => onChange((p) => ({ ...p, permissions: toggleArrItem(p.permissions, perm.id) }))}
              className={`text-left px-3 py-2 rounded-sm border text-xs cursor-pointer transition-colors ${
                active
                  ? 'bg-[#c89d54]/20 border-[#c89d54] text-[#fef08a]'
                  : 'bg-[#0b0e14] border-[#1e293b] text-[#94a3b8] hover:border-[#475569]'
              }`}
            >
              <div className="font-semibold">{perm.label}</div>
              <div className="text-[10px] opacity-80">{perm.desc}</div>
            </button>
          );
        })}
      </div>
    </div>

    {/* Weapons selector */}
    <div>
      <div className="text-[11px] font-semibold text-[#c89d54] mb-1.5 flex items-center gap-1">
        <Swords className="w-3.5 h-3.5" />
        <span>Grant Weapons ({draft.grantedWeapons.length} selected)</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-36 overflow-y-auto bg-[#0b0e14] border border-[#1e293b] p-2 rounded-sm">
        {weaponList.map((w) => {
          const checked = draft.grantedWeapons.includes(w.id);
          return (
            <button
              key={w.id}
              type="button"
              onClick={() =>
                onChange((p) => ({ ...p, grantedWeapons: toggleArrItem(p.grantedWeapons, w.id) }))
              }
              className={`px-2 py-1 text-left text-[11px] rounded-sm border truncate cursor-pointer ${
                checked
                  ? 'bg-[#c89d54]/25 border-[#fde047] text-[#fef08a]'
                  : 'bg-[#141a24] border-[#1e293b] text-[#cbd5e1] hover:border-[#475569]'
              }`}
            >
              {w.name}
            </button>
          );
        })}
      </div>
    </div>

    {/* Abilities */}
    <div>
      <div className="text-[11px] font-semibold text-[#c89d54] mb-1.5">
        Unlock Special Abilities ({draft.grantedAbilities.length})
      </div>
      <div className="flex flex-wrap gap-1.5">
        {abilityList.map((ab) => {
          const checked = draft.grantedAbilities.includes(ab.id);
          return (
            <button
              key={ab.id}
              type="button"
              onClick={() =>
                onChange((p) => ({ ...p, grantedAbilities: toggleArrItem(p.grantedAbilities, ab.id) }))
              }
              className={`px-2.5 py-1 text-[11px] rounded-sm border cursor-pointer ${
                checked
                  ? 'bg-[#38bdf8]/20 border-[#38bdf8] text-[#e0f2fe]'
                  : 'bg-[#0b0e14] border-[#334155] text-[#94a3b8]'
              }`}
            >
              {ab.name}
            </button>
          );
        })}
      </div>
    </div>

    {showPlayBlock && (
      <div className="flex items-center justify-between bg-[#7f1d1d]/30 border border-[#ef4444]/40 px-3 py-2 rounded-sm">
        <div className="text-xs text-[#fecaca] flex items-center gap-2">
          <Ban className="w-4 h-4 text-[#f87171]" />
          <span>Suspend / Block This Player From Playing</span>
        </div>
        <button
          type="button"
          onClick={() => onChange((p) => ({ ...p, playBlocked: !p.playBlocked }))}
          className={`px-3 py-1 text-xs font-bold rounded-sm cursor-pointer ${
            draft.playBlocked ? 'bg-[#dc2626] text-white' : 'bg-[#1e293b] text-[#cbd5e1]'
          }`}
        >
          {draft.playBlocked ? 'BLOCKED' : 'ALLOWED'}
        </button>
      </div>
    )}
  </div>
);
