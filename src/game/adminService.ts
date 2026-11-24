import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  PlayerAdminGrants,
  PlayerRole,
  SystemConfig,
  SystemUpdateEntry,
  UserRosterEntry,
} from './types';

export const ADMIN_EMAIL = 'shfshfhussain@gmail.com';

export const DEFAULT_SYSTEM_CONFIG: SystemConfig = {
  gamePaused: false,
  pauseMessage: 'Realms are undergoing scheduled maintenance. Please return shortly.',
  latestVersion: 'v4.0 Ascended',
  latestUpdateTitle: 'Coliseum PvP & Four Ascended Worlds',
  latestUpdateMessage:
    'Live multiplayer Imperial Coliseum PvP, real user-hosted servers, and 4 endgame worlds beyond Level 350 up to Level 800.',
  uploadSizeMb: 42.5,
  downloadSizeMb: 38.2,
  updatedByEmail: ADMIN_EMAIL,
};

export const AVAILABLE_ADMIN_PERMISSIONS: { id: string; label: string; desc: string }[] = [
  { id: 'god_mode', label: 'Immortal Guard', desc: 'Zero PvE damage taken from monsters and bosses' },
  { id: 'infinite_mana', label: 'Arcane Wellspring', desc: 'Infinite Mana & zero staff mana consumption' },
  { id: 'unlock_all_worlds', label: 'All Worlds Seal', desc: 'Bypass level & boss gates to enter Inferno, Abyss, Celestial & Chaos' },
  { id: 'admin_crown', label: 'Sovereign Crown', desc: 'Golden [ADMIN] crown badge in live multiplayer realms' },
];

export function isVerifiedSuperAdmin(user: User | null): boolean {
  if (!user || !user.emailVerified || !user.email) return false;
  return user.email.trim().toLowerCase() === ADMIN_EMAIL;
}

function clampStr(v: unknown, minLen: number, maxLen: number, fallback: string): string {
  const s = typeof v === 'string' ? v.trim() : '';
  if (s.length < minLen) return fallback.slice(0, maxLen);
  return s.slice(0, maxLen);
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n * 100) / 100));
}

export function subscribeSystemConfig(
  onUpdate: (cfg: SystemConfig) => void
): () => void {
  const ref = doc(db, 'system_config', 'global');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate({ ...DEFAULT_SYSTEM_CONFIG });
        return;
      }
      const d = snap.data();
      onUpdate({
        gamePaused: Boolean(d.gamePaused),
        pauseMessage: clampStr(d.pauseMessage, 1, 240, DEFAULT_SYSTEM_CONFIG.pauseMessage),
        latestVersion: clampStr(d.latestVersion, 1, 32, DEFAULT_SYSTEM_CONFIG.latestVersion),
        latestUpdateTitle: clampStr(d.latestUpdateTitle, 1, 100, DEFAULT_SYSTEM_CONFIG.latestUpdateTitle),
        latestUpdateMessage: clampStr(d.latestUpdateMessage, 1, 1000, DEFAULT_SYSTEM_CONFIG.latestUpdateMessage),
        uploadSizeMb: clampNum(d.uploadSizeMb, 0, 100000, DEFAULT_SYSTEM_CONFIG.uploadSizeMb),
        downloadSizeMb: clampNum(d.downloadSizeMb, 0, 100000, DEFAULT_SYSTEM_CONFIG.downloadSizeMb),
        updatedByEmail: typeof d.updatedByEmail === 'string' ? d.updatedByEmail : ADMIN_EMAIL,
      });
    },
    (error) => {
      console.warn('system_config listener warning:', error);
    }
  );
}

export function subscribeSystemUpdates(
  onUpdate: (updates: SystemUpdateEntry[]) => void
): () => void {
  const q = query(collection(db, 'system_updates'), orderBy('createdAtIso', 'desc'), limit(25));
  return onSnapshot(
    q,
    (snap) => {
      const list: SystemUpdateEntry[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        list.push({
          id: typeof d.id === 'string' ? d.id : docSnap.id,
          version: clampStr(d.version, 1, 32, 'v1.0'),
          title: clampStr(d.title, 1, 100, 'Realm Update'),
          message: clampStr(d.message, 1, 2000, ''),
          uploadSizeMb: clampNum(d.uploadSizeMb, 0, 100000, 0),
          downloadSizeMb: clampNum(d.downloadSizeMb, 0, 100000, 0),
          authorEmail: typeof d.authorEmail === 'string' ? d.authorEmail : ADMIN_EMAIL,
          createdAtIso: typeof d.createdAtIso === 'string' ? d.createdAtIso : new Date().toISOString(),
        });
      });
      onUpdate(list);
    },
    (error) => {
      console.warn('system_updates listener warning:', error);
    }
  );
}

