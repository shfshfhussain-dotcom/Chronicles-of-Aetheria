import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, Cloud, CloudOff, Crown, Download, Globe, LogOut, Pencil, RefreshCw, RotateCcw, Shield, SlidersHorizontal, Sparkles, Sword, UploadCloud } from 'lucide-react';
import {
  fetchRealmServers,
  loadHeroProfile,
  realmSocket,
  saveHeroProfile,
} from '../game/serverClient';
import { CharacterCustomization, PlayerRace, RealmServerInfo, SaveSlotData, TargetFps } from '../game/types';
import { getWorldMaxLevelCap } from '../game/worlds';
import { createDefaultAccountVault, mergeAccountVaults } from '../game/cloudSyncLogic';
import { loadLocalAccountVault, saveLocalAccountVault } from '../game/storage';
import { CharacterEditor } from './CharacterEditor';
import { useFirebase } from './FirebaseProvider';
import { ServerBrowser } from './ServerBrowser';

interface TitleScreenProps {
  existingSaves: SaveSlotData[];
  cloudSlotIds: string[];
  targetFps?: TargetFps;
  onStartNew: (custom: CharacterCustomization) => void;
  onContinue: (save: SaveSlotData) => void;
  onUpdateSaveCustomization: (
    save: SaveSlotData,
    nextCustom: CharacterCustomization,
    goldCost?: number
  ) => Promise<SaveSlotData | void> | void;
  onJoinServer: (server: RealmServerInfo, custom: CharacterCustomization, password?: string) => Promise<void>;
  onUploadSaveToCloud?: (save: SaveSlotData) => Promise<void>;
  onOpenUpdates?: () => void;
  onOpenSettings?: () => void;
  onOpenAdmin?: () => void;
}

