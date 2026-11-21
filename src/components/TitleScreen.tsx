import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, Cloud, CloudOff, Globe, LogOut, Pencil, RefreshCw, RotateCcw, Shield, Sparkles, Sword, UploadCloud } from 'lucide-react';
import {
  fetchRealmServers,
  loadHeroProfile,
  realmSocket,
  saveHeroProfile,
} from '../game/serverClient';
import { CharacterCustomization, RealmServerInfo, SaveSlotData } from '../game/types';
import { CharacterEditor } from './CharacterEditor';
import { useFirebase } from './FirebaseProvider';
import { ServerBrowser } from './ServerBrowser';

interface TitleScreenProps {
  existingSaves: SaveSlotData[];
  cloudSlotIds: string[];
  onStartNew: (custom: CharacterCustomization) => void;
  onContinue: (save: SaveSlotData) => void;
  onUpdateSaveCustomization: (save: SaveSlotData, nextCustom: CharacterCustomization) => void;
  onJoinServer: (server: RealmServerInfo, custom: CharacterCustomization, password?: string) => Promise<void>;
  onUploadSaveToCloud?: (save: SaveSlotData) => Promise<void>;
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
  onStartNew,
  onContinue,
  onUpdateSaveCustomization,
  onJoinServer,
  onUploadSaveToCloud,
}) => {
  const {
    user,
    signingIn,
    cloudSyncing,
    cloudError,
    cloudHeroProfile,
    signInWithGoogle,
    signOutGoogle,
    syncHeroToCloud,
    refreshCloudData,
    clearCloudError,
  } = useFirebase();

  const [view, setView] = useState<'home' | 'forge' | 'servers'>('home');
  const [showSlots, setShowSlots] = useState(false);
  const [custom, setCustom] = useState<CharacterCustomization>(() => loadHeroProfile());
  const [editingSavedTarget, setEditingSavedTarget] = useState<SaveSlotData | null>(null);
  const [forgeFeedback, setForgeFeedback] = useState<string | null>(null);
  const [onlineServersCount, setOnlineServersCount] = useState<number | null>(null);

  const latestSave = existingSaves[0] || null;

  useEffect(() => {
    if (cloudHeroProfile && view !== 'forge') {
      setCustom(cloudHeroProfile);
    }
  }, [cloudHeroProfile, view]);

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
    if (editingSavedTarget) {
      onUpdateSaveCustomization(editingSavedTarget, clean);
      setForgeFeedback(`Updated saved hero "${clean.name}"${user ? ' & synced to Google Cloud' : ''}!`);
    } else {
      setForgeFeedback(`Saved character profile "${clean.name}"${user ? ' & synced to Google Cloud' : ''}!`);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22 }}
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
        <div className="flex items-center gap-2">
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
                saveLabel={editingSavedTarget ? 'Save Changes to Chronicle' : 'Save Hero Profile'}
                onSaveProfile={handleSaveHero}
                embarkLabel={
                  editingSavedTarget
                    ? `Continue as ${custom.name.trim() || 'Hero'}`
                    : `Embark as ${custom.name.trim() || 'Alden'}`
                }
                onEmbark={(finalCustom) => {
                  const clean = saveHeroProfile(finalCustom);
                  setCustom(clean);
                  if (editingSavedTarget) {
                    const updatedSave: SaveSlotData = { ...editingSavedTarget, customization: clean };
                    onUpdateSaveCustomization(editingSavedTarget, clean);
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
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-xl pointer-events-auto"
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
                className="text-sm md:text-base text-[#cbd5e1] max-w-md mb-6 leading-relaxed"
                style={{ textShadow: '0 2px 6px rgba(0,0,0,0.92)' }}
              >
                Explore seven expansive kingdoms across a 360×360 open world, join or host custom Realm Servers, forge your hero, and ascend to Level 350.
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
                          <span className="text-[#fde047] font-semibold">Lv {latestSave.level} / 350</span>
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

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    data-start="true"
                    onClick={() => onStartNew(saveHeroProfile(custom))}
                    className="btn-sovereign px-6 py-3.5 text-[#0b0e14] font-display font-bold text-sm tracking-wider rounded-sm flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Sword className="w-4 h-4" />
                    <span>{latestSave ? 'New Adventure' : 'Begin Adventure'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setView('servers')}
                    className="px-5 py-3.5 bg-[#111622]/95 hover:bg-[#1a2234] text-[#fde047] text-sm font-medium rounded-sm border border-[#c89d54]/60 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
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
                    className="px-5 py-3.5 bg-[#111622]/95 hover:bg-[#1a2234] text-[#c89d54] text-sm font-medium rounded-sm border border-[#c89d54]/45 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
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