export function subscribeMyAdminGrants(
  user: User,
  onUpdate: (grants: PlayerAdminGrants | null) => void
): () => void {
  const ref = doc(db, 'users', user.uid, 'adminGrants', 'active');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(parseAdminGrants(snap.data()));
    },
    (error) => {
      console.warn('adminGrants listener warning:', error);
    }
  );
}

function parseAdminGrants(d: Record<string, unknown>): PlayerAdminGrants {
  const validRoles: PlayerRole[] = ['player', 'vip', 'moderator', 'admin'];
  const role: PlayerRole = validRoles.includes(d.role as PlayerRole) ? (d.role as PlayerRole) : 'player';
  const validRaces = ['human', 'rabbit', 'devil', 'shark'];
  const assignedRace =
    d.assignedRace && validRaces.includes(String(d.assignedRace))
      ? (d.assignedRace as PlayerAdminGrants['assignedRace'])
      : null;
  return {
    grantSeq: Math.max(1, Math.round(Number(d.grantSeq) || 1)),
    setGold: d.setGold === null || d.setGold === undefined ? null : Math.max(0, Math.round(Number(d.setGold) || 0)),
    setLevel:
      d.setLevel === null || d.setLevel === undefined
        ? null
        : Math.max(1, Math.min(800, Math.round(Number(d.setLevel) || 1))),
    bonusSkillPoints: Math.max(0, Math.min(5000, Math.round(Number(d.bonusSkillPoints) || 0))),
    grantedWeapons: Array.isArray(d.grantedWeapons)
      ? d.grantedWeapons.filter((x): x is string => typeof x === 'string').slice(0, 40)
      : [],
    grantedAbilities: Array.isArray(d.grantedAbilities)
      ? d.grantedAbilities.filter((x): x is string => typeof x === 'string').slice(0, 24)
      : [],
    role,
    permissions: Array.isArray(d.permissions)
      ? d.permissions.filter((x): x is string => typeof x === 'string').slice(0, 24)
      : [],
    playBlocked: Boolean(d.playBlocked),
    assignedRace,
    updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : ADMIN_EMAIL,
  };
}

async function checkExists(ref: ReturnType<typeof doc>): Promise<boolean> {
  try {
    const snap = await getDocFromServer(ref);
    return snap.exists();
  } catch {
    const snap = await getDoc(ref);
    return snap.exists();
  }
}

