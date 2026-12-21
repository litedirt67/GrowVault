import type {
  BlockCollision,
  BlockDefinition,
  BlockFolder,
  BlockLayer,
  BlockSpriteStyle,
} from './terrain/terrainBlocks';

/**
 * Growtopia `items.dat`-style Even/Odd ID boundary:
 * Every extended block starts at an EVEN ID (3000, 3002, ..., 9398),
 * and its paired seed is ALWAYS `block.id + 1` (ODD ID: 3001, 3003, ..., 9399) —
 * matching real Growtopia mechanics while staying strictly <= 9999 for Firestore rules!
 */
export const ITEMS_DAT_EVEN_START = 3000;

interface ThemeFinish {
  code: string;
  label: string;
  base: string;
  accent: string;
  detail: string;
  rarityBonus: number;
  emissive?: boolean;
  farmableHint?: boolean;
}

const FINISHES: readonly ThemeFinish[] = [
  { code: 'classic', label: 'Classic', base: '#A67C52', accent: '#6B4226', detail: '#E6C29F', rarityBonus: 0 },
  { code: 'crimson', label: 'Crimson', base: '#DC2626', accent: '#7F1D1D', detail: '#FCA5A5', rarityBonus: 4 },
  { code: 'scarlet', label: 'Scarlet', base: '#E11D48', accent: '#881337', detail: '#FDA4AF', rarityBonus: 6 },
  { code: 'sunset', label: 'Sunset', base: '#F97316', accent: '#9A3412', detail: '#FED7AA', rarityBonus: 5 },
  { code: 'amber', label: 'Amber', base: '#D97706', accent: '#78350F', detail: '#FDE68A', rarityBonus: 8 },
  { code: 'golden', label: 'Golden', base: '#EAB308', accent: '#854D0E', detail: '#FEF9C3', rarityBonus: 22, emissive: true, farmableHint: true },
  { code: 'lime', label: 'Lime', base: '#84CC16', accent: '#3F6212', detail: '#ECFCCB', rarityBonus: 3 },
  { code: 'emerald', label: 'Emerald', base: '#10B981', accent: '#065F46', detail: '#A7F3D0', rarityBonus: 18, farmableHint: true },
  { code: 'jade', label: 'Jade', base: '#059669', accent: '#064E3B', detail: '#6EE7B7', rarityBonus: 16 },
  { code: 'teal', label: 'Teal', base: '#14B8A6', accent: '#115E59', detail: '#99F6E4', rarityBonus: 9 },
  { code: 'aqua', label: 'Aqua', base: '#06B6D4', accent: '#155E75', detail: '#CFFAFE', rarityBonus: 10 },
  { code: 'sky', label: 'Sky', base: '#38BDF8', accent: '#0369A1', detail: '#E0F2FE', rarityBonus: 7 },
  { code: 'cobalt', label: 'Cobalt', base: '#2563EB', accent: '#1E3A8A', detail: '#BFDBFE', rarityBonus: 11 },
  { code: 'sapphire', label: 'Sapphire', base: '#1D4ED8', accent: '#172554', detail: '#93C5FD', rarityBonus: 20, farmableHint: true },
  { code: 'indigo', label: 'Indigo', base: '#4F46E5', accent: '#312E81', detail: '#C7D2FE', rarityBonus: 13 },
  { code: 'amethyst', label: 'Amethyst', base: '#9333EA', accent: '#581C87', detail: '#E9D5FF', rarityBonus: 19, farmableHint: true },
  { code: 'violet', label: 'Violet', base: '#7C3AED', accent: '#4C1D95', detail: '#DDD6FE', rarityBonus: 14 },
  { code: 'magenta', label: 'Magenta', base: '#C026D3', accent: '#701A75', detail: '#F5D0FE', rarityBonus: 15 },
  { code: 'sakura', label: 'Sakura', base: '#F472B6', accent: '#9D174D', detail: '#FCE7F3', rarityBonus: 14 },
  { code: 'pastel_rose', label: 'Rosewood', base: '#FB7185', accent: '#9F1239', detail: '#FFE4E6', rarityBonus: 12 },
  { code: 'ivory', label: 'Ivory', base: '#F1F5F9', accent: '#94A3B8', detail: '#FFFFFF', rarityBonus: 6 },
  { code: 'silver', label: 'Silver', base: '#CBD5E1', accent: '#475569', detail: '#F8FAFC', rarityBonus: 15 },
  { code: 'slate', label: 'Slate', base: '#64748B', accent: '#1E293B', detail: '#CBD5E1', rarityBonus: 5 },
  { code: 'obsidian', label: 'Obsidian', base: '#1E1B4B', accent: '#090D16', detail: '#818CF8', rarityBonus: 24, farmableHint: true },
  { code: 'frost', label: 'Winterfest', base: '#7DD3FC', accent: '#0284C7', detail: '#F0F9FF', rarityBonus: 17, emissive: true },
  { code: 'magma', label: 'Volcanic', base: '#B91C1C', accent: '#450A0A', detail: '#FACC15', rarityBonus: 21, emissive: true },
  { code: 'autumn', label: 'Harvest', base: '#C2410C', accent: '#7C2D12', detail: '#FDE047', rarityBonus: 13 },
  { code: 'haunted', label: 'Halloween', base: '#3B0764', accent: '#0F172A', detail: '#F97316', rarityBonus: 23, emissive: true },
  { code: 'neon', label: 'Cyber Neon', base: '#0F172A', accent: '#22D3EE', detail: '#F472B6', rarityBonus: 26, emissive: true, farmableHint: true },
  { code: 'candy', label: 'Carnival', base: '#EC4899', accent: '#FACC15', detail: '#FFFFFF', rarityBonus: 18 },
  { code: 'copper', label: 'Steampunk', base: '#B45309', accent: '#451A03', detail: '#FDBA74', rarityBonus: 15 },
  { code: 'celestial', label: 'Starlight', base: '#312E81', accent: '#0F172A', detail: '#FEF08A', rarityBonus: 29, emissive: true, farmableHint: true },
  { code: 'mossy', label: 'Mossy', base: '#4D7C0F', accent: '#1A2E05', detail: '#BEF264', rarityBonus: 7 },
  { code: 'sandy', label: 'Desert', base: '#F59E0B', accent: '#92400E', detail: '#FEF3C7', rarityBonus: 6 },
  { code: 'coral', label: 'Summer Reef', base: '#FB923C', accent: '#BE123C', detail: '#FED7AA', rarityBonus: 14 },
  { code: 'royal', label: 'Royal Palace', base: '#6D28D9', accent: '#1E1B4B', detail: '#FDE047', rarityBonus: 27, emissive: true, farmableHint: true },
  { code: 'pirate', label: 'Buccaneer', base: '#78350F', accent: '#292524', detail: '#EAB308', rarityBonus: 16 },
  { code: 'shamrock', label: 'Cloverfest', base: '#16A34A', accent: '#052E16', detail: '#FDE047', rarityBonus: 19, farmableHint: true },
  { code: 'valentine', label: 'Valentine', base: '#F43F5E', accent: '#881337', detail: '#FFF1F2', rarityBonus: 20 },
  { code: 'galactic', label: 'Cosmic Void', base: '#111827', accent: '#7C3AED', detail: '#38BDF8', rarityBonus: 31, emissive: true, farmableHint: true },
];

