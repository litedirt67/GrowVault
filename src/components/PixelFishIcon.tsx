import { useEffect, useRef } from 'react';
import { drawPixelFish } from '../assets/sprites/pixelGearSprites';

interface PixelFishIconProps {
  fishId: string;
  size?: number;
  className?: string;
}

export function PixelFishIcon({ fishId, size = 40, className = '' }: PixelFishIconProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    drawPixelFish(ctx, fishId, 16, 16, 1.12, 0, 1, 0.5);
  }, [fishId]);

  return (
    <canvas
      ref={ref}
      width={32}
      height={32}
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
      className={className}
      aria-hidden="true"
    />
  );
}
