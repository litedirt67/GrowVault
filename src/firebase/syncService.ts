import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { BOOTSTRAP_OWNER_EMAIL, db } from './config';
import { handleFirestoreError, OperationType } from './errorHandler';
import {
  createStarterBackpack,
  packBackpackForFirestore,
  unpackBackpackFromFirestore,
} from '../game/inventory';
import {
  packWorldForFirestore,
  sanitizeWorldName,
  unpackWorldFromFirestore,
} from '../game/worldGen';
import type {
  InventorySlot,
  RleWorldPayload,
  Role,
  StorageSlot,
  WorldData,
  WorldSummary,
} from '../game/types';

export interface CloudPlayerProfile {
  uid: string;
  displayName: string;
  role: Role;
  gems: number;
  level: number;
  xp: number;
  currentWorld: string;
  avatarColor: string;
  isBanned: boolean;
  backpack: InventorySlot[];
}

function sanitizeDisplayName(raw: string | null | undefined, fallback: string): string {
  const cleaned = (raw || fallback).replace(/[^a-zA-Z0-9_\- ]/g, '').trim().slice(0, 24);
  return cleaned.length >= 2 ? cleaned : 'Builder';
}

function sanitizeHexColor(raw: string | undefined): string {
  return raw && /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : '#2563EB';
}

/**
 * Fetch or atomically bootstrap the signed-in user's public profile & isolated private PII record.
 */
