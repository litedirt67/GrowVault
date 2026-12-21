import {
  getBlock,
  isGaiaBeaconBlock,
  isMagplantBlock,
  isSeedId,
  isUnstableTesseractBlock,
} from '../assets/blocks/index';

export type CollectorKind = 'magplant' | 'gaia' | 'tesseract';

export interface CollectorMachineData {
  tileKey: string;
  tx: number;
  ty: number;
  blockId: number;
  kind: CollectorKind;
  ownerId: string;
  ownerName: string;
  itemBlockId: number | null;
  itemCount: number;
  maxCapacity: number;
  active: boolean;
  /** GAUT convenience toggle: when empty, auto-lock onto first matching seed/block drop */
  autoLockFirst: boolean;
  /** Magplant BFG setting: allow other players to use Remote Place without draining/stealing via menu */
  allowPublicRemote: boolean;
  updatedAt: number;
}

export function makeCollectorKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

export function getCollectorKind(blockId: number): CollectorKind | null {
  if (isMagplantBlock(blockId)) return 'magplant';
  if (isGaiaBeaconBlock(blockId)) return 'gaia';
  if (isUnstableTesseractBlock(blockId)) return 'tesseract';
  return null;
}

export function getCollectorMaxCapacity(kind: CollectorKind): number {
  return kind === 'magplant' ? 100_000 : 5_000;
}

export function getCollectorRadiusTiles(kind: CollectorKind): number {
  return kind === 'magplant' ? 14 : 12;
}

export function getCollectorLabel(kind: CollectorKind): string {
  if (kind === 'magplant') return 'Magplant 5000';
  if (kind === 'gaia') return "Gaia's Beacon (GAUT)";
  return 'Unstable Tesseract (GAUT)';
}

export function createDefaultCollector(
  tx: number,
  ty: number,
  blockId: number,
  ownerId: string,
  ownerName: string
): CollectorMachineData {
  const kind = getCollectorKind(blockId) ?? 'magplant';
  return {
    tileKey: makeCollectorKey(tx, ty),
    tx,
    ty,
    blockId,
    kind,
    ownerId,
    ownerName,
    itemBlockId: null,
    itemCount: 0,
    maxCapacity: getCollectorMaxCapacity(kind),
    active: true,
    autoLockFirst: false,
    allowPublicRemote: false,
    updatedAt: Date.now(),
  };
}

export function isItemCompatibleWithCollector(kind: CollectorKind, itemId: number): boolean {
  const def = getBlock(itemId);
  if (!def || itemId === 0) return false;
  if (kind === 'gaia') {
    return isSeedId(itemId) || Boolean(def.isSeed);
  }
  if (kind === 'tesseract') {
    return !isSeedId(itemId) && !def.isSeed;
  }
  return true;
}

export function canDepositToCollector(
  machine: CollectorMachineData,
  blockId: number
): { ok: boolean; reason?: string } {
  const def = getBlock(blockId);
  if (!def || blockId === 0) {
    return { ok: false, reason: 'Item tidak valid.' };
  }
  if (!isItemCompatibleWithCollector(machine.kind, blockId)) {
    if (machine.kind === 'gaia') {
      return { ok: false, reason: "Gaia's Beacon (GAUT) hanya menerima Seed." };
    }
    return { ok: false, reason: 'Unstable Tesseract (GAUT) hanya menerima Block (bukan Seed).' };
  }
  if (machine.itemBlockId !== null && machine.itemBlockId !== blockId) {
    const curName = getBlock(machine.itemBlockId)?.name ?? `#${machine.itemBlockId}`;
    return {
      ok: false,
      reason: `Mesin sudah diset ke ${curName}. Kosongkan filter terlebih dahulu untuk ganti item.`,
    };
  }
  if (machine.itemCount >= machine.maxCapacity) {
    return {
      ok: false,
      reason: `Kapasitas ${getCollectorLabel(machine.kind)} sudah penuh (${machine.maxCapacity.toLocaleString()}).`,
    };
  }
  return { ok: true };
}

