import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Download, Lock, PauseCircle } from 'lucide-react';
import { AdminPanelModal } from './components/AdminPanelModal';
import { FirebaseErrorBoundary, FirebaseProvider, useFirebase } from './components/FirebaseProvider';
import { GameHUD } from './components/GameHUD';
import { KingdomCraftModals, SettingsModal, SystemModal } from './components/KingdomSystemModals';
import { MobileControls } from './components/MobileControls';
import { RpgModals } from './components/RpgModals';
import { TitleScreen } from './components/TitleScreen';
import { UpdatesModal } from './components/UpdatesModal';
import { WorldAtlasModal } from './components/WorldAtlasModal';
import { WorldTransitionOverlay } from './components/WorldTransitionOverlay';
import { DailyLoginModal } from './components/DailyLoginModal';
import { PartyManagementModal } from './components/PartyManagementModal';
import { GrimoireBookModal } from './components/GrimoireBookModal';
import { FantasyStoreModal } from './components/FantasyStoreModal';
import { audioManager } from './game/audio';
import { createDefaultAccountVault, extractAccountVaultFromSave, mergeCloudAndLocalSaves } from './game/cloudSyncLogic';
import { TILE_SIZE, WORLD_CENTER } from './game/data';
import { GameEngine } from './game/engine';
import { loadTargetFps } from './game/rules';
import {
  fetchWorldAgents,
  getClientOwnerId,
  loadHeroProfile,
  realmSocket,
  saveHeroProfile,
} from './game/serverClient';
import { listSaveSlots, loadLatestSaveSync, loadLocalAccountVault, saveGameSlot, saveLocalAccountVault } from './game/storage';
import {
  ActiveDrawer,
  CharacterCustomization,
  GameWorldId,
  HudSnapshot,
  NpcDef,
  PlayerRace,
  PvpKillfeedEntry,
  RealmServerInfo,
  SaveSlotData,
  TargetFps,
} from './game/types';
import { COLISEUM_SPAWN_GATES } from './game/worlds';

