import { ALL_BLOCKS, getBlock, type BlockDefinition } from '../blocks/index';

const SPRITE_SIZE = 16; // Native 16x16 pixel art scaled crisp with imageSmoothingEnabled = false
const spriteCache = new Map<number, HTMLCanvasElement>();
const dataUrlCache = new Map<number, string>();

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function drawSeedPixels(ctx: CanvasRenderingContext2D, block: BlockDefinition) {
  // Classic Growtopia chunky two-tone striped/spotted seed icon (16x16)
  const pat = (block.seedOf ?? block.id) % 3;
  // Dark crisp pixel outline forming plump teardrop/oval seed
  px(ctx, 6, 2, 4, 1, '#08141C');
  px(ctx, 5, 3, 6, 1, '#08141C');
  px(ctx, 4, 4, 8, 2, '#08141C');
  px(ctx, 3, 6, 10, 5, '#08141C');
  px(ctx, 4, 11, 8, 2, '#08141C');
  px(ctx, 5, 13, 6, 1, '#08141C');
  // Base seed body
  px(ctx, 6, 3, 4, 1, block.baseColor);
  px(ctx, 5, 4, 6, 2, block.baseColor);
  px(ctx, 4, 6, 8, 5, block.baseColor);
  px(ctx, 5, 11, 6, 2, block.baseColor);
  // Pattern overlay (stripes, spots, or half-band like Growtopia seeds!)
  if (pat === 0) {
    // Diagonal/horizontal accent stripes
    px(ctx, 5, 5, 6, 1, block.accentColor);
    px(ctx, 4, 8, 8, 2, block.accentColor);
    px(ctx, 5, 12, 6, 1, block.accentColor);
    px(ctx, 5, 6, 2, 1, block.detailColor);
  } else if (pat === 1) {
    // Classic spotted seed
    px(ctx, 5, 6, 2, 2, block.accentColor);
    px(ctx, 9, 7, 2, 2, block.accentColor);
    px(ctx, 6, 10, 3, 2, block.accentColor);
    px(ctx, 8, 5, 2, 1, block.detailColor);
  } else {
    // Vertical chevron stripe
    px(ctx, 7, 3, 2, 10, block.accentColor);
    px(ctx, 4, 8, 3, 2, block.detailColor);
    px(ctx, 9, 8, 3, 2, block.detailColor);
  }
  // Tiny glossy specular dot + sprout leaf tip at top
  px(ctx, 5, 4, 1, 2, '#FFFFFF');
  px(ctx, 8, 1, 2, 1, '#4ADE80');
  px(ctx, 7, 2, 1, 1, '#16A34A');
}

function drawGrowtopiaDoorBlock(ctx: CanvasRenderingContext2D, block: BlockDefinition) {
  // Full 16x16 chunky Growtopia block-style door (sits solidly inside any wall tile!)
  px(ctx, 0, 0, 16, 16, '#0B1720');
  px(ctx, 0, 0, 16, 15, block.accentColor);
  px(ctx, 1, 1, 14, 14, '#18242E');
  // Thick top lintel bevel & bottom stone threshold
  px(ctx, 0, 0, 16, 2, block.detailColor);
  px(ctx, 0, 14, 16, 2, '#1E293B');
  px(ctx, 1, 14, 14, 1, '#64748B');
  // Main door slab
  px(ctx, 2, 2, 12, 12, block.baseColor);
  px(ctx, 2, 2, 12, 1, block.detailColor);
  // Arched recessed frame highlight
  if (block.id === 85 || block.id === 88) {
    // Dungeon / Portcullis barred door
    px(ctx, 3, 3, 10, 11, '#0F172A');
    for (let x = 4; x <= 11; x += 2) {
      px(ctx, x, 3, 1, 11, block.detailColor);
    }
    px(ctx, 3, 6, 10, 1, block.baseColor);
    px(ctx, 3, 10, 10, 1, block.baseColor);
  } else if (block.id === 89) {
    // Shoji Japanese sliding lattice door
    px(ctx, 3, 3, 10, 10, '#FEF9C3');
    px(ctx, 7, 3, 2, 10, block.accentColor);
    px(ctx, 3, 6, 10, 1, block.accentColor);
    px(ctx, 3, 10, 10, 1, block.accentColor);
    px(ctx, 11, 8, 1, 2, block.detailColor);
  } else {
    // Classic paneled Growtopia door with upper/lower panels & brass/glowing knob
    px(ctx, 4, 4, 8, 3, block.accentColor);
    px(ctx, 5, 4, 6, 2, block.id === 91 || block.id === 90 ? block.detailColor : block.accentColor);
    px(ctx, 4, 9, 8, 4, block.accentColor);
    px(ctx, 11, 8, 2, 2, block.detailColor);
    px(ctx, 11, 8, 1, 1, '#FFFFFF');
  }
}

