import { ALL_BLOCKS, getBlock, type BlockDefinition } from '../blocks/index';

const SPRITE_SIZE = 16; // Native 16x16 pixel art scaled crisp with imageSmoothingEnabled = false
const spriteCache = new Map<number, HTMLCanvasElement>();
const dataUrlCache = new Map<number, string>();

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function drawSeedPixels(ctx: CanvasRenderingContext2D, block: BlockDefinition) {
  // Classic Growtopia chunky two-tone seed icon (16x16) with 8 iconic Growtopia patterns
  const pat = (block.seedOf ?? block.id) % 8;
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
  // 8 distinct classic Growtopia seed patterns
  if (pat === 0) {
    // Horizontal accent stripes
    px(ctx, 5, 5, 6, 1, block.accentColor);
    px(ctx, 4, 8, 8, 2, block.accentColor);
    px(ctx, 5, 11, 6, 1, block.accentColor);
    px(ctx, 6, 6, 3, 1, block.detailColor);
  } else if (pat === 1) {
    // Classic spotted seed
    px(ctx, 5, 6, 2, 2, block.accentColor);
    px(ctx, 9, 7, 2, 2, block.accentColor);
    px(ctx, 6, 10, 3, 2, block.accentColor);
    px(ctx, 8, 5, 2, 1, block.detailColor);
    px(ctx, 4, 9, 1, 1, block.detailColor);
  } else if (pat === 2) {
    // Vertical chevron stripe
    px(ctx, 7, 3, 2, 10, block.accentColor);
    px(ctx, 4, 8, 3, 2, block.detailColor);
    px(ctx, 9, 8, 3, 2, block.detailColor);
    px(ctx, 6, 6, 1, 1, block.detailColor);
    px(ctx, 9, 6, 1, 1, block.detailColor);
  } else if (pat === 3) {
    // Checkered diamond emblem
    px(ctx, 7, 5, 2, 1, block.accentColor);
    px(ctx, 6, 6, 4, 4, block.accentColor);
    px(ctx, 7, 10, 2, 1, block.accentColor);
    px(ctx, 7, 7, 2, 2, block.detailColor);
    px(ctx, 4, 7, 1, 2, block.detailColor);
    px(ctx, 11, 7, 1, 2, block.detailColor);
  } else if (pat === 4) {
    // Thick center sash band with highlight stitch
    px(ctx, 4, 7, 8, 3, block.accentColor);
    px(ctx, 5, 8, 6, 1, block.detailColor);
    px(ctx, 6, 4, 4, 1, block.detailColor);
  } else if (pat === 5) {
    // Twin-dot ring pattern
    px(ctx, 5, 5, 6, 1, block.accentColor);
    px(ctx, 4, 7, 2, 3, block.accentColor);
    px(ctx, 10, 7, 2, 3, block.accentColor);
    px(ctx, 6, 11, 4, 1, block.accentColor);
    px(ctx, 7, 7, 2, 2, block.detailColor);
  } else if (pat === 6) {
    // Diagonal Growtopia candy swirl ribbon
    px(ctx, 5, 5, 2, 2, block.accentColor);
    px(ctx, 6, 6, 3, 2, block.accentColor);
    px(ctx, 8, 8, 3, 2, block.accentColor);
    px(ctx, 9, 10, 2, 2, block.accentColor);
    px(ctx, 4, 9, 2, 2, block.detailColor);
    px(ctx, 9, 5, 2, 2, block.detailColor);
    px(ctx, 7, 7, 2, 1, block.detailColor);
  } else {
    // Crisp 4-point starburst emblem
    px(ctx, 7, 4, 2, 8, block.accentColor);
    px(ctx, 4, 7, 8, 2, block.accentColor);
    px(ctx, 6, 6, 4, 4, block.detailColor);
    px(ctx, 7, 7, 2, 2, '#FFFFFF');
  }
  // Subtle rounded underside shading for chunky Growtopia depth
  px(ctx, 4, 10, 8, 1, 'rgba(0,0,0,0.16)');
  px(ctx, 5, 12, 6, 1, 'rgba(0,0,0,0.24)');
  px(ctx, 11, 6, 1, 4, 'rgba(0,0,0,0.18)');
  // Crisp top-left white specular shine
  px(ctx, 5, 4, 1, 2, '#FFFFFF');
  px(ctx, 6, 4, 1, 1, 'rgba(255,255,255,0.7)');
  if (block.seedOfWearable) {
    // Golden crown-gem tip & crystal shimmer dots for Wearable Gear Seeds
    px(ctx, 5, 1, 6, 1, '#B45309');
    px(ctx, 6, 1, 4, 1, '#FDE047');
    px(ctx, 7, 0, 2, 1, '#FFFBEB');
    px(ctx, 2, 3, 1, 1, block.detailColor);
    px(ctx, 13, 4, 1, 1, '#FDE047');
    px(ctx, 13, 11, 1, 1, '#FFFBEB');
    px(ctx, 2, 12, 1, 1, block.detailColor);
  } else {
    // Curved 2-tone classic Growtopia sprout leaf at top
    px(ctx, 8, 1, 3, 1, '#4ADE80');
    px(ctx, 9, 0, 2, 1, '#86EFAC');
    px(ctx, 6, 1, 1, 1, '#22C55E');
  }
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
      // Classic Growtopia warm textured Dirt with layered pebbles & soil clusters
      px(ctx, 0, 0, s, s, '#8A5634');
      // Subtle earthy band & mottling
      px(ctx, 0, 0, s, 2, '#99623D');
      px(ctx, 0, 14, s, 2, '#734427');
      px(ctx, 2, 2, 4, 2, '#6A3D22');
      px(ctx, 3, 4, 2, 1, '#58311A');
      px(ctx, 9, 1, 3, 2, '#A97149');
      px(ctx, 13, 3, 2, 2, '#6A3D22');
      px(ctx, 1, 6, 3, 2, '#A56D46');
      px(ctx, 6, 6, 4, 3, '#6A3D22');
      px(ctx, 7, 7, 2, 1, '#542E18');
      px(ctx, 11, 7, 3, 2, '#B37B52');
      px(ctx, 12, 8, 1, 1, '#734427');
      px(ctx, 2, 10, 3, 3, '#724326');
      px(ctx, 3, 10, 2, 1, '#A97149');
      px(ctx, 7, 11, 2, 2, '#AA724A');
      px(ctx, 10, 11, 4, 3, '#64391F');
      px(ctx, 11, 12, 2, 1, '#4E2A15');
      // Tiny stone specks
      px(ctx, 5, 3, 1, 1, '#B8845D');
      px(ctx, 14, 10, 1, 1, '#542E18');
      px(ctx, 1, 13, 1, 1, '#B8845D');
      break;
    }
    case 2: {
      // Classic Growtopia lush Grass Block with serrated overhanging fringe & soil shadow
      px(ctx, 0, 0, s, s, '#8A5634');
      px(ctx, 2, 8, 3, 2, '#6A3D22');
      px(ctx, 10, 9, 4, 2, '#6A3D22');
      px(ctx, 6, 11, 3, 2, '#A97149');
      px(ctx, 1, 13, 2, 2, '#704124');
      px(ctx, 12, 13, 3, 2, '#5D341C');
      px(ctx, 4, 14, 2, 1, '#B37B52');
      // Drop shadow cast under overhanging turf blades
      px(ctx, 0, 5, s, 2, '#563019');
      px(ctx, 1, 7, 2, 1, '#563019');
      px(ctx, 9, 7, 3, 1, '#563019');
      // Vibrant sunlit Growtopia grass cap
      px(ctx, 0, 0, s, 5, '#2FA842');
      px(ctx, 0, 0, s, 2, '#6BE058');
      px(ctx, 0, 0, s, 1, '#98F57A');
      // Leafy grass texture highlights
      px(ctx, 2, 2, 3, 1, '#5CD44A');
      px(ctx, 8, 2, 2, 1, '#5CD44A');
      px(ctx, 12, 2, 3, 1, '#5CD44A');
      px(ctx, 4, 3, 2, 1, '#238C34');
      px(ctx, 10, 3, 2, 1, '#238C34');
      // Serrated overhanging turf teeth
      px(ctx, 0, 5, 1, 1, '#238C34');
      px(ctx, 1, 5, 2, 2, '#2FA842');
      px(ctx, 2, 6, 1, 1, '#1E7A2D');
      px(ctx, 4, 5, 3, 1, '#238C34');
      px(ctx, 5, 5, 1, 2, '#2FA842');
      px(ctx, 9, 5, 3, 2, '#2FA842');
      px(ctx, 11, 6, 1, 1, '#1E7A2D');
      px(ctx, 13, 5, 3, 1, '#238C34');
      px(ctx, 14, 5, 1, 2, '#2FA842');
      break;
    }
    case 3: {
      // Classic Growtopia chunky faceted Cave Rock
      px(ctx, 0, 0, s, s, '#6E7B88');
      px(ctx, 0, 0, s, 2, '#9AA8B6');
      px(ctx, 0, 0, 2, s, '#8D9BA9');
      px(ctx, 0, s - 2, s, 2, '#47525E');
      px(ctx, s - 2, 0, 2, s, '#4E5A66');
      // Faceted boulder segments & cracks
      px(ctx, 2, 2, 6, 5, '#7F8D9B');
      px(ctx, 3, 3, 3, 1, '#B3C0CD');
      px(ctx, 8, 2, 1, 6, '#3D4752');
      px(ctx, 2, 7, 7, 1, '#3D4752');
      px(ctx, 9, 3, 5, 4, '#606D7A');
      px(ctx, 10, 3, 2, 1, '#9AA8B6');
      px(ctx, 3, 8, 5, 5, '#596673');
      px(ctx, 4, 9, 2, 1, '#8594A2');
      px(ctx, 8, 8, 6, 6, '#768492');
      px(ctx, 9, 9, 3, 2, '#99A7B5');
      px(ctx, 11, 12, 3, 2, '#47525E');
      px(ctx, 7, 8, 1, 6, '#3D4752');
      break;
    }
    case 4: {
      // Iconic Growtopia indestructible riveted Bedrock
      px(ctx, 0, 0, s, s, '#252B33');
      px(ctx, 0, 0, s, 1, '#14181E');
      px(ctx, 0, s - 1, s, 1, '#14181E');
      px(ctx, 0, 0, 1, s, '#14181E');
      px(ctx, s - 1, 0, 1, s, '#14181E');
      // 4 beveled dark steel-stone plates
      px(ctx, 1, 1, 7, 7, '#3C4552');
      px(ctx, 1, 1, 7, 1, '#5B6778');
      px(ctx, 1, 1, 1, 7, '#505B6B');
      px(ctx, 2, 6, 6, 2, '#1E242C');
      px(ctx, 8, 1, 7, 7, '#2F3640');
      px(ctx, 8, 1, 7, 1, '#4C5666');
      px(ctx, 9, 6, 6, 2, '#1A1F26');
      px(ctx, 1, 8, 7, 7, '#2E353F');
      px(ctx, 1, 8, 7, 1, '#4B5564');
      px(ctx, 2, 13, 6, 2, '#181D24');
      px(ctx, 8, 8, 7, 7, '#3E4754');
      px(ctx, 8, 8, 7, 1, '#5D697A');
      px(ctx, 9, 13, 6, 2, '#1B2028');
      // Diagonal rivets & glints
      px(ctx, 3, 3, 2, 2, '#1A1F26');
      px(ctx, 3, 3, 1, 1, '#7D8B9E');
      px(ctx, 11, 3, 2, 2, '#1A1F26');
      px(ctx, 11, 3, 1, 1, '#6C7A8C');
      px(ctx, 3, 11, 2, 2, '#1A1F26');
      px(ctx, 3, 11, 1, 1, '#6C7A8C');
      px(ctx, 11, 11, 2, 2, '#1A1F26');
      px(ctx, 11, 11, 1, 1, '#7D8B9E');
      break;
    }
    case 5: {
      // Sand (warm Growtopia dune ripples + tiny shell grains)
      px(ctx, 0, 0, s, s, block.baseColor);
      px(ctx, 0, 0, s, 2, block.detailColor);
      px(ctx, 0, s - 2, s, 2, block.accentColor);
      px(ctx, 1, 4, 6, 1, block.accentColor);
      px(ctx, 2, 3, 4, 1, block.detailColor);
      px(ctx, 8, 5, 6, 1, block.detailColor);
      px(ctx, 9, 6, 5, 1, block.accentColor);
      px(ctx, 2, 9, 7, 1, block.detailColor);
      px(ctx, 3, 10, 5, 1, block.accentColor);
      px(ctx, 10, 11, 5, 1, block.accentColor);
      px(ctx, 2, 13, 4, 1, block.detailColor);
      px(ctx, 12, 12, 2, 1, '#FFFBEB');
      px(ctx, 5, 7, 1, 1, '#92400E');
      px(ctx, 13, 2, 1, 1, '#FFFBEB');
      break;
    }
    case 6: {
      // Snow (crisp frosty top highlight + cool blue drifts + ice sparkles)
      px(ctx, 0, 0, s, s, block.baseColor);
      px(ctx, 0, 0, s, 3, '#FFFFFF');
      px(ctx, 0, s - 2, s, 2, block.accentColor);
      px(ctx, 0, 3, 4, 1, '#FFFFFF');
      px(ctx, 8, 3, 5, 1, '#FFFFFF');
      px(ctx, 2, 6, 5, 2, block.accentColor);
      px(ctx, 9, 9, 5, 2, block.accentColor);
      px(ctx, 4, 12, 4, 1, block.accentColor);
      px(ctx, 11, 4, 2, 1, '#BAE6FD');
      px(ctx, 3, 4, 1, 1, '#FFFFFF');
      px(ctx, 13, 7, 1, 1, '#FFFFFF');
      px(ctx, 6, 10, 1, 1, '#E0F2FE');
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
      // Wood Planks (classic Growtopia beveled timber with grain & metallic nails)
      px(ctx, 0, 0, s, s, block.baseColor);
      for (let y = 0; y < s; y += 4) {
        px(ctx, 0, y, s, 1, block.detailColor);
        px(ctx, 0, y + 3, s, 1, block.accentColor);
        px(ctx, (y * 3) % 10, y + 1, 5, 1, 'rgba(255,255,255,0.12)');
        px(ctx, (y * 5 + 3) % 11, y + 2, 4, 1, 'rgba(0,0,0,0.12)');
      }
      px(ctx, 7, 0, 1, 4, '#3B2314');
      px(ctx, 12, 4, 1, 4, '#3B2314');
      px(ctx, 4, 8, 1, 4, '#3B2314');
      px(ctx, 10, 12, 1, 4, '#3B2314');
      // Crisp paired nail heads at plank ends
      px(ctx, 1, 1, 1, 1, '#3B2314');
      px(ctx, 6, 2, 1, 1, '#3B2314');
      px(ctx, 11, 5, 1, 1, '#3B2314');
      px(ctx, 14, 6, 1, 1, '#3B2314');
      px(ctx, 3, 9, 1, 1, '#3B2314');
      px(ctx, 6, 10, 1, 1, '#3B2314');
      px(ctx, 9, 13, 1, 1, '#3B2314');
      px(ctx, 12, 14, 1, 1, '#3B2314');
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
      // Classic Growtopia arched White Door with dark border, recessed panels & brass knob
      px(ctx, 0, 0, s, s, '#0B1720');
      px(ctx, 1, 1, 14, 14, '#7E909C');
      px(ctx, 1, 1, 14, 1, '#D6E4ED');
      px(ctx, 2, 2, 12, 12, '#F4F8FB');
      px(ctx, 2, 2, 12, 2, '#FFFFFF');
      px(ctx, 4, 4, 8, 4, '#CBD9E2');
      px(ctx, 5, 5, 6, 2, '#E6EFF5');
      px(ctx, 4, 9, 8, 4, '#CBD9E2');
      px(ctx, 5, 10, 6, 2, '#E6EFF5');
      px(ctx, 11, 7, 2, 2, '#D97706');
      px(ctx, 11, 7, 1, 1, '#FEF08A');
      px(ctx, 1, 14, 14, 1, '#334155');
      break;
    }
    case 17: {
      // Iconic Growtopia Main Door (glowing white-cyan arched EXIT door with stone & gold frame)
      px(ctx, 0, 0, s, s, '#0B1720');
      px(ctx, 1, 1, 14, 14, '#A16207');
      px(ctx, 1, 1, 14, 2, '#FDE047');
      px(ctx, 2, 2, 12, 12, '#F59E0B');
      // Corner rivets
      px(ctx, 2, 2, 1, 1, '#FFFBEB');
      px(ctx, 13, 2, 1, 1, '#FFFBEB');
      // Glowing arched white-cyan portal slab
      px(ctx, 3, 3, 10, 11, '#082F49');
      px(ctx, 4, 4, 8, 10, '#38BDF8');
      px(ctx, 5, 4, 6, 9, '#BAE6FD');
      px(ctx, 5, 5, 4, 7, '#F0F9FF');
      px(ctx, 6, 5, 2, 6, '#FFFFFF');
      // Base step threshold
      px(ctx, 1, 14, 14, 1, '#451A03');
      px(ctx, 3, 14, 10, 1, '#FBBF24');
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
      // Iconic Growtopia glossy metallic Padlocks (SL, BL, HL, WL, DL)
      const isWL = block.id === 23;
      const isDL = block.id === 24;
      // Arched shackle with crisp dark pixel outline
      px(ctx, 4, 0, 8, 1, '#08141C');
      px(ctx, 3, 1, 10, 6, '#08141C');
      px(ctx, 4, 1, 8, 5, isDL ? '#E0F7FF' : isWL ? '#E8F1F6' : '#CBD5E1');
      px(ctx, 5, 1, 6, 1, '#FFFFFF');
      ctx.clearRect(6, 3, 4, 3);
      px(ctx, 5, 3, 1, 3, '#94A3B8');
      px(ctx, 10, 3, 1, 3, '#64748B');
      // Heavy beveled padlock body
      px(ctx, 1, 6, 14, 10, '#08141C');
      px(ctx, 2, 7, 12, 8, block.baseColor);
      // 2-tone specular shine top + rich shade bottom
      px(ctx, 2, 7, 12, 2, isWL ? '#FFF2A6' : isDL ? '#E6FAFF' : block.detailColor);
      px(ctx, 2, 7, 2, 7, isWL ? '#FFE066' : isDL ? '#BAE6FD' : block.detailColor);
      px(ctx, 2, 13, 12, 2, block.accentColor);
      px(ctx, 12, 8, 2, 6, block.accentColor);
      // Recessed keyhole housing & jewel
      px(ctx, 6, 9, 4, 4, '#08141C');
      px(ctx, 7, 9, 2, 2, isWL ? '#5EEAD4' : isDL ? '#FEF08A' : '#1E293B');
      px(ctx, 7, 11, 2, 2, isWL ? '#0284C7' : isDL ? '#F59E0B' : '#0B1720');
      if (isWL || isDL) {
        px(ctx, 3, 8, 2, 1, '#FFFFFF');
        px(ctx, 3, 9, 1, 1, '#FFFFFF');
        px(ctx, 12, 9, 1, 1, '#FFFFFF');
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
        // Classic Growtopia recessed earthy Cave Background wall
        px(ctx, 0, 0, s, s, '#5B3A26');
        px(ctx, 0, 0, s, 1, '#68442E');
        px(ctx, 0, 15, s, 1, '#4A2D1C');
        px(ctx, 2, 2, 5, 3, '#4A2E1D');
        px(ctx, 3, 2, 3, 1, '#6B4730');
        px(ctx, 9, 4, 5, 3, '#472B1B');
        px(ctx, 10, 4, 2, 1, '#6E4932');
        px(ctx, 1, 8, 4, 2, '#6A462F');
        px(ctx, 5, 10, 5, 3, '#482C1B');
        px(ctx, 6, 10, 2, 1, '#6D4831');
        px(ctx, 12, 11, 3, 3, '#4C2F1E');
        px(ctx, 2, 13, 2, 2, '#452A1A');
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
    case 7188: {
      // Blue Gem Lock (BGL #7188)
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
    case 5638:
    case 146: {
      // Magplant 5000 (legendary BFG harvester #146 & canonical #5638!)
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
    case 177: {
      // Toilet (porcelain tank, bowl rim, cyan water glint, chrome flush handle)
      px(ctx, 2, 1, 6, 9, '#0F172A');
      px(ctx, 3, 2, 4, 7, '#F8FAFC');
      px(ctx, 2, 1, 6, 1, '#CBD5E1');
      px(ctx, 1, 3, 2, 1, '#94A3B8'); // handle
      px(ctx, 5, 7, 9, 5, '#0F172A');
      px(ctx, 6, 8, 7, 3, '#F8FAFC');
      px(ctx, 7, 8, 5, 1, '#38BDF8'); // water glint
      px(ctx, 5, 11, 7, 4, '#0F172A');
      px(ctx, 6, 11, 5, 3, '#E2E8F0');
      px(ctx, 4, 14, 9, 2, '#0F172A');
      px(ctx, 5, 14, 7, 1, '#CBD5E1');
      break;
    }
    case 178: {
      // Bathtub (clawfoot white porcelain tub with bubbly blue water & chrome faucet)
      px(ctx, 12, 3, 2, 4, '#94A3B8');
      px(ctx, 10, 3, 3, 1, '#CBD5E1');
      px(ctx, 1, 6, 14, 8, '#0F172A');
      px(ctx, 2, 7, 12, 6, '#F8FAFC');
      px(ctx, 1, 6, 14, 2, '#E2E8F0');
      px(ctx, 3, 6, 9, 2, '#38BDF8');
      px(ctx, 4, 5, 2, 2, '#FFFFFF'); // bubbles
      px(ctx, 7, 5, 2, 2, '#E0F2FE');
      px(ctx, 2, 11, 12, 2, '#CBD5E1');
      px(ctx, 2, 14, 2, 2, '#64748B'); // clawfeet
      px(ctx, 12, 14, 2, 2, '#64748B');
      break;
    }
    case 182: {
      // Campfire (crossed charred logs + roaring orange/red/yellow flame)
      px(ctx, 1, 12, 14, 3, '#0F172A');
      px(ctx, 2, 12, 5, 2, '#78350F');
      px(ctx, 9, 12, 5, 2, '#78350F');
      px(ctx, 4, 11, 8, 3, '#92400E');
      px(ctx, 5, 13, 6, 1, '#451A03');
      // Outer flame
      px(ctx, 4, 7, 8, 5, '#DC2626');
      px(ctx, 5, 4, 6, 4, '#EF4444');
      px(ctx, 7, 2, 2, 3, '#F97316');
      // Inner flame
      px(ctx, 5, 6, 6, 5, '#F97316');
      px(ctx, 6, 5, 4, 6, '#FACC15');
      px(ctx, 7, 7, 2, 4, '#FEF9C3');
      // Embers
      px(ctx, 3, 4, 1, 1, '#FDE047');
      px(ctx, 12, 3, 1, 1, '#FB923C');
      break;
    }
    case 187: {
      // Arcade Machine (retro cabinet, glowing cyan CRT screen, joystick & buttons)
      px(ctx, 2, 0, 12, 16, '#0F172A');
      px(ctx, 3, 1, 10, 14, '#1E3A8A');
      px(ctx, 3, 1, 10, 2, '#F43F5E'); // marquee
      px(ctx, 5, 1, 6, 1, '#FEF08A');
      px(ctx, 4, 4, 8, 5, '#083344'); // CRT bezel
      px(ctx, 5, 5, 6, 3, '#22D3EE'); // glowing screen
      px(ctx, 6, 5, 2, 1, '#ECFEFF');
      px(ctx, 3, 9, 10, 2, '#3B82F6'); // control deck
      px(ctx, 5, 8, 1, 2, '#EF4444'); // joystick
      px(ctx, 8, 9, 1, 1, '#FDE047');
      px(ctx, 10, 9, 1, 1, '#4ADE80');
      px(ctx, 5, 12, 6, 3, '#0F172A'); // coin door
      px(ctx, 6, 13, 1, 1, '#EF4444');
      px(ctx, 9, 13, 1, 1, '#EF4444');
      break;
    }
    case 191: {
      // Disco Ball (hanging cord + faceted sparkling sphere)
      px(ctx, 7, 0, 2, 3, '#475569');
      px(ctx, 5, 3, 6, 1, '#0F172A');
      px(ctx, 3, 4, 10, 2, '#0F172A');
      px(ctx, 2, 6, 12, 5, '#0F172A');
      px(ctx, 3, 11, 10, 2, '#0F172A');
      px(ctx, 5, 13, 6, 1, '#0F172A');
      // Faceted mirror grid
      const colors = ['#E2E8F0', '#94A3B8', '#38BDF8', '#F472B6', '#FFFFFF', '#C084FC'];
      for (let y = 4; y <= 12; y++) {
        const inset = y === 4 || y === 12 ? 5 : y === 5 || y === 11 ? 4 : 3;
        for (let x = inset; x <= 15 - inset; x++) {
          px(ctx, x, y, 1, 1, colors[(x * 3 + y * 5) % colors.length]);
        }
      }
      px(ctx, 5, 5, 2, 2, '#FFFFFF');
      px(ctx, 1, 3, 1, 1, '#FFFFFF');
      px(ctx, 14, 12, 1, 1, '#FDE047');
      break;
    }
    case 192: {
      // Golden Chandelier (ornate hanging gold arms + 3 candle flames + crystal drops)
      px(ctx, 7, 0, 2, 10, '#B45309');
      px(ctx, 7, 0, 1, 10, '#FACC15');
      px(ctx, 2, 8, 12, 2, '#B45309');
      px(ctx, 3, 8, 10, 1, '#FDE047');
      px(ctx, 1, 6, 3, 3, '#D97706');
      px(ctx, 12, 6, 3, 3, '#D97706');
      px(ctx, 6, 5, 4, 2, '#D97706');
      // Candles & flames
      px(ctx, 2, 4, 1, 2, '#FFFBEB');
      px(ctx, 2, 2, 1, 2, '#FDE047');
      px(ctx, 13, 4, 1, 2, '#FFFBEB');
      px(ctx, 13, 2, 1, 2, '#FDE047');
      px(ctx, 7, 3, 2, 2, '#FFFBEB');
      px(ctx, 7, 1, 2, 2, '#FEF08A');
      // Hanging crystals
      px(ctx, 3, 10, 1, 3, '#BAE6FD');
      px(ctx, 7, 10, 2, 4, '#E0F2FE');
      px(ctx, 12, 10, 1, 3, '#BAE6FD');
      break;
    }
    case 193: {
      // Royal Throne (gold crown backrest, rich crimson velvet cushion & armrests)
      px(ctx, 2, 0, 12, 16, '#0F172A');
      px(ctx, 3, 1, 10, 14, '#D97706');
      px(ctx, 3, 1, 2, 2, '#FDE047'); // crown spikes
      px(ctx, 7, 0, 2, 3, '#FDE047');
      px(ctx, 11, 1, 2, 2, '#FDE047');
      px(ctx, 4, 3, 8, 7, '#B91C1C'); // crimson velvet back
      px(ctx, 5, 4, 6, 5, '#DC2626');
      px(ctx, 7, 5, 2, 2, '#FDE047'); // royal jewel
      px(ctx, 2, 9, 3, 5, '#FACC15'); // left armrest
      px(ctx, 11, 9, 3, 5, '#FACC15'); // right armrest
      px(ctx, 4, 10, 8, 3, '#EF4444'); // plush seat
      px(ctx, 3, 13, 10, 2, '#B45309');
      px(ctx, 3, 14, 2, 2, '#FACC15');
      px(ctx, 11, 14, 2, 2, '#FACC15');
      break;
    }
    case 195: {
      // Marble Fountain (tiered basin with sparkling cyan water arcs)
      px(ctx, 7, 1, 2, 4, '#38BDF8');
      px(ctx, 5, 2, 2, 2, '#BAE6FD');
      px(ctx, 9, 2, 2, 2, '#BAE6FD');
      px(ctx, 4, 4, 1, 4, '#38BDF8');
      px(ctx, 11, 4, 1, 4, '#38BDF8');
      px(ctx, 5, 5, 6, 2, '#E2E8F0'); // upper dish
      px(ctx, 6, 7, 4, 3, '#CBD5E1'); // pillar
      px(ctx, 1, 10, 14, 5, '#0F172A');
      px(ctx, 2, 11, 12, 3, '#F1F5F9'); // lower marble basin
      px(ctx, 2, 10, 12, 2, '#0EA5E9'); // basin water
      px(ctx, 4, 10, 3, 1, '#FFFFFF');
      px(ctx, 10, 10, 2, 1, '#E0F2FE');
      px(ctx, 3, 14, 10, 2, '#94A3B8');
      break;
    }
    case 196: {
      // Dragon Gate (arched crimson-gold dragon frame with glowing golden eyes & doorway)
      px(ctx, 0, 0, s, s, '#0F172A');
      px(ctx, 1, 1, 14, 14, '#991B1B');
      px(ctx, 0, 0, 16, 2, '#FACC15'); // ornate roof rim
      px(ctx, 1, 2, 14, 2, '#DC2626');
      px(ctx, 3, 2, 2, 1, '#FEF08A'); // dragon eyes
      px(ctx, 11, 2, 2, 1, '#FEF08A');
      px(ctx, 6, 1, 4, 2, '#FDE047'); // center crest
      px(ctx, 3, 5, 10, 10, '#090D16'); // dark arched portal
      px(ctx, 4, 4, 8, 1, '#090D16');
      px(ctx, 5, 6, 6, 8, '#1E1B4B');
      px(ctx, 7, 7, 2, 6, '#F59E0B'); // inner seal seam
      px(ctx, 1, 6, 2, 8, '#D97706'); // dragon pillars
      px(ctx, 13, 6, 2, 8, '#D97706');
      px(ctx, 0, 14, 16, 2, '#451A03');
      break;
    }
    case 197: {
      // Ruby Lock (chunky classic Growtopia padlock in glowing crimson ruby & gold)
      px(ctx, 4, 0, 8, 6, '#0F172A');
      px(ctx, 5, 1, 6, 5, '#FACC15');
      px(ctx, 6, 1, 2, 2, '#FEF9C3');
      px(ctx, 6, 3, 4, 3, '#0F172A');
      px(ctx, 1, 5, 14, 11, '#0F172A');
      px(ctx, 2, 6, 12, 9, '#DC2626');
      px(ctx, 2, 6, 12, 2, '#FCA5A5');
      px(ctx, 2, 13, 12, 2, '#7F1D1D');
      px(ctx, 3, 7, 2, 2, '#FFFFFF');
      px(ctx, 6, 8, 4, 4, '#FDE047');
      px(ctx, 7, 9, 2, 2, '#0F172A');
      px(ctx, 7, 11, 2, 2, '#0F172A');
      break;
    }
    case 198: {
      // Black Gem Lock (obsidian-chrome padlock with shimmering violet-cyan gem core)
      px(ctx, 4, 0, 8, 6, '#020617');
      px(ctx, 5, 1, 6, 5, '#94A3B8');
      px(ctx, 6, 1, 2, 2, '#FFFFFF');
      px(ctx, 6, 3, 4, 3, '#020617');
      px(ctx, 1, 5, 14, 11, '#020617');
      px(ctx, 2, 6, 12, 9, '#1E293B');
      px(ctx, 2, 6, 12, 2, '#64748B');
      px(ctx, 2, 13, 12, 2, '#0F172A');
      px(ctx, 5, 7, 6, 6, '#7C3AED');
      px(ctx, 6, 8, 4, 4, '#22D3EE');
      px(ctx, 7, 9, 2, 2, '#020617');
      px(ctx, 3, 7, 1, 1, '#E0F2FE');
      px(ctx, 12, 7, 1, 1, '#C4B5FD');
      break;
    }
    case 201: {
      // Sunflower (bright yellow petal ring, warm seeded disk, sturdy green stem)
      px(ctx, 7, 10, 2, 6, '#15803D');
      px(ctx, 4, 12, 3, 2, '#22C55E');
      px(ctx, 9, 11, 3, 2, '#22C55E');
      px(ctx, 5, 1, 6, 10, '#FACC15');
      px(ctx, 3, 3, 10, 6, '#FACC15');
      px(ctx, 4, 2, 8, 8, '#FDE047');
      px(ctx, 5, 3, 6, 6, '#78350F');
      px(ctx, 6, 4, 4, 4, '#92400E');
      px(ctx, 6, 4, 1, 1, '#F59E0B');
      px(ctx, 8, 5, 1, 1, '#451A03');
      px(ctx, 7, 7, 1, 1, '#F59E0B');
      break;
    }
    case 205: {
      // Pumpkin Block (ribbed bright orange gourd + curled green stem)
      px(ctx, 7, 0, 2, 3, '#15803D');
      px(ctx, 9, 0, 2, 1, '#22C55E');
      px(ctx, 1, 3, 14, 12, '#0F172A');
      px(ctx, 2, 4, 12, 10, '#F97316');
      px(ctx, 2, 4, 12, 2, '#FB923C');
      px(ctx, 2, 12, 12, 2, '#C2410C');
      // Ribbed vertical grooves
      px(ctx, 5, 4, 1, 10, '#C2410C');
      px(ctx, 10, 4, 1, 10, '#C2410C');
      px(ctx, 7, 4, 2, 9, '#FDBA74');
      px(ctx, 3, 5, 1, 3, '#FED7AA');
      break;
    }
    case 206: {
      // Watermelon Block (striped green rind with juicy red slice highlight)
      px(ctx, 0, 0, s, s, '#14532D');
      px(ctx, 1, 1, 14, 14, '#16A34A');
      for (const x of [2, 6, 10, 13]) {
        px(ctx, x, 1, 2, 14, '#14532D');
      }
      px(ctx, 4, 2, 1, 12, '#4ADE80');
      px(ctx, 8, 2, 1, 12, '#4ADE80');
      // Corner juicy red patch for instant readability
      px(ctx, 8, 8, 7, 7, '#DCFCE7');
      px(ctx, 9, 9, 6, 6, '#EF4444');
      px(ctx, 11, 11, 1, 1, '#0F172A');
      px(ctx, 13, 10, 1, 1, '#0F172A');
      px(ctx, 10, 13, 1, 1, '#0F172A');
      break;
    }
    case 207: {
      // Golden Apple (plump shiny gold apple + emerald leaf + white glint)
      px(ctx, 7, 1, 2, 3, '#78350F');
      px(ctx, 9, 1, 3, 2, '#22C55E');
      px(ctx, 10, 1, 1, 1, '#86EFAC');
      px(ctx, 3, 4, 10, 10, '#0F172A');
      px(ctx, 2, 6, 12, 6, '#0F172A');
      px(ctx, 4, 5, 8, 8, '#FACC15');
      px(ctx, 3, 6, 10, 6, '#FACC15');
      px(ctx, 4, 11, 8, 2, '#CA8A04');
      px(ctx, 5, 5, 2, 1, '#FEF9C3');
      px(ctx, 4, 6, 2, 3, '#FFFFFF');
      px(ctx, 10, 7, 2, 4, '#EAB308');
      break;
    }
    case 208: {
      // Starfruit Block (5-point glowing yellow starfruit with crisp dark outline)
      px(ctx, 7, 1, 2, 14, '#0F172A');
      px(ctx, 5, 4, 6, 9, '#0F172A');
      px(ctx, 1, 5, 14, 4, '#0F172A');
      px(ctx, 3, 11, 4, 4, '#0F172A');
      px(ctx, 9, 11, 4, 4, '#0F172A');
      px(ctx, 7, 2, 2, 10, '#FACC15');
      px(ctx, 6, 5, 4, 7, '#FDE047');
      px(ctx, 2, 6, 12, 2, '#FACC15');
      px(ctx, 4, 11, 2, 3, '#EAB308');
      px(ctx, 10, 11, 2, 3, '#EAB308');
      px(ctx, 6, 6, 2, 2, '#FFFFFF');
      break;
    }
    case 224: {
      // Rainbow Sky Wall BG (vibrant 6-band pastel rainbow diagonal sky stripes)
      const rainbow = ['#F87171', '#FB923C', '#FDE047', '#4ADE80', '#38BDF8', '#C084FC'];
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const band = Math.floor((x + y) / 5) % rainbow.length;
          px(ctx, x, y, 1, 1, rainbow[band]);
        }
      }
      px(ctx, 2, 2, 2, 1, 'rgba(255,255,255,0.65)');
      px(ctx, 11, 11, 2, 1, 'rgba(255,255,255,0.65)');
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
        // Dark-outlined stem + lush pixel leaves + bright blossom/highlights
        px(ctx, 6, 8, 4, 8, '#0A1620');
        px(ctx, 7, 8, 2, 8, block.accentColor);
        px(ctx, 4, 10, 3, 2, block.baseColor);
        px(ctx, 9, 11, 3, 2, block.baseColor);
        px(ctx, 2, 3, 12, 7, '#0A1620');
        px(ctx, 3, 4, 10, 5, block.accentColor);
        px(ctx, 4, 3, 8, 5, block.baseColor);
        px(ctx, 5, 4, 2, 2, block.detailColor);
        px(ctx, 9, 5, 2, 2, block.detailColor);
        px(ctx, 7, 2, 2, 2, block.detailColor);
        px(ctx, 5, 4, 1, 1, '#FFFFFF');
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
        px(ctx, 0, 0, s, s, '#0F172A');
        px(ctx, 1, 1, 14, 14, block.accentColor);
        px(ctx, 2, 2, 12, 12, block.baseColor);
        px(ctx, 2, 2, 12, 2, block.detailColor);
        px(ctx, 4, 6, 8, 6, block.accentColor);
        px(ctx, 5, 7, 6, 4, block.detailColor);
        px(ctx, 6, 8, 2, 2, '#FFFFFF');
        px(ctx, 2, 12, 12, 2, 'rgba(0,0,0,0.18)');
        break;
      }
      if (st === 'wall') {
        px(ctx, 0, 0, s, s, block.baseColor);
        px(ctx, 0, 0, s, 1, block.accentColor);
        px(ctx, 0, 8, s, 1, block.accentColor);
        px(ctx, 0, 1, s, 1, 'rgba(255,255,255,0.12)');
        px(ctx, 0, 9, s, 1, 'rgba(255,255,255,0.12)');
        px(ctx, 3, 3, 3, 2, block.detailColor);
        px(ctx, 11, 11, 3, 2, block.detailColor);
        px(ctx, 9, 4, 2, 2, block.accentColor);
        px(ctx, 2, 12, 2, 2, block.accentColor);
        break;
      }
      if (st === 'roof') {
        // Overlapping scalloped Growtopia roof shingles / thatch
        px(ctx, 0, 0, s, s, block.baseColor);
        for (let row = 0; row < 4; row++) {
          const y = row * 4;
          const shift = row % 2 === 0 ? 0 : 2;
          px(ctx, 0, y, s, 1, block.detailColor);
          px(ctx, 0, y + 3, s, 1, '#0F172A');
          px(ctx, 0, y + 2, s, 1, block.accentColor);
          for (let x = shift; x < s; x += 4) {
            px(ctx, x, y, 1, 3, block.accentColor);
            px(ctx, (x + 1) % s, y, 2, 1, 'rgba(255,255,255,0.28)');
          }
        }
        break;
      }
      if (st === 'marble') {
        const code = block.code.toLowerCase();
        if (code.includes('checker') || code.includes('kitchen')) {
          // Crisp 2x2 checkered marble tile
          for (let ry = 0; ry < 2; ry++) {
            for (let rx = 0; rx < 2; rx++) {
              const dark = (rx + ry) % 2 === 1;
              px(ctx, rx * 8, ry * 8, 8, 8, dark ? block.accentColor : block.baseColor);
              px(ctx, rx * 8, ry * 8, 8, 1, dark ? 'rgba(255,255,255,0.16)' : '#FFFFFF');
              px(ctx, rx * 8 + 2, ry * 8 + 3, 3, 1, block.detailColor);
            }
          }
          px(ctx, 0, 7, s, 1, 'rgba(0,0,0,0.2)');
          px(ctx, 7, 0, 1, s, 'rgba(0,0,0,0.2)');
        } else {
          // Polished veined marble with bevel highlight
          px(ctx, 0, 0, s, s, block.baseColor);
          px(ctx, 0, 0, s, 1, block.detailColor);
          px(ctx, 0, 0, 1, s, block.detailColor);
          px(ctx, 0, s - 1, s, 1, block.accentColor);
          px(ctx, s - 1, 0, 1, s, block.accentColor);
          px(ctx, 2, 3, 4, 1, block.accentColor);
          px(ctx, 5, 4, 3, 1, block.accentColor);
          px(ctx, 7, 5, 4, 1, block.detailColor);
          px(ctx, 10, 6, 3, 1, block.accentColor);
          px(ctx, 3, 11, 5, 1, block.accentColor);
          px(ctx, 7, 10, 4, 1, block.detailColor);
          px(ctx, 11, 9, 3, 1, block.accentColor);
          px(ctx, 2, 2, 2, 1, '#FFFFFF');
        }
        break;
      }
      if (st === 'lamp') {
        const code = block.code.toLowerCase();
        if (code.includes('traffic')) {
          px(ctx, 6, 12, 4, 4, '#0F172A');
          px(ctx, 7, 12, 2, 4, '#64748B');
          px(ctx, 4, 1, 8, 12, '#0A1620');
          px(ctx, 5, 2, 6, 10, block.baseColor);
          px(ctx, 6, 3, 4, 2, '#EF4444');
          px(ctx, 6, 6, 4, 2, '#FACC15');
          px(ctx, 6, 9, 4, 2, '#22C55E');
          px(ctx, 7, 3, 1, 1, '#FFFFFF');
          px(ctx, 7, 6, 1, 1, '#FFFFFF');
          px(ctx, 7, 9, 1, 1, '#FFFFFF');
        } else if (code.includes('torch') || code.includes('tiki')) {
          px(ctx, 6, 7, 4, 9, '#0A1620');
          px(ctx, 7, 7, 2, 9, block.baseColor);
          px(ctx, 5, 6, 6, 3, block.baseColor);
          px(ctx, 6, 7, 4, 1, '#451A03');
          px(ctx, 5, 2, 6, 4, block.accentColor);
          px(ctx, 6, 1, 4, 4, block.detailColor);
          px(ctx, 7, 2, 2, 2, '#FFFFFF');
        } else {
          // Classic Street Lamp with glowing lantern globe
          px(ctx, 5, 14, 6, 2, '#0A1620');
          px(ctx, 6, 7, 4, 8, '#0A1620');
          px(ctx, 7, 7, 2, 8, block.baseColor);
          px(ctx, 4, 1, 8, 7, '#0A1620');
          px(ctx, 5, 1, 6, 2, block.baseColor);
          px(ctx, 5, 3, 6, 4, block.accentColor);
          px(ctx, 6, 3, 4, 3, block.detailColor);
          px(ctx, 6, 3, 2, 1, '#FFFFFF');
        }
        break;
      }
      if (st === 'furniture') {
        const code = block.code.toLowerCase();
        if (code.includes('bookshelf') || code.includes('shelf')) {
          px(ctx, 0, 0, s, s, '#0A1620');
          px(ctx, 1, 1, 14, 14, block.baseColor);
          px(ctx, 2, 2, 12, 5, '#1E1B18');
          px(ctx, 2, 9, 12, 5, '#1E1B18');
          const cols = [block.accentColor, block.detailColor, '#FACC15', '#22C55E', '#A855F7', '#F97316'];
          for (let i = 0; i < 6; i++) {
            px(ctx, 2 + i * 2, 2 + (i % 2), 2, 5 - (i % 2), cols[i]);
            px(ctx, 2 + i * 2, 9 + ((i + 1) % 2), 2, 5 - ((i + 1) % 2), cols[(i + 3) % 6]);
          }
          px(ctx, 1, 7, 14, 2, block.baseColor);
        } else if (code.includes('clock')) {
          px(ctx, 3, 0, 10, 16, '#0A1620');
          px(ctx, 4, 1, 8, 14, block.baseColor);
          px(ctx, 5, 2, 6, 5, block.detailColor);
          px(ctx, 7, 3, 1, 3, '#0F172A');
          px(ctx, 7, 4, 3, 1, '#0F172A');
          px(ctx, 6, 8, 4, 5, '#1E1B18');
          px(ctx, 7, 8, 1, 3, block.accentColor);
          px(ctx, 7, 11, 2, 2, block.accentColor);
        } else if (code.includes('bed')) {
          px(ctx, 0, 5, s, 11, '#0A1620');
          px(ctx, 1, 6, 3, 9, block.accentColor);
          px(ctx, 12, 8, 3, 7, block.accentColor);
          px(ctx, 2, 8, 4, 3, block.detailColor);
          px(ctx, 5, 8, 9, 5, block.baseColor);
          px(ctx, 5, 8, 9, 1, '#FFFFFF');
          px(ctx, 1, 13, 14, 2, block.accentColor);
          px(ctx, 1, 14, 2, 2, '#0A1620');
          px(ctx, 13, 14, 2, 2, '#0A1620');
        } else if (code.includes('sofa') || code.includes('bench')) {
          px(ctx, 0, 5, s, 10, '#0A1620');
          px(ctx, 1, 6, 14, 4, block.baseColor);
          px(ctx, 1, 6, 14, 1, block.detailColor);
          px(ctx, 1, 10, 14, 3, block.accentColor);
          px(ctx, 1, 9, 3, 4, block.baseColor);
          px(ctx, 12, 9, 3, 4, block.baseColor);
          px(ctx, 2, 13, 2, 3, '#1E293B');
          px(ctx, 12, 13, 2, 3, '#1E293B');
        } else if (code.includes('chair')) {
          px(ctx, 3, 2, 3, 14, '#0A1620');
          px(ctx, 4, 3, 2, 12, block.baseColor);
          px(ctx, 3, 8, 10, 4, '#0A1620');
          px(ctx, 4, 9, 8, 2, block.detailColor);
          px(ctx, 10, 11, 3, 5, '#0A1620');
          px(ctx, 11, 11, 1, 4, block.accentColor);
        } else {
          // Table / generic solid wood furniture
          px(ctx, 0, 6, s, 4, '#0A1620');
          px(ctx, 1, 7, 14, 2, block.baseColor);
          px(ctx, 1, 7, 14, 1, block.detailColor);
          px(ctx, 2, 10, 3, 6, '#0A1620');
          px(ctx, 11, 10, 3, 6, '#0A1620');
          px(ctx, 3, 10, 1, 5, block.accentColor);
          px(ctx, 12, 10, 1, 5, block.accentColor);
        }
        break;
      }
      if (st === 'appliance') {
        const code = block.code.toLowerCase();
        px(ctx, 0, 0, s, s, '#0A1620');
        px(ctx, 1, 1, 14, 14, block.baseColor);
        px(ctx, 1, 1, 14, 2, 'rgba(255,255,255,0.28)');
        px(ctx, 1, 13, 14, 2, block.accentColor);
        if (code.includes('tv') || code.includes('surgeon') || code.includes('timer')) {
          px(ctx, 2, 3, 12, 8, '#0F172A');
          px(ctx, 3, 4, 10, 6, block.accentColor);
          px(ctx, 4, 5, 4, 2, block.detailColor);
          px(ctx, 4, 5, 2, 1, '#FFFFFF');
          px(ctx, 3, 12, 2, 1, '#EF4444');
          px(ctx, 6, 12, 2, 1, '#22C55E');
          px(ctx, 10, 12, 3, 1, '#FACC15');
        } else if (code.includes('slot') || code.includes('gacha')) {
          px(ctx, 2, 3, 12, 7, '#0F172A');
          px(ctx, 3, 4, 3, 5, '#FFFFFF');
          px(ctx, 6.5, 4, 3, 5, '#FFFFFF');
          px(ctx, 10, 4, 3, 5, '#FFFFFF');
          px(ctx, 4, 5, 1, 3, '#DC2626');
          px(ctx, 7.5, 5, 1, 3, '#22C55E');
          px(ctx, 11, 5, 1, 3, '#2563EB');
          px(ctx, 3, 11, 10, 2, block.accentColor);
        } else if (code.includes('laundry') || code.includes('safe')) {
          px(ctx, 4, 5, 8, 8, '#0F172A');
          px(ctx, 5, 6, 6, 6, block.detailColor);
          px(ctx, 6, 7, 3, 2, '#FFFFFF');
          px(ctx, 3, 2, 4, 2, block.accentColor);
          px(ctx, 11, 2, 2, 2, '#EF4444');
        } else if (code.includes('fridge')) {
          px(ctx, 1, 6, 14, 1, block.accentColor);
          px(ctx, 11, 3, 2, 2, block.detailColor);
          px(ctx, 11, 8, 2, 4, block.detailColor);
        } else {
          // Surgery table / stove / combiner / geiger / fish port
          px(ctx, 3, 4, 10, 6, block.accentColor);
          px(ctx, 4, 5, 8, 4, '#0F172A');
          px(ctx, 5, 6, 6, 2, block.detailColor);
          px(ctx, 3, 11, 3, 2, block.detailColor);
          px(ctx, 10, 11, 3, 2, '#FFFFFF');
        }
        break;
      }
      if (st === 'music') {
        const code = block.code.toLowerCase();
        if (code.includes('guitar')) {
          px(ctx, 7, 1, 2, 8, '#78350F');
          px(ctx, 6, 1, 4, 2, block.detailColor);
          px(ctx, 4, 8, 8, 7, '#0A1620');
          px(ctx, 5, 9, 6, 5, block.baseColor);
          px(ctx, 6, 10, 4, 2, block.accentColor);
          px(ctx, 7, 12, 2, 1, block.detailColor);
        } else if (code.includes('drum')) {
          px(ctx, 1, 3, 5, 2, block.detailColor);
          px(ctx, 10, 3, 5, 2, block.detailColor);
          px(ctx, 3, 5, 1, 10, '#94A3B8');
          px(ctx, 12, 5, 1, 10, '#94A3B8');
          px(ctx, 4, 8, 8, 7, '#0A1620');
          px(ctx, 5, 9, 6, 5, block.baseColor);
          px(ctx, 6, 10, 4, 3, block.accentColor);
        } else if (code.includes('jukebox') || code.includes('boombox')) {
          px(ctx, 1, 1, 14, 14, '#0A1620');
          px(ctx, 2, 2, 12, 12, block.baseColor);
          px(ctx, 3, 3, 10, 4, block.detailColor);
          px(ctx, 4, 4, 8, 2, '#FFFFFF');
          px(ctx, 3, 8, 4, 4, '#0F172A');
          px(ctx, 9, 8, 4, 4, '#0F172A');
          px(ctx, 4, 9, 2, 2, block.accentColor);
          px(ctx, 10, 9, 2, 2, block.accentColor);
        } else {
          // Iconic Growtopia music note block
          px(ctx, 0, 0, s, s, '#0A1620');
          px(ctx, 1, 1, 14, 14, block.accentColor);
          px(ctx, 2, 2, 12, 12, block.baseColor);
          px(ctx, 2, 2, 12, 2, 'rgba(255,255,255,0.28)');
          px(ctx, 6, 4, 6, 2, block.detailColor);
          px(ctx, 6, 5, 2, 6, block.detailColor);
          px(ctx, 10, 5, 2, 5, block.detailColor);
          px(ctx, 4, 9, 4, 3, '#FFFFFF');
          px(ctx, 8, 8, 4, 3, '#FFFFFF');
        }
        break;
      }
      if (st === 'crate') {
        const code = block.code.toLowerCase();
        if (code.includes('treasure')) {
          px(ctx, 1, 8, 14, 8, '#0A1620');
          px(ctx, 2, 9, 12, 6, block.accentColor);
          px(ctx, 3, 6, 10, 5, block.baseColor);
          px(ctx, 5, 4, 6, 4, block.baseColor);
          px(ctx, 4, 8, 2, 2, '#FEF9C3');
          px(ctx, 9, 7, 2, 2, block.detailColor);
          px(ctx, 6, 5, 2, 2, '#38BDF8');
          px(ctx, 11, 10, 2, 2, '#FFFFFF');
        } else if (code.includes('barrel')) {
          px(ctx, 2, 0, 12, s, '#0A1620');
          px(ctx, 3, 1, 10, 14, block.baseColor);
          px(ctx, 5, 1, 1, 14, block.accentColor);
          px(ctx, 10, 1, 1, 14, block.accentColor);
          px(ctx, 2, 4, 12, 2, block.detailColor);
          px(ctx, 2, 11, 12, 2, block.detailColor);
        } else if (code.includes('bee')) {
          px(ctx, 1, 1, 14, 14, '#0A1620');
          px(ctx, 2, 2, 12, 12, block.baseColor);
          for (const y of [4, 7, 10]) px(ctx, 2, y, 12, 1, block.accentColor);
          px(ctx, 6, 9, 4, 4, block.detailColor);
          px(ctx, 4, 3, 2, 1, '#FFFFFF');
        } else {
          // Cross-braced cargo crate / tackle box / cardboard box
          px(ctx, 0, 0, s, s, '#0A1620');
          px(ctx, 1, 1, 14, 14, block.accentColor);
          px(ctx, 3, 3, 10, 10, block.baseColor);
          px(ctx, 1, 1, 14, 1, block.detailColor);
          for (let i = 3; i <= 11; i++) {
            px(ctx, i, i, 2, 2, block.accentColor);
          }
          px(ctx, 2, 2, 1, 1, block.detailColor);
          px(ctx, 13, 2, 1, 1, block.detailColor);
          px(ctx, 2, 13, 1, 1, block.detailColor);
          px(ctx, 13, 13, 1, 1, block.detailColor);
        }
        break;
      }
      if (st === 'crop') {
        const code = block.code.toLowerCase();
        if (code.includes('rice') || code.includes('coffee') || code.includes('cotton')) {
          px(ctx, 3, 6, 2, 10, block.accentColor);
          px(ctx, 7, 4, 2, 12, block.accentColor);
          px(ctx, 11, 6, 2, 10, block.accentColor);
          px(ctx, 2, 4, 4, 4, block.baseColor);
          px(ctx, 6, 2, 4, 4, block.baseColor);
          px(ctx, 10, 4, 4, 4, block.baseColor);
          px(ctx, 3, 5, 1, 1, block.detailColor);
          px(ctx, 7, 3, 2, 1, block.detailColor);
          px(ctx, 11, 5, 1, 1, block.detailColor);
        } else {
          // Crowned harvest block (pineapple, carrot, potato, etc.)
          px(ctx, 0, 3, s, 13, '#0A1620');
          px(ctx, 1, 4, 14, 11, block.baseColor);
          px(ctx, 1, 12, 14, 3, block.accentColor);
          px(ctx, 3, 6, 2, 2, block.accentColor);
          px(ctx, 8, 7, 2, 2, block.accentColor);
          px(ctx, 11, 5, 2, 2, block.accentColor);
          px(ctx, 5, 10, 2, 2, block.accentColor);
          // Leafy top crown
          px(ctx, 3, 1, 10, 3, '#0A1620');
          px(ctx, 4, 0, 2, 4, block.detailColor);
          px(ctx, 7, 0, 2, 4, block.detailColor);
          px(ctx, 10, 1, 2, 3, block.detailColor);
          px(ctx, 2, 5, 2, 1, '#FFFFFF');
        }
        break;
      }
      if (st === 'fruit') {
        // Plump glossy Growtopia fruit cube with leafy stem & highlights
        px(ctx, 0, 0, s, s, '#0A1620');
        px(ctx, 1, 2, 14, 13, block.accentColor);
        px(ctx, 1, 1, 14, 12, block.baseColor);
        px(ctx, 2, 2, 12, 2, block.detailColor);
        px(ctx, 3, 3, 3, 2, '#FFFFFF');
        px(ctx, 5, 7, 2, 2, block.detailColor);
        px(ctx, 10, 9, 2, 2, block.detailColor);
        px(ctx, 7, 0, 2, 2, '#15803D');
        px(ctx, 9, 0, 3, 2, '#4ADE80');
        break;
      }
      if (st === 'mushroom') {
        // Iconic bouncy spotted Growtopia toadstool
        px(ctx, 5, 8, 6, 8, '#0A1620');
        px(ctx, 6, 8, 4, 8, block.detailColor);
        px(ctx, 6, 8, 1, 8, '#FFFFFF');
        px(ctx, 1, 3, 14, 7, '#0A1620');
        px(ctx, 3, 1, 10, 3, '#0A1620');
        px(ctx, 2, 4, 12, 5, block.baseColor);
        px(ctx, 4, 2, 8, 3, block.baseColor);
        // Bright mushroom spots
        px(ctx, 4, 4, 2, 2, block.accentColor);
        px(ctx, 9, 3, 3, 2, block.accentColor);
        px(ctx, 11, 6, 2, 2, block.accentColor);
        px(ctx, 6, 6, 2, 1, block.accentColor);
        break;
      }
      if (st === 'stained') {
        // Cathedral stained glass / diamond tile / honeycomb geometric wallpaper
        px(ctx, 0, 0, s, s, block.accentColor);
        px(ctx, 1, 1, 6, 6, block.baseColor);
        px(ctx, 9, 1, 6, 6, block.baseColor);
        px(ctx, 1, 9, 6, 6, block.baseColor);
        px(ctx, 9, 9, 6, 6, block.baseColor);
        px(ctx, 5, 5, 6, 6, block.accentColor);
        px(ctx, 6, 6, 4, 4, block.detailColor);
        px(ctx, 7, 7, 2, 2, '#FFFFFF');
        px(ctx, 2, 2, 2, 1, 'rgba(255,255,255,0.45)');
        px(ctx, 10, 2, 2, 1, 'rgba(255,255,255,0.35)');
        break;
      }
      if (st === 'tapestry') {
        const code = block.code.toLowerCase();
        px(ctx, 0, 0, s, s, block.baseColor);
        if (code.includes('cobweb') || code.includes('web')) {
          px(ctx, 0, 0, s, 1, block.accentColor);
          for (let i = 0; i < 8; i++) {
            px(ctx, i, i, 1, 1, block.detailColor);
            px(ctx, 15 - i, i, 1, 1, block.detailColor);
          }
          px(ctx, 0, 4, 6, 1, block.detailColor);
          px(ctx, 10, 4, 6, 1, block.detailColor);
          px(ctx, 3, 11, 10, 1, 'rgba(203,213,225,0.45)');
        } else if (code.includes('library')) {
          for (const rowY of [1, 6, 11]) {
            px(ctx, 0, rowY + 4, s, 1, block.accentColor);
            for (let x = 1; x < 15; x += 2) {
              const col = x % 6 === 1 ? '#DC2626' : x % 6 === 3 ? block.detailColor : '#FACC15';
              px(ctx, x, rowY, 2, 4, col);
            }
          }
        } else if (code.includes('sakura')) {
          px(ctx, 2, 3, 3, 2, block.accentColor);
          px(ctx, 3, 2, 1, 4, block.detailColor);
          px(ctx, 10, 7, 3, 2, block.accentColor);
          px(ctx, 11, 6, 1, 4, block.detailColor);
          px(ctx, 5, 12, 2, 2, block.detailColor);
        } else {
          // Royal diamond emblem wall tapestry
          px(ctx, 0, 0, s, 2, block.accentColor);
          px(ctx, 0, 14, s, 2, block.accentColor);
          px(ctx, 0, 2, s, 1, block.detailColor);
          px(ctx, 0, 13, s, 1, block.detailColor);
          px(ctx, 7, 4, 2, 8, block.detailColor);
          px(ctx, 5, 6, 6, 4, block.detailColor);
          px(ctx, 7, 7, 2, 2, block.baseColor);
        }
        break;
      }
      if (st === 'tech_bg') {
        const code = block.code.toLowerCase();
        px(ctx, 0, 0, s, s, block.baseColor);
        if (code.includes('galaxy') || code.includes('star')) {
          px(ctx, 2, 4, 6, 4, block.accentColor);
          px(ctx, 9, 9, 5, 4, block.accentColor);
          px(ctx, 3, 2, 2, 2, block.detailColor);
          px(ctx, 12, 3, 1, 1, '#FFFFFF');
          px(ctx, 7, 7, 1, 1, '#FFFFFF');
          px(ctx, 11, 11, 2, 2, block.detailColor);
          px(ctx, 2, 13, 1, 1, '#7DD3FC');
          px(ctx, 14, 7, 1, 1, '#F472B6');
        } else {
          // Circuit board / holographic tech background
          px(ctx, 0, 0, s, 1, block.accentColor);
          px(ctx, 0, 0, 1, s, block.accentColor);
          px(ctx, 2, 4, 6, 1, block.detailColor);
          px(ctx, 7, 4, 1, 6, block.detailColor);
          px(ctx, 7, 9, 6, 1, block.detailColor);
          px(ctx, 11, 2, 1, 5, block.detailColor);
          px(ctx, 2, 12, 5, 1, block.detailColor);
          px(ctx, 2, 3, 2, 2, '#FDE047');
          px(ctx, 12, 8, 2, 2, '#FDE047');
          px(ctx, 10, 2, 2, 2, '#FFFFFF');
        }
        break;
      }
      if (st === 'flag') {
        const code = block.code.toLowerCase();
        if (code.includes('cannon')) {
          px(ctx, 2, 5, 11, 6, '#0A1620');
          px(ctx, 3, 6, 9, 4, block.baseColor);
          px(ctx, 12, 5, 2, 6, block.detailColor);
          px(ctx, 4, 10, 7, 5, block.accentColor);
          px(ctx, 6, 12, 3, 2, '#94A3B8');
        } else if (code.includes('hydrant')) {
          px(ctx, 4, 13, 8, 3, '#0A1620');
          px(ctx, 5, 4, 6, 10, '#0A1620');
          px(ctx, 6, 5, 4, 9, block.baseColor);
          px(ctx, 3, 6, 10, 3, block.baseColor);
          px(ctx, 6, 2, 4, 3, block.detailColor);
          px(ctx, 7, 7, 2, 2, block.detailColor);
        } else if (code.includes('mannequin')) {
          px(ctx, 6, 1, 4, 4, '#0A1620');
          px(ctx, 7, 2, 2, 2, block.baseColor);
          px(ctx, 4, 5, 8, 6, '#0A1620');
          px(ctx, 5, 6, 6, 4, block.detailColor);
          px(ctx, 7, 11, 2, 4, block.accentColor);
          px(ctx, 4, 14, 8, 2, block.accentColor);
        } else {
          // Checkpoint / Finish race flag
          px(ctx, 2, 1, 3, 15, '#0A1620');
          px(ctx, 3, 1, 1, 14, block.accentColor);
          px(ctx, 3, 0, 2, 2, block.detailColor);
          px(ctx, 4, 2, 11, 7, '#0A1620');
          px(ctx, 5, 3, 9, 5, block.baseColor);
          if (code.includes('finish')) {
            px(ctx, 5, 3, 3, 2, '#0F172A');
            px(ctx, 11, 3, 3, 2, '#0F172A');
            px(ctx, 8, 5, 3, 3, '#0F172A');
          } else {
            px(ctx, 7, 4, 5, 2, block.detailColor);
          }
        }
        break;
      }
      if (st === 'conveyor') {
        const isRight = block.code.toLowerCase().includes('right');
        px(ctx, 0, 0, s, s, '#0A1620');
        px(ctx, 1, 1, 14, 14, block.baseColor);
        px(ctx, 1, 2, 14, 4, block.accentColor);
        px(ctx, 1, 11, 14, 3, block.accentColor);
        // Directional chevron arrows
        for (const ax of [3, 9]) {
          if (isRight) {
            px(ctx, ax, 6, 2, 1, block.detailColor);
            px(ctx, ax + 2, 7, 2, 2, block.detailColor);
            px(ctx, ax, 9, 2, 1, block.detailColor);
          } else {
            px(ctx, ax + 2, 6, 2, 1, block.detailColor);
            px(ctx, ax, 7, 2, 2, block.detailColor);
            px(ctx, ax + 2, 9, 2, 1, block.detailColor);
          }
        }
        px(ctx, 3, 12, 2, 2, '#94A3B8');
        px(ctx, 11, 12, 2, 2, '#94A3B8');
        break;
      }
      // Default rich speckled terrain texture with crisp top bevel & bottom shade
      px(ctx, 0, 0, s, s, block.baseColor);
      px(ctx, 0, 0, s, 2, block.detailColor);
      px(ctx, 0, s - 2, s, 2, block.accentColor);
      px(ctx, 2, 3, 3, 2, block.accentColor);
      px(ctx, 10, 2, 2, 2, block.detailColor);
      px(ctx, 6, 7, 4, 2, block.accentColor);
      px(ctx, 12, 9, 2, 2, block.accentColor);
      px(ctx, 3, 11, 2, 2, block.detailColor);
      px(ctx, 9, 13, 3, 1, block.accentColor);
      px(ctx, 1, 1, 1, 1, 'rgba(255,255,255,0.3)');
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
  // Prebake core & classic handcrafted Growtopia blocks (<= 404) for instant <15ms boot;
  // extended items.dat blocks (#3000..#9399) lazy-bake & cache on demand inside getBlockSprite().
  for (const block of ALL_BLOCKS) {
    if (block.id <= 404) {
      getBlockSprite(block.id);
    }
  }
}
