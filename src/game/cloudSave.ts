import { signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  DocumentReference,
  getDoc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  isValidCloudSlotId,
  sanitizeAccountVault,
  sanitizeHeroCustomization,
  sanitizeSaveForCloud,
} from './cloudSyncLogic';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import { AccountVaultData, CharacterCustomization, SaveSlotData } from './types';

const ensuredUsers = new Set<string>();
const ensuringUserPromises = new Map<string, Promise<void>>();
const knownDocs = new Set<string>();
const docWriteQueues = new Map<string, Promise<void>>();

let autosaveTimer: number | null = null;
let pendingAutosave: { user: User; save: SaveSlotData } | null = null;
let lastAutosaveWriteAt = 0;

function withDocLock<T>(path: string, task: () => Promise<T>): Promise<T> {
  const prev = docWriteQueues.get(path) ?? Promise.resolve();
  const run = prev.catch(() => undefined).then(task);
  const cleanup = run.then(
    () => undefined,
    () => undefined
  );
  docWriteQueues.set(path, cleanup);
  void cleanup.then(() => {
    if (docWriteQueues.get(path) === cleanup) {
      docWriteQueues.delete(path);
    }
  });
  return run;
}

async function checkDocExistsOnServer(ref: DocumentReference): Promise<boolean> {
  try {
    const snap = await getDocFromServer(ref);
    return snap.exists();
  } catch {
    const snap = await getDoc(ref);
    return snap.exists();
  }
}

export async function signInWithGoogleAccount(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  await ensureUserAccountDoc(cred.user);
  return cred.user;
}

export async function signOutGoogleAccount(): Promise<void> {
  if (autosaveTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(autosaveTimer);
    autosaveTimer = null;
  }
  pendingAutosave = null;
  ensuredUsers.clear();
  ensuringUserPromises.clear();
  knownDocs.clear();
  await signOut(auth);
}