interface BlockArchetype {
  code: string;
  label: string;
  style: BlockSpriteStyle;
  hardness: number;
  baseRarity: number;
  collision?: BlockCollision;
  isDoor?: boolean;
  isFarmable?: boolean;
  desc: string;
}

const TERRAIN_ARCHETYPES: readonly BlockArchetype[] = [
  { code: 'soil', label: 'Soil', style: 'speckled', hardness: 2, baseRarity: 2, desc: 'Tanah blok klasik Growtopia untuk fondasi world.' },
  { code: 'turf', label: 'Turf', style: 'speckled', hardness: 2, baseRarity: 4, desc: 'Lapisan rumput berwarna cerah di permukaan tanah.' },
  { code: 'cobble', label: 'Cobblestone', style: 'brick', hardness: 3, baseRarity: 8, desc: 'Batu bulat tersusun rapi untuk jalan dan kastil.' },
  { code: 'marble', label: 'Marble', style: 'marble', hardness: 4, baseRarity: 24, desc: 'Marmer berurat halus bergaya arsitektur mewah.' },
  { code: 'granite', label: 'Granite', style: 'speckled', hardness: 4, baseRarity: 14, desc: 'Batu granit padat berbintik mineral alami.' },
  { code: 'slate_stone', label: 'Slate Block', style: 'brick', hardness: 4, baseRarity: 16, desc: 'Lempengan batu sabak rapi untuk lantai & dinding.' },
  { code: 'sandstone', label: 'Sandstone', style: 'brick', hardness: 3, baseRarity: 11, desc: 'Batu pasir terukir khas piramida & gurun.' },
  { code: 'clay_tile', label: 'Clay Block', style: 'speckled', hardness: 2, baseRarity: 7, desc: 'Tanah liat padat bahan baku keramik & bata.' },
  { code: 'limestone', label: 'Limestone', style: 'speckled', hardness: 3, baseRarity: 10, desc: 'Batu kapur terang dari gua bawah tanah.' },
  { code: 'basalt', label: 'Basalt', style: 'pillar', hardness: 5, baseRarity: 20, desc: 'Kolom batu basal vulkanik super keras.' },
  { code: 'quartz_block', label: 'Quartz Block', style: 'crystal', hardness: 4, baseRarity: 26, desc: 'Blok kuarsa berkilau halus memantulkan cahaya.' },
  { code: 'crystal_ore', label: 'Crystal Ore', style: 'crystal', hardness: 5, baseRarity: 36, isFarmable: true, desc: 'Bijih kristal kaya gems favorit penambang!' },
  { code: 'gem_vein', label: 'Gemstone Vein', style: 'ore', hardness: 5, baseRarity: 40, isFarmable: true, desc: 'Urat batu permata padat yang menjatuhkan banyak gem.' },
  { code: 'metal_ore', label: 'Metal Ore', style: 'ore', hardness: 5, baseRarity: 28, desc: 'Bijih logam mentah untuk bahan konstruksi & mesin.' },
  { code: 'glowrock', label: 'Glowrock', style: 'neon', hardness: 4, baseRarity: 32, desc: 'Batu gua berpendar menerangi lorong gelap.' },
  { code: 'gravel', label: 'Gravel', style: 'speckled', hardness: 2, baseRarity: 5, desc: 'Kerikil halus campuran pasir dan serpihan batu.' },
  { code: 'runestone', label: 'Runestone', style: 'farmable', hardness: 5, baseRarity: 44, isFarmable: true, desc: 'Batu prasasti rune kuno berenergi farmable.' },
  { code: 'reefstone', label: 'Reefstone', style: 'speckled', hardness: 3, baseRarity: 15, desc: 'Batu terumbu karang purba berpori.' },
  { code: 'meteor_stone', label: 'Meteor Stone', style: 'ore', hardness: 6, baseRarity: 48, isFarmable: true, desc: 'Pecahan batu meteor luar angkasa langka.' },
  { code: 'cloudstone', label: 'Cloudstone', style: 'marble', hardness: 2, baseRarity: 22, desc: 'Batu awan ringan dari pulau langit Growtopia.' },
];