export function depositToCollector(
  machine: CollectorMachineData,
  blockId: number,
  amount: number
): { ok: boolean; deposited: number; machine: CollectorMachineData; reason?: string } {
  const check = canDepositToCollector(machine, blockId);
  if (!check.ok) {
    return { ok: false, deposited: 0, machine, reason: check.reason };
  }
  const cleanAmt = Math.max(0, Math.floor(amount));
  if (cleanAmt <= 0) {
    return { ok: false, deposited: 0, machine, reason: 'Jumlah harus lebih dari 0.' };
  }
  const space = Math.max(0, machine.maxCapacity - machine.itemCount);
  const deposited = Math.min(cleanAmt, space);
  if (deposited <= 0) {
    return { ok: false, deposited: 0, machine, reason: 'Penyimpanan mesin penuh.' };
  }
  return {
    ok: true,
    deposited,
    machine: {
      ...machine,
      itemBlockId: blockId,
      itemCount: machine.itemCount + deposited,
      updatedAt: Date.now(),
    },
  };
}

export function withdrawFromCollector(
  machine: CollectorMachineData,
  requestedAmount: number
): { taken: number; blockId: number | null; machine: CollectorMachineData } {
  if (!machine.itemBlockId || machine.itemCount <= 0) {
    return { taken: 0, blockId: null, machine };
  }
  const cleanReq = Math.max(0, Math.floor(requestedAmount));
  if (cleanReq <= 0) {
    return { taken: 0, blockId: null, machine };
  }
  const taken = Math.min(cleanReq, machine.itemCount);
  const nextCount = machine.itemCount - taken;
  const takenId = machine.itemBlockId;
  return {
    taken,
    blockId: takenId,
    machine: {
      ...machine,
      itemBlockId: nextCount <= 0 ? null : takenId,
      itemCount: nextCount,
      updatedAt: Date.now(),
    },
  };
}

export function clearCollectorFilter(machine: CollectorMachineData): {
  ok: boolean;
  machine: CollectorMachineData;
  reason?: string;
} {
  if (machine.itemCount > 0) {
    return {
      ok: false,
      machine,
      reason: 'Ambil semua item yang tersimpan sebelum mereset filter.',
    };
  }
  return {
    ok: true,
    machine: {
      ...machine,
      itemBlockId: null,
      itemCount: 0,
      updatedAt: Date.now(),
    },
  };
}

export function canCollectorAttractDrop(
  machine: CollectorMachineData,
  drop: { kind: 'gem' | 'block'; blockId?: number; amount: number }
): boolean {
  if (!machine.active) return false;
  if (drop.kind !== 'block' || !drop.blockId || drop.amount <= 0) return false;
  if (machine.itemCount >= machine.maxCapacity) return false;
  if (!isItemCompatibleWithCollector(machine.kind, drop.blockId)) return false;

  if (machine.itemBlockId !== null) {
    return drop.blockId === machine.itemBlockId;
  }

  // Magplant MUST have an item inserted first ("yg kita masukin dulu yg ditarik")
  if (machine.kind === 'magplant') {
    return false;
  }

  // GAUT (Gaia / Tesseract) only pulls when empty if autoLockFirst is explicitly enabled
  return machine.autoLockFirst;
}

export function absorbDropIntoCollector(
  machine: CollectorMachineData,
  blockId: number,
  dropAmount: number
): { absorbed: number; remainder: number; machine: CollectorMachineData } {
  if (
    !canCollectorAttractDrop(machine, {
      kind: 'block',
      blockId,
      amount: dropAmount,
    })
  ) {
    return { absorbed: 0, remainder: dropAmount, machine };
  }
  const space = Math.max(0, machine.maxCapacity - machine.itemCount);
  const absorbed = Math.min(Math.max(0, Math.floor(dropAmount)), space);
  const remainder = Math.max(0, dropAmount - absorbed);
  if (absorbed <= 0) {
    return { absorbed: 0, remainder: dropAmount, machine };
  }
  return {
    absorbed,
    remainder,
    machine: {
      ...machine,
      itemBlockId: machine.itemBlockId ?? blockId,
      itemCount: machine.itemCount + absorbed,
      updatedAt: Date.now(),
    },
  };
}

export function consumeOneFromCollectorRemote(machine: CollectorMachineData): {
  ok: boolean;
  blockId: number | null;
  machine: CollectorMachineData;
} {
  if (machine.kind !== 'magplant' || !machine.itemBlockId || machine.itemCount <= 0) {
    return { ok: false, blockId: null, machine };
  }
  // Keep itemBlockId filter locked at 0 after Remote placement so BFG break-and-recollect keeps working!
  return {
    ok: true,
    blockId: machine.itemBlockId,
    machine: {
      ...machine,
      itemCount: machine.itemCount - 1,
      updatedAt: Date.now(),
    },
  };
}
