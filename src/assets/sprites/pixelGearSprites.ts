/**
 * Procedural pixel-art sprite renderers for GrowVault Fishing Rods & Fish.
 * Zero Unicode emojis — crisp chunky dark-outlined Growtopia pixel style!
 */

const OUTLINE = '#08141C';

export interface RodPalette {
  shaftDark: string;
  shaftMain: string;
  shaftLight: string;
  grip: string;
  gripTrim: string;
  reel: string;
  reelHi: string;
  tip: string;
  line: string;
  bobTop: string;
  bobBot: string;
  glow: string | null;
  bgTint: string;
}

export function getRodPalette(rodId: string): RodPalette {
  if (rodId === 'rod_mythic') {
    return {
      shaftDark: '#500724',
      shaftMain: '#DB2777',
      shaftLight: '#F472B6',
      grip: '#1E1B4B',
      gripTrim: '#38BDF8',
      reel: '#38BDF8',
      reelHi: '#E0F2FE',
      tip: '#FDE047',
      line: '#F9A8D4',
      bobTop: '#EC4899',
      bobBot: '#38BDF8',
      glow: '#F472B6',
      bgTint: 'rgba(131, 24, 67, 0.28)',
    };
  }
  if (rodId === 'rod_gold') {
    return {
      shaftDark: '#78350F',
      shaftMain: '#F59E0B',
      shaftLight: '#FEF08A',
      grip: '#451A03',
      gripTrim: '#FBBF24',
      reel: '#FDE047',
      reelHi: '#FFFBEB',
      tip: '#FFFBEB',
      line: '#FEF08A',
      bobTop: '#F59E0B',
      bobBot: '#FFFFFF',
      glow: '#FBBF24',
      bgTint: 'rgba(120, 53, 15, 0.25)',
    };
  }
  return {
    shaftDark: '#451A03',
    shaftMain: '#B45309',
    shaftLight: '#D97706',
    grip: '#292524',
    gripTrim: '#A8A29E',
    reel: '#94A3B8',
    reelHi: '#E2E8F0',
    tip: '#FDE68A',
    line: '#E2E8F0',
    bobTop: '#EF4444',
    bobBot: '#FFFFFF',
    glow: null,
    bgTint: 'rgba(12, 42, 60, 0.18)',
  };
}

/**
 * Draws a crisp 16x16 block-style Fishing Rod item icon directly onto a canvas context.
 * Styled to sit seamlessly alongside 16x16 pixel-art blocks in backpack & hotbar tiles.
 */
export function drawPixelRodSprite(
  ctx: CanvasRenderingContext2D,
  rodId: string,
  width = 16,
  height = 16
): void {
  const pal = getRodPalette(rodId);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, width, height);
  ctx.scale(width / 16, height / 16);

  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Subtle glowing crystal/shimmer backdrop inside the 16x16 tile for rare+ rods
  if (pal.glow) {
    px(1, 1, 14, 14, pal.bgTint);
    px(2, 2, 1, 1, pal.tip);
    px(13, 3, 1, 1, pal.reelHi);
    px(4, 13, 1, 1, pal.glow);
  }

  // Dark diagonal outline for chunky block-item silhouette
  const pts: Array<[number, number]> = [
    [2, 13], [3, 12], [4, 11], [5, 10], [6, 9], [7, 8],
    [8, 7], [9, 6], [10, 5], [11, 4], [12, 3], [12, 2],
  ];
  for (const [x, y] of pts) {
    px(x - 1, y, 3, 1, OUTLINE);
    px(x, y - 1, 1, 3, OUTLINE);
  }

  // Handle / cork grip (bottom-left)
  px(2, 13, 1, 1, pal.gripTrim);
  px(3, 12, 1, 1, pal.grip);
  px(4, 11, 1, 1, pal.grip);
  px(4, 12, 1, 1, pal.shaftDark);

  // Mechanical spinning reel under grip
  px(4, 12, 3, 3, OUTLINE);
  px(5, 12, 2, 2, pal.reel);
  px(5, 12, 1, 1, pal.reelHi);

  // Tapered main rod shaft (diagonal)
  px(5, 10, 1, 1, pal.shaftMain);
  px(6, 9, 1, 1, pal.shaftMain);
  px(7, 8, 1, 1, pal.shaftLight);
  px(8, 7, 1, 1, pal.shaftMain);
  px(9, 6, 1, 1, pal.shaftLight);
  px(10, 5, 1, 1, pal.shaftLight);
  px(11, 4, 1, 1, pal.tip);
  px(12, 3, 1, 1, pal.tip);
  px(12, 2, 1, 1, pal.reelHi);

  // Rod guide rings along upper edge
  px(7, 7, 1, 1, pal.shaftDark);
  px(10, 4, 1, 1, pal.shaftDark);

  // Shimmer sparkle on tip for Gold / Mythic rods
  if (rodId === 'rod_mythic') {
    px(11, 1, 1, 1, '#38BDF8');
    px(13, 1, 1, 1, '#FDE047');
    px(14, 2, 1, 1, '#F472B6');
  } else if (rodId === 'rod_gold') {
    px(12, 1, 1, 1, '#FFFBEB');
    px(14, 2, 1, 1, '#FEF08A');
  }

  // Fishing line hanging down right side to classic pixel bobber
  px(13, 3, 1, 3, pal.line);
  px(12, 6, 1, 4, pal.line);

  // Pixel bobber + hook outline
  px(10, 9, 5, 5, OUTLINE);
  px(11, 10, 3, 2, pal.bobTop);
  px(11, 12, 3, 1, pal.bobBot);
  px(11, 10, 1, 1, '#FFFFFF');
  // Tiny steel hook below bobber
  px(12, 14, 1, 1, '#CBD5E1');
  px(11, 15, 2, 1, '#94A3B8');

  ctx.restore();
}