function formatSavedTime(iso: string): string {
  try {
    const dt = new Date(iso);
    const diffSec = Math.max(0, Math.round((Date.now() - dt.getTime()) / 1000));
    if (diffSec < 60) return 'Saved moments ago';
    if (diffSec < 3600) return `Saved ${Math.floor(diffSec / 60)}m ago`;
    return `Saved ${dt.toLocaleDateString()} ${dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  } catch {
    return 'Saved chronicle';
  }
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  existingSaves,
  cloudSlotIds,
  targetFps = 60,
  onStartNew,
  onContinue,
  onUpdateSaveCustomization,
  onJoinServer,
  onUploadSaveToCloud,
  onOpenUpdates,
  onOpenSettings,
  onOpenAdmin,
}) => {
  const {
    user,
    isSuperAdmin,
    systemConfig,
    signingIn,
    cloudSyncing,
    cloudError,
    cloudHeroProfile,
    accountVault,
    signInWithGoogle,
    signOutGoogle,
    syncHeroToCloud,
    syncVaultToCloud,
    refreshCloudData,
    clearCloudError,
  } = useFirebase();

  const [view, setView] = useState<'home' | 'forge' | 'servers'>('home');
  const [showSlots, setShowSlots] = useState(false);
  const [custom, setCustom] = useState<CharacterCustomization>(() => loadHeroProfile());
  const [editingSavedTarget, setEditingSavedTarget] = useState<SaveSlotData | null>(null);
  const [forgeFeedback, setForgeFeedback] = useState<string | null>(null);
  const [onlineServersCount, setOnlineServersCount] = useState<number | null>(null);
  const lastCloudSyncKeyRef = useRef<string>('');

  const latestSave = existingSaves[0] || null;

  useEffect(() => {
    if (view === 'forge') return;
    const syncKey = `${cloudHeroProfile?.name || ''}:${cloudHeroProfile?.race || ''}:${accountVault?.activeRace || ''}:${accountVault?.updatedAtIso || ''}:${(accountVault?.unlockedRaces || []).join(',')}`;
    if (!syncKey || syncKey === lastCloudSyncKeyRef.current) return;
    lastCloudSyncKeyRef.current = syncKey;

    if (cloudHeroProfile) {
      setCustom((prev) => {
        const mergedRaces = Array.from(
          new Set<PlayerRace>([
            ...(cloudHeroProfile.unlockedRaces || []),
            ...(accountVault?.unlockedRaces || []),
            ...(prev.unlockedRaces || []),
          ])
        ).slice(0, 4);
        const resolvedRace = cloudHeroProfile.race || accountVault?.activeRace || prev.race || 'human';
        return {
          ...cloudHeroProfile,
          race: resolvedRace,
          unlockedRaces: mergedRaces.length > 0 ? mergedRaces : cloudHeroProfile.unlockedRaces,
          raceSpinsUsed: Math.max(
            cloudHeroProfile.raceSpinsUsed || 0,
            accountVault?.raceSpinsUsed || 0,
            prev.raceSpinsUsed || 0
          ),
        };
      });
    } else if (accountVault) {
      setCustom((prev) => {
        const mergedRaces = Array.from(
          new Set<PlayerRace>([...(accountVault.unlockedRaces || []), ...(prev.unlockedRaces || [])])
        ).slice(0, 4);
        return {
          ...prev,
          race: accountVault.activeRace || prev.race || 'human',
          unlockedRaces: mergedRaces.length > 0 ? mergedRaces : prev.unlockedRaces,
          raceSpinsUsed: Math.max(accountVault.raceSpinsUsed || 0, prev.raceSpinsUsed || 0),
        };
      });
    }
  }, [cloudHeroProfile, accountVault, view]);

  useEffect(() => {
    fetchRealmServers()
      .then((list) => setOnlineServersCount(list.filter((s) => s.status === 'online').length))
      .catch(() => {});
    const unsub = realmSocket.subscribeServers((list) => {
      setOnlineServersCount(list.filter((s) => s.status === 'online').length);
    });
    return unsub;
  }, []);

  const openNewForge = () => {
    setEditingSavedTarget(null);
    setForgeFeedback(null);
    setView('forge');
  };

  const openEditSavedHero = (save: SaveSlotData) => {
    setEditingSavedTarget(save);
    setCustom({ ...save.customization });
    setForgeFeedback(null);
    setView('forge');
  };

  const handleSaveHero = (nextCustom: CharacterCustomization) => {
    const clean = saveHeroProfile(nextCustom);
    setCustom(clean);
    void syncHeroToCloud(clean);
    const scope = user?.uid || 'local';
    const localVault = accountVault || loadLocalAccountVault(scope) || createDefaultAccountVault(scope);
    const nowIso = new Date().toISOString();
    const nextVault = mergeAccountVaults(
      {
        unlockedRaces: Array.from(
          new Set<PlayerRace>([
            ...(clean.unlockedRaces || []),
            ...(clean.race && clean.race !== 'human' ? [clean.race] : []),
          ])
        ).slice(0, 4),
        activeRace: clean.race || localVault.activeRace || 'human',
        raceSpinsUsed: Math.max(localVault.raceSpinsUsed, clean.raceSpinsUsed || 0),
        updatedAtIso: nowIso,
      },
      localVault,
      scope
    );
    nextVault.activeRace = clean.race || nextVault.activeRace || 'human';
    nextVault.updatedAtIso = nowIso;
    saveLocalAccountVault(nextVault, scope);
    void syncVaultToCloud(nextVault);
    if (editingSavedTarget) {
      void onUpdateSaveCustomization(editingSavedTarget, clean);
      setForgeFeedback(`Updated saved hero "${clean.name}"${user ? ' & synced to Google Cloud' : ''}!`);
    } else {
      setForgeFeedback(`Saved character profile "${clean.name}"${user ? ' & synced to Google Cloud' : ''}!`);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-20 flex flex-col justify-between p-5 md:p-10 pointer-events-none"
    >
      {/* Atmospheric Edge Scrim keeping center castle vista readable */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            view === 'home'
              ? 'radial-gradient(circle at 68% 45%, rgba(11,14,20,0.16) 0%, rgba(11,14,20,0.82) 70%, rgba(8,10,16,0.96) 100%)'
              : 'rgba(8, 11, 18, 0.78)',
        }}
      />

      {/* Top Menu Navigation Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pointer-events-auto">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['home', 'Main Menu'],
              ['servers', onlineServersCount !== null ? `Realm Servers (${onlineServersCount})` : 'Realm Servers'],
              ['forge', 'Character Forge'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (id === 'forge') setEditingSavedTarget(null);
                setForgeFeedback(null);
                setView(id);
              }}
              className={`relative px-4 py-2 text-xs font-display font-bold tracking-wider rounded-sm border cursor-pointer whitespace-nowrap transition-colors ${
                view === id
                  ? 'text-[#0b0e14] border-[#c89d54]'
                  : 'bg-[#111622]/90 text-[#cbd5e1] border-[#c89d54]/30 hover:text-[#f3ead8] hover:border-[#c89d54]/60'
              }`}
            >
              {view === id && (
                <motion.span
                  layoutId="main-menu-tab"
                  transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                  className="absolute inset-0 bg-[#c89d54] rounded-[1px]"
                />
              )}
              <span className="relative z-10">{label}</span>
            </button>
          ))}

          {onOpenUpdates && (
            <button
              type="button"
              onClick={onOpenUpdates}
              className="px-3.5 py-2 text-xs font-display font-bold tracking-wider rounded-sm border bg-[#111622]/90 text-[#bae6fd] border-[#38bdf8]/40 hover:bg-[#1a2436] hover:border-[#38bdf8]/80 cursor-pointer whitespace-nowrap flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#38bdf8]" />
              <span>Updates</span>
              <span className="text-[10px] font-mono-num text-[#38bdf8]">
                {systemConfig.latestVersion} · ↓{systemConfig.downloadSizeMb}MB
              </span>
            </button>
          )}

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-3.5 py-2 text-xs font-display font-bold tracking-wider rounded-sm border bg-[#111622]/90 text-[#f3ead8] border-[#c89d54]/40 hover:bg-[#1a2234] hover:border-[#c89d54]/80 cursor-pointer whitespace-nowrap flex items-center gap-1.5 transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#c89d54]" />
              <span>Settings</span>
              <span className="text-[10px] font-mono-num text-[#fde047]">{targetFps} FPS</span>
            </button>
          )}

          {isSuperAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="px-3.5 py-2 text-xs font-display font-bold tracking-wider rounded-sm border bg-[#451a03]/85 text-[#fde047] border-[#fbbf24]/75 hover:bg-[#78350f]/90 cursor-pointer whitespace-nowrap flex items-center gap-1.5 transition-colors"
            >
              <Crown className="w-3.5 h-3.5 text-[#fbbf24]" />
              <span>Admin Panel</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user ? (
            <div className="flex items-center gap-2 bg-[#111622]/95 border border-[#c89d54]/45 px-3 py-1.5 rounded-sm text-xs">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Google Account'}
                  className="w-5 h-5 rounded-full border border-[#c89d54]/50 object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <Cloud className="w-4 h-4 text-[#4ade80]" />
              )}
              <div className="leading-tight">
                <div className="font-semibold text-[#f3ead8] truncate max-w-[140px]">
                  {user.displayName || user.email}
                </div>
                <div className="text-[10px] font-mono-num text-[#4ade80]">
                  {cloudSyncing ? 'Syncing Cloud...' : 'Google Cloud Linked'}
                </div>
              </div>
              <button
                type="button"
                aria-label="Refresh Google Cloud Save"
                title="Load Latest Cloud Account Data"
                onClick={() => void refreshCloudData()}
                className="p-1 text-[#cbd5e1] hover:text-[#fde047] cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${cloudSyncing ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                aria-label="Sign out of Google Account"
                title="Sign Out"
                onClick={() => void signOutGoogle()}
                className="p-1 text-[#94a3b8] hover:text-[#f87171] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void signInWithGoogle()}
              className="px-3.5 py-1.5 bg-[#111622]/95 hover:bg-[#1a2234] border border-[#c89d54]/55 text-xs text-[#f3ead8] font-medium rounded-sm flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors disabled:opacity-60"
            >
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.2-1.5 3.6-5.4 3.6-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z" />
                <path fill="#34A853" d="M3.3 7.5l3.2 2.3C7.4 7.8 9.5 6.3 12 6.3c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2.2 12 2.2 8.2 2.2 4.9 4.4 3.3 7.5z" />
                <path fill="#FBBC05" d="M12 21.8c2.6 0 4.8-.9 6.4-2.3l-3-2.4c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.4c1.6 3.2 4.9 5.4 8.8 5.4z" />
                <path fill="#4285F4" d="M21.4 12.2c0-.7-.1-1.3-.2-1.9H12v3.8h5.3c-.3 1.4-1.1 2.5-2.2 3.2l3 2.4c1.8-1.6 3.3-4.1 3.3-7.5z" />
              </svg>
              <span>{signingIn ? 'Connecting...' : 'Sign in with Google'}</span>
            </button>
          )}

          <div className="hidden sm:flex items-center gap-2 text-xs text-[#cbd5e1] bg-[#111622]/90 border border-[#c89d54]/30 px-3 py-1.5 rounded-sm">
            <span>Active Hero:</span>
            <span className="font-display font-bold text-[#fde047]">{custom.name || 'Alden'}</span>
            <span className="text-[10px] uppercase font-mono-num px-1.5 py-0.5 rounded-[2px] bg-[#1e293b] text-[#38bdf8] border border-[#38bdf8]/40">
              {custom.race || 'human'}
            </span>
            <button
              type="button"
              onClick={openNewForge}
              className="text-[#c89d54] hover:text-[#fde047] ml-1 cursor-pointer"
              title="Edit Hero Name & Look"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {cloudError && (
        <div className="relative z-10 mt-2 max-w-xl bg-[#7f1d1d]/85 border border-[#ef4444]/60 px-3.5 py-2 rounded-sm text-xs text-[#fecaca] flex items-center justify-between gap-2 pointer-events-auto">
          <span className="truncate">{cloudError}</span>
          <button type="button" onClick={clearCloudError} className="text-white font-bold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <div className="relative z-10 my-auto flex justify-start w-full">
        <AnimatePresence mode="wait">
          {view === 'servers' ? (
            <motion.div
              key="view-servers"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="w-full flex justify-center"
            >
              <ServerBrowser
                customization={custom}
                onJoinServer={(srv, password) => onJoinServer(srv, custom, password)}
                onClose={() => setView('home')}
              />
            </motion.div>
          ) : view === 'forge' ? (
            <motion.div
              key="view-forge"
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: -8 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="ornate-panel p-5 rounded-sm w-full max-w-2xl max-h-[80vh] overflow-y-auto pointer-events-auto space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#c89d54]/25 pb-2.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#c89d54]" />
                  <h2 className="font-display text-lg font-bold text-[#f3ead8]">
                    {editingSavedTarget
                      ? `Edit Saved Hero · ${editingSavedTarget.customization.name}`
                      : 'Character Forge'}
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  {latestSave && !editingSavedTarget && (
                    <button
                      type="button"
                      onClick={() => openEditSavedHero(latestSave)}
                      className="px-2.5 py-1 bg-[#141a24] hover:bg-[#1e293b] border border-[#c89d54]/40 text-[11px] text-[#fde047] rounded-sm cursor-pointer whitespace-nowrap"
                    >
                      Load Saved Hero ({latestSave.customization.name})
                    </button>
                  )}
                  {editingSavedTarget && (
                    <button
                      type="button"
                      onClick={openNewForge}
                      className="px-2.5 py-1 bg-[#141a24] border border-[#334155] text-[11px] text-[#cbd5e1] rounded-sm cursor-pointer whitespace-nowrap"
                    >
                      New Hero Mode
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setView('home')}
                    className="text-xs text-[#94a3b8] hover:text-[#f3ead8] cursor-pointer whitespace-nowrap"
                  >
                    Back
                  </button>
                </div>
              </div>

              {forgeFeedback && (
                <div className="px-3 py-2 bg-[#166534]/35 border border-[#4ade80]/50 text-xs text-[#bbf7d0] rounded-sm">
                  {forgeFeedback}
                </div>
              )}

              <CharacterEditor
                value={custom}
                onChange={setCustom}
                equipment={editingSavedTarget?.equipment}
                allowClassSelection={!editingSavedTarget}
                availableGold={Math.max(editingSavedTarget?.gold ?? latestSave?.gold ?? 0, accountVault?.gold ?? 0)}
                onSpendSpinGold={async (cost, nextCustom) => {
                  const clean = saveHeroProfile(nextCustom);
                  setCustom(clean);
                  void syncHeroToCloud(clean);
                  const targetSave = editingSavedTarget || latestSave;
                  if (targetSave) {
                    const updated = await onUpdateSaveCustomization(targetSave, clean, cost);
                    if (editingSavedTarget && updated) {
                      setEditingSavedTarget(updated);
                    }
                  } else {
                    const scope = user?.uid || 'local';
                    const localVault = accountVault || loadLocalAccountVault(scope) || createDefaultAccountVault(scope);
                    const nowIso = new Date().toISOString();
                    const nextVault = mergeAccountVaults(
                      {
                        gold: Math.max(0, (localVault.gold || 0) - cost),
                        unlockedRaces: Array.from(
                          new Set<PlayerRace>([
                            ...(clean.unlockedRaces || []),
                            ...(clean.race && clean.race !== 'human' ? [clean.race] : []),
                          ])
                        ).slice(0, 4),
                        activeRace: clean.race || localVault.activeRace || 'human',
                        raceSpinsUsed: Math.max(localVault.raceSpinsUsed, clean.raceSpinsUsed || 0),
                        updatedAtIso: nowIso,
                      },
                      localVault,
                      scope
                    );
                    nextVault.activeRace = clean.race || nextVault.activeRace || 'human';
                    nextVault.updatedAtIso = nowIso;
                    saveLocalAccountVault(nextVault, scope);
                    void syncVaultToCloud(nextVault);
                  }
                }}
                saveLabel={editingSavedTarget ? 'Save Changes to Chronicle' : 'Save Hero Profile'}
                onSaveProfile={handleSaveHero}
                embarkLabel={
                  editingSavedTarget
                    ? `Continue as ${custom.name.trim() || 'Hero'}`
                    : `Embark as ${custom.name.trim() || 'Alden'}`
                }
                onEmbark={async (finalCustom) => {
                  const clean = saveHeroProfile(finalCustom);
                  setCustom(clean);
                  if (editingSavedTarget) {
                    const updatedSave =
                      (await onUpdateSaveCustomization(editingSavedTarget, clean)) || {
                        ...editingSavedTarget,
                        customization: clean,
                        savedAt: new Date().toISOString(),
                      };
                    onContinue(updatedSave);
                  } else {
                    onStartNew(clean);
                  }
                }}
              />
            </motion.div>
          ) : (
            <motion.div
              key="view-home"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-2xl pointer-events-auto"
            >
              {/* Custom Inline SVG Crown & Crossed Blades Emblem */}
              <div className="flex items-center gap-4 mb-4">
                <svg
                  viewBox="0 0 64 64"
                  className="w-14 h-14 shrink-0"
                  aria-hidden="true"
                >
                  <circle cx="32" cy="32" r="29" fill="#111622" stroke="#c89d54" strokeWidth="2.5" />
                  <path d="M18 44 L46 16 M46 44 L18 16" stroke="#cbd5e1" strokeWidth="3.5" strokeLinecap="round" />
                  <path
                    d="M16 26 L22 18 L32 24 L42 18 L48 26 L44 36 H20 Z"
                    fill="#eab308"
                    stroke="#090d16"
                    strokeWidth="2"
                  />
                  <circle cx="32" cy="29" r="3" fill="#dc2626" />
                </svg>
                <div>
                  <p className="text-xs tracking-[0.22em] uppercase text-[#c89d54] font-semibold">
                    Realm of the Seven Crowns
                  </p>
                  <h1
                    className="font-display text-4xl md:text-5xl font-extrabold text-[#f3ead8] tracking-wide leading-tight"
                    style={{ textShadow: '0 3px 12px rgba(0,0,0,0.92)' }}
                  >
                    Chronicles of Aetheria
                  </h1>
                </div>
              </div>

              <p
                className="text-sm md:text-base text-[#cbd5e1] max-w-xl mb-6 leading-relaxed"
                style={{ textShadow: '0 2px 6px rgba(0,0,0,0.92)' }}
              >
                Explore seven expansive kingdoms across a 360×360 open world, clash inside the PvP Imperial Coliseum, and ascend beyond Level 350 into four mythic realms.
              </p>

              <div className="space-y-4">
                {/* Saved Chronicle Continue Card */}
                {latestSave ? (
                  <div className="ornate-panel p-4 rounded-sm max-w-md">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] uppercase tracking-wider text-[#c89d54] font-semibold flex flex-wrap items-center gap-1.5">
                          <span>
                            Active Chronicle ·{' '}
                            {latestSave.slotId === 'autosave' ? 'Autosave' : latestSave.slotId.replace('_', ' ')}
                          </span>
                          {cloudSlotIds.includes(latestSave.slotId) ? (
                            <span className="inline-flex items-center gap-1 text-[#4ade80] normal-case font-medium">
                              <Cloud className="w-3 h-3" />
                              Cloud Synced
                            </span>
                          ) : user ? (
                            <button
                              type="button"
                              onClick={() => onUploadSaveToCloud && void onUploadSaveToCloud(latestSave)}
                              className="inline-flex items-center gap-1 text-[#38bdf8] hover:text-[#7dd3fc] normal-case font-medium cursor-pointer"
                            >
                              <UploadCloud className="w-3 h-3" />
                              Save to Google Cloud
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#94a3b8] normal-case font-medium">
                              <CloudOff className="w-3 h-3" />
                              Local Only
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="font-display text-lg font-bold text-[#f3ead8] truncate">
                            {latestSave.customization.name}
                          </div>
                          <button
                            type="button"
                            onClick={() => openEditSavedHero(latestSave)}
                            className="p-1 text-[#c89d54] hover:text-[#fde047] cursor-pointer"
                            title="Edit Saved Hero Name & Appearance"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="text-xs font-mono-num text-[#cbd5e1] mt-0.5 flex flex-wrap items-center gap-x-2">
                          <span className="text-[#fde047] font-semibold">
                            Lv {latestSave.level} /{' '}
                            {getWorldMaxLevelCap(
                              latestSave.currentWorldId || 'mortal',
                              latestSave.unlockedWorlds || ['mortal']
                            )}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{latestSave.gold}g</span>
                          <span aria-hidden="true">·</span>
                          <span>{latestSave.defeatedBosses.length}/10 Bosses</span>
                        </div>
                        <div className="text-[11px] text-[#94a3b8] mt-1">{formatSavedTime(latestSave.savedAt)}</div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onContinue(latestSave)}
                        className="btn-sovereign px-4 py-2.5 text-[#0b0e14] font-display font-bold text-xs tracking-wider rounded-sm flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Continue</span>
                      </button>
                    </div>

                    {existingSaves.length > 1 && (
                      <div className="mt-3 pt-2.5 border-t border-[#c89d54]/20">
                        <button
                          type="button"
                          onClick={() => setShowSlots((v) => !v)}
                          className="text-xs text-[#c89d54] hover:text-[#fde047] transition-colors cursor-pointer"
                        >
                          {showSlots ? 'Hide saved slots' : `Browse all ${existingSaves.length} saved chronicles`}
                        </button>

                        {showSlots && (
                          <div className="mt-2 space-y-1.5 max-h-36 overflow-y-auto">
                            {existingSaves.map((sv) => (
                              <button
                                key={sv.slotId}
                                type="button"
                                onClick={() => onContinue(sv)}
                                className="w-full flex items-center justify-between px-3 py-1.5 bg-[#0b0e14]/90 hover:bg-[#1a2234] border border-[#334155] rounded-sm text-left text-xs transition-colors cursor-pointer"
                              >
                                <span className="text-[#f3ead8] font-medium truncate flex items-center gap-1.5">
                                  {cloudSlotIds.includes(sv.slotId) && (
                                    <Cloud className="w-3 h-3 text-[#4ade80] shrink-0" />
                                  )}
                                  <span>{sv.customization.name} · Lv {sv.level}</span>
                                </span>
                                <span className="text-[11px] font-mono-num text-[#94a3b8] shrink-0 ml-2">
                                  {sv.slotId === 'autosave' ? 'Auto' : sv.slotId.replace('_', ' ')}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="ornate-panel p-3.5 rounded-sm max-w-md flex items-center justify-between gap-3">
                    <div className="text-xs text-[#cbd5e1]">
                      {user
                        ? `Signed in as ${user.displayName || user.email}. Begin an adventure to save your progress to Google Cloud.`
                        : 'Sign in with Google to save and load your hero, level, gear, and world progress across devices.'}
                    </div>
                    {!user && (
                      <button
                        type="button"
                        disabled={signingIn}
                        onClick={() => void signInWithGoogle()}
                        className="px-3 py-1.5 bg-[#1a2234] hover:bg-[#26324d] border border-[#c89d54]/55 text-xs text-[#fde047] font-semibold rounded-sm shrink-0 cursor-pointer whitespace-nowrap"
                      >
                        {signingIn ? 'Connecting...' : 'Sign In'}
                      </button>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    data-start="true"
                    onClick={() => onStartNew(saveHeroProfile(custom))}
                    className="btn-sovereign px-5 py-3 text-[#0b0e14] font-display font-bold text-sm tracking-wider rounded-sm flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Sword className="w-4 h-4" />
                    <span>{latestSave ? 'New Adventure' : 'Begin Adventure'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setView('servers')}
                    className="px-4 py-3 bg-[#111622]/95 hover:bg-[#1a2234] text-[#fde047] text-sm font-medium rounded-sm border border-[#c89d54]/60 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Globe className="w-4 h-4 text-[#c89d54]" />
                    <span>Realm Servers</span>
                    {onlineServersCount !== null && (
                      <span className="text-xs font-mono-num text-[#4ade80]">({onlineServersCount})</span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={openNewForge}
                    className="px-4 py-3 bg-[#111622]/95 hover:bg-[#1a2234] text-[#c89d54] text-sm font-medium rounded-sm border border-[#c89d54]/45 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Shield className="w-4 h-4" />
                    <span>Character Forge</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Safe-Margin Flat Control Hint */}
      <div className="relative z-10 text-xs text-[#94a3b8] tracking-wide flex flex-wrap gap-x-3 gap-y-1">
        <span>WASD Move</span>
        <span aria-hidden="true">·</span>
        <span>LMB / F Attack</span>
        <span aria-hidden="true">·</span>
        <span>RMB / K Block &amp; Parry</span>
        <span aria-hidden="true">·</span>
        <span>Space Dodge Roll</span>
        <span aria-hidden="true">·</span>
        <span>1-4 Abilities</span>
        <span aria-hidden="true">·</span>
        <span>H Mount</span>
        <span aria-hidden="true">·</span>
        <span>E Interact</span>
      </div>
    </motion.div>
  );
};