const BUILDING_ARCHETYPES: readonly BlockArchetype[] = [
  { code: 'plank', label: 'Wood Plank', style: 'plank', hardness: 2, baseRarity: 6, desc: 'Papan kayu klasik berpaku untuk membangun rumah.' },
  { code: 'brick', label: 'Brick Block', style: 'brick', hardness: 3, baseRarity: 10, desc: 'Tembok bata kokoh bergaris adukan semen.' },
  { code: 'castle_wall', label: 'Castle Block', style: 'brick', hardness: 4, baseRarity: 18, desc: 'Batu benteng kastil abad pertengahan.' },
  { code: 'shingle_roof', label: 'Shingle Roof', style: 'roof', hardness: 3, baseRarity: 14, desc: 'Genteng atap bertumpuk rapi khas rumah Growtopia.' },
  { code: 'pillar', label: 'Temple Pillar', style: 'pillar', hardness: 4, baseRarity: 22, collision: 'none', desc: 'Tiang pilar dekoratif yang bisa dilewati.' },
  { code: 'steel_block', label: 'Alloy Block', style: 'metal', hardness: 5, baseRarity: 28, desc: 'Blok pelat logam berbaut tahan banting.' },
  { code: 'checker_tile', label: 'Checker Tile', style: 'marble', hardness: 3, baseRarity: 20, desc: 'Keramik lantai bermotif kotak klasik trade world.' },
  { code: 'glass_pane', label: 'Window Glass', style: 'glass', hardness: 2, baseRarity: 12, desc: 'Kaca jendela bening berbingkai warna.' },
  { code: 'stained_block', label: 'Stained Glass', style: 'stained', hardness: 3, baseRarity: 26, desc: 'Kaca patri artistik warna-warni katedral.' },
  { code: 'door', label: 'Portal Door', style: 'door', hardness: 4, baseRarity: 24, collision: 'none', isDoor: true, desc: 'Pintu interaktif yang bisa diberi tujuan warp dengan Wrench.' },
  { code: 'gate', label: 'Arch Gate', style: 'door', hardness: 4, baseRarity: 30, collision: 'none', isDoor: true, desc: 'Gerbang melengkung megah untuk pintu masuk world.' },
  { code: 'fence', label: 'Picket Fence', style: 'fence', hardness: 2, baseRarity: 9, collision: 'none', desc: 'Pagar pembatas halaman dan kebun benih.' },
  { code: 'ladder', label: 'Climb Ladder', style: 'ladder', hardness: 2, baseRarity: 11, collision: 'none', desc: 'Tangga panjat vertikal untuk akses platform.' },
  { code: 'platform', label: 'Farm Platform', style: 'plank', hardness: 2, baseRarity: 10, collision: 'platform', desc: 'Platform satu arah favorit farm world!' },
  { code: 'lantern', label: 'Street Lantern', style: 'lamp', hardness: 2, baseRarity: 19, collision: 'none', desc: 'Lentera gantung / tiang bercahaya hangat.' },
  { code: 'chair', label: 'Lounge Chair', style: 'furniture', hardness: 2, baseRarity: 13, collision: 'none', desc: 'Kursi santai dekorasi ruang tamu & kafe.' },
  { code: 'sofa', label: 'Plush Sofa', style: 'furniture', hardness: 3, baseRarity: 25, collision: 'platform', desc: 'Sofa empuk panjang yang bisa diduduki.' },
  { code: 'crate', label: 'Storage Crate', style: 'crate', hardness: 2, baseRarity: 12, desc: 'Peti kargo kayu klasik untuk gudang & pelabuhan.' },
  { code: 'appliance', label: 'Arcade Console', style: 'appliance', hardness: 4, baseRarity: 36, desc: 'Mesin elektronik & perabot interaktif bergaya retro.' },
  { code: 'note_block', label: 'Music Note Block', style: 'music', hardness: 3, baseRarity: 29, desc: 'Blok nada musik untuk membangun music world!' },
  { code: 'banner_flag', label: 'Banner Flag', style: 'flag', hardness: 2, baseRarity: 17, collision: 'none', desc: 'Bendera dekorasi & penanda jalur parkour.' },
  { code: 'bumper_pad', label: 'Pinball Bumper', style: 'farmable', hardness: 3, baseRarity: 38, collision: 'bounce', isFarmable: true, desc: 'Bumper pinball memantul & farmable gem!' },
  { code: 'conveyor', label: 'Factory Belt', style: 'conveyor', hardness: 4, baseRarity: 31, desc: 'Sabuk berjalan pabrik mekanik bergaya Growtopia.' },
  { code: 'hazard_spike', label: 'Parkour Spikes', style: 'spike', hardness: 4, baseRarity: 27, collision: 'hazard', desc: 'Duri rintangan tajam untuk map parkour.' },
  { code: 'laser_grid', label: 'Farmable Grid', style: 'neon', hardness: 4, baseRarity: 45, isFarmable: true, desc: 'Blok grid neon high-yield farmable gems!' },
];

