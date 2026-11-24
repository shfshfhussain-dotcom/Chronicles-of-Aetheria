import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Copy,
  Globe,
  Lock,
  Pencil,
  Play,
  Plus,
  Power,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  Swords,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { useFirebase } from './FirebaseProvider';
import {
  createRealmServer,
  deleteRealmServer,
  duplicateRealmServer,
  fetchRealmServers,
  realmSocket,
  updateRealmServer,
} from '../game/serverClient';
import {
  CharacterCustomization,
  RealmServerInfo,
  RealmServerPayload,
  RealmServerRules,
  ServerAccessMode,
  ServerGameMode,
  ServerRegion,
} from '../game/types';

interface ServerBrowserProps {
  customization: CharacterCustomization;
  onJoinServer: (server: RealmServerInfo, password?: string) => Promise<void>;
  onClose?: () => void;
}

const REGIONS: ServerRegion[] = ['EU-West', 'EU-Central', 'NA-East', 'NA-West', 'Asia-Pacific'];
const MODES: { id: ServerGameMode; label: string }[] = [
  { id: 'coop', label: 'Adventure Co-op' },
  { id: 'pvp', label: 'Open PvP' },
  { id: 'hardcore', label: 'Hardcore Conquest' },
  { id: 'boss_rush', label: 'Boss Rush' },
  { id: 'sandbox', label: 'Sandbox Realm' },
];

const DEFAULT_RULES: RealmServerRules = {
  mode: 'coop',
  difficultyScale: 1.0,
  xpRate: 1.0,
  lootRate: 1.0,
  pvpEnabled: false,
  friendlyFire: false,
  keepInventory: true,
  bossesEnabled: true,
  startingLevel: 1,
  startingGold: 160,
  worldSeed: 'AETHERIA-360',
};

