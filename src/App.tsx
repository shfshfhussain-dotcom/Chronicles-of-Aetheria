import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { FirebaseErrorBoundary, FirebaseProvider, useFirebase } from './components/FirebaseProvider';
import { GameHUD } from './components/GameHUD';
import { KingdomCraftModals, SystemModal } from './components/KingdomSystemModals';
import { MobileControls } from './components/MobileControls';
import { RpgModals } from './components/RpgModals';
import { TitleScreen } from './components/TitleScreen';
import { audioManager } from './game/audio';
import { mergeCloudAndLocalSaves } from './game/cloudSyncLogic';
import { TILE_SIZE, WORLD_CENTER } from './game/data';
import { GameEngine } from './game/engine';
import { getClientOwnerId, loadHeroProfile, realmSocket, saveHeroProfile } from './game/serverClient';
import { listSaveSlots, loadLatestSaveSync, saveGameSlot } from './game/storage';
import {
  ActiveDrawer,
  CharacterCustomization,
  HudSnapshot,
  NpcDef,
  RealmServerInfo,
  SaveSlotData,
} from './game/types';

function GameShell() {
  const { cloudSaves, syncSlotToCloud, syncHeroToCloud } = useFirebase();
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
      }
    );
  }, [syncSlotToCloud, syncHeroToCloud]);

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
        engineRef.current.remotePlayers = [];
        engineRef.current.setScreen('title');
        engineRef.current.notify(reason);
      }
    });

    return () => {
      unsubPlayers();
      unsubKicked();
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleStartNew = (custom: CharacterCustomization) => {
    const clean = saveHeroProfile(custom);
    void syncHeroToCloud(clean);
    engineRef.current?.startNewAdventure(clean);
    refreshSaves();
  };

  const handleContinue = (save: SaveSlotData) => {
    engineRef.current?.loadFromSave(save);
  };

  const handleUpdateSaveCustomization = async (save: SaveSlotData, nextCustom: CharacterCustomization) => {
    const clean = saveHeroProfile(nextCustom);
    const updatedSave: SaveSlotData = { ...save, customization: clean, savedAt: new Date().toISOString() };
    await saveGameSlot(updatedSave);
    void syncHeroToCloud(clean);
    void syncSlotToCloud(updatedSave, true);
    await refreshSaves();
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
    const joined = await realmSocket.joinRoom(
      server.id,
      {
        clientId: getClientOwnerId(),
        name: clean.name,
        level: server.rules.startingLevel || 1,
        originClass: clean.originClass,
        customization: clean,
        x: WORLD_CENTER * TILE_SIZE,
        y: (WORLD_CENTER + 3) * TILE_SIZE,
        biomeId: 'green_kingdom',
      },
      password
    );
    engineRef.current?.startInRealm(joined, clean);
    refreshSaves();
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
      <AnimatePresence>
        {(!hud || hud.screen === 'title') && (
          <TitleScreen
            key="title-screen"
            existingSaves={saves}
            cloudSlotIds={cloudSlotIds}
            onStartNew={handleStartNew}
            onContinue={handleContinue}
            onUpdateSaveCustomization={handleUpdateSaveCustomization}
            onJoinServer={handleJoinServer}
            onUploadSaveToCloud={handleUploadSaveToCloud}
          />
        )}
      </AnimatePresence>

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
            onUsePotion={() => engineRef.current?.useQuickPotion()}
            onToggleMount={() => engineRef.current?.toggleMount()}
            onToggleArmy={() => engineRef.current?.toggleArmyDeployment()}
          />
          <MobileControls engine={engineRef.current} />
        </>
      )}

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
          />
        )}
      </AnimatePresence>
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