const NATURE_ARCHETYPES: readonly BlockArchetype[] = [
  { code: 'leaves', label: 'Tree Leaves', style: 'speckled', hardness: 2, baseRarity: 6, collision: 'solid', desc: 'Dedaunan rimbun peneduh taman & hutan.' },
  { code: 'blossom', label: 'Blossom Canopy', style: 'flora', hardness: 2, baseRarity: 16, collision: 'none', desc: 'Rangkaian kelopak bunga mekar indah.' },
  { code: 'flower', label: 'Wildflower', style: 'flora', hardness: 1, baseRarity: 8, collision: 'none', desc: 'Bunga liar warna-warni penghias padang rumput.' },
  { code: 'rose', label: 'Rose Bush', style: 'flora', hardness: 2, baseRarity: 15, collision: 'none', desc: 'Semak bunga mawar mekar klasik.' },
  { code: 'lotus', label: 'Mystic Lotus', style: 'flora', hardness: 2, baseRarity: 28, collision: 'none', isFarmable: true, desc: 'Bunga teratai berkilau yang banyak menjatuhkan gem.' },
  { code: 'tulip', label: 'Tulip Patch', style: 'flora', hardness: 1, baseRarity: 12, collision: 'none', desc: 'Rumpun bunga tulip taman musim semi.' },
  { code: 'orchid', label: 'Orchid Bloom', style: 'flora', hardness: 2, baseRarity: 24, collision: 'none', desc: 'Bunga anggrek eksotis beraroma wangi.' },
  { code: 'vine', label: 'Hanging Vines', style: 'ladder', hardness: 1, baseRarity: 11, collision: 'none', desc: 'Sulur tanaman rambat yang mudah dipanjat.' },
  { code: 'fern', label: 'Forest Fern', style: 'flora', hardness: 1, baseRarity: 7, collision: 'none', desc: 'Tanaman pakis segar khas hutan tropis.' },
  { code: 'shroom', label: 'Bounce Shroom', style: 'mushroom', hardness: 2, baseRarity: 20, collision: 'bounce', desc: 'Jamur raksasa kenyal yang bisa dipantuli!' },
  { code: 'toadstool', label: 'Spotted Cap', style: 'mushroom', hardness: 2, baseRarity: 26, collision: 'bounce', desc: 'Jamur berbintik cerah bercahaya lembut.' },
  { code: 'berry', label: 'Berry Block', style: 'fruit', hardness: 2, baseRarity: 18, collision: 'solid', isFarmable: true, desc: 'Buah beri manis hasil panen pohon farmable.' },
  { code: 'apple', label: 'Orchard Apple', style: 'fruit', hardness: 2, baseRarity: 14, collision: 'solid', desc: 'Buah apel kebun segar siap panen.' },
  { code: 'melon', label: 'Melon Block', style: 'fruit', hardness: 3, baseRarity: 22, collision: 'solid', desc: 'Buah melon besar bergaris renyah.' },
  { code: 'pumpkin', label: 'Harvest Gourd', style: 'fruit', hardness: 3, baseRarity: 25, collision: 'solid', desc: 'Labu panen klasik event Harvestfest!' },
  { code: 'pepper', label: 'Spice Pepper', style: 'fruit', hardness: 3, baseRarity: 38, collision: 'solid', isFarmable: true, desc: 'Blok cabai farmable legendaris penghasil gem!' },
  { code: 'crop_stalk', label: 'Grain Crop', style: 'crop', hardness: 2, baseRarity: 10, collision: 'none', desc: 'Tangkai tanaman panen ladang subur.' },
  { code: 'starfruit', label: 'Starfruit', style: 'farmable', hardness: 4, baseRarity: 46, collision: 'solid', isFarmable: true, desc: 'Buah bintang berkilau langka bernilai gem tinggi!' },
];

