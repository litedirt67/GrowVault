export interface DisplayBoxData {
  tileKey: string;
  tx: number;
  ty: number;
  ownerId: string;
  ownerName: string;
  itemBlockId: number | null;
  itemCount: number;
  customLabel?: string;
  updatedAt: number;
}

export function makeDisplayBoxKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

export function isDisplayBoxBlock(blockId: number): boolean {
  // Display Box (#19), Mannequin (#96), Mannequin (#145)
  return blockId === 19 || blockId === 96 || blockId === 145;
}
