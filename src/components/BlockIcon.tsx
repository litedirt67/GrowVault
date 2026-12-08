import { useMemo } from 'react';
import { getBlock } from '../assets/blocks/index';
import { getBlockSpriteUrl } from '../assets/sprites/blockSpriteCache';

interface BlockIconProps {
  blockId: number;
  size?: number;
  className?: string;
}

export function BlockIcon({ blockId, size = 28, className = '' }: BlockIconProps) {
  const def = getBlock(blockId);
  const src = useMemo(() => getBlockSpriteUrl(blockId), [blockId]);

  if (!src) {
    return (
      <span
        className={`inline-block rounded-xs border border-[#08141C] ${className}`}
        style={{ width: size, height: size, backgroundColor: def?.baseColor ?? '#64748B' }}
        aria-hidden="true"
      />
    );
  }

  return (
    <img
      src={src}
      alt={def?.name ?? `Blok #${blockId}`}
      width={size}
      height={size}
      draggable={false}
      referrerPolicy="no-referrer"
      className={`pixelated shrink-0 block select-none ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