const BACKGROUND_ARCHETYPES: readonly BlockArchetype[] = [
  { code: 'cave_bg', label: 'Cave Wall BG', style: 'wall', hardness: 2, baseRarity: 4, desc: 'Dinding latar gua batu bertekstur klasik.' },
  { code: 'brick_bg', label: 'Brick Wall BG', style: 'brick', hardness: 2, baseRarity: 9, desc: 'Wallpaper bata tersusun rapi untuk interior.' },
  { code: 'wood_bg', label: 'Timber Wall BG', style: 'plank', hardness: 2, baseRarity: 7, desc: 'Dinding papan kayu hangat untuk rumah & toko.' },
  { code: 'paint_bg', label: 'Painted Wall BG', style: 'wall', hardness: 1, baseRarity: 6, desc: 'Cat dinding polos bertekstur halus.' },
  { code: 'stripe_bg', label: 'Stripe Paper BG', style: 'stripes', hardness: 2, baseRarity: 12, desc: 'Wallpaper garis vertikal/horizontal retro.' },
  { code: 'checker_bg', label: 'Checker Wall BG', style: 'marble', hardness: 2, baseRarity: 15, desc: 'Wallpaper motif papan catur kontras.' },
  { code: 'tapestry_bg', label: 'Tapestry BG', style: 'tapestry', hardness: 3, baseRarity: 26, desc: 'Permadani dinding kastil berpola mewah.' },
  { code: 'stained_bg', label: 'Stained Glass BG', style: 'stained', hardness: 3, baseRarity: 28, desc: 'Latar kaca patri berkilau warna permata.' },
  { code: 'tile_bg', label: 'Ceramic Tile BG', style: 'stained', hardness: 2, baseRarity: 13, desc: 'Keramik dinding dapur & kamar mandi.' },
  { code: 'shoji_bg', label: 'Shoji Screen BG', style: 'fence', hardness: 2, baseRarity: 20, desc: 'Tirai kisi kertas bergaya Jepang klasik.' },
  { code: 'circuit_bg', label: 'Circuit Wall BG', style: 'tech_bg', hardness: 3, baseRarity: 32, desc: 'Latar papan sirkuit neon teknologi tinggi.' },
  { code: 'starship_bg', label: 'Hull Panel BG', style: 'metal', hardness: 3, baseRarity: 24, desc: 'Panel dinding baja pesawat luar angkasa.' },
  { code: 'sky_bg', label: 'Sky Mural BG', style: 'tech_bg', hardness: 2, baseRarity: 34, desc: 'Mural langit berbintang & awan bercahaya.' },
  { code: 'marble_bg', label: 'Marble Wall BG', style: 'marble', hardness: 3, baseRarity: 22, desc: 'Dinding marmer berurat mewah untuk trade world.' },
  { code: 'crystal_bg', label: 'Crystal Wall BG', style: 'crystal', hardness: 3, baseRarity: 38, desc: 'Dinding kristal gua memantulkan cahaya.' },
  { code: 'library_bg', label: 'Bookcase Wall BG', style: 'tapestry', hardness: 2, baseRarity: 19, desc: 'Dinding rak buku penuh arsip pengetahuan.' },
  { code: 'honey_bg', label: 'Hexagon Wall BG', style: 'stained', hardness: 2, baseRarity: 21, desc: 'Wallpaper pola heksagonal sarang madu.' },
];