export async function writeSystemConfig(
  user: User,
  next: Omit<SystemConfig, 'updatedByEmail' | 'updatedAt'>
): Promise<void> {
  if (!isVerifiedSuperAdmin(user)) {
    throw new Error('Unauthorized: Super Admin privileges required.');
  }
  const path = 'system_config/global';
  const ref = doc(db, 'system_config', 'global');
  const payload = {
    gamePaused: Boolean(next.gamePaused),
    pauseMessage: clampStr(next.pauseMessage, 1, 240, DEFAULT_SYSTEM_CONFIG.pauseMessage),
    latestVersion: clampStr(next.latestVersion, 1, 32, DEFAULT_SYSTEM_CONFIG.latestVersion),
    latestUpdateTitle: clampStr(next.latestUpdateTitle, 1, 100, DEFAULT_SYSTEM_CONFIG.latestUpdateTitle),
    latestUpdateMessage: clampStr(next.latestUpdateMessage, 1, 1000, DEFAULT_SYSTEM_CONFIG.latestUpdateMessage),
    uploadSizeMb: clampNum(next.uploadSizeMb, 0, 100000, 0),
    downloadSizeMb: clampNum(next.downloadSizeMb, 0, 100000, 0),
    updatedByEmail: ADMIN_EMAIL,
    updatedAt: serverTimestamp(),
  };

  try {
    const exists = await checkExists(ref);
    if (exists) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setGlobalGamePause(
  user: User,
  currentConfig: SystemConfig,
  gamePaused: boolean,
  pauseMessage: string
): Promise<void> {
  await writeSystemConfig(user, {
    ...currentConfig,
    gamePaused,
    pauseMessage: clampStr(pauseMessage, 1, 240, DEFAULT_SYSTEM_CONFIG.pauseMessage),
  });
}

export async function publishSystemUpdate(
  user: User,
  currentConfig: SystemConfig,
  draft: {
    version: string;
    title: string;
    message: string;
    uploadSizeMb: number;
    downloadSizeMb: number;
  }
): Promise<void> {
  if (!isVerifiedSuperAdmin(user)) {
    throw new Error('Unauthorized: Super Admin privileges required.');
  }

  const updateId = `upd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `system_updates/${updateId}`;
  const ref = doc(db, 'system_updates', updateId);
  const version = clampStr(draft.version, 1, 32, 'v4.1');
  const title = clampStr(draft.title, 1, 100, 'Realm Patch');
  const message = clampStr(draft.message, 1, 2000, 'Realm maintenance and balance improvements.');
  const uploadSizeMb = clampNum(draft.uploadSizeMb, 0, 100000, 0);
  const downloadSizeMb = clampNum(draft.downloadSizeMb, 0, 100000, 0);

  try {
    await setDoc(ref, {
      id: updateId,
      version,
      title,
      message,
      uploadSizeMb,
      downloadSizeMb,
      authorEmail: ADMIN_EMAIL,
      createdAtIso: new Date().toISOString(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  await writeSystemConfig(user, {
    ...currentConfig,
    latestVersion: version,
    latestUpdateTitle: title,
    latestUpdateMessage: message.slice(0, 1000),
    uploadSizeMb,
    downloadSizeMb,
  });
}

export async function deleteSystemUpdate(user: User, updateId: string): Promise<void> {
  if (!isVerifiedSuperAdmin(user)) {
    throw new Error('Unauthorized: Super Admin privileges required.');
  }
  const path = `system_updates/${updateId}`;
  try {
    await deleteDoc(doc(db, 'system_updates', updateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserRoster(user: User): Promise<UserRosterEntry[]> {
  if (!isVerifiedSuperAdmin(user)) {
    return [];
  }
  const path = 'users';
  try {
    const snap = await getDocs(collection(db, 'users'));
    const list: UserRosterEntry[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      list.push({
        uid: typeof d.uid === 'string' ? d.uid : docSnap.id,
        displayName: typeof d.displayName === 'string' ? d.displayName : 'Adventurer',
        email: typeof d.email === 'string' ? d.email : '',
        photoURL: typeof d.photoURL === 'string' ? d.photoURL : null,
      });
    });
    return list.sort((a, b) => a.displayName.localeCompare(b.displayName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPlayerAdminGrants(
  user: User,
  targetUid: string
): Promise<PlayerAdminGrants | null> {
  if (!isVerifiedSuperAdmin(user)) return null;
  const path = `users/${targetUid}/adminGrants/active`;
  try {
    const snap = await getDoc(doc(db, 'users', targetUid, 'adminGrants', 'active'));
    if (!snap.exists()) return null;
    return parseAdminGrants(snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function writePlayerAdminGrants(
  user: User,
  targetUid: string,
  draft: PlayerAdminGrants
): Promise<PlayerAdminGrants> {
  if (!isVerifiedSuperAdmin(user)) {
    throw new Error('Unauthorized: Super Admin privileges required.');
  }
  const path = `users/${targetUid}/adminGrants/active`;
  const ref = doc(db, 'users', targetUid, 'adminGrants', 'active');

  const existingSnap = await getDoc(ref).catch(() => null);
  const existingSeq = existingSnap?.exists() ? Number(existingSnap.data()?.grantSeq || 0) : 0;
  const nextSeq = Math.max(existingSeq + 1, draft.grantSeq || 1, 1);

  const validRaces = ['human', 'rabbit', 'devil', 'shark'];
  const assignedRace =
    draft.assignedRace && validRaces.includes(String(draft.assignedRace))
      ? (draft.assignedRace as PlayerAdminGrants['assignedRace'])
      : null;

  const mutablePayload = {
    grantSeq: nextSeq,
    setGold:
      draft.setGold === null || draft.setGold === undefined
        ? null
        : Math.max(0, Math.min(1_000_000_000, Math.round(draft.setGold))),
    setLevel:
      draft.setLevel === null || draft.setLevel === undefined
        ? null
        : Math.max(1, Math.min(800, Math.round(draft.setLevel))),
    bonusSkillPoints: Math.max(0, Math.min(5000, Math.round(draft.bonusSkillPoints || 0))),
    grantedWeapons: draft.grantedWeapons.slice(0, 40),
    grantedAbilities: draft.grantedAbilities.slice(0, 24),
    role: draft.role,
    permissions: draft.permissions.slice(0, 24),
    playBlocked: Boolean(draft.playBlocked),
    assignedRace,
    updatedBy: ADMIN_EMAIL,
  };

  try {
    if (existingSnap?.exists()) {
      await updateDoc(ref, {
        ...mutablePayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...mutablePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  return mutablePayload;
}