export async function ensureUserAccountDoc(user: User): Promise<void> {
  if (ensuredUsers.has(user.uid)) return;
  const inFlight = ensuringUserPromises.get(user.uid);
  if (inFlight) return inFlight;

  const path = `users/${user.uid}`;
  const promise = withDocLock(path, async () => {
    if (ensuredUsers.has(user.uid)) return;
    const ref = doc(db, 'users', user.uid);

    const displayName = (user.displayName || 'Adventurer').trim().slice(0, 80) || 'Adventurer';
    const rawEmail = (user.email || '').trim().slice(0, 160);
    const email = rawEmail.length >= 3 ? rawEmail : `${user.uid}@google-user.local`;
    const photoURL = user.photoURL ? user.photoURL.slice(0, 512) : null;

    const updateFields = {
      displayName,
      email,
      photoURL,
      updatedAt: serverTimestamp(),
    };

    try {
      const exists = await checkDocExistsOnServer(ref);
      if (!exists) {
        try {
          await setDoc(ref, {
            uid: user.uid,
            displayName,
            email,
            photoURL,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (createErr) {
          // If a concurrent browser tab created the doc between check and setDoc, fall back to updateDoc
          const nowExists = await checkDocExistsOnServer(ref).catch(() => false);
          if (!nowExists) throw createErr;
          await updateDoc(ref, updateFields);
        }
      } else {
        await updateDoc(ref, updateFields);
      }
      ensuredUsers.add(user.uid);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }).finally(() => {
    ensuringUserPromises.delete(user.uid);
  });

  ensuringUserPromises.set(user.uid, promise);
  return promise;
}

export async function saveCloudHeroProfile(
  user: User,
  custom: CharacterCustomization
): Promise<CharacterCustomization> {
  await ensureUserAccountDoc(user);
  const clean = sanitizeHeroCustomization(custom);
  const path = `users/${user.uid}/profile/hero`;
  const ref = doc(db, 'users', user.uid, 'profile', 'hero');

  const mutableFields = {
    name: clean.name,
    gender: clean.gender,
    hairStyle: clean.hairStyle,
    hairColor: clean.hairColor,
    skinColor: clean.skinColor,
    faceStyle: clean.faceStyle,
    tunicColor: clean.tunicColor,
    cloakColor: clean.cloakColor,
    originClass: clean.originClass,
    hideHelmet: Boolean(clean.hideHelmet),
    race: clean.race || 'human',
    unlockedRaces: clean.unlockedRaces || [],
    raceSpinsUsed: clean.raceSpinsUsed || 0,
  };

  await withDocLock(path, async () => {
    try {
      const exists = knownDocs.has(path) ? true : await checkDocExistsOnServer(ref);
      if (!exists) {
        try {
          await setDoc(ref, {
            ownerId: user.uid,
            ...mutableFields,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (createErr) {
          const nowExists = await checkDocExistsOnServer(ref).catch(() => false);
          if (!nowExists) throw createErr;
          await updateDoc(ref, {
            ...mutableFields,
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await updateDoc(ref, {
          ...mutableFields,
          updatedAt: serverTimestamp(),
        });
      }
      knownDocs.add(path);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  });
  return clean;
}

export async function loadCloudHeroProfile(user: User): Promise<CharacterCustomization | null> {
  const path = `users/${user.uid}/profile/hero`;
  const ref = doc(db, 'users', user.uid, 'profile', 'hero');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    knownDocs.add(path);
    const data = snap.data() as Partial<CharacterCustomization>;
    return sanitizeHeroCustomization(data);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudAccountVault(
  user: User,
  vault: AccountVaultData
): Promise<AccountVaultData> {
  if (!user || !auth.currentUser || auth.currentUser.uid !== user.uid) {
    return sanitizeAccountVault(vault, user?.uid || 'local');
  }
  await ensureUserAccountDoc(user);
  const clean = sanitizeAccountVault(vault, user.uid);
  const path = `users/${user.uid}/profile/vault`;
  const ref = doc(db, 'users', user.uid, 'profile', 'vault');

  const mutableFields = {
    unlockedRaces: clean.unlockedRaces,
    activeRace: clean.activeRace,
    raceSpinsUsed: clean.raceSpinsUsed,
    ownedItemIds: clean.ownedItemIds,
    ownedMounts: clean.ownedMounts,
    activeMountId: clean.activeMountId,
    ownedCompanions: clean.ownedCompanions,
    activeCompanionId: clean.activeCompanionId,
    unlockedAbilities: clean.unlockedAbilities,
    unlockedSkills: clean.unlockedSkills,
    skillProgress: clean.skillProgress,
    unlockedWorlds: clean.unlockedWorlds,
    defeatedBosses: clean.defeatedBosses,
    highestLevel: clean.highestLevel,
    gold: clean.gold,
    skillPoints: clean.skillPoints,
    attributes: clean.attributes,
    updatedAtIso: clean.updatedAtIso,
  };

  await withDocLock(path, async () => {
    try {
      const exists = knownDocs.has(path) ? true : await checkDocExistsOnServer(ref);
      if (!exists) {
        try {
          await setDoc(ref, {
            ownerId: user.uid,
            ...mutableFields,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (createErr) {
          const nowExists = await checkDocExistsOnServer(ref).catch(() => false);
          if (!nowExists) throw createErr;
          await updateDoc(ref, {
            ...mutableFields,
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await updateDoc(ref, {
          ...mutableFields,
          updatedAt: serverTimestamp(),
        });
      }
      knownDocs.add(path);
    } catch (error) {
      knownDocs.delete(path);
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  });
  return clean;
}

export async function loadCloudAccountVault(user: User): Promise<AccountVaultData | null> {
  const path = `users/${user.uid}/profile/vault`;
  const ref = doc(db, 'users', user.uid, 'profile', 'vault');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    knownDocs.add(path);
    const data = snap.data() as Partial<AccountVaultData>;
    return sanitizeAccountVault(data, user.uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function docToSaveSlotData(raw: Record<string, unknown>): SaveSlotData {
  const {
    ownerId: _ownerId,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    ...rest
  } = raw;
  return rest as unknown as SaveSlotData;
}

async function writeCloudSlotNow(user: User, save: SaveSlotData): Promise<void> {
  await ensureUserAccountDoc(user);
  const slotId = isValidCloudSlotId(save.slotId) ? save.slotId : 'autosave';
  const path = `users/${user.uid}/saves/${slotId}`;
  const ref = doc(db, 'users', user.uid, 'saves', slotId);
  const payload = sanitizeSaveForCloud({ ...save, slotId }, user.uid);

  await withDocLock(path, async () => {
    if (!auth.currentUser || auth.currentUser.uid !== user.uid) return;
    try {
      const snap = await getDocFromServer(ref).catch(() => getDoc(ref).catch(() => null));
      const existingData = snap && snap.exists() ? snap.data() : null;
      const existingCreatedAt =
        existingData && existingData.createdAt instanceof Timestamp
          ? existingData.createdAt
          : serverTimestamp();

      await setDoc(ref, {
        ...payload,
        createdAt: existingCreatedAt,
        updatedAt: serverTimestamp(),
      });
      knownDocs.add(path);
    } catch (error) {
      knownDocs.delete(path);
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  });
}

export async function saveCloudSlot(
  user: User,
  save: SaveSlotData,
  immediate = false
): Promise<void> {
  if (!user || !auth.currentUser || auth.currentUser.uid !== user.uid) return;

  if (save.slotId !== 'autosave' || immediate) {
    if (save.slotId === 'autosave') {
      lastAutosaveWriteAt = Date.now();
      pendingAutosave = null;
      if (autosaveTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(autosaveTimer);
        autosaveTimer = null;
      }
    }
    await writeCloudSlotNow(user, save);
    return;
  }

  const elapsed = Date.now() - lastAutosaveWriteAt;
  if (elapsed >= 3500) {
    lastAutosaveWriteAt = Date.now();
    pendingAutosave = null;
    await writeCloudSlotNow(user, save);
    return;
  }

  pendingAutosave = { user, save };
  if (autosaveTimer === null && typeof window !== 'undefined') {
    autosaveTimer = window.setTimeout(() => {
      autosaveTimer = null;
      const item = pendingAutosave;
      pendingAutosave = null;
      if (item && auth.currentUser?.uid === item.user.uid) {
        lastAutosaveWriteAt = Date.now();
        void writeCloudSlotNow(item.user, item.save);
      }
    }, Math.max(400, 3500 - elapsed));
  }
}

export async function loadCloudSaveSlots(user: User): Promise<SaveSlotData[]> {
  const path = `users/${user.uid}/saves`;
  try {
    const q = query(collection(db, 'users', user.uid, 'saves'), where('ownerId', '==', user.uid));
    const snap = await getDocs(q);
    const list: SaveSlotData[] = [];
    snap.forEach((docSnap) => {
      knownDocs.add(`users/${user.uid}/saves/${docSnap.id}`);
      list.push(docToSaveSlotData(docSnap.data()));
    });
    return list.sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeCloudSaveSlots(
  user: User,
  onUpdate: (saves: SaveSlotData[]) => void
): () => void {
  const path = `users/${user.uid}/saves`;
  const q = query(collection(db, 'users', user.uid, 'saves'), where('ownerId', '==', user.uid));

  return onSnapshot(
    q,
    (snap) => {
      const list: SaveSlotData[] = [];
      snap.forEach((docSnap) => {
        knownDocs.add(`users/${user.uid}/saves/${docSnap.id}`);
        list.push(docToSaveSlotData(docSnap.data()));
      });
      list.sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''));
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
