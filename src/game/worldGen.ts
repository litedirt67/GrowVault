import { AIR_ID } from '../assets/blocks/index';
import type { RleWorldPayload, WorldData, WorldTheme } from './types';

export const DEFAULT_WORLD_WIDTH = 64;
export const DEFAULT_WORLD_HEIGHT = 36;
export const MAX_RLE_RUNS = 1800;

export function sanitizeWorldName(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, '')
    .slice(0, 20);
}

function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function setTile(arr: Uint16Array, width: number, height: number, x: number, y: number, id: number) {
  if (x >= 0 && x < width && y >= 0 && y < height) {
    arr[y * width + x] = id;
  }
}

export function generateWorld(
  rawName: string,
  ownerId: string = 'system_demo',
  ownerName: string = 'GrowVault'
): WorldData {
  const name = sanitizeWorldName(rawName) || 'START';
  const width = DEFAULT_WORLD_WIDTH;
  const height = DEFAULT_WORLD_HEIGHT;
  const fg = new Uint16Array(width * height);
  const bg = new Uint16Array(width * height);
  const rand = mulberry32(hashSeed(name));

  const groundY = 18;
  let spawnX = Math.floor(width / 2);
  let spawnY = groundY - 1;
  let theme: WorldTheme = 'daylight';

  if (name === 'START') {
    theme = 'daylight';
    // Base terrain & subterranean cave
    for (let y = groundY; y < height; y++) {
      for (let x = 0; x < width; x++) {
        setTile(bg, width, height, x, y, 40); // Cave background
        if (y >= height - 2) {
          setTile(fg, width, height, x, y, 4); // Bedrock
        } else if (y === groundY) {
          setTile(fg, width, height, x, y, 2); // Grass
        } else if (y >= height - 6 && rand() < 0.16) {
          setTile(fg, width, height, x, y, 34); // Lava pockets deep down
        } else if (y >= groundY + 8 && rand() < 0.04) {
          setTile(fg, width, height, x, y, 245); // Mythril ore rare vein
        } else if (y >= groundY + 6 && rand() < 0.05) {
          setTile(fg, width, height, x, y, rand() < 0.5 ? 172 : 171); // Ruby & Topaz ore specks
        } else if (y >= groundY + 6 && rand() < 0.08) {
          setTile(fg, width, height, x, y, 35); // Crystal ore veins!
        } else if (rand() < 0.14) {
          setTile(fg, width, height, x, y, 3); // Cave Rock
        } else {
          setTile(fg, width, height, x, y, 1); // Dirt
        }
      }
    }

    // Clear a flat welcoming plaza in the center & add bedrock under Main Door
    spawnX = 32;
    spawnY = groundY - 1;
    for (let x = 25; x <= 39; x++) {
      setTile(fg, width, height, x, groundY, x >= 30 && x <= 34 ? 234 : x === 29 || x === 35 ? 14 : 2);
    }
    setTile(fg, width, height, spawnX, groundY, 4); // Bedrock under spawn door
    setTile(fg, width, height, spawnX, spawnY, 17); // Main Door

    // Iconic World Lock gold pedestal & street lamps with wide clear spawn plaza (x: 27..38 open ground!)
    setTile(fg, width, height, spawnX + 5, groundY - 4, 30); // Floating platform pedestal
    setTile(fg, width, height, spawnX + 5, groundY - 5, 23); // World Lock showcased above plaza
    setTile(fg, width, height, spawnX - 3, groundY - 1, 18); // Sign board (non-blocking)
    setTile(fg, width, height, 25, groundY - 1, 271); // Street Lamp left plaza
    setTile(fg, width, height, 38, groundY - 1, 271); // Street Lamp right plaza
    setTile(fg, width, height, 24, groundY - 1, 182); // Cozy Campfire outside cottage
    setTile(fg, width, height, 11, groundY - 1, 195); // Marble Fountain beside pond

    // Cozy timber & glass Storage Vault House on the left (x: 13..22) with V5.0 Red Shingle Roof!
    for (let x = 13; x <= 22; x++) {
      setTile(fg, width, height, x, groundY, 12);
      setTile(fg, width, height, x, groundY - 5, 263); // Red Shingle Roof eaves
      if (x >= 14 && x <= 21) setTile(fg, width, height, x, groundY - 6, 263);
      if (x >= 16 && x <= 19) setTile(fg, width, height, x, groundY - 7, 263);
      for (let y = groundY - 4; y <= groundY - 1; y++) {
        setTile(bg, width, height, x, y, x >= 15 && x <= 16 ? 403 : 41); // Library shelf + Cedar wall
      }
    }
    for (let y = groundY - 4; y <= groundY - 1; y++) {
      setTile(fg, width, height, 13, y, y === groundY - 2 ? 13 : 10);
      setTile(fg, width, height, 22, y, y === groundY - 1 ? 16 : 10); // White door entrance
    }
    setTile(fg, width, height, 15, groundY - 1, 52); // Treasure Chest (Wrench -> Vault!)
    setTile(fg, width, height, 17, groundY - 1, 289); // Classic Jukebox
    setTile(fg, width, height, 19, groundY - 1, 187); // Arcade Machine
    setTile(fg, width, height, 17, groundY - 2, 19); // Display box
    setTile(fg, width, height, 19, groundY - 2, 19); // Display box
    setTile(fg, width, height, 17, groundY - 4, 51); // Golden Chandelier
    setTile(fg, width, height, 21, groundY - 3, 53); // Warm wall torch
    setTile(fg, width, height, 23, groundY - 1, 56); // Weather Machine outside cottage!
    setTile(fg, width, height, 39, groundY - 1, 57); // Warp Portal gate to quick-travel!

    // Diverse 8-Canopy Growtopia Seed Tree Orchard on the right (x: 41..55)
    // blockId % 8 hits all silhouettes: 0 Oak, 1 Dome, 2 Pine, 3 Palm, 4 Crystal, 5 Sakura, 6 Willow, 7 Mushroom!
    setTile(fg, width, height, 41, groundY - 1, 1336); // Sakura Tree (336%8=0 Oak/Cherry or pick exact mods)
    setTile(fg, width, height, 43, groundY - 1, 1077); // Pepper Tree (77%8=5 Sakura pagoda!)
    setTile(fg, width, height, 45, groundY - 1, 1078); // Fish Tank Tree (78%8=6 Weeping Willow!)
    setTile(fg, width, height, 47, groundY - 1, 1079); // Sugar Cane Tree (79%8=7 Giant Mushroom!)
    setTile(fg, width, height, 49, groundY - 1, 1076); // Laser Grid Tree (76%8=4 Crystal Spire!)
    setTile(fg, width, height, 51, groundY - 1, 1011); // Red Brick Tree (11%8=3 Palm!)
    setTile(fg, width, height, 53, groundY - 1, 1002); // Grass Tree (2%8=2 Pine!)
    setTile(fg, width, height, 55, groundY - 1, 1113); // Bushy Dome Tree (113%8=1 Dome!)
    for (let x = 42; x <= 53; x++) {
      setTile(fg, width, height, x, groundY - 4, 30); // One-way Wood Platform
    }
    setTile(fg, width, height, 43, groundY - 5, 32);   // Upper Gem Sapling
    setTile(fg, width, height, 47, groundY - 5, 1364); // Upper Red Toadstool Tree
    setTile(fg, width, height, 51, groundY - 5, 1115); // Upper Rainbow Tree
    setTile(fg, width, height, 28, groundY - 1, 86);   // Wooden Door (linked to FARM!)
    setTile(fg, width, height, 36, groundY - 1, 90);   // Golden Door (linked to BUYWL!)

    // Lush handcrafted pixel trees framing the vista
    for (const tx of [7, 26, 58]) {
      for (let y = groundY - 4; y <= groundY - 1; y++) {
        setTile(bg, width, height, tx, y, 41);
      }
      for (let dx = -2; dx <= 2; dx++) {
        setTile(fg, width, height, tx + dx, groundY - 5, tx === 7 ? 336 : 31);
        if (Math.abs(dx) <= 1) {
          setTile(fg, width, height, tx + dx, groundY - 6, tx === 7 ? 336 : 31);
        }
      }
      setTile(fg, width, height, tx, groundY - 7, tx === 7 ? 336 : 31);
    }

    // Spring Water pond on far left
    for (let x = 3; x <= 6; x++) {
      setTile(fg, width, height, x, groundY, 36);
      setTile(fg, width, height, x, groundY + 1, 5);
    }

    // Floating sky parkour island shifted right so central sky frames title cleanly
    setTile(fg, width, height, 39, groundY - 1, 37); // Pinball bumper (4+ tiles clear right of spawn!)
    for (let x = 43; x <= 51; x++) {
      setTile(fg, width, height, x, groundY - 7, 30);
    }
    setTile(fg, width, height, 47, groundY - 8, 24); // Diamond Lock trophy!
    setTile(fg, width, height, 45, groundY - 8, 54); // Golden Trophy!
    setTile(fg, width, height, 49, groundY - 8, 365); // Luminous Shroom

    // Underground glowing crystal grotto directly beneath plaza
    for (let y = groundY + 4; y <= groundY + 8; y++) {
      for (let x = 26; x <= 38; x++) {
        setTile(bg, width, height, x, y, 45);
        if (y > groundY + 4 && y < groundY + 8 && x > 27 && x < 37) {
          setTile(fg, width, height, x, y, AIR_ID);
        }
      }
    }
    setTile(fg, width, height, 29, groundY + 7, 33);
    setTile(fg, width, height, 35, groundY + 7, 365);
    setTile(fg, width, height, 30, groundY + 8, 172);
    setTile(fg, width, height, 31, groundY + 8, 35);
    setTile(fg, width, height, 32, groundY + 8, 245);
    setTile(fg, width, height, 33, groundY + 8, 35);
    setTile(fg, width, height, 34, groundY + 8, 171);
  } else if (name === 'FARM') {
    theme = 'harvest';
    spawnX = 7;
    spawnY = groundY - 1;
    for (let y = groundY; y < height; y++) {
      for (let x = 0; x < width; x++) {
        setTile(bg, width, height, x, y, 40);
        setTile(fg, width, height, x, y, y >= height - 2 ? 4 : y === groundY ? 2 : 1);
      }
    }
    setTile(fg, width, height, spawnX, groundY, 4);
    setTile(fg, width, height, spawnX, spawnY, 17);
    setTile(fg, width, height, 2, groundY - 1, 23); // World Lock left of plaza

    // Clean 4-story Growtopia farm grid!
    for (const rowY of [groundY - 3, groundY - 6, groundY - 9, groundY - 12]) {
      for (let x = 13; x <= width - 6; x++) {
        setTile(fg, width, height, x, rowY, 30);
        if (x % 2 === 0) {
          setTile(fg, width, height, x, rowY - 1, 32); // Gem Saplings
        }
      }
    }
    setTile(fg, width, height, 12, groundY - 1, 37);
    setTile(fg, width, height, width - 4, groundY - 1, 37);
  } else if (name === 'TRADE') {
    theme = 'sunset';
    spawnX = 32;
    spawnY = groundY - 1;
    for (let y = groundY; y < height; y++) {
      for (let x = 0; x < width; x++) {
        setTile(bg, width, height, x, y, 44);
        setTile(fg, width, height, x, y, y >= height - 2 ? 4 : y === groundY ? 14 : 12);
      }
    }
    // Grand trade pavilion
    for (let x = 12; x <= 52; x++) {
      for (let y = groundY - 8; y <= groundY - 1; y++) {
        setTile(bg, width, height, x, y, y < groundY - 5 ? 43 : 42);
      }
      setTile(fg, width, height, x, groundY - 8, 12);
    }
    for (let x = 15; x <= 49; x += 6) {
      if (Math.abs(x - spawnX) > 3) {
        setTile(fg, width, height, x, groundY - 1, 19); // Display boxes
        setTile(fg, width, height, x, groundY - 3, 30);
        setTile(fg, width, height, x, groundY - 4, x % 12 === 3 ? 24 : 23);
      }
    }
    setTile(fg, width, height, spawnX, groundY, 4);
    setTile(fg, width, height, spawnX, spawnY, 17);
  } else if (name === 'SKY') {
    theme = 'crystal';
    spawnX = 32;
    spawnY = 17;
    for (let x = 0; x < width; x++) {
      setTile(fg, width, height, x, height - 1, 4);
      setTile(fg, width, height, x, height - 2, 36); // Sea of water below
    }
    // Floating snow & crystal islands
    const islands = [
      { cx: 32, cy: 18, rx: 7 },
      { cx: 16, cy: 15, rx: 6 },
      { cx: 48, cy: 15, rx: 6 },
      { cx: 24, cy: 10, rx: 5 },
      { cx: 40, cy: 10, rx: 5 },
      { cx: 32, cy: 25, rx: 9 },
    ];
    for (const isl of islands) {
      for (let x = isl.cx - isl.rx; x <= isl.cx + isl.rx; x++) {
        setTile(fg, width, height, x, isl.cy, 6);
        if (Math.abs(x - isl.cx) < isl.rx - 1) {
          setTile(fg, width, height, x, isl.cy + 1, 12);
          setTile(bg, width, height, x, isl.cy + 1, 45);
        }
        if (Math.abs(x - isl.cx) < isl.rx - 3) {
          setTile(fg, width, height, x, isl.cy + 2, 35);
        }
      }
      setTile(fg, width, height, isl.cx - (isl.cx === spawnX ? 4 : 2), isl.cy - 1, 37);
      setTile(fg, width, height, isl.cx + (isl.cx === spawnX ? 4 : 2), isl.cy - 1, 33);
    }
    setTile(fg, width, height, spawnX, spawnY + 1, 4);
    setTile(fg, width, height, spawnX, spawnY, 17);
  } else if (name === 'BUYWL') {
    theme = 'sunset';
    spawnX = 32;
    spawnY = groundY - 1;
    for (let y = groundY; y < height; y++) {
      for (let x = 0; x < width; x++) {
        setTile(bg, width, height, x, y, 44);
        if (y >= height - 2) {
          setTile(fg, width, height, x, y, 4);
        } else if (y === groundY) {
          setTile(fg, width, height, x, y, x >= 10 && x <= 54 ? 14 : 12);
        } else if (y === groundY + 1) {
          setTile(fg, width, height, x, y, 15);
        } else {
          setTile(fg, width, height, x, y, 7);
        }
      }
    }
    // Iconic Growtopia BUYWL grand vending & lock exchange market
    for (let x = 10; x <= 54; x++) {
      for (let y = groundY - 9; y <= groundY - 1; y++) {
        setTile(bg, width, height, x, y, y <= groundY - 6 ? 45 : 44);
      }
      setTile(fg, width, height, x, groundY - 9, 15); // Steel roof
      if (x === 10 || x === 54) {
        for (let y = groundY - 8; y <= groundY - 1; y++) {
          setTile(fg, width, height, x, y, y === groundY - 4 ? 13 : 12);
        }
      }
    }
    // Hanging farmable Chandeliers along ceiling
    for (let x = 14; x <= 50; x += 6) {
      setTile(fg, width, height, x, groundY - 8, 51);
    }
    // Upper VIP display mezzanine
    for (let x = 13; x <= 51; x++) {
      if (Math.abs(x - spawnX) > 2) {
        setTile(fg, width, height, x, groundY - 4, 30);
      }
    }
    // Vending Machine stalls & lock showcases (keep central spawn corridor x: 27..37 wide open!)
    for (let x = 13; x <= 51; x += 4) {
      if (Math.abs(x - spawnX) <= 5) continue;
      setTile(fg, width, height, x, groundY - 1, 50); // Vending Machine
      setTile(fg, width, height, x + 1, groundY - 1, 18); // Price sign
      setTile(fg, width, height, x, groundY - 5, x % 8 === 1 ? 24 : 23); // DL / WL
      setTile(fg, width, height, x + 1, groundY - 5, 54); // Golden Trophy
    }
    // Centerpiece Blue Gem Lock & Treasure Vault safely clear of ground walking lane
    setTile(fg, width, height, spawnX - 6, groundY - 1, 52); // Treasure Chest
    setTile(fg, width, height, spawnX + 6, groundY - 1, 56); // Weather Machine
    setTile(fg, width, height, spawnX, groundY - 6, 12);
    setTile(fg, width, height, spawnX, groundY - 7, 7188); // Legendary BGL trophy!
    setTile(fg, width, height, spawnX - 1, groundY - 7, 54);
    setTile(fg, width, height, spawnX + 1, groundY - 7, 54);
    setTile(fg, width, height, 12, groundY - 1, 57); // Warp Portal
    setTile(fg, width, height, 52, groundY - 1, 57); // Warp Portal
    setTile(fg, width, height, spawnX, groundY, 4);
    setTile(fg, width, height, spawnX, spawnY, 17);
  } else if (name === 'CAVE') {
    theme = 'night';
    spawnX = 32;
    spawnY = 12;
    // Deep subterranean glowing crystal cavern
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        setTile(bg, width, height, x, y, y >= 22 ? 45 : 40);
        if (y <= 2 || y >= height - 2 || x <= 1 || x >= width - 2) {
          setTile(fg, width, height, x, y, 4); // Bedrock shell
        } else if (y >= 10 && y <= 14 && x >= 10 && x <= 54) {
          setTile(fg, width, height, x, y, AIR_ID); // Main tunnel
        } else if (y >= 18 && y <= 24 && x >= 14 && x <= 50) {
          setTile(fg, width, height, x, y, AIR_ID); // Crystal chamber
        } else if (y >= 14 && y <= 18 && (Math.abs(x - 20) <= 1 || Math.abs(x - 44) <= 1)) {
          setTile(fg, width, height, x, y, AIR_ID); // Vertical mine shafts
        } else if (y >= 26 && rand() < 0.22) {
          setTile(fg, width, height, x, y, 34); // Magma pockets
        } else if (rand() < 0.14) {
          setTile(fg, width, height, x, y, 35); // Rich Crystal Ore!
        } else if (rand() < 0.25) {
          setTile(fg, width, height, x, y, 7); // Obsidian
        } else {
          setTile(fg, width, height, x, y, 3); // Cave Rock
        }
      }
    }
    // Shaft platforms, torches & bounce pads
    for (const sx of [19, 20, 21, 43, 44, 45]) {
      setTile(fg, width, height, sx, 16, 30);
      setTile(fg, width, height, sx, 19, 30);
    }
    for (let x = 14; x <= 50; x += 6) {
      setTile(fg, width, height, x, 13, 53); // Wall torches in upper tunnel
      setTile(fg, width, height, x, 23, x % 12 === 2 ? 33 : 53); // Glow mushrooms & torches
    }
    // Subterranean crystal lake & hidden treasure island
    for (let x = 25; x <= 39; x++) {
      setTile(fg, width, height, x, 25, 36);
    }
    for (let x = 30; x <= 34; x++) {
      setTile(fg, width, height, x, 24, 12);
    }
    setTile(fg, width, height, 32, 23, 52); // Treasure Chest
    setTile(fg, width, height, 31, 23, 35);
    setTile(fg, width, height, 33, 23, 35);
    setTile(fg, width, height, 20, 24, 37); // Pinball escape bumper
    setTile(fg, width, height, 44, 24, 37);
    setTile(fg, width, height, spawnX + 3, 14, 57); // Warp Portal
    setTile(fg, width, height, spawnX, spawnY + 1, 4);
    setTile(fg, width, height, spawnX, spawnY + 2, 4);
    setTile(fg, width, height, spawnX, spawnY, 17);
  } else {
    // Procedural seeded custom world
    const themes: WorldTheme[] = ['daylight', 'sunset', 'night', 'harvest', 'crystal'];
    theme = themes[hashSeed(name) % themes.length];
    const useDesert = rand() < 0.28;
    const useSnow = !useDesert && rand() < 0.25;

    for (let x = 0; x < width; x++) {
      const hill = Math.round(Math.sin(x * 0.16 + hashSeed(name)) * 2);
      const colTop = Math.abs(x - spawnX) <= 3 ? groundY : groundY + hill;
      for (let y = colTop; y < height; y++) {
        setTile(bg, width, height, x, y, 40);
        if (y >= height - 2) {
          setTile(fg, width, height, x, y, 4);
        } else if (y === colTop) {
          setTile(fg, width, height, x, y, useDesert ? 5 : useSnow ? 6 : 2);
        } else if (y >= height - 6 && rand() < 0.15) {
          setTile(fg, width, height, x, y, 34);
        } else if (y >= colTop + 6 && rand() < 0.08) {
          setTile(fg, width, height, x, y, 35);
        } else if (rand() < 0.14) {
          setTile(fg, width, height, x, y, 3);
        } else {
          setTile(fg, width, height, x, y, useDesert ? 5 : 1);
        }
      }
      if (Math.abs(x - spawnX) > 4 && rand() < 0.08) {
        setTile(fg, width, height, x, colTop - 1, 32);
      }
    }
    setTile(fg, width, height, spawnX, groundY, 4);
    setTile(fg, width, height, spawnX, groundY - 1, 17);
  }

  return {
    name,
    width,
    height,
    fg,
    bg,
    spawnX,
    spawnY,
    ownerId,
    ownerName,
    isLocked: name === 'START',
    isPublic: true,
    theme,
    dirty: false,
  };
}

