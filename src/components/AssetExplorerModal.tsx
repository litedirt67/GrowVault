import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Folder,
  FolderOpen,
  Plus,
  Search,
  Sprout,
  X,
} from 'lucide-react';
import {
  ALL_BLOCKS,
  ALL_ITEMS,
  ALL_SEEDS,
  BLOCK_FOLDERS,
  getBlock,
  getBlockIdForSeed,
  getSeedIdForBlock,
  type BlockDefinition,
  type BlockFolder,
} from '../assets/blocks/index';
import { MAX_STACK_BACKPACK, MAX_STACK_VAULT } from '../game/inventory';
import { canGiveItems } from '../game/roles';
import { getItemRarityStyle } from '../game/rarity';
import { BlockIcon } from './BlockIcon';
import type { HudSnapshot, Role } from '../game/types';

interface AssetExplorerModalProps {
  role: Role;
  hud: HudSnapshot;
  onClose: () => void;
  onGiveBlock: (blockId: number, amount: number) => void;
}

const PAGE_SIZE = 72;

export function AssetExplorerModal({
  role,
  hud,
  onClose,
  onGiveBlock,
}: AssetExplorerModalProps) {
  const [selectedFolder, setSelectedFolder] = useState<BlockFolder>('terrain');
  const [itemMode, setItemMode] = useState<'blocks' | 'seeds'>('blocks');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);

  const currentFolder =
    BLOCK_FOLDERS.find((f) => f.id === selectedFolder) ?? BLOCK_FOLDERS[0];

  const folderSeedCounts = useMemo(() => {
    const counts = new Map<BlockFolder, number>();
    for (const s of ALL_SEEDS) {
      counts.set(s.folder, (counts.get(s.folder) ?? 0) + 1);
    }
    return counts;
  }, []);

  const visibleItems = useMemo(() => {
    const rawQ = query.trim().toLowerCase();
    const aliasMap: Record<string, string> = {
      bgl: 'blue_gem_lock',
      dl: 'diamond_lock',
      wl: 'world_lock',
      mag: 'magplant_5000',
      magplant: 'magplant_5000',
    };
    const q = aliasMap[rawQ] ?? rawQ;
    if (!q) {
      return itemMode === 'blocks'
        ? currentFolder.blocks
        : ALL_SEEDS.filter((s) => s.folder === selectedFolder);
    }
    return ALL_ITEMS.filter(
      (b) =>
        String(b.id) === q ||
        b.code.toLowerCase().includes(q) ||
        b.name.toLowerCase().includes(q)
    );
  }, [itemMode, query, currentFolder.blocks, selectedFolder]);

  const totalPages = Math.max(1, Math.ceil(visibleItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);

  useEffect(() => {
    setPage(0);
  }, [selectedFolder, itemMode, query]);

  const pagedItems = useMemo(() => {
    const start = safePage * PAGE_SIZE;
    return visibleItems.slice(start, start + PAGE_SIZE);
  }, [visibleItems, safePage]);

  const [selectedBlock, setSelectedBlock] = useState<BlockDefinition>(
    currentFolder.blocks[0]
  );

  useEffect(() => {
    if (visibleItems.length > 0 && !visibleItems.some((b) => b.id === selectedBlock?.id)) {
      setSelectedBlock(visibleItems[0]);
    }
  }, [visibleItems, selectedBlock]);

  const pairedItem = useMemo(() => {
    if (selectedBlock.isSeed) {
      const parentId = getBlockIdForSeed(selectedBlock.id);
      return parentId !== null ? getBlock(parentId) ?? null : null;
    }
    if (selectedBlock.isLock) return null;
    const sid = getSeedIdForBlock(selectedBlock.id);
    return sid !== null ? getBlock(sid) ?? null : null;
  }, [selectedBlock]);

  const isItemsDatEvenOdd = useMemo(() => {
    if (!pairedItem) return false;
    const bId = selectedBlock.isSeed ? pairedItem.id : selectedBlock.id;
    const sId = selectedBlock.isSeed ? selectedBlock.id : pairedItem.id;
    return bId >= 3000 && sId === bId + 1;
  }, [selectedBlock, pairedItem]);

  const handleJumpToPaired = () => {
    if (!pairedItem) return;
    setSelectedBlock(pairedItem);
    setItemMode(pairedItem.isSeed ? 'seeds' : 'blocks');
    setSelectedFolder(pairedItem.folder);
    setQuery('');
  };

  const allowGive = canGiveItems(role);
  const savings =
    hud.rawBytes > 0 ? Math.max(0, Math.round((1 - hud.rleBytes / hud.rawBytes) * 100)) : 0;
  const selRarity = getItemRarityStyle(selectedBlock.rarity);

  return (
    <div
      className="fixed inset-0 z-30 bg-[rgba(4,16,24,0.74)] flex items-center justify-center p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="asset-modal-title"
    >
      <div className="gt-dialog w-full max-w-5xl max-h-[88vh] rounded-lg flex flex-col overflow-hidden">
        {/* Classic Growtopia Header */}
        <div className="gt-header px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="asset-modal-title"
              className="font-display font-black text-base sm:text-xl text-[#FFE66D] gt-title-stroke truncate"
            >
              items.dat Catalog ({ALL_ITEMS.length.toLocaleString('id-ID')} Item)
            </h2>
            <p className="text-[11px] text-[#CFF4FF] font-mono-num gv-text-stroke truncate">
              {ALL_BLOCKS.length.toLocaleString('id-ID')} blok + {ALL_SEEDS.length.toLocaleString('id-ID')} seed · Inventory {MAX_STACK_BACKPACK}/slot · Vault {MAX_STACK_VAULT.toLocaleString('id-ID')}/slot · RLE hemat {savings}%
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Folder Aset Blok"
            className="gt-btn-red w-8 h-8 rounded flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 stroke-[3]" />
          </button>
        </div>

        {/* 3-Column Asset Storage Explorer */}
        <div className="flex-1 overflow-hidden flex flex-col md:flex-row">
          {/* Folder Tree Sidebar */}
          <div className="w-full md:w-56 border-b-2 md:border-b-0 md:border-r-2 border-[#071924] bg-[rgba(10,36,52,0.88)] p-3 space-y-1 overflow-x-auto md:overflow-y-auto flex md:flex-col gap-1 shrink-0">
            <div className="hidden md:flex gap-1 mb-2">
              <button
                type="button"
                onClick={() => {
                  setItemMode('blocks');
                  setSelectedBlock(currentFolder.blocks[0]);
                }}
                className={`flex-1 py-1.5 rounded text-[11px] font-bold cursor-pointer ${
                  itemMode === 'blocks' ? 'gt-btn-orange' : 'gt-slot text-[#CFF4FF]'
                }`}
              >
                Blok ({ALL_BLOCKS.length.toLocaleString('id-ID')})
              </button>
              <button
                type="button"
                onClick={() => {
                  setItemMode('seeds');
                  const first = ALL_SEEDS.find((s) => s.folder === selectedFolder) ?? ALL_SEEDS[0];
                  if (first) setSelectedBlock(first);
                }}
                className={`flex-1 py-1.5 rounded text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                  itemMode === 'seeds' ? 'gt-btn-green' : 'gt-slot text-[#CFF4FF]'
                }`}
              >
                <Sprout className="w-3 h-3" />
                Seed ({ALL_SEEDS.length.toLocaleString('id-ID')})
              </button>
            </div>
            <div className="hidden md:block text-[11px] font-mono-num text-[#7CE2F7] px-2 pb-1">
              src/assets/blocks/
            </div>
            {BLOCK_FOLDERS.map((folder) => {
              const active = folder.id === selectedFolder;
              const count =
                itemMode === 'blocks'
                  ? folder.blocks.length
                  : folderSeedCounts.get(folder.id) ?? 0;
              return (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => {
                    setSelectedFolder(folder.id);
                    const next =
                      itemMode === 'blocks'
                        ? folder.blocks[0]
                        : ALL_SEEDS.find((s) => s.folder === folder.id) ?? folder.blocks[0];
                    if (next) setSelectedBlock(next);
                  }}
                  className={`px-2.5 py-2 rounded-md text-left text-xs font-medium flex items-center justify-between gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#286B8B] text-[#FEF08A] border border-[#7CE2F7]/70'
                      : 'text-[#C6ECF8] hover:bg-[#16445C]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {active ? (
                      <FolderOpen className="w-4 h-4 text-[#F5B82E] shrink-0" />
                    ) : (
                      <Folder className="w-4 h-4 text-[#6EE7B7] shrink-0" />
                    )}
                    <span>{folder.id}/</span>
                  </span>
                  <span className="font-mono-num text-[11px] text-[#9DD6EC]">
                    {count.toLocaleString('id-ID')}
                  </span>
                </button>
              );
            })}

            <div className="hidden md:block pt-3 mt-3 border-t border-[#7CE2F7]/25 px-2 space-y-1.5 text-[11px] text-[#B3DFEE]">
              <div className="font-semibold text-[#FEF08A]">Standar items.dat</div>
              <p className="leading-relaxed">
                Blok #3000–#9398 memakai <span className="text-[#FFE66D] font-mono-num">ID Genap</span> dengan seed tepat <span className="text-[#86EFAC] font-mono-num">ID Ganjil (+1)</span>. Sprite di-cache lazy &amp; halaman dipaginasi 72/page agar tetap 60fps.
              </p>
              <div className="text-[10px] font-mono-num text-[#7CE2F7] pt-0.5">
                Inventory: {MAX_STACK_BACKPACK}/slot · Vault/Chest: {MAX_STACK_VAULT.toLocaleString('id-ID')}/slot · Locks: non-seed
              </div>
            </div>
          </div>

          {/* Folder Block / Seed Grid */}
          <div className="flex-1 overflow-y-auto gv-scroll p-3.5 space-y-3 flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <div className="font-mono-num text-xs text-[#6EE7B7]">
                  {query.trim()
                    ? `Pencarian global (${visibleItems.length.toLocaleString('id-ID')})`
                    : `${currentFolder.directory} (${visibleItems.length.toLocaleString('id-ID')})`}
                </div>
                <p className="text-[11px] text-[#C6ECF8] truncate">{currentFolder.description}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setItemMode((m) => (m === 'blocks' ? 'seeds' : 'blocks'))}
                  className="md:hidden gt-btn-green px-2.5 py-1.5 rounded text-[11px] font-bold cursor-pointer"
                >
                  {itemMode === 'blocks'
                    ? `Seed (${ALL_SEEDS.length.toLocaleString('id-ID')})`
                    : `Blok (${ALL_BLOCKS.length.toLocaleString('id-ID')})`}
                </button>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#7CE2F7] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Cari nama / ID..."
                    aria-label="Cari blok atau seed"
                    className="gt-input pl-8 pr-2.5 py-1.5 rounded-md text-xs w-44"
                  />
                </div>
              </div>
            </div>

            {visibleItems.length === 0 ? (
              <div className="gt-subpanel rounded-lg p-6 text-center text-xs text-[#BEEBF8]">
                {itemMode === 'seeds' && selectedFolder === 'locks' && !query.trim()
                  ? 'Blok Lock tidak memiliki seed (sama seperti Growtopia asli — tidak bisa di-farm & 0 gem drop!).'
                  : 'Tidak ada item yang cocok dengan pencarian.'}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {pagedItems.map((block) => {
                    const isSelected = selectedBlock.id === block.id;
                    const rarity = getItemRarityStyle(block.rarity);
                    return (
                      <button
                        key={block.id}
                        type="button"
                        onClick={() => setSelectedBlock(block)}
                        className={`p-2 rounded-lg flex items-center gap-2.5 text-left cursor-pointer transition-colors ${
                          isSelected ? 'gt-slot-active' : 'gt-slot'
                        }`}
                      >
                        <div
                          className="w-9 h-9 rounded flex items-center justify-center shrink-0 border-2"
                          style={{
                            borderColor: rarity.borderColor,
                            backgroundColor: rarity.badgeBg,
                            boxShadow: `0 0 6px ${rarity.glowColor}`,
                          }}
                        >
                          <BlockIcon blockId={block.id} size={26} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#FFF7E1] truncate">
                            {block.name}
                          </div>
                          <div
                            className="text-[10px] font-mono-num truncate"
                            style={{ color: rarity.textColor }}
                          >
                            #{block.id} · R{block.rarity} ({rarity.label})
                            {block.isDoor
                              ? ' · Door'
                              : block.isLock
                              ? ' · Lock'
                              : block.isFarmable
                              ? ' · Farm'
                              : ''}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {totalPages > 1 && (
                  <div className="gt-subpanel rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs shrink-0 mt-auto">
                    <button
                      type="button"
                      disabled={safePage === 0}
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      className={`px-2.5 py-1 rounded font-bold flex items-center gap-1 ${
                        safePage === 0
                          ? 'bg-[#102F42] text-[#5C8397] border border-[#071924] cursor-not-allowed'
                          : 'gt-btn-orange cursor-pointer'
                      }`}
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Prev</span>
                    </button>
                    <span className="font-mono-num text-[11px] text-[#E6F8FF]">
                      Halaman <strong className="text-[#FFE66D]">{safePage + 1}</strong> / {totalPages} ·{' '}
                      {safePage * PAGE_SIZE + 1}–
                      {Math.min((safePage + 1) * PAGE_SIZE, visibleItems.length)} dari{' '}
                      {visibleItems.length.toLocaleString('id-ID')}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages - 1}
                      onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                      className={`px-2.5 py-1 rounded font-bold flex items-center gap-1 ${
                        safePage >= totalPages - 1
                          ? 'bg-[#102F42] text-[#5C8397] border border-[#071924] cursor-not-allowed'
                          : 'gt-btn-orange cursor-pointer'
                      }`}
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Asset Metadata Inspector */}
          <div className="w-full md:w-72 border-t-2 md:border-t-0 md:border-l-2 border-[#071924] bg-[rgba(10,36,52,0.92)] p-4 flex flex-col justify-between gap-4 shrink-0 overflow-y-auto gv-scroll">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div
                  className="w-16 h-16 rounded-xl flex items-center justify-center border-2 shrink-0"
                  style={{
                    borderColor: selRarity.borderColor,
                    backgroundColor: selRarity.badgeBg,
                    boxShadow: `0 0 10px ${selRarity.glowColor}`,
                  }}
                >
                  <BlockIcon blockId={selectedBlock.id} size={44} />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display font-bold text-base text-[#FFF3D1] truncate">
                    {selectedBlock.name}
                  </h3>
                  <div className="font-mono-num text-[11px]" style={{ color: selRarity.textColor }}>
                    ID #{selectedBlock.id} · {selRarity.label} (R{selectedBlock.rarity})
                  </div>
                </div>
              </div>

              {/* Authentic Growtopia items.dat Block <-> Paired Seed Card */}
              {pairedItem ? (
                <div className="gt-subpanel rounded-lg p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono-num">
                    <span className="text-[#FFE66D] font-bold">
                      {isItemsDatEvenOdd ? 'items.dat Genap/Ganjil (+1)' : 'Pasangan Blok & Seed'}
                    </span>
                    <span className="text-[#86EFAC]">
                      {selectedBlock.isSeed
                        ? `Blok #${pairedItem.id} -> Seed #${selectedBlock.id}`
                        : `Blok #${selectedBlock.id} -> Seed #${pairedItem.id}`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleJumpToPaired}
                    className="w-full gt-btn-green py-1.5 px-2.5 rounded text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      Buka {pairedItem.isSeed ? 'Seed' : 'Blok'} Pasangan (#{pairedItem.id})
                    </span>
                  </button>
                </div>
              ) : selectedBlock.isLock ? (
                <div className="gt-subpanel rounded-lg p-2 text-[10px] text-[#FDE68A] font-medium">
                  Non-seed: Lock tidak memiliki seed &amp; selalu drop 0 gem (standar Growtopia).
                </div>
              ) : null}

              <div className="gt-subpanel rounded p-2 font-mono-num text-[10px] text-[#7DD3FC] break-all">
                {selectedBlock.assetPath}
              </div>

              <p className="text-xs text-[#C6D8E2] leading-relaxed">
                {selectedBlock.description}
              </p>

              <dl className="grid grid-cols-2 gap-y-2 gap-x-3 text-xs border-t border-[#1E4154] pt-3">
                <div>
                  <dt className="text-[10px] text-[#88A5B5]">Layer</dt>
                  <dd className="text-[#F3EAD8] capitalize">{selectedBlock.layer}</dd>
                </div>
                <div>
                  <dt className="text-[10px] text-[#88A5B5]">Collision</dt>
                  <dd className="text-[#F3EAD8] capitalize">{selectedBlock.collision}</dd>
                </div>
                <div>
                  <dt className="text-[10px] text-[#88A5B5]">Hardness</dt>
                  <dd className="font-mono-num text-[#F3EAD8]">
                    {Number.isFinite(selectedBlock.hardness) ? selectedBlock.hardness : 'Tak terbatas'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-[#88A5B5]">Rarity</dt>
                  <dd className="font-mono-num text-[#FDE68A]">{selectedBlock.rarity}</dd>
                </div>
                <div>
                  <dt className="text-[10px] text-[#88A5B5]">Stack Bag / Vault</dt>
                  <dd className="font-mono-num text-[#F3EAD8]">
                    {MAX_STACK_BACKPACK} / {MAX_STACK_VAULT.toLocaleString('id-ID')}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-[#88A5B5]">Drop Gem</dt>
                  <dd className="font-mono-num text-[#6EE7B7]">
                    {selectedBlock.gemRange[0]}–{selectedBlock.gemRange[1]}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="border-t border-[#1E4154] pt-3 space-y-2">
              {allowGive ? (
                <>
                  <div className="text-[11px] text-[#6EE7B7] font-medium">
                    Akses Admin/Owner: Spawn Item
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onGiveBlock(selectedBlock.id, 10)}
                      className="gt-btn-green py-2 rounded text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+10</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onGiveBlock(selectedBlock.id, 50)}
                      className="gt-btn-orange py-2 rounded text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+50</span>
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-[11px] text-[#9EB7C5] leading-snug">
                  Login sebagai <span className="text-[#FDE68A] font-semibold">Admin / Owner</span> di menu Keamanan [K] untuk spawn blok langsung atau gunakan{' '}
                  <span className="font-mono-num">/give {selectedBlock.code} 10</span>.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