function drawBlockPixels(ctx: CanvasRenderingContext2D, block: BlockDefinition) {
  const s = SPRITE_SIZE;
  ctx.clearRect(0, 0, s, s);

  if (block.isSeed) {
    drawSeedPixels(ctx, block);
    return;
  }

  switch (block.id) {
    case 1: {
      // Dirt
      px(ctx, 0, 0, s, s, block.baseColor);
      px(ctx, 0, 0, s, 1, block.detailColor);
      px(ctx, 0, s - 1, s, 1, block.accentColor);
      px(ctx, 2, 3, 3, 2, block.accentColor);
      px(ctx, 10, 2, 2, 2, block.detailColor);
      px(ctx, 6, 7, 4, 2, block.accentColor);
      px(ctx, 12, 8, 2, 2, block.accentColor);
      px(ctx, 3, 11, 2, 2, block.detailColor);
      px(ctx, 9, 12, 3, 2, block.accentColor);
      px(ctx, 1, 7, 2, 1, block.detailColor);
      break;
    }
    case 2: {
      // Grass Block
      px(ctx, 0, 0, s, s, block.baseColor);
      px(ctx, 2, 8, 3, 2, '#6D432B');
      px(ctx, 10, 10, 3, 2, '#6D432B');
      px(ctx, 5, 13, 2, 2, '#A87452');
      // Lush overhanging grass top
      px(ctx, 0, 0, s, 5, block.accentColor);
      px(ctx, 0, 0, s, 2, block.detailColor);
      px(ctx, 1, 5, 2, 2, block.accentColor);
      px(ctx, 5, 5, 3, 1, block.accentColor);
      px(ctx, 10, 5, 2, 2, block.accentColor);
      px(ctx, 14, 5, 2, 1, block.accentColor);
      px(ctx, 3, 1, 2, 1, '#92EB9D');
      px(ctx, 11, 1, 3, 1, '#92EB9D');
      break;
    }
    case 3: {
      // Cave Rock
      px(ctx, 0, 0, s, s, block.baseColor);
      px(ctx, 0, 0, s, 2, block.detailColor);
      px(ctx, 0, 0, 2, s, block.detailColor);
      px(ctx, 0, s - 2, s, 2, block.accentColor);
      px(ctx, s - 2, 0, 2, s, block.accentColor);
      px(ctx, 3, 4, 4, 3, block.accentColor);
      px(ctx, 4, 4, 2, 1, block.detailColor);
      px(ctx, 9, 8, 4, 3, block.accentColor);
      px(ctx, 5, 11, 3, 2, block.accentColor);
      px(ctx, 10, 3, 2, 2, block.detailColor);
      break;
    }
    case 4: {
      // Bedrock
      px(ctx, 0, 0, s, s, block.baseColor);
      px(ctx, 0, 0, s, 1, block.accentColor);
      px(ctx, 0, s - 1, s, 1, block.accentColor);
      px(ctx, 0, 0, 1, s, block.accentColor);
      px(ctx, s - 1, 0, 1, s, block.accentColor);
      px(ctx, 2, 2, 5, 5, block.detailColor);
      px(ctx, 9, 2, 5, 5, block.accentColor);
      px(ctx, 2, 9, 5, 5, block.accentColor);
      px(ctx, 9, 9, 5, 5, block.detailColor);
      px(ctx, 3, 3, 1, 1, '#6C7886');
      px(ctx, 12, 12, 1, 1, '#6C7886');
      break;
    }
    case 5: {
      // Sand
      px(ctx, 0, 0, s, s, block.baseColor);
      px(ctx, 0, 0, s, 2, block.detailColor);
      px(ctx, 1, 4, 5, 1, block.accentColor);
      px(ctx, 8, 5, 6, 1, block.detailColor);
      px(ctx, 3, 9, 6, 1, block.detailColor);
      px(ctx, 10, 10, 4, 1, block.accentColor);
      px(ctx, 2, 13, 5, 1, block.accentColor);
      px(ctx, 12, 13, 2, 1, block.detailColor);
      break;
    }
    case 6: {
      // Snow
      px(ctx, 0, 0, s, s, block.baseColor);
      px(ctx, 0, 0, s, 3, block.detailColor);
      px(ctx, 0, s - 2, s, 2, block.accentColor);
      px(ctx, 2, 6, 4, 2, block.accentColor);
      px(ctx, 9, 9, 5, 2, block.accentColor);
      px(ctx, 11, 3, 3, 2, block.detailColor);
      break;
    }
    case 7: {
      // Obsidian
      px(ctx, 0, 0, s, s, block.baseColor);
      px(ctx, 0, 0, s, 1, block.detailColor);
      px(ctx, 0, 0, 1, s, block.detailColor);
      px(ctx, 0, s - 2, s, 2, block.accentColor);
      px(ctx, s - 2, 0, 2, s, block.accentColor);
      px(ctx, 3, 3, 2, 5, block.detailColor);
      px(ctx, 5, 5, 1, 4, '#A78BFA');
      px(ctx, 9, 7, 3, 4, block.accentColor);
      px(ctx, 10, 3, 2, 2, block.detailColor);
      break;
    }
    case 8: {
      // Rich Mud
      px(ctx, 0, 0, s, s, block.baseColor);
      px(ctx, 2, 2, 4, 2, block.accentColor);
      px(ctx, 9, 5, 4, 3, block.accentColor);
      px(ctx, 3, 9, 3, 3, block.detailColor);
      px(ctx, 10, 12, 4, 2, block.accentColor);
      px(ctx, 0, s - 1, s, 1, block.accentColor);
      break;
    }
    case 10: {
      // Wood Planks
      px(ctx, 0, 0, s, s, block.baseColor);
      for (let y = 0; y < s; y += 4) {
        px(ctx, 0, y, s, 1, block.detailColor);
        px(ctx, 0, y + 3, s, 1, block.accentColor);
      }
      px(ctx, 7, 0, 1, 4, block.accentColor);
      px(ctx, 12, 4, 1, 4, block.accentColor);
      px(ctx, 4, 8, 1, 4, block.accentColor);
      px(ctx, 10, 12, 1, 4, block.accentColor);
      // Nail heads
      px(ctx, 2, 1, 1, 1, '#52341A');
      px(ctx, 14, 5, 1, 1, '#52341A');
      px(ctx, 6, 9, 1, 1, '#52341A');
      px(ctx, 12, 13, 1, 1, '#52341A');
      break;
    }
    case 11: {
      // Red Brick
      px(ctx, 0, 0, s, s, block.detailColor); // mortar
      // Row 1
      px(ctx, 0, 0, 7, 3, block.baseColor);
      px(ctx, 8, 0, 8, 3, block.baseColor);
      // Row 2
      px(ctx, 0, 4, 3, 3, block.baseColor);
      px(ctx, 4, 4, 7, 3, block.baseColor);
      px(ctx, 12, 4, 4, 3, block.baseColor);
      // Row 3
      px(ctx, 0, 8, 7, 3, block.baseColor);
      px(ctx, 8, 8, 8, 3, block.baseColor);
      // Row 4
      px(ctx, 0, 12, 3, 3, block.baseColor);
      px(ctx, 4, 12, 7, 3, block.baseColor);
      px(ctx, 12, 12, 4, 3, block.baseColor);
      // Bottom shade on bricks
      for (const y of [2, 6, 10, 14]) {
        px(ctx, 0, y, s, 1, block.accentColor);
      }
      break;
    }
    case 12: {
      // Castle Stone
      px(ctx, 0, 0, s, s, block.accentColor);
      px(ctx, 1, 1, 6, 6, block.baseColor);
      px(ctx, 1, 1, 6, 1, block.detailColor);
      px(ctx, 8, 1, 7, 6, block.baseColor);
      px(ctx, 8, 1, 7, 1, block.detailColor);
      px(ctx, 1, 8, 9, 7, block.baseColor);
      px(ctx, 1, 8, 9, 1, block.detailColor);
      px(ctx, 11, 8, 4, 7, block.baseColor);
      px(ctx, 11, 8, 4, 1, block.detailColor);
      break;
    }
    case 13: {
      // Glass Pane
      ctx.fillStyle = 'rgba(191, 234, 247, 0.58)';
      ctx.fillRect(1, 1, s - 2, s - 2);
      px(ctx, 0, 0, s, 2, block.accentColor);
      px(ctx, 0, s - 2, s, 2, block.accentColor);
      px(ctx, 0, 0, 2, s, block.accentColor);
      px(ctx, s - 2, 0, 2, s, block.accentColor);
      px(ctx, 3, 3, 2, 2, block.detailColor);
      px(ctx, 5, 5, 2, 2, block.detailColor);
      px(ctx, 7, 7, 1, 1, block.detailColor);
      px(ctx, 11, 11, 2, 1, block.detailColor);
      break;
    }
    case 14: {
      // Checkered Tile
      px(ctx, 0, 0, 8, 8, block.baseColor);
      px(ctx, 8, 8, 8, 8, block.baseColor);
      px(ctx, 8, 0, 8, 8, block.accentColor);
      px(ctx, 0, 8, 8, 8, block.accentColor);
      px(ctx, 0, 0, 8, 1, '#FFFFFF');
      px(ctx, 8, 8, 8, 1, '#FFFFFF');
      break;
    }
    case 15: {
      // Steel Block
      px(ctx, 0, 0, s, s, block.baseColor);
      px(ctx, 0, 0, s, 2, block.detailColor);
      px(ctx, 0, 0, 2, s, block.detailColor);
      px(ctx, 0, s - 2, s, 2, block.accentColor);
      px(ctx, s - 2, 0, 2, s, block.accentColor);
      px(ctx, 3, 3, 1, 1, block.accentColor);
      px(ctx, 12, 3, 1, 1, block.accentColor);
      px(ctx, 3, 12, 1, 1, block.accentColor);
      px(ctx, 12, 12, 1, 1, block.accentColor);
      px(ctx, 5, 7, 6, 2, block.detailColor);
      break;
    }
    case 16: {
      // White Door (full 16x16 Growtopia block-style white door with stone casing & golden knob)
      px(ctx, 0, 0, s, s, '#3A4A54');
      px(ctx, 0, 0, s, 2, '#B6C6D1');
      px(ctx, 1, 1, 14, 14, '#7E909C');
      px(ctx, 2, 2, 12, 13, block.baseColor);
      px(ctx, 2, 2, 12, 1, '#FFFFFF');
      px(ctx, 4, 4, 8, 4, '#D6E2EA');
      px(ctx, 5, 5, 6, 2, '#E9F2F7');
      px(ctx, 4, 10, 8, 4, '#D6E2EA');
      px(ctx, 11, 8, 2, 2, block.detailColor);
      px(ctx, 11, 8, 1, 1, '#FFF3B0');
      px(ctx, 0, 14, s, 2, '#334155');
      break;
    }
    case 17: {
      // Main Door (iconic full 16x16 chunky Growtopia EXIT portal block door)
      px(ctx, 0, 0, s, s, '#2B1B0A');
      px(ctx, 0, 0, s, 2, '#FDE047');
      px(ctx, 1, 1, 14, 14, block.accentColor);
      px(ctx, 2, 2, 12, 13, block.baseColor);
      px(ctx, 3, 3, 10, 11, '#0F3B52');
      px(ctx, 4, 4, 8, 9, block.detailColor);
      px(ctx, 5, 5, 6, 7, '#A5F3FC');
      px(ctx, 6, 5, 2, 6, '#FFFFFF');
      px(ctx, 0, 14, s, 2, '#451A03');
      px(ctx, 2, 14, 12, 1, '#F59E0B');
      break;
    }
    case 18: {
      // Sign Board
      px(ctx, 7, 9, 2, 7, block.accentColor);
      px(ctx, 1, 2, 14, 8, block.accentColor);
      px(ctx, 2, 3, 12, 6, block.baseColor);
      px(ctx, 4, 5, 8, 1, block.detailColor);
      px(ctx, 4, 7, 6, 1, block.detailColor);
      break;
    }
    case 19: {
      // Display Box
      px(ctx, 1, 1, 14, 14, block.baseColor);
      px(ctx, 2, 2, 12, 12, '#7D5415');
      px(ctx, 3, 3, 10, 10, block.accentColor);
      px(ctx, 6, 6, 4, 4, block.detailColor);
      px(ctx, 7, 5, 2, 6, '#38BDF8');
      px(ctx, 2, 2, 3, 1, '#FFF8D6');
      break;
    }
    case 20:
    case 21:
    case 22:
    case 23:
    case 24: {
      // Padlocks (Small, Big, Huge, World Lock, Diamond Lock)
      const isWL = block.id === 23;
      const isDL = block.id === 24;
      // Outer dark silhouette + shackle
      px(ctx, 4, 1, 8, 6, '#101820');
      px(ctx, 5, 2, 6, 5, isDL ? '#E0F7FF' : '#C9D3DC');
      px(ctx, 6, 3, 4, 4, 'rgba(0,0,0,0)');
      ctx.clearRect(6, 3, 4, 4);
      // Lock body
      px(ctx, 1, 6, 14, 10, '#101820');
      px(ctx, 2, 7, 12, 8, block.baseColor);
      px(ctx, 2, 7, 12, 2, isWL ? '#FFE98A' : isDL ? '#FFFFFF' : block.detailColor);
      px(ctx, 2, 13, 12, 2, block.accentColor);
      // Keyhole jewel
      px(ctx, 7, 9, 2, 2, isWL || isDL ? block.detailColor : '#101820');
      px(ctx, 7, 11, 2, 2, isWL ? '#0284C7' : isDL ? '#0369A1' : '#101820');
      if (isWL || isDL) {
        // Crown glints
        px(ctx, 3, 8, 1, 1, '#FFFFFF');
        px(ctx, 12, 10, 1, 1, '#FFFFFF');
      }
      break;
    }
    case 30: {
      // Wood Platform (top one-way ledge)
      px(ctx, 0, 0, s, 6, block.accentColor);
      px(ctx, 0, 1, s, 4, block.baseColor);
      px(ctx, 0, 1, s, 1, block.detailColor);
      px(ctx, 2, 6, 2, 3, block.accentColor);
      px(ctx, 12, 6, 2, 3, block.accentColor);
      px(ctx, 5, 2, 1, 2, block.accentColor);
      px(ctx, 10, 2, 1, 2, block.accentColor);
      break;
    }
    case 31: {
      // Oak Leaves
      px(ctx, 1, 1, 14, 14, block.accentColor);
      px(ctx, 2, 0, 12, 16, block.baseColor);
      px(ctx, 0, 2, 16, 12, block.baseColor);
      px(ctx, 3, 2, 4, 3, block.detailColor);
      px(ctx, 9, 4, 4, 3, block.detailColor);
      px(ctx, 4, 10, 3, 3, block.accentColor);
      px(ctx, 10, 11, 3, 2, block.accentColor);
      px(ctx, 6, 7, 2, 2, block.detailColor);
      break;
    }
    case 32: {
      // Gem Sapling Tree
      px(ctx, 7, 8, 2, 8, block.accentColor);
      px(ctx, 6, 14, 4, 2, block.accentColor);
      px(ctx, 3, 2, 10, 7, '#1B7B50');
      px(ctx, 4, 1, 8, 7, block.baseColor);
      px(ctx, 2, 4, 12, 4, block.baseColor);
      // Glowing gem fruits
      px(ctx, 4, 3, 2, 2, block.detailColor);
      px(ctx, 10, 4, 2, 2, '#FDE047');
      px(ctx, 7, 2, 2, 2, '#67E8F9');
      break;
    }
    case 33: {
      // Glow Mushroom
      px(ctx, 6, 9, 4, 7, '#EEDEC5');
      px(ctx, 2, 4, 12, 6, block.accentColor);
      px(ctx, 3, 3, 10, 6, block.baseColor);
      px(ctx, 5, 2, 6, 2, block.baseColor);
      px(ctx, 4, 5, 2, 2, block.detailColor);
      px(ctx, 9, 4, 2, 2, block.detailColor);
      px(ctx, 7, 7, 2, 1, block.detailColor);
      break;
    }
    case 34: {
      // Magma Lava — rich layered obsidian-crimson crust, orange currents & glowing yellow veins
      px(ctx, 0, 0, s, s, '#B91C1C');
      px(ctx, 0, 12, s, 4, '#7F1D1D');
      // Wavy bubbling molten top crest
      px(ctx, 0, 0, s, 1, '#450A0A');
      px(ctx, 0, 1, s, 2, '#EA580C');
      px(ctx, 1, 1, 4, 1, '#FDE047');
      px(ctx, 2, 1, 2, 1, '#FEF9C3');
      px(ctx, 8, 1, 5, 1, '#FB923C');
      px(ctx, 10, 1, 3, 1, '#FDE047');
      px(ctx, 0, 3, s, 2, '#DC2626');
      // Flowing magma ribbons & hot pockets
      px(ctx, 1, 5, 6, 2, '#F97316');
      px(ctx, 2, 5, 3, 1, '#FDE047');
      px(ctx, 9, 4, 5, 3, '#7F1D1D');
      px(ctx, 10, 5, 3, 1, '#450A0A');
      px(ctx, 0, 8, 4, 3, '#7F1D1D');
      px(ctx, 6, 8, 8, 2, '#F97316');
      px(ctx, 8, 8, 4, 1, '#FEF08A');
      px(ctx, 2, 11, 5, 2, '#EA580C');
      px(ctx, 3, 11, 2, 1, '#FDE047');
      px(ctx, 9, 12, 5, 2, '#450A0A');
      px(ctx, 11, 14, 4, 1, '#F97316');
      px(ctx, 1, 14, 3, 1, '#FDE047');
      break;
    }
    case 35: {
      // Crystal Ore
      px(ctx, 0, 0, s, s, block.baseColor);
      px(ctx, 0, 0, s, 1, '#718596');
      px(ctx, 0, s - 1, s, 1, '#313E4A');
      px(ctx, 2, 3, 4, 4, block.accentColor);
      px(ctx, 3, 3, 2, 2, block.detailColor);
      px(ctx, 9, 2, 4, 5, block.accentColor);
      px(ctx, 10, 3, 2, 2, block.detailColor);
      px(ctx, 5, 9, 5, 4, block.accentColor);
      px(ctx, 6, 10, 2, 2, block.detailColor);
      px(ctx, 12, 11, 2, 2, block.detailColor);
      break;
    }
    case 36: {
      // Spring Water — high-contrast Growtopia ocean blue with wavy foam crest, caustics & bubbles
      px(ctx, 0, 0, s, s, '#0284C7');
      px(ctx, 0, 7, s, 5, '#0369A1');
      px(ctx, 0, 12, s, 4, '#075985');
      // Crisp top waterline & bright seafoam waves
      px(ctx, 0, 0, s, 1, '#0C4A6E');
      px(ctx, 0, 1, s, 2, '#38BDF8');
      px(ctx, 1, 1, 4, 1, '#FFFFFF');
      px(ctx, 5, 2, 3, 1, '#BAE6FD');
      px(ctx, 9, 1, 5, 1, '#FFFFFF');
      px(ctx, 14, 2, 2, 1, '#BAE6FD');
      // Diagonal caustic shimmer waves
      px(ctx, 2, 5, 5, 1, '#7DD3FC');
      px(ctx, 3, 6, 3, 1, '#38BDF8');
      px(ctx, 10, 6, 4, 1, '#BAE6FD');
      px(ctx, 6, 9, 6, 1, '#38BDF8');
      px(ctx, 1, 10, 3, 1, '#7DD3FC');
      px(ctx, 3, 13, 5, 1, '#0284C7');
      px(ctx, 10, 13, 4, 1, '#38BDF8');
      // Sparkling rising bubbles
      px(ctx, 4, 8, 2, 2, '#BAE6FD');
      px(ctx, 4, 8, 1, 1, '#FFFFFF');
      px(ctx, 12, 10, 2, 2, '#7DD3FC');
      px(ctx, 12, 10, 1, 1, '#FFFFFF');
      px(ctx, 8, 4, 1, 1, '#E0F2FE');
      // Subtle edge trim so water blocks read clearly in icons & world
      px(ctx, 0, 0, 1, s, '#0C4A6E');
      px(ctx, s - 1, 0, 1, s, '#0C4A6E');
      px(ctx, 0, s - 1, s, 1, '#082F49');
      break;
    }
    case 37: {
      // Pinball Bumper / Bounce Pad
      px(ctx, 1, 1, 14, 14, block.accentColor);
      px(ctx, 2, 2, 12, 12, block.baseColor);
      px(ctx, 4, 4, 8, 8, block.detailColor);
      px(ctx, 6, 6, 4, 4, '#F59E0B');
      px(ctx, 3, 3, 2, 1, '#FFFFFF');
      break;
    }
    case 40:
    case 41:
    case 42:
    case 43:
    case 44:
    case 45: {
      // Background walls
      px(ctx, 0, 0, s, s, block.baseColor);
      if (block.id === 40) {
        px(ctx, 2, 3, 4, 2, block.accentColor);
        px(ctx, 9, 7, 5, 2, block.accentColor);
        px(ctx, 4, 11, 3, 2, block.detailColor);
      } else if (block.id === 41) {
        for (let x = 0; x < s; x += 4) {
          px(ctx, x, 0, 1, s, block.accentColor);
        }
        px(ctx, 1, 4, 2, 1, block.detailColor);
        px(ctx, 9, 10, 2, 1, block.detailColor);
      } else if (block.id === 42) {
        for (let y = 0; y < s; y += 4) {
          px(ctx, 0, y, s, 1, block.accentColor);
        }
        px(ctx, 7, 0, 1, 4, block.accentColor);
        px(ctx, 3, 4, 1, 4, block.accentColor);
        px(ctx, 11, 8, 1, 4, block.accentColor);
        px(ctx, 6, 12, 1, 4, block.accentColor);
      } else if (block.id === 43) {
        px(ctx, 2, 4, 6, 3, block.detailColor);
        px(ctx, 4, 3, 3, 2, block.detailColor);
        px(ctx, 10, 10, 4, 2, block.detailColor);
      } else if (block.id === 44) {
        px(ctx, 0, 0, s, 1, block.accentColor);
        px(ctx, 0, 8, s, 1, block.accentColor);
        px(ctx, 7, 0, 1, 8, block.accentColor);
        px(ctx, 13, 8, 1, 8, block.accentColor);
        px(ctx, 2, 2, 4, 1, block.detailColor);
      } else if (block.id === 45) {
        px(ctx, 3, 3, 1, 1, block.detailColor);
        px(ctx, 12, 5, 2, 1, '#A78BFA');
        px(ctx, 6, 11, 1, 1, '#FDE047');
        px(ctx, 11, 13, 1, 1, block.detailColor);
      }
      break;
    }
    case 50: {
      // Vending Machine
      px(ctx, 1, 0, 14, 16, '#0F172A');
      px(ctx, 2, 1, 12, 14, '#2563EB');
      px(ctx, 2, 1, 12, 2, '#60A5FA');
      // Illuminated glass display
      px(ctx, 3, 3, 7, 7, '#0C4A6E');
      px(ctx, 4, 4, 2, 2, '#F5B82E'); // WL inside
      px(ctx, 7, 4, 2, 2, '#34D399'); // Gem inside
      px(ctx, 4, 7, 2, 2, '#F472B6');
      px(ctx, 7, 7, 2, 2, '#38BDF8');
      px(ctx, 3, 3, 1, 7, '#BAE6FD'); // glass glint
      // Coin slot & keypad
      px(ctx, 11, 4, 2, 1, '#FDE047');
      px(ctx, 11, 6, 2, 3, '#1E293B');
      // Pickup tray
      px(ctx, 3, 11, 8, 3, '#0B192C');
      px(ctx, 4, 12, 6, 1, '#334155');
      break;
    }
    case 51: {
      // Golden Chandelier (farmable!)
      px(ctx, 7, 0, 2, 5, '#92400E'); // chain
      px(ctx, 7, 1, 1, 2, '#FDE68A');
      // Curved golden arms
      px(ctx, 2, 7, 12, 2, '#D97706');
      px(ctx, 4, 9, 8, 2, '#B45309');
      px(ctx, 6, 5, 4, 3, '#F59E0B');
      // 3 glowing candles
      for (const cx of [2, 7, 12]) {
        px(ctx, cx, 5, 2, 2, '#FFFBEB');
        px(ctx, cx, 3, 2, 2, '#FDE047');
        px(ctx, cx, 2, 1, 1, '#FFFFFF');
      }
      // Hanging crystal teardrops
      px(ctx, 3, 11, 2, 2, '#BAE6FD');
      px(ctx, 7, 12, 2, 3, '#7DD3FC');
      px(ctx, 7, 12, 1, 1, '#FFFFFF');
      px(ctx, 11, 11, 2, 2, '#BAE6FD');
      break;
    }
    case 52: {
      // Treasure Chest
      px(ctx, 1, 3, 14, 13, '#1C0F06');
      px(ctx, 2, 4, 12, 4, '#B45309'); // lid
      px(ctx, 2, 4, 12, 1, '#F59E0B');
      px(ctx, 2, 9, 12, 6, '#78350F'); // base
      // Gold trim bands
      px(ctx, 2, 8, 12, 1, '#FBBF24');
      px(ctx, 4, 4, 1, 11, '#D97706');
      px(ctx, 11, 4, 1, 11, '#D97706');
      // Center keyhole latch
      px(ctx, 6, 7, 4, 4, '#FDE047');
      px(ctx, 7, 8, 2, 2, '#1C0F06');
      break;
    }
    case 53: {
      // Torch Sconce
      px(ctx, 6, 8, 4, 7, '#451A03');
      px(ctx, 7, 8, 2, 6, '#92400E');
      px(ctx, 5, 7, 6, 2, '#64748B'); // iron sconce cup
      px(ctx, 6, 7, 2, 1, '#CBD5E1');
      // Bright layered flame
      px(ctx, 5, 4, 6, 3, '#F97316');
      px(ctx, 6, 2, 4, 4, '#FACC15');
      px(ctx, 7, 3, 2, 2, '#FEF9C3');
      px(ctx, 7, 1, 1, 1, '#FEF08A');
      break;
    }
    case 54: {
      // Golden Trophy
      px(ctx, 4, 13, 8, 3, '#451A03'); // walnut plinth
      px(ctx, 5, 13, 6, 1, '#92400E');
      px(ctx, 6, 10, 4, 3, '#CA8A04'); // stem
      px(ctx, 4, 3, 8, 7, '#EAB308'); // cup body
      px(ctx, 5, 3, 2, 5, '#FEF08A'); // shine
      px(ctx, 3, 2, 10, 2, '#FACC15'); // rim
      // Handles
      px(ctx, 2, 4, 2, 4, '#CA8A04');
      px(ctx, 12, 4, 2, 4, '#CA8A04');
      px(ctx, 7, 5, 2, 2, '#38BDF8'); // inset gem
      break;
    }
    case 55: {
      // Blue Gem Lock (BGL)
      px(ctx, 4, 0, 8, 6, '#0F172A');
      px(ctx, 5, 1, 6, 5, '#E0F2FE');
      px(ctx, 6, 3, 4, 3, '#0F172A');
      px(ctx, 1, 5, 14, 11, '#0F172A');
      px(ctx, 2, 6, 12, 9, '#2563EB');
      px(ctx, 2, 6, 12, 2, '#60A5FA');
      px(ctx, 2, 13, 12, 2, '#1E3A8A');
      // Glowing sapphire diamond emblem
      px(ctx, 7, 8, 2, 5, '#BAE6FD');
      px(ctx, 5, 10, 6, 1, '#BAE6FD');
      px(ctx, 6, 9, 4, 3, '#38BDF8');
      px(ctx, 7, 9, 1, 1, '#FFFFFF');
      break;
    }
    case 56: {
      // Weather Machine
      px(ctx, 1, 2, 14, 14, '#0F172A');
      px(ctx, 2, 3, 12, 12, '#475569');
      px(ctx, 2, 3, 12, 2, '#94A3B8');
      // Antenna dish on top
      px(ctx, 7, 0, 2, 3, '#CBD5E1');
      px(ctx, 5, 0, 6, 1, '#38BDF8');
      // Mini sky screen (sun + cloud + stars)
      px(ctx, 3, 5, 10, 6, '#0284C7');
      px(ctx, 10, 6, 2, 2, '#FDE047'); // sun
      px(ctx, 4, 8, 5, 2, '#F8FAFC'); // cloud
      // Control knobs
      px(ctx, 4, 12, 2, 2, '#10B981');
      px(ctx, 7, 12, 2, 2, '#F59E0B');
      px(ctx, 10, 12, 2, 2, '#38BDF8');
      break;
    }
    case 57: {
      // Warp Portal Gate
      px(ctx, 2, 0, 12, 16, '#134E4A');
      px(ctx, 3, 1, 10, 15, '#0F766E');
      px(ctx, 2, 0, 12, 2, '#2DD4BF');
      // Swirling arcane core
      px(ctx, 4, 3, 8, 12, '#042F2E');
      px(ctx, 5, 4, 6, 10, '#14B8A6');
      px(ctx, 6, 5, 4, 8, '#5EEAD4');
      px(ctx, 7, 7, 2, 4, '#CCFBF1');
      px(ctx, 7, 8, 1, 1, '#FFFFFF');
      break;
    }
    case 63: {
      // Signal Jammer
      px(ctx, 1, 4, 14, 12, '#0F172A');
      px(ctx, 2, 5, 12, 10, '#475569');
      px(ctx, 2, 5, 12, 2, '#94A3B8');
      px(ctx, 7, 1, 2, 4, '#CBD5E1');
      px(ctx, 6, 0, 4, 2, '#EF4444');
      px(ctx, 4, 8, 8, 4, '#1E293B');
      px(ctx, 5, 9, 2, 2, '#EF4444');
      px(ctx, 9, 9, 2, 2, '#38BDF8');
      break;
    }
    case 76: {
      // Laser Grid (iconic Growtopia LGrid!)
      px(ctx, 0, 0, s, s, '#0F172A');
      px(ctx, 1, 1, 14, 14, '#1E293B');
      px(ctx, 0, 0, 3, 3, '#64748B');
      px(ctx, 13, 0, 3, 3, '#64748B');
      px(ctx, 0, 13, 3, 3, '#64748B');
      px(ctx, 13, 13, 3, 3, '#64748B');
      // Bright glowing cyan laser bars
      px(ctx, 1, 4, 14, 2, '#06B6D4');
      px(ctx, 1, 10, 14, 2, '#06B6D4');
      px(ctx, 4, 1, 2, 14, '#06B6D4');
      px(ctx, 10, 1, 2, 14, '#06B6D4');
      px(ctx, 4, 4, 2, 2, '#ECFEFF');
      px(ctx, 10, 4, 2, 2, '#ECFEFF');
      px(ctx, 4, 10, 2, 2, '#ECFEFF');
      px(ctx, 10, 10, 2, 2, '#ECFEFF');
      break;
    }
    case 77: {
      // Pepper Tree Block
      px(ctx, 0, 0, s, s, '#7F1D1D');
      px(ctx, 1, 1, 14, 14, '#DC2626');
      px(ctx, 2, 2, 5, 2, '#FCA5A5');
      px(ctx, 0, 0, s, 3, '#16A34A');
      px(ctx, 2, 0, 4, 1, '#86EFAC');
      px(ctx, 6, 3, 4, 2, '#15803D');
      px(ctx, 4, 7, 3, 5, '#991B1B');
      px(ctx, 9, 8, 3, 4, '#EF4444');
      px(ctx, 10, 8, 1, 2, '#FECACA');
      break;
    }
    case 78: {
      // Fish Tank
      px(ctx, 0, 0, s, s, '#0F172A');
      px(ctx, 1, 1, 14, 14, '#0284C7');
      px(ctx, 2, 2, 12, 10, '#38BDF8');
      px(ctx, 2, 12, 12, 2, '#D4A359'); // sand bottom
      px(ctx, 3, 9, 1, 3, '#22C55E'); // seaweed
      px(ctx, 12, 8, 1, 4, '#16A34A');
      // Orange goldfish!
      px(ctx, 6, 6, 4, 3, '#FB923C');
      px(ctx, 5, 7, 1, 2, '#F97316');
      px(ctx, 9, 6, 1, 1, '#0F172A');
      px(ctx, 3, 3, 2, 1, '#E0F2FE'); // bubbles
      px(ctx, 10, 4, 1, 1, '#FFFFFF');
      break;
    }
    case 92: {
      // ATM Machine
      px(ctx, 1, 0, 14, 16, '#022C22');
      px(ctx, 2, 1, 12, 14, '#059669');
      px(ctx, 2, 1, 12, 2, '#34D399');
      px(ctx, 3, 4, 10, 5, '#064E3B');
      px(ctx, 4, 5, 8, 3, '#6EE7B7');
      px(ctx, 6, 6, 4, 1, '#FFFFFF');
      px(ctx, 4, 10, 5, 3, '#CBD5E1'); // keypad
      px(ctx, 10, 10, 3, 1, '#FDE047'); // card slot
      px(ctx, 4, 14, 8, 1, '#064E3B'); // cash tray
      break;
    }
    case 98: {
      // Bookshelf
      px(ctx, 0, 0, s, s, '#4A2C12');
      px(ctx, 1, 1, 14, 14, '#7C4D25');
      const cols = ['#EF4444', '#3B82F6', '#10B981', '#F59E0B', '#A855F7', '#EC4899'];
      for (let i = 0; i < 6; i++) {
        px(ctx, 2 + i * 2, 2, 2, 5, cols[i]);
        px(ctx, 2 + i * 2, 9, 2, 5, cols[(i + 3) % 6]);
      }
      px(ctx, 1, 7, 14, 2, '#4A2C12');
      break;
    }
    case 115: {
      // Rainbow Block
      const bands = ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#38BDF8', '#A855F7'];
      for (let y = 0; y < s; y++) {
        px(ctx, 0, y, s, 1, bands[Math.floor((y * bands.length) / s)]);
      }
      px(ctx, 0, 0, s, 1, 'rgba(255,255,255,0.45)');
      px(ctx, 0, 0, 1, s, 'rgba(255,255,255,0.35)');
      px(ctx, 0, s - 1, s, 1, 'rgba(0,0,0,0.28)');
      break;
    }
    case 142: {
      // Science Station (iconic chemical flask machine)
      px(ctx, 1, 1, 14, 15, '#0F172A');
      px(ctx, 2, 11, 12, 4, '#334155');
      px(ctx, 2, 11, 12, 1, '#94A3B8');
      px(ctx, 3, 2, 10, 9, '#1E293B');
      // Bubbling green & cyan vials
      px(ctx, 4, 4, 3, 6, '#0284C7');
      px(ctx, 4, 6, 3, 4, '#38BDF8');
      px(ctx, 5, 5, 1, 1, '#FFFFFF');
      px(ctx, 9, 3, 3, 7, '#15803D');
      px(ctx, 9, 5, 3, 5, '#4ADE80');
      px(ctx, 10, 4, 1, 1, '#FEF08A');
      px(ctx, 4, 12, 2, 2, '#4ADE80');
      px(ctx, 7, 12, 2, 2, '#FACC15');
      px(ctx, 10, 12, 2, 2, '#EF4444');
      break;
    }
    case 144: {
      // Donation Box
      px(ctx, 1, 2, 14, 14, '#0F172A');
      px(ctx, 2, 3, 12, 12, '#D97706');
      px(ctx, 2, 3, 12, 3, '#FBBF24');
      px(ctx, 4, 4, 8, 1, '#0F172A'); // drop slot
      px(ctx, 5, 8, 6, 4, '#FEF08A'); // heart/gift plaque
      px(ctx, 6, 9, 4, 2, '#EF4444');
      px(ctx, 2, 13, 12, 2, '#92400E');
      break;
    }
    case 146: {
      // Magplant 5000 (legendary BFG harvester!)
      px(ctx, 0, 0, s, s, '#0F172A');
      px(ctx, 1, 1, 14, 14, '#1E293B');
      px(ctx, 1, 1, 14, 3, '#10B981');
      px(ctx, 2, 1, 12, 1, '#A7F3D0');
      px(ctx, 3, 5, 10, 6, '#022C22');
      px(ctx, 4, 6, 8, 4, '#34D399');
      px(ctx, 5, 7, 6, 2, '#38BDF8');
      px(ctx, 7, 7, 2, 2, '#FFFFFF'); // glowing core
      px(ctx, 2, 12, 3, 2, '#FACC15');
      px(ctx, 11, 12, 3, 2, '#FACC15');
      px(ctx, 6, 12, 4, 2, '#64748B');
      break;
    }
    case 149: {
      // Growscan 9000
      px(ctx, 1, 1, 14, 15, '#0F172A');
      px(ctx, 2, 2, 12, 13, '#334155');
      px(ctx, 3, 3, 10, 7, '#082F49');
      px(ctx, 4, 4, 8, 5, '#0EA5E9');
      px(ctx, 4, 6, 8, 1, '#FEF08A'); // scanline
      px(ctx, 6, 5, 2, 3, '#E0F2FE');
      px(ctx, 4, 11, 8, 2, '#1E293B');
      px(ctx, 5, 11, 2, 2, '#34D399');
      px(ctx, 9, 11, 2, 2, '#38BDF8');
      break;
    }
    case 150: {
      // Dice Block (crisp white casino die showing 5 pips)
      px(ctx, 0, 0, s, s, '#0F172A');
      px(ctx, 1, 1, 14, 14, '#CBD5E1');
      px(ctx, 1, 1, 13, 13, '#F8FAFC');
      px(ctx, 2, 2, 11, 2, '#FFFFFF');
      px(ctx, 3, 3, 3, 3, '#0F172A');
      px(ctx, 10, 3, 3, 3, '#0F172A');
      px(ctx, 6, 6, 4, 4, '#DC2626');
      px(ctx, 3, 10, 3, 3, '#0F172A');
      px(ctx, 10, 10, 3, 3, '#0F172A');
      break;
    }
    case 151: {
      // Roulette Wheel
      px(ctx, 0, 0, s, s, '#0F172A');
      px(ctx, 1, 1, 14, 14, '#14532D');
      px(ctx, 2, 2, 12, 12, '#B45309');
      px(ctx, 3, 3, 10, 10, '#DC2626');
      px(ctx, 3, 3, 5, 5, '#0F172A');
      px(ctx, 8, 8, 5, 5, '#0F172A');
      px(ctx, 6, 6, 4, 4, '#FACC15');
      px(ctx, 7, 7, 2, 2, '#FEF08A');
      px(ctx, 7, 2, 2, 2, '#FFFFFF'); // pointer ball
      break;
    }
    case 152: {
      // Piano Note Block
      px(ctx, 0, 0, s, s, '#0F172A');
      px(ctx, 1, 1, 14, 14, '#F8FAFC');
      px(ctx, 1, 1, 14, 3, '#38BDF8');
      px(ctx, 4, 4, 2, 7, '#0F172A');
      px(ctx, 8, 4, 2, 7, '#0F172A');
      px(ctx, 12, 4, 2, 7, '#0F172A');
      px(ctx, 5, 12, 1, 3, '#94A3B8');
      px(ctx, 9, 12, 1, 3, '#94A3B8');
      break;
    }
    case 154: {
      // Heart Monitor
      px(ctx, 1, 2, 14, 12, '#0F172A');
      px(ctx, 2, 3, 12, 10, '#064E3B');
      px(ctx, 2, 8, 3, 1, '#34D399');
      px(ctx, 5, 6, 1, 3, '#34D399');
      px(ctx, 6, 4, 1, 6, '#6EE7B7');
      px(ctx, 7, 8, 1, 3, '#34D399');
      px(ctx, 8, 7, 2, 2, '#34D399');
      px(ctx, 10, 8, 4, 1, '#34D399');
      px(ctx, 11, 4, 2, 2, '#EF4444');
      break;
    }
    default: {
      // Rich textured procedural pixel art by block.spriteStyle (never a flat box!)
      const st = block.spriteStyle;
      if (st === 'door' || block.isDoor) {
        drawGrowtopiaDoorBlock(ctx, block);
        break;
      }
      if (st === 'lock' || block.isLock) {
        // Chunky Growtopia padlock
        px(ctx, 4, 0, 8, 6, '#0F172A');
        px(ctx, 5, 1, 6, 5, '#E2E8F0');
        px(ctx, 6, 3, 4, 3, '#0F172A');
        px(ctx, 1, 5, 14, 11, '#0F172A');
        px(ctx, 2, 6, 12, 9, block.baseColor);
        px(ctx, 2, 6, 12, 2, block.detailColor);
        px(ctx, 2, 13, 12, 2, block.accentColor);
        px(ctx, 6, 8, 4, 4, block.detailColor);
        px(ctx, 7, 9, 2, 2, '#0F172A');
        break;
      }
      if (st === 'brick') {
        px(ctx, 0, 0, s, s, block.baseColor);
        px(ctx, 0, 0, s, 1, block.detailColor);
        px(ctx, 0, 5, s, 1, block.accentColor);
        px(ctx, 0, 10, s, 1, block.accentColor);
        px(ctx, 0, 15, s, 1, block.accentColor);
        px(ctx, 7, 0, 1, 5, block.accentColor);
        px(ctx, 3, 6, 1, 4, block.accentColor);
        px(ctx, 11, 6, 1, 4, block.accentColor);
        px(ctx, 7, 11, 1, 4, block.accentColor);
        px(ctx, 2, 2, 3, 1, block.detailColor);
        px(ctx, 10, 7, 3, 1, block.detailColor);
        break;
      }
      if (st === 'ore' || st === 'crystal') {
        px(ctx, 0, 0, s, s, block.baseColor);
        px(ctx, 0, 0, s, 1, block.detailColor);
        px(ctx, 0, 0, 1, s, block.detailColor);
        px(ctx, 0, s - 2, s, 2, block.accentColor);
        px(ctx, s - 2, 0, 2, s, block.accentColor);
        if (st === 'crystal') {
          px(ctx, 4, 3, 8, 10, block.accentColor);
          px(ctx, 5, 4, 6, 8, block.baseColor);
          px(ctx, 6, 5, 3, 5, block.detailColor);
          px(ctx, 6, 5, 1, 2, '#FFFFFF');
        } else {
          px(ctx, 3, 3, 3, 3, block.accentColor);
          px(ctx, 4, 4, 1, 1, block.detailColor);
          px(ctx, 10, 4, 3, 2, block.detailColor);
          px(ctx, 7, 9, 4, 3, block.accentColor);
          px(ctx, 8, 10, 2, 1, block.detailColor);
          px(ctx, 2, 11, 2, 2, block.detailColor);
        }
        break;
      }
      if (st === 'neon') {
        px(ctx, 0, 0, s, s, block.baseColor);
        px(ctx, 0, 0, s, 2, block.accentColor);
        px(ctx, 0, s - 2, s, 2, block.accentColor);
        px(ctx, 0, 0, 2, s, block.accentColor);
        px(ctx, s - 2, 0, 2, s, block.accentColor);
        px(ctx, 4, 4, 8, 8, block.accentColor);
        px(ctx, 5, 5, 6, 6, block.baseColor);
        px(ctx, 6, 6, 4, 4, block.detailColor);
        break;
      }
      if (st === 'metal' || st === 'machine') {
        px(ctx, 0, 0, s, s, '#0F172A');
        px(ctx, 1, 1, 14, 14, block.baseColor);
        px(ctx, 1, 1, 14, 2, block.detailColor);
        px(ctx, 1, 13, 14, 2, block.accentColor);
        if (st === 'machine') {
          px(ctx, 3, 4, 10, 5, block.accentColor);
          px(ctx, 4, 5, 8, 3, block.detailColor);
          px(ctx, 4, 10, 3, 2, '#FDE047');
          px(ctx, 9, 10, 3, 2, '#34D399');
        } else {
          px(ctx, 3, 3, 1, 1, block.accentColor);
          px(ctx, 12, 3, 1, 1, block.accentColor);
          px(ctx, 3, 12, 1, 1, block.accentColor);
          px(ctx, 12, 12, 1, 1, block.accentColor);
          px(ctx, 5, 6, 6, 4, block.detailColor);
          px(ctx, 6, 7, 4, 2, block.baseColor);
        }
        break;
      }
      if (st === 'glass') {
        px(ctx, 0, 0, s, s, block.accentColor);
        px(ctx, 2, 2, 12, 12, block.baseColor);
        px(ctx, 3, 3, 2, 6, block.detailColor);
        px(ctx, 5, 3, 4, 2, block.detailColor);
        px(ctx, 10, 10, 2, 2, block.detailColor);
        break;
      }
      if (st === 'flora') {
        // Stem + lush pixel leaves + bright blossom/teeth
        px(ctx, 7, 8, 2, 8, block.accentColor);
        px(ctx, 4, 10, 3, 2, block.baseColor);
        px(ctx, 9, 11, 3, 2, block.baseColor);
        px(ctx, 3, 4, 10, 6, block.accentColor);
        px(ctx, 4, 3, 8, 6, block.baseColor);
        px(ctx, 5, 4, 2, 2, block.detailColor);
        px(ctx, 9, 5, 2, 2, block.detailColor);
        px(ctx, 7, 2, 2, 2, block.detailColor);
        break;
      }
      if (st === 'spike') {
        // Sharp triple Growtopia Death Spikes
        for (const ox of [0, 5, 10]) {
          px(ctx, ox + 1, 13, 4, 3, block.accentColor);
          px(ctx, ox + 1, 10, 4, 3, block.baseColor);
          px(ctx, ox + 2, 5, 2, 5, block.baseColor);
          px(ctx, ox + 2, 2, 1, 4, block.detailColor);
        }
        break;
      }
      if (st === 'pillar') {
        px(ctx, 4, 0, 8, s, block.accentColor);
        px(ctx, 5, 0, 6, s, block.baseColor);
        px(ctx, 6, 0, 2, s, block.detailColor);
        px(ctx, 2, 0, 12, 2, block.detailColor);
        px(ctx, 2, 14, 12, 2, block.accentColor);
        break;
      }
      if (st === 'fence') {
        px(ctx, 2, 2, 2, 14, block.baseColor);
        px(ctx, 7, 2, 2, 14, block.baseColor);
        px(ctx, 12, 2, 2, 14, block.baseColor);
        px(ctx, 0, 5, s, 2, block.accentColor);
        px(ctx, 0, 11, s, 2, block.accentColor);
        px(ctx, 2, 2, 1, 2, block.detailColor);
        px(ctx, 7, 2, 1, 2, block.detailColor);
        px(ctx, 12, 2, 1, 2, block.detailColor);
        break;
      }
      if (st === 'ladder') {
        px(ctx, 2, 0, 2, s, block.accentColor);
        px(ctx, 12, 0, 2, s, block.accentColor);
        px(ctx, 2, 0, 1, s, block.baseColor);
        px(ctx, 12, 0, 1, s, block.baseColor);
        for (const y of [2, 6, 10, 14]) {
          px(ctx, 3, y, 10, 2, block.baseColor);
          px(ctx, 4, y, 8, 1, block.detailColor);
        }
        break;
      }
      if (st === 'liquid') {
        px(ctx, 0, 0, s, s, block.baseColor);
        px(ctx, 0, 10, s, 6, block.accentColor);
        px(ctx, 0, 0, s, 1, '#1A2E05');
        px(ctx, 0, 1, s, 2, block.detailColor);
        px(ctx, 1, 1, 4, 1, '#FFFFFF');
        px(ctx, 9, 1, 4, 1, '#FFFFFF');
        px(ctx, 2, 5, 5, 2, block.accentColor);
        px(ctx, 9, 6, 5, 1, block.detailColor);
        px(ctx, 5, 9, 4, 2, block.detailColor);
        px(ctx, 6, 9, 1, 1, '#FFFFFF');
        px(ctx, 11, 12, 2, 2, block.detailColor);
        px(ctx, 2, 13, 5, 1, block.baseColor);
        px(ctx, 0, s - 1, s, 1, '#1A2E05');
        break;
      }
      if (st === 'plank' || st === 'stripes') {
        px(ctx, 0, 0, s, s, block.baseColor);
        for (let y = 0; y < s; y += 4) {
          px(ctx, 0, y, s, 1, block.detailColor);
          px(ctx, 0, y + 3, s, 1, block.accentColor);
        }
        if (st === 'plank') {
          px(ctx, 5, 0, 1, 4, block.accentColor);
          px(ctx, 11, 4, 1, 4, block.accentColor);
          px(ctx, 3, 8, 1, 4, block.accentColor);
          px(ctx, 9, 12, 1, 4, block.accentColor);
        }
        break;
      }
      if (st === 'farmable') {
        px(ctx, 0, 0, s, s, block.accentColor);
        px(ctx, 1, 1, 14, 14, block.baseColor);
        px(ctx, 2, 2, 12, 2, block.detailColor);
        px(ctx, 4, 6, 8, 6, block.accentColor);
        px(ctx, 5, 7, 6, 4, block.detailColor);
        px(ctx, 6, 8, 2, 2, '#FFFFFF');
        break;
      }
      if (st === 'wall') {
        px(ctx, 0, 0, s, s, block.baseColor);
        px(ctx, 0, 0, s, 1, block.accentColor);
        px(ctx, 0, 8, s, 1, block.accentColor);
        px(ctx, 3, 3, 3, 2, block.detailColor);
        px(ctx, 11, 11, 3, 2, block.detailColor);
        px(ctx, 9, 4, 2, 2, block.accentColor);
        px(ctx, 2, 12, 2, 2, block.accentColor);
        break;
      }
      // Default rich speckled terrain texture
      px(ctx, 0, 0, s, s, block.baseColor);
      px(ctx, 0, 0, s, 1, block.detailColor);
      px(ctx, 0, s - 1, s, 1, block.accentColor);
      px(ctx, 2, 3, 3, 2, block.accentColor);
      px(ctx, 10, 2, 2, 2, block.detailColor);
      px(ctx, 6, 7, 4, 2, block.accentColor);
      px(ctx, 12, 9, 2, 2, block.accentColor);
      px(ctx, 3, 11, 2, 2, block.detailColor);
      px(ctx, 9, 13, 3, 1, block.accentColor);
      break;
    }
  }
}

export function getBlockSprite(blockId: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cached = spriteCache.get(blockId);
  if (cached) return cached;
  const def = getBlock(blockId);
  if (!def) return null;
  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_SIZE;
  canvas.height = SPRITE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  drawBlockPixels(ctx, def);
  spriteCache.set(blockId, canvas);
  return canvas;
}

export function getBlockSpriteUrl(blockId: number): string {
  if (typeof document === 'undefined') return '';
  const cached = dataUrlCache.get(blockId);
  if (cached) return cached;
  const sprite = getBlockSprite(blockId);
  if (!sprite) return '';
  const url = sprite.toDataURL('image/png');
  dataUrlCache.set(blockId, url);
  return url;
}

export function prebakeBlockAtlas(): void {
  if (typeof document === 'undefined') return;
  for (const block of ALL_BLOCKS) {
    getBlockSprite(block.id);
  }
}
