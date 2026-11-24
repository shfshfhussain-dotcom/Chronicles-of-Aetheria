import React, { Component, createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  DEFAULT_SYSTEM_CONFIG,
  isVerifiedSuperAdmin,
  subscribeMyAdminGrants,
  subscribeSystemConfig,
  subscribeSystemUpdates,
} from '../game/adminService';
import {
  ensureUserAccountDoc,
  loadCloudAccountVault,
  loadCloudHeroProfile,
  loadCloudSaveSlots,
  saveCloudAccountVault,
  saveCloudHeroProfile,
  saveCloudSlot,
  signInWithGoogleAccount,
  signOutGoogleAccount,
  subscribeCloudSaveSlots,
} from '../game/cloudSave';
import {
  extractAccountVaultFromSave,
  hydrateSaveWithAccountVault,
  mergeAccountVaults,
  pickPrimaryAccountChronicle,
} from '../game/cloudSyncLogic';
import { auth } from '../game/firebase';
import { saveHeroProfile } from '../game/serverClient';
import { loadLocalAccountVault, saveGameSlot, saveLocalAccountVault } from '../game/storage';
import {
  AccountVaultData,
  CharacterCustomization,
  PlayerAdminGrants,
  SaveSlotData,
  SystemConfig,
  SystemUpdateEntry,
} from '../game/types';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  cloudSyncing: boolean;
  cloudError: string | null;
  lastCloudSyncAt: string | null;
  cloudSaves: SaveSlotData[];
  cloudHeroProfile: CharacterCustomization | null;
  accountVault: AccountVaultData | null;
  isSuperAdmin: boolean;
  systemConfig: SystemConfig;
  systemUpdates: SystemUpdateEntry[];
  myAdminGrants: PlayerAdminGrants | null;
  signInWithGoogle: () => Promise<User | null>;
  signOutGoogle: () => Promise<void>;
  syncSlotToCloud: (save: SaveSlotData, immediate?: boolean) => Promise<void>;
  syncHeroToCloud: (custom: CharacterCustomization) => Promise<void>;
  syncVaultToCloud: (vault: AccountVaultData) => Promise<void>;
  refreshCloudData: () => Promise<{ saves: SaveSlotData[]; hero: CharacterCustomization | null }>;
  clearCloudError: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class FirebaseErrorBoundary extends Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected error in Chronicle synchronization.',
    };
  }

  public render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090d16] p-6">
          <div className="ornate-panel max-w-md w-full p-6 rounded-sm text-center space-y-4">
            <h2 className="font-display text-xl font-bold text-[#f3ead8]">
              Chronicle Sync Interrupted
            </h2>
            <p className="text-xs text-[#cbd5e1] break-words">
              Your local saves remain safe. Reload to reconnect with your Google Chronicle.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-sovereign px-5 py-2.5 text-[#0b0e14] font-display font-bold text-xs tracking-wider rounded-sm cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const FirebaseProvider: React.FC<{
  onAccountLoaded?: (saves: SaveSlotData[], hero: CharacterCustomization | null) => void;
  children: React.ReactNode;
}> = ({ onAccountLoaded, children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<string | null>(null);
  const [cloudSaves, setCloudSaves] = useState<SaveSlotData[]>([]);
  const [cloudHeroProfile, setCloudHeroProfile] = useState<CharacterCustomization | null>(null);
  const [accountVault, setAccountVault] = useState<AccountVaultData | null>(() => loadLocalAccountVault('local'));
  const [systemConfig, setSystemConfig] = useState<SystemConfig>(DEFAULT_SYSTEM_CONFIG);
  const [systemUpdates, setSystemUpdates] = useState<SystemUpdateEntry[]>([]);
  const [myAdminGrants, setMyAdminGrants] = useState<PlayerAdminGrants | null>(null);

  const isSuperAdmin = isVerifiedSuperAdmin(user);

  const hydrateFromCloud = useCallback(
    async (activeUser: User) => {
      setCloudSyncing(true);
      setCloudError(null);
      try {
        await ensureUserAccountDoc(activeUser);
        const [saves, hero, cloudVault] = await Promise.all([
          loadCloudSaveSlots(activeUser),
          loadCloudHeroProfile(activeUser),
          loadCloudAccountVault(activeUser).catch(() => null),
        ]);

        const localVault = loadLocalAccountVault(activeUser.uid);
        let mergedVault = cloudVault && localVault
          ? mergeAccountVaults(cloudVault, localVault, activeUser.uid)
          : cloudVault || localVault || null;

        for (const sv of saves) {
          mergedVault = extractAccountVaultFromSave(sv, mergedVault, activeUser.uid);
        }

        const hydratedSaves = mergedVault
          ? saves.map((sv) => hydrateSaveWithAccountVault(sv, mergedVault!))
          : saves;

        // Persist fetched cloud saves into local cache so Continue / Slots reflect account immediately
        for (const sv of hydratedSaves) {
          await saveGameSlot(sv);
        }

        if (mergedVault) {
          saveLocalAccountVault(mergedVault, activeUser.uid);
          setAccountVault(mergedVault);
          void saveCloudAccountVault(activeUser, mergedVault).catch(() => undefined);
        }

        const primary = pickPrimaryAccountChronicle(hydratedSaves);
        const resolvedHero = hero || primary?.customization || null;
        if (resolvedHero) {
          saveHeroProfile(resolvedHero);
        }

        setCloudSaves(hydratedSaves);
        setCloudHeroProfile(resolvedHero);
        setLastCloudSyncAt(new Date().toISOString());
        onAccountLoaded?.(hydratedSaves, resolvedHero);
        return { saves: hydratedSaves, hero: resolvedHero };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to sync Google Cloud Chronicle.';
        setCloudError(msg);
        return { saves: [], hero: null };
      } finally {
        setCloudSyncing(false);
      }
    },
    [onAccountLoaded]
  );

  useEffect(() => {
    const unsubConfig = subscribeSystemConfig(setSystemConfig);
    const unsubUpdates = subscribeSystemUpdates(setSystemUpdates);
    return () => {
      unsubConfig();
      unsubUpdates();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let unsubSaves: (() => void) | null = null;
    let unsubGrants: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, (nextUser) => {
      if (unsubSaves) {
        unsubSaves();
        unsubSaves = null;
      }
      if (unsubGrants) {
        unsubGrants();
        unsubGrants = null;
      }
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setCloudSaves([]);
        setCloudHeroProfile(null);
        setMyAdminGrants(null);
        return;
      }

      void hydrateFromCloud(nextUser).then(() => {
        if (cancelled || auth.currentUser?.uid !== nextUser.uid) return;
        unsubSaves = subscribeCloudSaveSlots(nextUser, (liveSaves) => {
          setCloudSaves(liveSaves);
          setLastCloudSyncAt(new Date().toISOString());
          const primary = pickPrimaryAccountChronicle(liveSaves);
          const nextHero = primary?.customization || null;
          if (nextHero) {
            setCloudHeroProfile((prev) => prev || nextHero);
          }
          onAccountLoaded?.(liveSaves, nextHero);
        });
        unsubGrants = subscribeMyAdminGrants(nextUser, (grants) => {
          setMyAdminGrants(grants);
        });
      });
    });

    return () => {
      cancelled = true;
      unsubAuth();
      if (unsubSaves) unsubSaves();
      if (unsubGrants) unsubGrants();
    };
  }, [hydrateFromCloud, onAccountLoaded]);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setSigningIn(true);
    setCloudError(null);
    try {
      const signedUser = await signInWithGoogleAccount();
      return signedUser;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setCloudError(msg);
      }
      return null;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutGoogle = useCallback(async (): Promise<void> => {
    setCloudError(null);
    try {
      await signOutGoogleAccount();
      setCloudSaves([]);
      setCloudHeroProfile(null);
      setMyAdminGrants(null);
      setAccountVault(loadLocalAccountVault('local'));
      setLastCloudSyncAt(null);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Sign-out failed.');
    }
  }, []);

  const syncSlotToCloud = useCallback(
    async (save: SaveSlotData, immediate = false): Promise<void> => {
      if (!user) return;
      setCloudSyncing(true);
      setCloudError(null);
      try {
        await saveCloudSlot(user, save, immediate);
        setLastCloudSyncAt(new Date().toISOString());
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : 'Cloud save failed.');
      } finally {
        setCloudSyncing(false);
      }
    },
    [user]
  );

  const syncHeroToCloud = useCallback(
    async (custom: CharacterCustomization): Promise<void> => {
      if (!user) return;
      setCloudSyncing(true);
      setCloudError(null);
      try {
        const clean = await saveCloudHeroProfile(user, custom);
        setCloudHeroProfile(clean);
        setLastCloudSyncAt(new Date().toISOString());
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : 'Cloud character sync failed.');
      } finally {
        setCloudSyncing(false);
      }
    },
    [user]
  );

  const syncVaultToCloud = useCallback(
    async (vault: AccountVaultData): Promise<void> => {
      const scope = user?.uid || 'local';
      const localClean = saveLocalAccountVault(vault, scope);
      setAccountVault(localClean);
      if (!user) return;
      try {
        const saved = await saveCloudAccountVault(user, localClean);
        setAccountVault(saved);
        setLastCloudSyncAt(new Date().toISOString());
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : 'Account vault sync failed.');
      }
    },
    [user]
  );

  const refreshCloudData = useCallback(async () => {
    if (!user) return { saves: [], hero: null };
    return hydrateFromCloud(user);
  }, [user, hydrateFromCloud]);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        signingIn,
        cloudSyncing,
        cloudError,
        lastCloudSyncAt,
        cloudSaves,
        cloudHeroProfile,
        accountVault,
        isSuperAdmin,
        systemConfig,
        systemUpdates,
        myAdminGrants,
        signInWithGoogle,
        signOutGoogle,
        syncSlotToCloud,
        syncHeroToCloud,
        syncVaultToCloud,
        refreshCloudData,
        clearCloudError: () => setCloudError(null),
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};