export async function ensureCloudPlayerProfile(user: User): Promise<CloudPlayerProfile> {
  const playerPath = `players/${user.uid}`;
  const privatePath = `players/${user.uid}/private/info`;
  const playerRef = doc(db, 'players', user.uid);
  const privateRef = doc(db, 'players', user.uid, 'private', 'info');

  try {
    const snap = await getDoc(playerRef);
    const isBootstrapOwner =
      user.emailVerified && user.email?.toLowerCase() === BOOTSTRAP_OWNER_EMAIL;

    if (!snap.exists()) {
      const starter = createStarterBackpack();
      const packed = packBackpackForFirestore(starter);
      const displayName = sanitizeDisplayName(
        user.displayName || user.email?.split('@')[0],
        'Builder'
      );
      const initialRole: Role = isBootstrapOwner ? 'owner' : 'player';

      await setDoc(playerRef, {
        uid: user.uid,
        displayName,
        role: initialRole,
        gems: isBootstrapOwner ? 5000 : 250,
        level: 1,
        xp: 0,
        currentWorld: 'START',
        avatarColor: isBootstrapOwner ? '#D97706' : '#2563EB',
        isBanned: false,
        backpackIds: packed.backpackIds,
        backpackCounts: packed.backpackCounts,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Strictly isolate email PII into private subcollection
      if (user.email) {
        try {
          await setDoc(privateRef, {
            uid: user.uid,
            email: user.email.slice(0, 160),
            accountLocked: true,
            lastLoginAt: serverTimestamp(),
          });
        } catch (privErr) {
          handleFirestoreError(privErr, OperationType.CREATE, privatePath);
        }
      }

      return {
        uid: user.uid,
        displayName,
        role: initialRole,
        gems: isBootstrapOwner ? 5000 : 250,
        level: 1,
        xp: 0,
        currentWorld: 'START',
        avatarColor: isBootstrapOwner ? '#D97706' : '#2563EB',
        isBanned: false,
        backpack: starter,
      };
    }

    const d = snap.data();
    // Refresh private lastLoginAt (one write per login)
    if (user.email) {
      try {
        const privSnap = await getDoc(privateRef);
        if (privSnap.exists()) {
          await updateDoc(privateRef, {
            lastLoginAt: serverTimestamp(),
          });
        } else {
          await setDoc(privateRef, {
            uid: user.uid,
            email: user.email.slice(0, 160),
            accountLocked: true,
            lastLoginAt: serverTimestamp(),
          });
        }
      } catch (privErr) {
        handleFirestoreError(privErr, OperationType.WRITE, privatePath);
      }
    }

    return {
      uid: user.uid,
      displayName: String(d.displayName || 'Builder'),
      role: (d.role as Role) || 'player',
      gems: Math.max(0, Math.floor(Number(d.gems) || 0)),
      level: Math.max(1, Math.floor(Number(d.level) || 1)),
      xp: Math.max(0, Math.floor(Number(d.xp) || 0)),
      currentWorld: sanitizeWorldName(String(d.currentWorld || 'START')) || 'START',
      avatarColor: sanitizeHexColor(String(d.avatarColor || '#2563EB')),
      isBanned: Boolean(d.isBanned),
      backpack: unpackBackpackFromFirestore(
        Array.isArray(d.backpackIds) ? d.backpackIds : [],
        Array.isArray(d.backpackCounts) ? d.backpackCounts : []
      ),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, playerPath);
  }
}

export async function saveCloudPlayerProgress(
  uid: string,
  progress: {
    displayName: string;
    gems: number;
    level: number;
    xp: number;
    currentWorld: string;
    avatarColor: string;
    backpack: InventorySlot[];
  }
): Promise<void> {
  const path = `players/${uid}`;
  try {
    const packed = packBackpackForFirestore(progress.backpack);
    await updateDoc(doc(db, 'players', uid), {
      displayName: sanitizeDisplayName(progress.displayName, 'Builder'),
      gems: Math.max(0, Math.min(99_999_999, Math.floor(progress.gems))),
      level: Math.max(1, Math.min(200, Math.floor(progress.level))),
      xp: Math.max(0, Math.min(99_999_999, Math.floor(progress.xp))),
      currentWorld: sanitizeWorldName(progress.currentWorld) || 'START',
      avatarColor: sanitizeHexColor(progress.avatarColor),
      backpackIds: packed.backpackIds,
      backpackCounts: packed.backpackCounts,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadCloudVaultStorage(uid: string): Promise<StorageSlot[]> {
  const path = `players/${uid}/storage`;
  try {
    const q = query(
      collection(db, 'players', uid, 'storage'),
      where('ownerId', '==', uid),
      limit(64)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        blockId: Math.floor(Number(data.blockId) || 1),
        folder: data.folder as StorageSlot['folder'],
        count: Math.max(1, Math.floor(Number(data.count) || 1)),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertCloudVaultSlot(uid: string, slot: StorageSlot | null, blockId: number): Promise<void> {
  const slotId = `blk_${Math.floor(blockId)}`;
  const path = `players/${uid}/storage/${slotId}`;
  const ref = doc(db, 'players', uid, 'storage', slotId);
  try {
    if (!slot || slot.count <= 0) {
      await deleteDoc(ref);
      return;
    }
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        count: Math.max(1, Math.min(9999, Math.floor(slot.count))),
        folder: slot.folder,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        blockId: Math.floor(slot.blockId),
        folder: slot.folder,
        count: Math.max(1, Math.min(9999, Math.floor(slot.count))),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudWorld(worldName: string): Promise<WorldData | null> {
  const cleanName = sanitizeWorldName(worldName);
  if (!cleanName) return null;
  const path = `worlds/${cleanName}`;
  try {
    const snap = await getDoc(doc(db, 'worlds', cleanName));
    if (!snap.exists()) return null;
    return unpackWorldFromFirestore(snap.data() as RleWorldPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudWorld(world: WorldData, uid: string): Promise<void> {
  const packed = packWorldForFirestore(world);
  const path = `worlds/${packed.name}`;
  const ref = doc(db, 'worlds', packed.name);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ...packed,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = existing.data();
      if (existingData.ownerId === uid) {
        await updateDoc(ref, {
          fgIds: packed.fgIds,
          fgLens: packed.fgLens,
          bgIds: packed.bgIds,
          bgLens: packed.bgLens,
          isLocked: packed.isLocked,
          isPublic: packed.isPublic,
          theme: packed.theme,
          ownerName: packed.ownerName,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          fgIds: packed.fgIds,
          fgLens: packed.fgLens,
          bgIds: packed.bgIds,
          bgLens: packed.bgLens,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToCloudWorld(
  worldName: string,
  onWorld: (world: WorldData) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanName = sanitizeWorldName(worldName);
  const path = `worlds/${cleanName}`;
  return onSnapshot(
    doc(db, 'worlds', cleanName),
    (snap) => {
      if (!snap.exists() || snap.metadata.hasPendingWrites) return;
      const unpacked = unpackWorldFromFirestore(snap.data() as RleWorldPayload);
      onWorld(unpacked);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export async function listPublicCloudWorlds(limitCount: number = 20): Promise<WorldSummary[]> {
  const path = 'worlds';
  try {
    const q = query(
      collection(db, 'worlds'),
      where('isPublic', '==', true),
      limit(Math.min(30, limitCount))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        name: String(data.name || d.id),
        ownerId: String(data.ownerId || ''),
        ownerName: String(data.ownerName || 'Player'),
        isLocked: Boolean(data.isLocked),
        isPublic: Boolean(data.isPublic),
        theme: data.theme || 'daylight',
        width: Number(data.width) || 64,
        height: Number(data.height) || 36,
        source: 'cloud' as const,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function appendCloudAuditLog(
  uid: string,
  actorName: string,
  action: string,
  detail: string
): Promise<void> {
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `auditLogs/${logId}`;
  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      actorId: uid,
      actorName: sanitizeDisplayName(actorName, 'Player'),
      action: action.slice(0, 48),
      detail: detail.slice(0, 240),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