/**
 * Run-Length Encode a Uint16Array into parallel native integer arrays (compact & Firestore-native).
 */
export function encodeRle(data: Uint16Array): { ids: number[]; lens: number[] } {
  const ids: number[] = [];
  const lens: number[] = [];
  if (data.length === 0) return { ids, lens };

  let current = data[0];
  let runLen = 1;
  for (let i = 1; i < data.length; i++) {
    const val = data[i];
    if (val === current) {
      runLen += 1;
    } else {
      ids.push(current);
      lens.push(runLen);
      current = val;
      runLen = 1;
    }
  }
  ids.push(current);
  lens.push(runLen);
  return { ids, lens };
}

/**
 * Decode parallel RLE integer arrays back into a fixed-length Uint16Array.
 */
export function decodeRle(
  ids: readonly number[],
  lens: readonly number[],
  expectedLength: number
): Uint16Array {
  const out = new Uint16Array(expectedLength);
  const runCount = Math.min(ids.length, lens.length);
  let cursor = 0;

  for (let r = 0; r < runCount && cursor < expectedLength; r++) {
    const id = Math.max(0, Math.floor(Number(ids[r]) || 0));
    const len = Math.max(0, Math.floor(Number(lens[r]) || 0));
    const end = Math.min(expectedLength, cursor + len);
    out.fill(id, cursor, end);
    cursor = end;
  }
  return out;
}

