import { useEffect, useRef } from 'react';
import { getRodSpriteCanvas } from '../assets/sprites/pixelGearSprites';

interface PixelRodIconProps {
  rodId: string;
  size?: number;
  className?: string;
}

/**
 * Renders a 16x16 pixel-art Fishing Rod item identically styled to BlockIcon tiles.
 */
export function PixelRodIcon({ rodId, size = 30, className = '' }: PixelRodIconProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 16, 16);
    ctx.imageSmoothingEnabled = false;
    const sprite = getRodSpriteCanvas(rodId);
    if (sprite) {
      ctx.drawImage(sprite, 0, 0, 16, 16);
    }
  }, [rodId]);

  return (
    <canvas
      ref={ref}
      width={16}
      height={16}
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
      className={className}
      aria-hidden="true"
    />
  );
}