const RESERVED_ITEM_IDS = new Set([5638, 5639, 7188, 7189]);

function generateFolderBlocks(
  folder: BlockFolder,
  layer: BlockLayer,
  defaultCollision: BlockCollision,
  archetypes: readonly BlockArchetype[],
  targetCount: number,
  startEvenId: number
): readonly BlockDefinition[] {
  const out: BlockDefinition[] = [];
  let cursor = startEvenId;
  outer: for (const arch of archetypes) {
    for (const fin of FINISHES) {
      if (out.length >= targetCount) break outer;
      while (RESERVED_ITEM_IDS.has(cursor) || RESERVED_ITEM_IDS.has(cursor + 1)) {
        cursor += 2;
      }
      const rarity = Math.max(1, Math.min(99, arch.baseRarity + fin.rarityBonus));
      const isFarm = Boolean(arch.isFarmable || (fin.farmableHint && arch.baseRarity >= 20));
      const gemMin = isFarm ? Math.max(1, Math.floor(rarity / 24)) : rarity >= 35 ? 1 : 0;
      const gemMax = isFarm
        ? Math.min(10, Math.max(2, Math.round(rarity / 11)))
        : Math.min(5, Math.max(1, Math.round(rarity / 18)));
      const id = cursor;
      cursor += 2; // Strictly EVEN block ID; paired seed will be `id + 1` (ODD)!
      const code = `gt_${folder[0]}_${fin.code}_${arch.code}`;
      const name = `${fin.label} ${arch.label}`;
      out.push({
        id,
        code,
        name,
        folder,
        assetPath: `src/assets/blocks/${folder}/${code}.tile`,
        layer,
        collision: arch.collision ?? defaultCollision,
        hardness: arch.hardness,
        rarity,
        gemRange: [gemMin, gemMax],
        maxStack: 200,
        baseColor: fin.base,
        accentColor: fin.accent,
        detailColor: fin.detail,
        spriteStyle: arch.style,
        emissive: fin.emissive || arch.style === 'lamp' || arch.style === 'neon',
        isDoor: arch.isDoor,
        isFarmable: isFarm || undefined,
        description: `${arch.desc} [items.dat #${id} · Seed #${id + 1}]`,
      });
    }
  }
  return out;
}

// 800 Terrain + 1000 Buildings + 720 Nature + 680 Backgrounds = 3,200 extended blocks!
// Even IDs: 3000..9418 (skipping canonical reserved IDs 5638 & 7188) | Paired Odd Seeds <= 9419
export const EXTENDED_TERRAIN_BLOCKS: readonly BlockDefinition[] = generateFolderBlocks(
  'terrain',
  'foreground',
  'solid',
  TERRAIN_ARCHETYPES,
  800,
  ITEMS_DAT_EVEN_START
);

export const EXTENDED_BUILDING_BLOCKS: readonly BlockDefinition[] = generateFolderBlocks(
  'buildings',
  'foreground',
  'solid',
  BUILDING_ARCHETYPES,
  1000,
  4600
);

export const EXTENDED_NATURE_BLOCKS: readonly BlockDefinition[] = generateFolderBlocks(
  'nature',
  'foreground',
  'none',
  NATURE_ARCHETYPES,
  720,
  6610
);

export const EXTENDED_BACKGROUND_BLOCKS: readonly BlockDefinition[] = generateFolderBlocks(
  'backgrounds',
  'background',
  'none',
  BACKGROUND_ARCHETYPES,
  680,
  8060
);