function GameShell() {
  const {
    user,
    isSuperAdmin,
    systemConfig,
    myAdminGrants,
    cloudSaves,
    accountVault,
    syncSlotToCloud,
    syncHeroToCloud,
    syncVaultToCloud,
    signInWithGoogle,
    signingIn,
  } = useFirebase();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [drawer, setDrawer] = useState<ActiveDrawer>(null);
  const [dialogueNpc, setDialogueNpc] = useState<NpcDef | null>(null);
  const [localSaves, setLocalSaves] = useState<SaveSlotData[]>(() => {
    const latest = loadLatestSaveSync();
    return latest ? [latest] : [];
  });
  const [muted, setMuted] = useState(false);
  const [, setModalTick] = useState(0);
  const [showUpdates, setShowUpdates] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [targetFps, setTargetFps] = useState<TargetFps>(() => loadTargetFps());
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [showWorldAtlas, setShowWorldAtlas] = useState(false);
  const [showDailyLogin, setShowDailyLogin] = useState(false);
  const [hasPromptedDaily, setHasPromptedDaily] = useState(false);
  const [worldLoadingTarget, setWorldLoadingTarget] = useState<GameWorldId | null>(null);
  const [killfeed, setKillfeed] = useState<PvpKillfeedEntry[]>([]);
  const [isGrimoireOpen, setIsGrimoireOpen] = useState(false);
  const [unlockedSkills, setUnlockedSkills] = useState<string[]>([]);
  const [skillProgress, setSkillProgress] = useState<Record<string, { current: number; completed: boolean; mastery: number }>>({});

  const isAutostart = useMemo(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1',
    []
  );

  useEffect(() => {
    if (hud?.screen === 'playing' && hud.dailyRewardAvailable && !hasPromptedDaily && !isAutostart) {
      setHasPromptedDaily(true);
      setShowDailyLogin(true);
    }
  }, [hud?.screen, hud?.dailyRewardAvailable, hasPromptedDaily, isAutostart]);

  const refreshSaves = useCallback(async () => {
    const list = await listSaveSlots();
    setLocalSaves(list);
  }, []);

  const { merged: saves, cloudSlotIds } = useMemo(
    () => mergeCloudAndLocalSaves(localSaves, cloudSaves),
    [localSaves, cloudSaves]
  );

  useEffect(() => {
    refreshSaves();
  }, [refreshSaves, cloudSaves.length]);

  useEffect(() => {
    if (hud?.screen === 'title' || hud?.screen === 'paused') {
      refreshSaves();
    }
  }, [hud?.screen, refreshSaves]);

  useEffect(() => {
    engineRef.current?.setCloudCallbacks(
      (save, immediate) => {
        void syncSlotToCloud(save, immediate);
      },
      (custom) => {
        void syncHeroToCloud(custom);
      },
      (vault) => {
        void syncVaultToCloud(vault);
      }
    );
  }, [syncSlotToCloud, syncHeroToCloud, syncVaultToCloud]);

  useEffect(() => {
    const scope = user?.uid || 'local';
    if (accountVault) {
      engineRef.current?.setAccountVault(accountVault, scope);
      setUnlockedSkills([...(accountVault.unlockedSkills || [])]);
      setSkillProgress({ ...(accountVault.skillProgress || {}) });
    } else {
      engineRef.current?.setAccountVault(null, scope);
    }
  }, [accountVault, user?.uid]);

  useEffect(() => {
    if (myAdminGrants && engineRef.current) {
      const isPlaying = engineRef.current.screen === 'playing';
      engineRef.current.applyAdminGrants(myAdminGrants, false);
      if (!isPlaying && myAdminGrants.assignedRace) {
        const scope = user?.uid || 'local';
        const appliedSeqKey = `aetheria_title_grant_seq_${scope}`;
        const prevTitleSeq = Number(localStorage.getItem(appliedSeqKey) || '0');
        if (myAdminGrants.grantSeq > prevTitleSeq) {
          localStorage.setItem(appliedSeqKey, String(myAdminGrants.grantSeq));
          const currentHero = loadHeroProfile();
          const unlocked = Array.from(
            new Set<PlayerRace>([...(currentHero.unlockedRaces || []), myAdminGrants.assignedRace])
          ).slice(0, 4);
          const nextHero = saveHeroProfile({
            ...currentHero,
            race: myAdminGrants.assignedRace,
            unlockedRaces: unlocked,
          });
          void syncHeroToCloud(nextHero);
          const curVault = accountVault || loadLocalAccountVault(scope) || createDefaultAccountVault(scope);
          const nextVault = saveLocalAccountVault(
            {
              ...curVault,
              activeRace: myAdminGrants.assignedRace,
              unlockedRaces: Array.from(
                new Set<PlayerRace>([...(curVault.unlockedRaces || []), myAdminGrants.assignedRace])
              ).slice(0, 4),
              updatedAtIso: new Date().toISOString(),
            },
            scope
          );
          void syncVaultToCloud(nextVault);
        }
      }
    }
  }, [myAdminGrants, user?.uid, accountVault, syncHeroToCloud, syncVaultToCloud]);

  useEffect(() => {
    engineRef.current?.setExternalModalOpen(
      showUpdates || showSettings || showAdminPanel || showWorldAtlas || showDailyLogin || Boolean(worldLoadingTarget)
    );
  }, [showUpdates, showSettings, showAdminPanel, showWorldAtlas, showDailyLogin, worldLoadingTarget]);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.isSuperAdminMode = isSuperAdmin;
      engineRef.current.emitHud(true);
    }
  }, [isSuperAdmin]);

  const handleSelectFps = useCallback((fps: TargetFps) => {
    const clean = engineRef.current?.setTargetFps(fps) ?? fps;
    setTargetFps(clean);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new GameEngine(
      canvas,
      (snapshot) => setHud(snapshot),
      (nextDrawer, npc) => {
        setDrawer(nextDrawer);
        setDialogueNpc(npc);
      }
    );
    engineRef.current = engine;
    engine.start();

    // Support ?autostart=1 for automated testing & quick launch
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startNewAdventure(loadHeroProfile());
    }

    const unsubPlayers = realmSocket.subscribeRoomPlayers((players) => {
      if (engineRef.current) {
        engineRef.current.remotePlayers = players;
      }
    });
    const unsubKicked = realmSocket.subscribeKicked((reason) => {
      if (engineRef.current) {
        engineRef.current.activeServer = null;
        engineRef.current.coliseumMode = false;
        engineRef.current.remotePlayers = [];
        engineRef.current.setScreen('title');
        engineRef.current.notify(reason);
      }
    });
    const unsubPvpHit = realmSocket.subscribePvpHit((hit) => {
      engineRef.current?.handleRemotePvpHit(hit);
    });
    const unsubPvpVfx = realmSocket.subscribePvpVfx((senderId, vfx) => {
      engineRef.current?.handleRemoteVfx(senderId, vfx);
    });
    const unsubKillfeed = realmSocket.subscribeKillfeed((entry) => {
      setKillfeed((prev) => [entry, ...prev].slice(0, 6));
    });
    const unsubParty = realmSocket.subscribeParty((party) => {
      engineRef.current?.setPartyState(party);
    });
    const unsubPartyInvites = realmSocket.subscribePartyInvites((invites) => {
      engineRef.current?.setPendingPartyInvites(invites);
    });
    const unsubPartyRally = realmSocket.subscribePartyRally((rally) => {
      engineRef.current?.setActivePartyRally(rally);
    });
    const unsubAgents = realmSocket.subscribeWorldAgents((agents) => {
      engineRef.current?.setWorldAgents(agents);
    });
    void fetchWorldAgents()
      .then((agents) => {
        engineRef.current?.setWorldAgents(agents);
      })
      .catch(() => {
        // Ignore transient offline errors
      });

    return () => {
      unsubPlayers();
      unsubKicked();
      unsubPvpHit();
      unsubPvpVfx();
      unsubKillfeed();
      unsubParty();
      unsubPartyInvites();
      unsubPartyRally();
      unsubAgents();
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const syncReactGrimoireFromEngine = useCallback(() => {
    const st = engineRef.current?.state;
    if (!st) return;
    setUnlockedSkills([...(st.unlockedSkills || [])]);
    setSkillProgress({ ...(st.skillProgress || {}) });
  }, []);

  const handleStartNew = (custom: CharacterCustomization) => {
    const clean = saveHeroProfile(custom);
    const scope = user?.uid || 'local';
    const curVault = accountVault || loadLocalAccountVault(scope) || createDefaultAccountVault(scope);
    const nextVault = saveLocalAccountVault(
      {
        ...curVault,
        activeRace: clean.race || curVault.activeRace || 'human',
        unlockedRaces: Array.from(
          new Set<PlayerRace>([
            ...(curVault.unlockedRaces || []),
            ...(clean.unlockedRaces || []),
            ...(clean.race && clean.race !== 'human' ? [clean.race] : []),
          ])
        ).slice(0, 4),
        raceSpinsUsed: Math.max(curVault.raceSpinsUsed || 0, clean.raceSpinsUsed || 0),
        updatedAtIso: new Date().toISOString(),
      },
      scope
    );
    engineRef.current?.setAccountVault(nextVault, scope);
    void syncVaultToCloud(nextVault);
    void syncHeroToCloud(clean);
    engineRef.current?.startNewAdventure(clean);
    if (myAdminGrants && engineRef.current) {
      engineRef.current.applyAdminGrants(myAdminGrants, false);
    }
    syncReactGrimoireFromEngine();
    refreshSaves();
  };

  const handleContinue = (save: SaveSlotData) => {
    engineRef.current?.loadFromSave(save);
    if (myAdminGrants && engineRef.current) {
      engineRef.current.applyAdminGrants(myAdminGrants, false);
    }
    syncReactGrimoireFromEngine();
  };

  const handleUpdateSaveCustomization = async (
    save: SaveSlotData,
    nextCustom: CharacterCustomization,
    goldCost = 0
  ) => {
    const clean = saveHeroProfile(nextCustom);
    const nowIso = new Date().toISOString();
    const updatedSave: SaveSlotData = {
      ...save,
      gold: Math.max(0, save.gold - Math.max(0, goldCost)),
      customization: clean,
      savedAt: nowIso,
    };
    await saveGameSlot(updatedSave);
    const scope = user?.uid || 'local';
    const mergedVault = extractAccountVaultFromSave(
      updatedSave,
      accountVault || loadLocalAccountVault(scope),
      scope
    );
    mergedVault.activeRace = clean.race || mergedVault.activeRace || 'human';
    mergedVault.unlockedRaces = Array.from(
      new Set<PlayerRace>([
        ...(mergedVault.unlockedRaces || []),
        ...(clean.unlockedRaces || []),
        ...(clean.race && clean.race !== 'human' ? [clean.race] : []),
      ])
    ).slice(0, 4);
    mergedVault.updatedAtIso = nowIso;
    const savedLocalVault = saveLocalAccountVault(mergedVault, scope);
    engineRef.current?.setAccountVault(savedLocalVault, scope);
    void syncVaultToCloud(savedLocalVault);
    void syncHeroToCloud(clean);
    void syncSlotToCloud(updatedSave, true);
    await refreshSaves();
    return updatedSave;
  };

  const handleUploadSaveToCloud = async (save: SaveSlotData) => {
    await syncSlotToCloud(save, true);
    await syncHeroToCloud(save.customization);
    await refreshSaves();
  };

  const handleJoinServer = async (
    server: RealmServerInfo,
    custom: CharacterCustomization,
    password?: string
  ) => {
    const clean = saveHeroProfile(custom);
    void syncHeroToCloud(clean);
    const isPvpColiseum = server.rules.mode === 'pvp';
    const gate = COLISEUM_SPAWN_GATES[Math.floor(Math.random() * COLISEUM_SPAWN_GATES.length)];
    const joined = await realmSocket.joinRoom(
      server.id,
      {
        clientId: getClientOwnerId(),
        name: clean.name,
        level: server.rules.startingLevel || 1,
        originClass: clean.originClass,
        customization: clean,
        x: isPvpColiseum ? gate.tx * TILE_SIZE + 16 : WORLD_CENTER * TILE_SIZE,
        y: isPvpColiseum ? gate.ty * TILE_SIZE + 16 : (WORLD_CENTER + 3) * TILE_SIZE,
        biomeId: 'green_kingdom',
        worldId: 'mortal',
        hp: 100,
        maxHp: 100,
        facing: 0,
        hasVoidPurpleAura: isSuperAdmin,
      },
      password
    );
    setKillfeed([]);
    engineRef.current?.startInRealm(joined, clean);
    if (myAdminGrants && engineRef.current) {
      engineRef.current.applyAdminGrants(myAdminGrants, false);
    }
    refreshSaves();
  };

  const handleTravelWorld = (worldId: GameWorldId) => {
    setShowWorldAtlas(false);
    setWorldLoadingTarget(worldId);
  };

  const handleToggleMute = () => {
    const m = audioManager.toggleMute();
    setMuted(m);
  };

  const handleSaveSlot = async (slotId: string) => {
    if (!engineRef.current) return;
    await engineRef.current.saveToSlot(slotId);
    await refreshSaves();
  };

  const forceModalRefresh = () => setModalTick((t) => t + 1);

  const playLockedOut = (systemConfig.gamePaused || Boolean(myAdminGrants?.playBlocked)) && !isSuperAdmin;

  const isRpgDrawer =
    drawer === 'character' ||
    drawer === 'inventory' ||
    drawer === 'map' ||
    drawer === 'quests' ||
    drawer === 'dialogue';

  const isKingdomDrawer =
    drawer === 'kingdom' ||
    drawer === 'crafting' ||
    drawer === 'factions' ||
    drawer === 'bestiary';

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#090d16]">
      {/* Isolated Full-Viewport Game Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        className="block w-full h-full pixelated outline-none"
      />

      {/* Title Screen Overlay */}
      {(!hud ? !isAutostart : hud.screen === 'title') && (
        <TitleScreen
          key="title-screen"
          existingSaves={saves}
          cloudSlotIds={cloudSlotIds}
          targetFps={hud?.targetFps ?? targetFps}
          onStartNew={handleStartNew}
          onContinue={handleContinue}
          onUpdateSaveCustomization={handleUpdateSaveCustomization}
          onJoinServer={handleJoinServer}
          onUploadSaveToCloud={handleUploadSaveToCloud}
          onOpenUpdates={() => setShowUpdates(true)}
          onOpenSettings={() => setShowSettings(true)}
          onOpenAdmin={isSuperAdmin ? () => setShowAdminPanel(true) : undefined}
        />
      )}

      {/* Active Gameplay HUD */}
      {hud && hud.screen === 'playing' && (
        <>
          <GameHUD
            hud={hud}
            engine={engineRef.current}
            muted={muted}
            onToggleMute={handleToggleMute}
            onPause={() => {
              engineRef.current?.setScreen('paused');
              refreshSaves();
            }}
            onOpenDrawer={(d) => engineRef.current?.setDrawer(d)}
            onUseAbility={(slot) => engineRef.current?.triggerAbility(slot)}
            onUseRaceSkill={(slot) => engineRef.current?.triggerRaceSkill(slot)}
            onUsePotion={() => engineRef.current?.useQuickPotion()}
            onToggleMount={() => engineRef.current?.toggleMount()}
            onToggleArmy={() => engineRef.current?.toggleArmyDeployment()}
            onOpenUpdates={() => setShowUpdates(true)}
            onOpenAdmin={isSuperAdmin ? () => setShowAdminPanel(true) : undefined}
            onOpenWorldAtlas={() => setShowWorldAtlas(true)}
            onOpenDailyRewards={() => setShowDailyLogin(true)}
            onTravelWorld={handleTravelWorld}
            onRespondPartyInvite={(partyId, accept) => engineRef.current?.respondPartyInvite(partyId, accept)}
            onJoinKingdomMarch={() => engineRef.current?.acceptKingdomMarch()}
            onDismissKingdomMarch={() => engineRef.current?.cancelKingdomMarch()}
            onToggleErora={() => engineRef.current?.toggleEroraSight()}
            onEroraTeleport={(targetId) => engineRef.current?.eroraTeleportToTarget(targetId)}
            onUseOwnerSkill={(slot) => engineRef.current?.triggerOwnerSkill(slot)}
            onDevilGiantRoar={() => engineRef.current?.triggerDevilGiantRoar()}
            onOpenGrimoire={() => {
              syncReactGrimoireFromEngine();
              setIsGrimoireOpen(true);
            }}
            onTeleportToHeaven={() => handleTravelWorld('heaven')}
            onTriggerHeavenInvasion={() => engineRef.current?.triggerHeavenDevilInvasionNow()}
            onUseHeavenOneTimeZ={() => engineRef.current?.triggerHeavenOneTimeZ()}
            onReturnMortal={() => handleTravelWorld('mortal')}
            killfeed={killfeed}
          />
          <MobileControls engine={engineRef.current} />
        </>
      )}

      {/* Grimoire Book Modal */}
      <AnimatePresence>
        {isGrimoireOpen && hud && (
          <GrimoireBookModal
            key="grimoire-book-modal"
            isOpen={isGrimoireOpen}
            onClose={() => setIsGrimoireOpen(false)}
            playerLevel={hud.level}
            skillPoints={hud.skillPoints}
            onSpendSkillPoints={(amt) => {
              if (engineRef.current) {
                engineRef.current.state.skillPoints = Math.max(0, engineRef.current.state.skillPoints - amt);
                forceModalRefresh();
              }
            }}
            unlockedSkills={unlockedSkills}
            onUnlockSkill={(id) => {
              engineRef.current?.unlockGrimoireSkill(id, 0);
              syncReactGrimoireFromEngine();
              forceModalRefresh();
            }}
            skillProgress={skillProgress}
            onUpdateTaskProgress={(id, delta) => {
              engineRef.current?.updateGrimoireSkillProgress(id, delta);
              syncReactGrimoireFromEngine();
              forceModalRefresh();
            }}
            onAddNotification={(msg) => engineRef.current?.addNotification(msg)}
          />
        )}
      </AnimatePresence>

      {/* Daily Login Rewards Modal */}
      <AnimatePresence>
        {showDailyLogin && hud && engineRef.current && (
          <DailyLoginModal
            key="daily-login-modal"
            isOpen={showDailyLogin}
            onClose={() => setShowDailyLogin(false)}
            loginStreak={hud.loginStreak}
            canClaim={hud.dailyRewardAvailable}
            onClaim={() => {
              engineRef.current?.claimDailyLoginReward();
              setShowDailyLogin(false);
            }}
          />
        )}
      </AnimatePresence>

      {/* RPG Drawers */}
      <AnimatePresence>
        {hud && hud.screen === 'playing' && engineRef.current && isRpgDrawer && drawer && (
          <RpgModals
            key={`rpg-${drawer}`}
            drawer={drawer}
            engine={engineRef.current}
            npc={dialogueNpc}
            onClose={() => engineRef.current?.setDrawer(null)}
            onRefresh={forceModalRefresh}
          />
        )}
      </AnimatePresence>

      {/* Kingdom / Army / Crafting / Factions / Bestiary Drawers */}
      <AnimatePresence>
        {hud && hud.screen === 'playing' && engineRef.current && isKingdomDrawer && drawer && (
          <KingdomCraftModals
            key={`kingdom-${drawer}`}
            drawer={drawer}
            engine={engineRef.current}
            onClose={() => engineRef.current?.setDrawer(null)}
            onRefresh={forceModalRefresh}
          />
        )}
      </AnimatePresence>

      {/* Party Management & Kingdom March Drawer */}
      <AnimatePresence>
        {hud && hud.screen === 'playing' && engineRef.current && drawer === 'party' && (
          <PartyManagementModal
            key="party-modal"
            engine={engineRef.current}
            onClose={() => engineRef.current?.setDrawer(null)}
            onRefresh={forceModalRefresh}
          />
        )}
      </AnimatePresence>

      {/* Unified Pixel Fantasy Store Modal */}
      <AnimatePresence>
        {hud && hud.screen === 'playing' && engineRef.current && drawer === 'store' && (
          <FantasyStoreModal
            key="fantasy-store-modal"
            engine={engineRef.current}
            onClose={() => engineRef.current?.setDrawer(null)}
            onRefresh={forceModalRefresh}
          />
        )}
      </AnimatePresence>

      {/* Pause & Game Over / Victory Modals */}
      <AnimatePresence>
        {hud && (hud.screen === 'paused' || hud.screen === 'gameover') && engineRef.current && (
          <SystemModal
            key={`sys-${hud.screen}`}
            hud={hud}
            saves={saves}
            cloudSlotIds={cloudSlotIds}
            onResume={() => engineRef.current?.setScreen('playing')}
            onSaveSlot={handleSaveSlot}
            onLoadSlot={(sv) => engineRef.current?.loadFromSave(sv)}
            onReturnTitle={() => {
              engineRef.current?.setDrawer(null);
              engineRef.current?.setScreen('title');
              refreshSaves();
            }}
            onContinueAfterVictory={() => engineRef.current?.continueAfterVictory()}
            onPlayAgain={() => {
              if (engineRef.current) {
                engineRef.current.startNewAdventure(engineRef.current.state.customization);
              }
            }}
            onSelectFps={handleSelectFps}
          />
        )}
      </AnimatePresence>

      {/* Ascended Worlds Atlas */}
      <AnimatePresence>
        {showWorldAtlas && hud && engineRef.current && (
          <WorldAtlasModal
            key="world-atlas"
            currentWorldId={hud.currentWorldId}
            level={hud.level}
            defeatedBosses={engineRef.current.state.defeatedBosses}
            unlockedWorlds={engineRef.current.state.unlockedWorlds || ['mortal']}
            activePermissions={hud.activePermissions || []}
            roleBadge={hud.roleBadge}
            isSuperAdmin={isSuperAdmin}
            onSelectWorld={handleTravelWorld}
            onClose={() => setShowWorldAtlas(false)}
          />
        )}
      </AnimatePresence>

      {/* World Travel Loading Screen with Tips */}
      <AnimatePresence>
        {worldLoadingTarget && (
          <WorldTransitionOverlay
            key={`world-load-${worldLoadingTarget}`}
            targetWorldId={worldLoadingTarget}
            onComplete={() => {
              const target = worldLoadingTarget;
              setWorldLoadingTarget(null);
              if (target) {
                engineRef.current?.enterWorld(target);
              }
            }}
          />
        )}
      </AnimatePresence>

      {/* Patch Updates & Sizes Modal */}
      <AnimatePresence>
        {showUpdates && <UpdatesModal key="updates-modal" onClose={() => setShowUpdates(false)} />}
      </AnimatePresence>

      {/* Main Menu Settings Modal (30 / 60 / 120 FPS + Audio) */}
      <AnimatePresence>
        {showSettings && (
          <SettingsModal
            key="settings-modal"
            targetFps={hud?.targetFps ?? targetFps}
            measuredFps={hud?.measuredFps}
            onSelectFps={handleSelectFps}
            onClose={() => setShowSettings(false)}
          />
        )}
      </AnimatePresence>

      {/* Super Admin Panel (Strictly Verified shfshfhussain@gmail.com Only) */}
      <AnimatePresence>
        {showAdminPanel && isSuperAdmin && (
          <AdminPanelModal
            key="super-admin-modal"
            onClose={() => setShowAdminPanel(false)}
            onApplySelfLive={(grants) => engineRef.current?.applyAdminGrants(grants, true)}
            eroraActive={Boolean(hud?.eroraActive)}
            eroraTargets={hud?.eroraTargets || []}
            onToggleErora={() => engineRef.current?.toggleEroraSight()}
            onEroraTeleport={(targetId) => engineRef.current?.eroraTeleportToTarget(targetId)}
            adminWorldId={hud?.currentWorldId || 'mortal'}
            adminX={engineRef.current?.state.x}
            adminY={engineRef.current?.state.y}
            adminHeroName={engineRef.current?.state.customization.name || user?.displayName || 'Sovereign'}
            localClientId={getClientOwnerId()}
            onAgentsChanged={(list) => engineRef.current?.setWorldAgents(list)}
            onTeleportToHeaven={() => {
              setShowAdminPanel(false);
              handleTravelWorld('heaven');
            }}
          />
        )}
      </AnimatePresence>

      {/* Global Game Paused / Maintenance Lock Screen */}
      {playLockedOut && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Game Paused by Administrator"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#06080e]/95 p-6"
        >
          <div className="ornate-panel max-w-md w-full p-7 rounded-sm text-center space-y-5 border border-[#ef4444]/65">
            <div className="w-14 h-14 mx-auto rounded-full bg-[#7f1d1d]/40 border border-[#ef4444]/60 flex items-center justify-center">
              {myAdminGrants?.playBlocked ? (
                <Lock className="w-7 h-7 text-[#f87171]" />
              ) : (
                <PauseCircle className="w-7 h-7 text-[#fbbf24]" />
              )}
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-[#f87171] font-bold">
                {myAdminGrants?.playBlocked ? 'Account Restricted' : 'Realm Maintenance'}
              </p>
              <h2 className="font-display text-2xl font-extrabold text-[#f3ead8] mt-1">
                {myAdminGrants?.playBlocked ? "Access Restricted — Can't Play Now" : "Game Paused — Can't Play Now"}
              </h2>
            </div>
            <p className="text-sm text-[#cbd5e1] leading-relaxed">
              {myAdminGrants?.playBlocked
                ? 'Your account has been temporarily locked by the realm administrator.'
                : systemConfig.pauseMessage ||
                  'The game is currently paused by the administrator for realm updates. Please check back soon.'}
            </p>
            <div className="text-xs font-mono-num text-[#94a3b8]">
              Latest Build {systemConfig.latestVersion} · Download {systemConfig.downloadSizeMb} MB
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowUpdates(true)}
                className="px-4 py-2 bg-[#1e293b] hover:bg-[#334155] border border-[#38bdf8]/45 text-xs font-bold text-[#bae6fd] rounded-sm flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>View Updates</span>
              </button>
              {!user && (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => void signInWithGoogle()}
                  className="px-4 py-2 bg-[#451a03]/85 hover:bg-[#78350f] border border-[#fbbf24]/60 text-xs font-bold text-[#fde047] rounded-sm cursor-pointer disabled:opacity-60"
                >
                  {signingIn ? 'Signing In...' : 'Admin Sign In'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <FirebaseErrorBoundary>
      <FirebaseProvider>
        <GameShell />
      </FirebaseProvider>
    </FirebaseErrorBoundary>
  );
}