export const ServerBrowser: React.FC<ServerBrowserProps> = ({
  customization,
  onJoinServer,
  onClose,
}) => {
  const { user, signingIn, signInWithGoogle } = useFirebase();
  const hostOwnerId = user?.uid || '';
  const [servers, setServers] = useState<RealmServerInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [pingMs, setPingMs] = useState(realmSocket.pingMs);
  const [wsConnected, setWsConnected] = useState(realmSocket.connected);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'joinable' | 'mine' | 'pvp' | 'coop'>('all');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [passwordPromptFor, setPasswordPromptFor] = useState<RealmServerInfo | null>(null);
  const [passwordAttempt, setPasswordAttempt] = useState('');

  // Create / Edit Server Form State
  const [editorMode, setEditorMode] = useState<'create' | 'edit' | null>(null);
  const [editingServerId, setEditingServerId] = useState<string | null>(null);
  const [savingServer, setSavingServer] = useState(false);

  const [srvName, setSrvName] = useState(`${customization.name}'s Realm`);
  const [srvMotd, setSrvMotd] = useState('Explore Dawnkeep & conquer all 10 world bosses.');
  const [srvRegion, setSrvRegion] = useState<ServerRegion>('EU-West');
  const [srvStatus, setSrvStatus] = useState<'online' | 'offline'>('online');
  const [srvAccess, setSrvAccess] = useState<ServerAccessMode>('public');
  const [srvPassword, setSrvPassword] = useState('');
  const [srvMaxPlayers, setSrvMaxPlayers] = useState(16);
  const [srvRules, setSrvRules] = useState<RealmServerRules>(DEFAULT_RULES);

  const refresh = async () => {
    setLoading(true);
    try {
      const list = await fetchRealmServers();
      setServers(list);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach realm directory');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
    const unsubServers = realmSocket.subscribeServers((list) => {
      setServers(list);
      setLoading(false);
    });
    const unsubStatus = realmSocket.subscribeStatus((ms, conn) => {
      setPingMs(ms);
      setWsConnected(conn);
    });
    return () => {
      unsubServers();
      unsubStatus();
    };
  }, []);

  const openCreateForm = () => {
    if (!user) {
      setErrorMsg('Please sign in with Google first to create and host a real Realm Server.');
      return;
    }
    setEditorMode('create');
    setEditingServerId(null);
    setSrvName(`${customization.name.trim() || user.displayName || 'Sovereign'}'s Citadel`);
    setSrvMotd('Open realm across all 7 kingdoms. Level up to 350 together.');
    setSrvRegion('EU-West');
    setSrvStatus('online');
    setSrvAccess('public');
    setSrvPassword('');
    setSrvMaxPlayers(16);
    setSrvRules({ ...DEFAULT_RULES });
    setErrorMsg(null);
  };

  const openEditForm = (srv: RealmServerInfo) => {
    setEditorMode('edit');
    setEditingServerId(srv.id);
    setSrvName(srv.name);
    setSrvMotd(srv.motd);
    setSrvRegion(srv.region);
    setSrvStatus(srv.status);
    setSrvAccess(srv.accessMode);
    setSrvPassword('');
    setSrvMaxPlayers(srv.maxPlayers);
    setSrvRules({ ...srv.rules });
    setErrorMsg(null);
  };

  const handleSaveServer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hostOwnerId) {
      setErrorMsg('Please sign in with Google first to create or update a Realm Server.');
      return;
    }
    setSavingServer(true);
    setErrorMsg(null);
    try {
      const payload: RealmServerPayload = {
        name: srvName.trim(),
        motd: srvMotd.trim(),
        ownerId: hostOwnerId,
        ownerName: customization.name.trim() || user?.displayName || 'Sovereign',
        ownerEmail: user?.email || undefined,
        region: srvRegion,
        status: srvStatus,
        accessMode: srvAccess,
        password: srvAccess === 'password' && srvPassword.trim() ? srvPassword.trim() : undefined,
        clearPassword: srvAccess !== 'password',
        maxPlayers: srvMaxPlayers,
        rules: srvRules,
      };
      if (editorMode === 'create') {
        await createRealmServer(payload);
      } else if (editorMode === 'edit' && editingServerId) {
        await updateRealmServer(editingServerId, payload);
      }
      setEditorMode(null);
      setEditingServerId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save realm settings');
    } finally {
      setSavingServer(false);
    }
  };

  const handleTogglePower = async (srv: RealmServerInfo) => {
    if (!hostOwnerId) return;
    try {
      await updateRealmServer(srv.id, {
        ownerId: hostOwnerId,
        status: srv.status === 'online' ? 'offline' : 'online',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to toggle server power');
    }
  };

  const handleDelete = async (srv: RealmServerInfo) => {
    if (!hostOwnerId) return;
    try {
      await deleteRealmServer(srv.id, hostOwnerId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete server');
    }
  };

  const handleDuplicateAndEdit = async (srv: RealmServerInfo) => {
    if (!hostOwnerId) {
      setErrorMsg('Sign in with Google first to clone and host this server.');
      return;
    }
    try {
      const copy = await duplicateRealmServer(
        srv.id,
        hostOwnerId,
        customization.name.trim() || user?.displayName || 'Sovereign'
      );
      openEditForm(copy);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to clone realm');
    }
  };

  const attemptJoin = async (srv: RealmServerInfo, password?: string) => {
    if (!srv.canJoin) return;
    if (srv.hasPassword && password === undefined) {
      setPasswordPromptFor(srv);
      setPasswordAttempt('');
      setErrorMsg(null);
      return;
    }
    setJoiningId(srv.id);
    setErrorMsg(null);
    try {
      await onJoinServer(srv, password);
      setPasswordPromptFor(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to join realm');
    } finally {
      setJoiningId(null);
    }
  };

  const filteredServers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return servers.filter((s) => {
      if (q && !s.name.toLowerCase().includes(q) && !s.motd.toLowerCase().includes(q) && !s.ownerName.toLowerCase().includes(q)) {
        return false;
      }
      if (filter === 'joinable') return s.canJoin;
      if (filter === 'mine') return Boolean(hostOwnerId && s.ownerId === hostOwnerId);
      if (filter === 'pvp') return s.rules.pvpEnabled || s.rules.mode === 'pvp';
      if (filter === 'coop') return s.rules.mode === 'coop';
      return true;
    });
  }, [servers, search, filter, hostOwnerId]);

  const onlineCount = servers.filter((s) => s.status === 'online').length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.98 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="ornate-panel w-full max-w-5xl max-h-[82vh] rounded-sm flex flex-col overflow-hidden pointer-events-auto"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#c89d54]/30 bg-[#111622]">
        <div className="flex items-center gap-3">
          <Globe className="w-5 h-5 text-[#c89d54]" />
          <div>
            <h2 className="font-display font-bold text-lg text-[#f3ead8] tracking-wide">
              Realm Servers Directory
            </h2>
            <div className="text-[11px] text-[#94a3b8] font-mono-num flex items-center gap-2">
              <span className={wsConnected ? 'text-[#4ade80]' : 'text-[#fbbf24]'}>
                {wsConnected ? 'Live Sync' : 'Polling'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{onlineCount} Online Realms</span>
              <span aria-hidden="true">·</span>
              <span>{pingMs}ms Ping</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refresh}
            className="px-3 py-2 bg-[#141a24] hover:bg-[#1e293b] border border-[#334155] text-xs text-[#cbd5e1] rounded-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {!user && !editorMode && (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void signInWithGoogle()}
              className="btn-sovereign px-4 py-2 text-[#0b0e14] font-display font-bold text-xs tracking-wider rounded-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <span>{signingIn ? 'Signing In...' : 'Sign in to Host'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={openCreateForm}
            className="btn-sovereign px-4 py-2 text-[#0b0e14] font-display font-bold text-xs tracking-wider rounded-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Server</span>
          </button>

          {onClose && (
            <button
              type="button"
              aria-label="Close server browser"
              onClick={onClose}
              className="p-1.5 text-[#94a3b8] hover:text-[#f3ead8] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="p-5 overflow-y-auto space-y-4 flex-1">
        {errorMsg && (
          <div className="bg-[#7f1d1d]/35 border border-[#ef4444]/60 px-4 py-2.5 rounded-sm text-xs text-[#fecaca] flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)} className="text-[#fca5a5] hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <AnimatePresence mode="wait">
          {editorMode ? (
            <motion.form
              key="server-editor"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              onSubmit={handleSaveServer}
              className="space-y-4 bg-[#0f141e] border border-[#c89d54]/40 p-5 rounded-sm"
            >
              <div className="flex items-center justify-between border-b border-[#c89d54]/20 pb-2.5">
                <div className="flex items-center gap-2">
                  <Server className="w-4 h-4 text-[#c89d54]" />
                  <h3 className="font-display font-bold text-base text-[#f3ead8]">
                    {editorMode === 'create' ? 'Host New Realm Server' : 'Edit Realm Server & Settings'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setEditorMode(null)}
                  className="text-xs text-[#94a3b8] hover:text-[#f3ead8] cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              {/* Identity & Power */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="srv-name" className="block text-xs text-[#c89d54] mb-1">
                    Server Name
                  </label>
                  <input
                    id="srv-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={42}
                    value={srvName}
                    onChange={(e) => setSrvName(e.target.value)}
                    className="w-full px-3 py-2 bg-[#0b0e14] border border-[#c89d54]/35 text-sm text-[#f3ead8] rounded-sm focus:outline-none focus:border-[#fde047]"
                  />
                </div>

                <div>
                  <label htmlFor="srv-motd" className="block text-xs text-[#c89d54] mb-1">
                    Realm Description / MOTD
                  </label>
                  <input
                    id="srv-motd"
                    type="text"
                    maxLength={140}
                    value={srvMotd}
                    onChange={(e) => setSrvMotd(e.target.value)}
                    className="w-full px-3 py-2 bg-[#0b0e14] border border-[#334155] text-sm text-[#f3ead8] rounded-sm focus:outline-none focus:border-[#c89d54]"
                  />
                </div>
              </div>

              {/* Region, Status, Access Mode, Max Players */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="srv-region" className="block text-xs text-[#c89d54] mb-1">
                    Region
                  </label>
                  <select
                    id="srv-region"
                    value={srvRegion}
                    onChange={(e) => setSrvRegion(e.target.value as ServerRegion)}
                    className="w-full px-3 py-2 bg-[#0b0e14] border border-[#334155] text-xs text-[#f3ead8] rounded-sm"
                  >
                    {REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="srv-status" className="block text-xs text-[#c89d54] mb-1">
                    Server Status
                  </label>
                  <select
                    id="srv-status"
                    value={srvStatus}
                    onChange={(e) => setSrvStatus(e.target.value as 'online' | 'offline')}
                    className="w-full px-3 py-2 bg-[#0b0e14] border border-[#334155] text-xs text-[#f3ead8] rounded-sm"
                  >
                    <option value="online">Online (Active)</option>
                    <option value="offline">Offline (Maintenance)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="srv-access" className="block text-xs text-[#c89d54] mb-1">
                    Access Policy
                  </label>
                  <select
                    id="srv-access"
                    value={srvAccess}
                    onChange={(e) => setSrvAccess(e.target.value as ServerAccessMode)}
                    className="w-full px-3 py-2 bg-[#0b0e14] border border-[#334155] text-xs text-[#f3ead8] rounded-sm"
                  >
                    <option value="public">Public (Anyone Can Join)</option>
                    <option value="password">Password Protected</option>
                    <option value="private">Private (Cannot Join)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="srv-max-players" className="block text-xs text-[#c89d54] mb-1">
                    Max Players: <span className="font-mono-num text-[#fde047]">{srvMaxPlayers}</span>
                  </label>
                  <input
                    id="srv-max-players"
                    type="range"
                    min={1}
                    max={64}
                    value={srvMaxPlayers}
                    onChange={(e) => setSrvMaxPlayers(Number(e.target.value))}
                    className="w-full accent-[#c89d54] mt-2"
                  />
                </div>
              </div>

              {srvAccess === 'password' && (
                <div>
                  <label htmlFor="srv-password" className="block text-xs text-[#c89d54] mb-1">
                    Realm Passcode {editorMode === 'edit' ? '(leave blank to keep existing passcode)' : ''}
                  </label>
                  <input
                    id="srv-password"
                    type="text"
                    maxLength={32}
                    required={editorMode === 'create'}
                    value={srvPassword}
                    placeholder="Enter join passcode..."
                    onChange={(e) => setSrvPassword(e.target.value)}
                    className="w-full max-w-sm px-3 py-2 bg-[#0b0e14] border border-[#c89d54]/45 text-sm text-[#f3ead8] rounded-sm focus:outline-none focus:border-[#fde047]"
                  />
                </div>
              )}

              {/* Gameplay Rules & Multipliers */}
              <div className="pt-2 border-t border-[#c89d54]/20 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[#c89d54] uppercase tracking-wider">
                    World &amp; Combat Rules
                  </div>
                  {srvRules.mode === 'pvp' && (
                    <div className="text-[11px] text-[#fca5a5] flex items-center gap-1.5 font-semibold">
                      <Swords className="w-3.5 h-3.5 text-[#f87171]" />
                      <span>Spawns players inside the Grand Imperial Coliseum Arena!</span>
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="srv-mode" className="block text-xs text-[#cbd5e1] mb-1">
                      Game Mode
                    </label>
                    <select
                      id="srv-mode"
                      value={srvRules.mode}
                      onChange={(e) => {
                        const mode = e.target.value as ServerGameMode;
                        setSrvRules({
                          ...srvRules,
                          mode,
                          pvpEnabled: mode === 'pvp' ? true : srvRules.pvpEnabled,
                          keepInventory: mode === 'hardcore' ? false : srvRules.keepInventory,
                        });
                      }}
                      className="w-full px-3 py-2 bg-[#0b0e14] border border-[#334155] text-xs text-[#f3ead8] rounded-sm"
                    >
                      {MODES.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="srv-diff" className="block text-xs text-[#cbd5e1] mb-1">
                      Difficulty: <span className="font-mono-num text-[#f87171]">{srvRules.difficultyScale.toFixed(1)}x</span>
                    </label>
                    <input
                      id="srv-diff"
                      type="range"
                      min={0.5}
                      max={3.0}
                      step={0.1}
                      value={srvRules.difficultyScale}
                      onChange={(e) => setSrvRules({ ...srvRules, difficultyScale: Number(e.target.value) })}
                      className="w-full accent-[#ef4444] mt-2"
                    />
                  </div>

                  <div>
                    <label htmlFor="srv-xp" className="block text-xs text-[#cbd5e1] mb-1">
                      XP Rate: <span className="font-mono-num text-[#fde047]">{srvRules.xpRate.toFixed(1)}x</span>
                    </label>
                    <input
                      id="srv-xp"
                      type="range"
                      min={0.5}
                      max={5.0}
                      step={0.5}
                      value={srvRules.xpRate}
                      onChange={(e) => setSrvRules({ ...srvRules, xpRate: Number(e.target.value) })}
                      className="w-full accent-[#eab308] mt-2"
                    />
                  </div>

                  <div>
                    <label htmlFor="srv-loot" className="block text-xs text-[#cbd5e1] mb-1">
                      Loot Rate: <span className="font-mono-num text-[#4ade80]">{srvRules.lootRate.toFixed(1)}x</span>
                    </label>
                    <input
                      id="srv-loot"
                      type="range"
                      min={0.5}
                      max={3.0}
                      step={0.5}
                      value={srvRules.lootRate}
                      onChange={(e) => setSrvRules({ ...srvRules, lootRate: Number(e.target.value) })}
                      className="w-full accent-[#22c55e] mt-2"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="srv-start-lvl" className="block text-xs text-[#cbd5e1] mb-1">
                      Starting Level (1–100)
                    </label>
                    <input
                      id="srv-start-lvl"
                      type="number"
                      min={1}
                      max={100}
                      value={srvRules.startingLevel}
                      onChange={(e) => setSrvRules({ ...srvRules, startingLevel: Number(e.target.value) || 1 })}
                      className="w-full px-3 py-1.5 bg-[#0b0e14] border border-[#334155] text-xs font-mono-num text-[#f3ead8] rounded-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="srv-start-gold" className="block text-xs text-[#cbd5e1] mb-1">
                      Starting Gold Treasury
                    </label>
                    <input
                      id="srv-start-gold"
                      type="number"
                      min={0}
                      max={100000}
                      step={10}
                      value={srvRules.startingGold}
                      onChange={(e) => setSrvRules({ ...srvRules, startingGold: Number(e.target.value) || 0 })}
                      className="w-full px-3 py-1.5 bg-[#0b0e14] border border-[#334155] text-xs font-mono-num text-[#f3ead8] rounded-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="srv-seed" className="block text-xs text-[#cbd5e1] mb-1">
                      World Seed
                    </label>
                    <input
                      id="srv-seed"
                      type="text"
                      maxLength={24}
                      value={srvRules.worldSeed}
                      onChange={(e) => setSrvRules({ ...srvRules, worldSeed: e.target.value })}
                      className="w-full px-3 py-1.5 bg-[#0b0e14] border border-[#334155] text-xs font-mono-num text-[#f3ead8] rounded-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {(
                    [
                      ['pvpEnabled', 'PvP Combat'],
                      ['friendlyFire', 'Friendly Fire'],
                      ['keepInventory', 'Keep Inventory'],
                      ['bossesEnabled', 'World Bosses'],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 bg-[#0b0e14] border border-[#334155] px-3 py-2 rounded-sm text-xs text-[#cbd5e1] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={srvRules[key]}
                        onChange={(e) => setSrvRules({ ...srvRules, [key]: e.target.checked })}
                        className="accent-[#c89d54]"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditorMode(null)}
                  className="px-4 py-2 bg-[#141a24] border border-[#334155] text-xs text-[#cbd5e1] rounded-sm cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingServer}
                  className="btn-sovereign px-6 py-2 text-[#0b0e14] font-display font-bold text-xs tracking-wider rounded-sm cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  {savingServer
                    ? 'Saving...'
                    : editorMode === 'create'
                    ? 'Launch Realm Server'
                    : 'Save Server Settings'}
                </button>
              </div>
            </motion.form>
          ) : (
            <motion.div key="server-list" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
              {/* Search & Filter Row */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px] max-w-sm">
                  <Search className="w-4 h-4 text-[#94a3b8] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search servers, hosts, or descriptions..."
                    className="w-full pl-9 pr-3 py-2 bg-[#0b0e14] border border-[#334155] text-xs text-[#f3ead8] rounded-sm focus:outline-none focus:border-[#c89d54]"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', 'All Realms'],
                      ['joinable', 'Joinable'],
                      ['mine', 'My Realms'],
                      ['coop', 'Co-op'],
                      ['pvp', 'PvP Coliseum'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFilter(id)}
                      className={`relative px-3 py-1.5 text-xs rounded-sm cursor-pointer whitespace-nowrap transition-colors ${
                        filter === id ? 'text-[#0b0e14] font-bold' : 'bg-[#141a24] text-[#cbd5e1] hover:text-white'
                      }`}
                    >
                      {filter === id && (
                        <motion.span
                          layoutId="server-filter-active"
                          transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                          className="absolute inset-0 bg-[#c89d54] rounded-sm"
                        />
                      )}
                      <span className="relative z-10">{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Password Inline Modal */}
              {passwordPromptFor && (
                <div className="bg-[#141a24] border border-[#c89d54] p-4 rounded-sm flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-[#fde047] flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Passcode Required for {passwordPromptFor.name}</span>
                    </div>
                    <div className="text-[11px] text-[#94a3b8] mt-0.5">{passwordPromptFor.motd}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={passwordAttempt}
                      onChange={(e) => setPasswordAttempt(e.target.value)}
                      placeholder="Enter passcode..."
                      className="px-3 py-1.5 bg-[#0b0e14] border border-[#c89d54]/50 text-xs text-[#f3ead8] rounded-sm focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => attemptJoin(passwordPromptFor, passwordAttempt)}
                      className="btn-sovereign px-4 py-1.5 text-[#0b0e14] font-bold text-xs rounded-sm cursor-pointer whitespace-nowrap"
                    >
                      Unlock &amp; Join
                    </button>
                    <button
                      type="button"
                      onClick={() => setPasswordPromptFor(null)}
                      className="px-2.5 py-1.5 text-xs text-[#94a3b8] hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Server Cards */}
              {filteredServers.length === 0 ? (
                <div className="text-center py-10 px-4 text-xs text-[#94a3b8] bg-[#141a24] border border-[#1e293b] rounded-sm space-y-2">
                  <div className="text-sm font-display font-bold text-[#f3ead8]">
                    No Player-Hosted Realms Live Yet
                  </div>
                  <p className="max-w-md mx-auto">
                    Only real servers created by signed-in Google players appear here.{' '}
                    {user
                      ? 'Click "Create Server" to launch a Co-op realm or a PvP Coliseum Arena!'
                      : 'Sign in with Google above and click "Create Server" to host the first realm.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredServers.map((srv) => {
                    const isMine = Boolean(hostOwnerId && srv.ownerId === hostOwnerId);
                    const isColiseum = srv.rules.mode === 'pvp';
                    const modeLabel = MODES.find((m) => m.id === srv.rules.mode)?.label || srv.rules.mode;
                    const statusLabel =
                      srv.status === 'offline'
                        ? 'OFFLINE'
                        : srv.accessMode === 'private'
                        ? 'PRIVATE'
                        : srv.currentPlayers >= srv.maxPlayers
                        ? 'FULL'
                        : srv.hasPassword
                        ? 'PASSCODE'
                        : 'JOINABLE';

                    const statusColor =
                      statusLabel === 'JOINABLE'
                        ? 'text-[#4ade80]'
                        : statusLabel === 'PASSCODE'
                        ? 'text-[#fbbf24]'
                        : statusLabel === 'FULL'
                        ? 'text-[#f87171]'
                        : 'text-[#94a3b8]';

                    return (
                      <div
                        key={srv.id}
                        className="bg-[#121824] border border-[#1e293b] hover:border-[#c89d54]/45 p-4 rounded-sm flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors"
                      >
                        <div className="min-w-0 space-y-1 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`text-[11px] font-mono-num font-bold tracking-wider ${statusColor}`}>
                              {statusLabel}
                            </span>
                            <span className="text-[#475569]" aria-hidden="true">
                              ·
                            </span>
                            <h3 className="font-display font-bold text-base text-[#f3ead8] truncate">
                              {srv.name}
                            </h3>
                            {isColiseum && (
                              <span className="px-2 py-0.5 bg-[#7f1d1d]/50 border border-[#f87171]/60 text-[10px] font-bold text-[#fecaca] rounded-sm flex items-center gap-1">
                                <Swords className="w-3 h-3" />
                                Imperial Coliseum
                              </span>
                            )}
                            {isMine && (
                              <span className="text-[11px] font-semibold text-[#fde047]">· Your Realm</span>
                            )}
                          </div>

                          <p className="text-xs text-[#cbd5e1]">{srv.motd}</p>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#94a3b8] font-mono-num pt-0.5">
                            <span className="flex items-center gap-1 text-[#cbd5e1]">
                              <Users className="w-3.5 h-3.5 text-[#c89d54]" />
                              {srv.currentPlayers}/{srv.maxPlayers}
                            </span>
                            <span>{srv.region}</span>
                            <span>{modeLabel}</span>
                            <span>{srv.rules.xpRate}x XP</span>
                            <span>{srv.rules.difficultyScale}x Diff</span>
                            <span>{srv.rules.pvpEnabled ? 'PvP ON' : 'PvE Safe'}</span>
                            <span>Host: {srv.ownerName}</span>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {isMine ? (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditForm(srv)}
                                className="px-3 py-2 bg-[#1a2234] hover:bg-[#26324d] border border-[#c89d54]/45 text-xs text-[#f3ead8] rounded-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                              >
                                <Pencil className="w-3.5 h-3.5 text-[#c89d54]" />
                                <span>Edit Settings</span>
                              </button>
                              <button
                                type="button"
                                aria-label={srv.status === 'online' ? `Take ${srv.name} Offline` : `Bring ${srv.name} Online`}
                                title={srv.status === 'online' ? 'Take Server Offline' : 'Bring Server Online'}
                                onClick={() => handleTogglePower(srv)}
                                className="p-2 bg-[#141a24] hover:bg-[#1e293b] border border-[#334155] text-[#cbd5e1] rounded-sm cursor-pointer"
                              >
                                <Power className={`w-3.5 h-3.5 ${srv.status === 'online' ? 'text-[#4ade80]' : 'text-[#f87171]'}`} />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${srv.name}`}
                                title="Delete Server"
                                onClick={() => handleDelete(srv)}
                                className="p-2 bg-[#141a24] hover:bg-[#7f1d1d]/50 border border-[#334155] text-[#f87171] rounded-sm cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleDuplicateAndEdit(srv)}
                              className="px-3 py-2 bg-[#141a24] hover:bg-[#1e293b] border border-[#334155] text-xs text-[#cbd5e1] rounded-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                              title="Clone this server so you can customize every setting"
                            >
                              <Copy className="w-3.5 h-3.5 text-[#c89d54]" />
                              <span>Clone &amp; Edit</span>
                            </button>
                          )}

                          {srv.canJoin ? (
                            <button
                              type="button"
                              disabled={joiningId === srv.id}
                              onClick={() => attemptJoin(srv)}
                              className="btn-sovereign px-4 py-2 text-[#0b0e14] font-display font-bold text-xs tracking-wider rounded-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
                            >
                              {srv.hasPassword ? <Unlock className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                              <span>{joiningId === srv.id ? 'Joining...' : srv.hasPassword ? 'Passcode Join' : 'Join Realm'}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled
                              className="px-4 py-2 bg-[#1e293b]/70 border border-[#334155] text-xs text-[#94a3b8] font-semibold rounded-sm flex items-center gap-1.5 cursor-not-allowed whitespace-nowrap"
                            >
                              <ShieldAlert className="w-3.5 h-3.5 text-[#f87171]" />
                              <span>
                                {srv.joinBlockedReason === 'offline'
                                  ? 'Server Offline'
                                  : srv.joinBlockedReason === 'full'
                                  ? 'Server Full'
                                  : 'Private Locked'}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
};