export function packWorldForFirestore(world: WorldData): RleWorldPayload {
  const fgRle = encodeRle(world.fg);
  const bgRle = encodeRle(world.bg);
  return {
    name: sanitizeWorldName(world.name) || 'START',
    ownerId: world.ownerId,
    ownerName: world.ownerName.slice(0, 24) || 'Player',
    isLocked: Boolean(world.isLocked),
    isPublic: Boolean(world.isPublic),
    width: world.width,
    height: world.height,
    theme: world.theme,
    fgIds: fgRle.ids.slice(0, MAX_RLE_RUNS),
    fgLens: fgRle.lens.slice(0, MAX_RLE_RUNS),
    bgIds: bgRle.ids.slice(0, MAX_RLE_RUNS),
    bgLens: bgRle.lens.slice(0, MAX_RLE_RUNS),
  };
}

export function unpackWorldFromFirestore(payload: RleWorldPayload): WorldData {
  const total = payload.width * payload.height;
  const fg = decodeRle(payload.fgIds, payload.fgLens, total);
  const bg = decodeRle(payload.bgIds, payload.bgLens, total);

  // Locate Main Door (id 17) for spawn coordinate
  let spawnX = Math.floor(payload.width / 2);
  let spawnY = Math.floor(payload.height / 2) - 1;
  for (let i = 0; i < total; i++) {
    if (fg[i] === 17) {
      spawnX = i % payload.width;
      spawnY = Math.floor(i / payload.width);
      break;
    }
  }

  return {
    name: payload.name,
    width: payload.width,
    height: payload.height,
    fg,
    bg,
    spawnX,
    spawnY,
    ownerId: payload.ownerId,
    ownerName: payload.ownerName,
    isLocked: Boolean(payload.isLocked),
    isPublic: Boolean(payload.isPublic),
    theme: payload.theme,
    dirty: false,
  };
}

export function measureWorldStorage(world: WorldData): {
  rleRuns: number;
  rleBytes: number;
  rawBytes: number;
  ratioPercent: number;
} {
  const fgRle = encodeRle(world.fg);
  const bgRle = encodeRle(world.bg);
  const rleRuns = fgRle.ids.length + bgRle.ids.length;
  // Approximate compact int array footprint vs uncompressed tile map
  const rleBytes = rleRuns * 4;
  const rawBytes = world.width * world.height * 4;
  const ratioPercent = rawBytes > 0 ? Math.round((1 - rleBytes / rawBytes) * 100) : 0;
  return { rleRuns, rleBytes, rawBytes, ratioPercent };
}