/**
 * Draws crisp custom pixel-art fish centered at (cx, cy).
 * Designed in a 20x14 logical pixel grid with animated tail wag!
 */
export function drawPixelFish(
  ctx: CanvasRenderingContext2D,
  fishId: string,
  cx: number,
  cy: number,
  scale = 1,
  tailWag = 0,
  facing: 1 | -1 = 1,
  time = 0
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale * facing, scale);
  ctx.imageSmoothingEnabled = false;

  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };

  const wagY = Math.round(tailWag * 1.4);

  if (fishId === 'old_boot') {
    // Classic treasure leather boot overflowing with glowing gems!
    px(-7, -6, 9, 13, OUTLINE);
    px(-7, 1, 14, 6, OUTLINE);
    px(-6, -5, 7, 10, '#78350F');
    px(-5, -4, 3, 7, '#B45309');
    px(-6, 2, 12, 4, '#92400E');
    px(-6, 5, 12, 1, '#451A03');
    px(-3, -2, 2, 1, '#FDE68A');
    px(-3, 0, 2, 1, '#FDE68A');
    // Glowing gems peeking out the top of the boot
    px(-5, -8, 3, 3, '#38BDF8');
    px(-4, -8, 1, 1, '#FFFFFF');
    px(-1, -7, 3, 2, '#FACC15');
    px(0, -7, 1, 1, '#FEF9C3');
    ctx.restore();
    return;
  }

  if (fishId === 'pearl_oyster') {
    // Sculpted violet giant oyster with gleaming pearl inside
    px(-9, -6, 18, 13, OUTLINE);
    px(-8, -5, 16, 6, '#7E22CE');
    px(-6, -4, 12, 3, '#A855F7');
    px(-7, -3, 2, 2, '#D8B4FE');
    px(5, -3, 2, 2, '#D8B4FE');
    px(-8, 1, 16, 5, '#581C87');
    px(-7, 2, 14, 2, '#9333EA');
    // Dark interior cavity
    px(-6, -1, 12, 3, '#1E1B4B');
    // Giant radiant pearl
    px(-3, -3, 6, 6, OUTLINE);
    px(-2, -2, 4, 4, '#F8FAFC');
    px(-2, -2, 2, 2, '#FFFFFF');
    px(1, 1, 1, 1, '#BAE6FD');
    ctx.restore();
    return;
  }

  if (fishId === 'electric_eel') {
    // Undulating golden-cyan neon electric eel
    const wave = Math.sin(time * 14) * 1.1;
    px(-10, -2 + wagY, 4, 4, OUTLINE);
    px(-7, -3 - wave * 0.5, 5, 5, OUTLINE);
    px(-3, -2 + wave * 0.5, 6, 5, OUTLINE);
    px(2, -3, 7, 6, OUTLINE);

    px(-9, -1 + wagY, 3, 2, '#38BDF8');
    px(-6, -2 - wave * 0.5, 4, 3, '#0284C7');
    px(-2, -1 + wave * 0.5, 5, 3, '#0EA5E9');
    px(3, -2, 5, 4, '#F59E0B');
    // Electric dorsal ridge
    px(-5, -3 - wave * 0.5, 2, 1, '#FEF08A');
    px(-1, -2 + wave * 0.5, 3, 1, '#FEF08A');
    px(4, -3, 3, 1, '#FEF08A');
    // Glowing eye
    px(6, -1, 2, 2, '#FEF9C3');
    px(7, -1, 1, 1, '#08141C');
    // Spark crackles around eel
    px(0, -5, 1, 2, '#FEF08A');
    px(-4, 3, 2, 1, '#38BDF8');
    ctx.restore();
    return;
  }

  if (fishId === 'great_shark') {
    // Fearsome Golden Hammerhead Shark!
    // Tall tail fin
    px(-12, -5 + wagY, 4, 10, OUTLINE);
    px(-11, -4 + wagY, 2, 8, '#D97706');
    px(-11, -4 + wagY, 1, 4, '#FEF08A');
    // Dorsal fin
    px(-2, -8, 5, 5, OUTLINE);
    px(-1, -7, 3, 4, '#F59E0B');
    px(0, -6, 1, 2, '#FEF08A');
    // Muscular body
    px(-9, -4, 17, 8, OUTLINE);
    px(-8, -3, 15, 6, '#F59E0B');
    px(-6, -3, 12, 2, '#FDE047');
    px(-5, 1, 11, 2, '#FEF3C7'); // belly
    // Wide hammer head
    px(6, -6, 5, 11, OUTLINE);
    px(7, -5, 3, 9, '#FBBF24');
    px(7, -5, 2, 2, '#FEF9C3');
    // Fierce glowing amber eye + jagged white teeth
    px(8, -4, 2, 2, '#DC2626');
    px(9, -4, 1, 1, '#FEF08A');
    px(4, 2, 4, 2, '#FFFFFF');
    px(5, 3, 1, 1, OUTLINE);
    px(7, 3, 1, 1, OUTLINE);
    // Gill slits
    px(2, -1, 1, 2, '#92400E');
    px(0, -1, 1, 2, '#92400E');
    ctx.restore();
    return;
  }

  if (fishId === 'diamond_fish') {
    // Mythic Faceted Diamond Fish (crystalline cyan-magenta-gold!)
    // Shimmering aura diamonds
    const pulse = Math.sin(time * 12) > 0;
    px(-11, -4 + wagY, 4, 8, OUTLINE);
    px(-10, -3 + wagY, 2, 6, '#F472B6');
    px(-10, -2 + wagY, 1, 3, '#FFFFFF');
    // Diamond-shaped faceted body
    px(-7, -5, 14, 10, OUTLINE);
    px(-4, -7, 8, 14, OUTLINE);
    px(6, -3, 4, 6, OUTLINE);

    px(-6, -4, 12, 8, '#EC4899');
    px(-3, -6, 6, 12, '#38BDF8');
    px(-2, -4, 5, 4, '#E0F2FE');
    px(1, 0, 5, 3, '#A855F7');
    px(6, -2, 3, 4, '#F472B6');
    // Specular glints
    px(-1, -5, 2, 2, '#FFFFFF');
    px(pulse ? -5 : 2, -2, 2, 1, '#FEF08A');
    // Eye
    px(5, -2, 2, 2, '#08141C');
    px(5, -2, 1, 1, '#FFFFFF');
    ctx.restore();
    return;
  }

  if (fishId === 'cosmic_whale') {
    // Colossal Astral Leviathan (nebula purple-pink whale with starry constellation & crown)
    // Broad fluke tail
    px(-13, -5 + wagY, 5, 9, OUTLINE);
    px(-12, -4 + wagY, 3, 7, '#EC4899');
    px(-12, -3 + wagY, 2, 2, '#38BDF8');
    // Massive body
    px(-9, -6, 19, 12, OUTLINE);
    px(-8, -5, 17, 10, '#4C1D95');
    px(-7, -5, 15, 4, '#7E22CE');
    px(-4, -4, 11, 2, '#EC4899');
    // Luminous astral belly plates
    px(-5, 2, 14, 3, '#38BDF8');
    px(-3, 3, 10, 1, '#E0F2FE');
    // Floating golden astral crown crest
    px(2, -9, 6, 3, '#FACC15');
    px(4, -10, 2, 1, '#FEF9C3');
    // Starry constellation dots inside whale body
    px(-4, -2, 1, 1, '#FEF08A');
    px(-1, -3, 1, 1, '#FFFFFF');
    px(2, -1, 1, 1, '#FEF08A');
    px(-6, 0, 1, 1, '#7DD3FC');
    // Pectoral wing fin
    px(0, 3, 4, 4, '#A855F7');
    px(1, 4, 2, 2, '#F472B6');
    // Glowing cosmic eye
    px(6, -1, 3, 2, '#FEF08A');
    px(7, -1, 1, 1, '#FFFFFF');
    ctx.restore();
    return;
  }

  // Standard pixel fish variants (tail + body + dorsal + eye + unique markings)
  let body = '#94A3B8';
  let top = '#CBD5E1';
  let belly = '#F1F5F9';
  let fin = '#64748B';
  let stripe: string | null = null;
  let whiskers = false;
  let crown = false;

  switch (fishId) {
    case 'minnow':
      body = '#CBD5E1';
      top = '#67E8F9';
      belly = '#FFFFFF';
      fin = '#94A3B8';
      break;
    case 'clownfish':
      body = '#F97316';
      top = '#FB923C';
      belly = '#FDBA74';
      fin = '#EA580C';
      stripe = '#FFFFFF';
      break;
    case 'coral_cluster':
      body = '#10B981';
      top = '#34D399';
      belly = '#A7F3D0';
      fin = '#F472B6';
      break;
    case 'catfish':
      body = '#475569';
      top = '#38BDF8';
      belly = '#94A3B8';
      fin = '#334155';
      whiskers = true;
      break;
    case 'salmon':
      body = '#FB7185';
      top = '#0284C7';
      belly = '#FECDD3';
      fin = '#F43F5E';
      break;
    case 'golden_bass':
      body = '#F59E0B';
      top = '#FEF08A';
      belly = '#FEF3C7';
      fin = '#A855F7';
      crown = true;
      break;
    default: // sardine
      body = '#94A3B8';
      top = '#60A5FA';
      belly = '#E2E8F0';
      fin = '#475569';
      break;
  }

  // Forked pixel tail
  px(-10, -4 + wagY, 4, 8, OUTLINE);
  px(-9, -3 + wagY, 2, 6, fin);
  px(-9, -1 + wagY, 1, 2, OUTLINE);

  // Dorsal fin
  px(-3, -6, 6, 3, OUTLINE);
  px(-2, -5, 4, 2, fin);
  if (crown) {
    px(-2, -7, 1, 2, '#FEF08A');
    px(0, -7, 1, 2, '#FEF08A');
    px(2, -7, 1, 2, '#FEF08A');
  }

  // Chunky oval body
  px(-7, -4, 14, 8, OUTLINE);
  px(-5, -5, 10, 10, OUTLINE);
  px(6, -3, 3, 6, OUTLINE);

  px(-6, -3, 12, 6, body);
  px(-4, -4, 9, 2, top);
  px(-4, 2, 8, 2, belly);
  px(6, -2, 2, 4, body);

  // Clownfish iconic white coral bands
  if (stripe) {
    px(-3, -4, 2, 8, stripe);
    px(2, -4, 2, 8, stripe);
    px(-4, -3, 1, 6, OUTLINE);
    px(1, -3, 1, 6, OUTLINE);
  }

  // Side pectoral fin
  px(-1, 0, 3, 2, fin);

  // Crisp pixel eye
  px(4, -2, 2, 2, '#FFFFFF');
  px(5, -2, 1, 2, OUTLINE);

  // Catfish long pixel whiskers (barbels)
  if (whiskers) {
    px(8, 0, 3, 1, '#BAE6FD');
    px(8, 2, 2, 1, '#7DD3FC');
  }

  ctx.restore();
}

// Offscreen sprite cache for razor-sharp 16x16 Rod tiles
const rodCache = new Map<string, HTMLCanvasElement>();

export function getRodSpriteCanvas(rodId: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cached = rodCache.get(rodId);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    drawPixelRodSprite(ctx, rodId, 16, 16);
  }
  rodCache.set(rodId, canvas);
  return canvas;
}
