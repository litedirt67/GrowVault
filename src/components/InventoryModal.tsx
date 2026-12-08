import { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Backpack,
  Package,
  Palette,
  Search,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BLOCK_FOLDERS,
  getBlock,
  SPLICE_RECIPES,
  type BlockFolder,
} from '../assets/blocks/index';
import {
  getItemCount,
  MAX_BACKPACK_SLOTS,
  MAX_STACK_BACKPACK,
  MAX_STACK_VAULT,
  sortBackpack,
  type InventorySortMode,
} from '../game/inventory';
import {
  AVATAR_COLOR_PRESETS,
  SHOP_OFFERS,
  type AvatarAccessory,
  type LockConversionKind,
} from '../game/shop';
import type { InventorySlot, StorageSlot } from '../game/types';
import { BlockIcon } from './BlockIcon';

export type InventoryTabKey = 'backpack' | 'vault' | 'splice' | 'shop' | 'avatar';

interface InventoryModalProps {
  backpack: InventorySlot[];
  vault: StorageSlot[];
  gems: number;
  selectedBlockId: number | null;
  initialTab?: InventoryTabKey;
  avatarColor: string;
  avatarAccessory: AvatarAccessory;
  onClose: () => void;
  onEquipBlock: (blockId: number) => void;
  onPinToHotbar: (blockId: number) => void;
  onDeposit: (blockId: number, amount: number) => void;
  onWithdraw: (blockId: number, amount: number) => void;
  onSortBackpack: (mode: InventorySortMode) => void;
  onCraftSplice: (recipeId: string) => void;
  onBuyOffer: (offerId: string) => void;
  onConvertLock: (kind: LockConversionKind) => void;
  onChangeAvatarColor: (hex: string) => void;
  onChangeAvatarAccessory: (acc: AvatarAccessory) => void;
}

type TabKey = InventoryTabKey;

export function InventoryModal({
  backpack,
  vault,
  gems,
  selectedBlockId,
  initialTab = 'backpack',
  avatarColor,
  avatarAccessory,
  onClose,
  onEquipBlock,
  onPinToHotbar,
  onDeposit,
  onWithdraw,
  onSortBackpack,
  onCraftSplice,
  onBuyOffer,
  onConvertLock,
  onChangeAvatarColor,
  onChangeAvatarAccessory,
}: InventoryModalProps) {
  const [tab, setTab] = useState<TabKey>(initialTab);
  const [folderFilter, setFolderFilter] = useState<BlockFolder | 'all'>('all');
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<InventorySortMode>('folder');
  const [activeId, setActiveId] = useState<number | null>(
    selectedBlockId ?? backpack[0]?.blockId ?? null
  );

  const filteredBackpack = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortBackpack(backpack, sortMode).filter((slot) => {
      const def = getBlock(slot.blockId);
      if (!def) return false;
      if (folderFilter !== 'all' && def.folder !== folderFilter) return false;
      if (q && !def.name.toLowerCase().includes(q) && !def.code.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [backpack, folderFilter, search, sortMode]);

  const filteredVault = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vault
      .filter((slot) => {
        const def = getBlock(slot.blockId);
        if (!def) return false;
        if (folderFilter !== 'all' && slot.folder !== folderFilter) return false;
        if (q && !def.name.toLowerCase().includes(q) && !def.code.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.count - a.count);
  }, [vault, folderFilter, search]);

  const totalBackpackItems = useMemo(
    () => backpack.reduce((sum, s) => sum + s.count, 0),
    [backpack]
  );
  const totalVaultItems = useMemo(
    () => vault.reduce((sum, s) => sum + s.count, 0),
    [vault]
  );

  const activeDef = activeId ? getBlock(activeId) : null;
  const activeInBag = activeId ? getItemCount(backpack, activeId) : 0;
  const activeInVault = activeId ? vault.find((v) => v.blockId === activeId)?.count ?? 0 : 0;

  return (
    <div
      className="fixed inset-0 z-30 bg-[rgba(6,16,23,0.74)] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inv-modal-title"
    >
      <div className="gv-surface w-full max-w-4xl max-h-[88vh] rounded-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b-2 border-[#08141C] flex items-center justify-between gap-4 bg-[#173546]">
          <div>
            <h2 id="inv-modal-title" className="font-display font-extrabold text-lg sm:text-xl text-[#FFF3D1]">
              Inventory &amp; Vault Storage
            </h2>
            <p className="text-xs text-[#9EB7C5] font-mono-num">
              Backpack {backpack.length}/{MAX_BACKPACK_SLOTS} slot ({totalBackpackItems} item) · Vault {vault.length} tipe ({totalVaultItems} item)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Inventory"
            className="gv-btn-slate w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Tabs + Filter Toolbar */}
        <div className="px-5 py-3 border-b border-[#08141C] flex flex-wrap items-center justify-between gap-3 bg-[#122A38]">
          <div className="flex items-center gap-1 p-1 bg-[#0B1B24] rounded-lg border border-[#08141C]">
            <button
              type="button"
              onClick={() => setTab('backpack')}
              className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                tab === 'backpack'
                  ? 'bg-[#F5B82E] text-[#1F1403]'
                  : 'text-[#B4CBD7] hover:text-white'
              }`}
            >
              <Backpack className="w-3.5 h-3.5" />
              <span>Backpack</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('vault')}
              className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                tab === 'vault'
                  ? 'bg-[#F5B82E] text-[#1F1403]'
                  : 'text-[#B4CBD7] hover:text-white'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Vault Storage</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('splice')}
              className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                tab === 'splice'
                  ? 'bg-[#F5B82E] text-[#1F1403]'
                  : 'text-[#B4CBD7] hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Splice</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('shop')}
              className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                tab === 'shop'
                  ? 'bg-[#10B981] text-[#052319]'
                  : 'text-[#B4CBD7] hover:text-white'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Toko Gem</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('avatar')}
              className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                tab === 'avatar'
                  ? 'bg-[#F5B82E] text-[#1F1403]'
                  : 'text-[#B4CBD7] hover:text-white'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Avatar</span>
            </button>
          </div>

          {(tab === 'backpack' || tab === 'vault') && (
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#7E9EB0] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari blok..."
                  aria-label="Cari blok di inventory"
                  className="bg-[#0B1B24] border border-[#24495E] rounded-md pl-8 pr-3 py-1.5 text-xs text-[#F3EAD8] placeholder-[#6F8F9F] focus:outline-none focus:border-[#F5B82E] w-40"
                />
              </div>

              {tab === 'backpack' && (
                <select
                  value={sortMode}
                  aria-label="Urutkan backpack"
                  onChange={(e) => {
                    const next = e.target.value as InventorySortMode;
                    setSortMode(next);
                    onSortBackpack(next);
                  }}
                  className="bg-[#0B1B24] border border-[#24495E] rounded-md px-2.5 py-1.5 text-xs text-[#F3EAD8] focus:outline-none focus:border-[#F5B82E]"
                >
                  <option value="folder">Urut: Folder</option>
                  <option value="rarity">Urut: Rarity</option>
                  <option value="count">Urut: Jumlah</option>
                  <option value="name">Urut: Nama</option>
                </select>
              )}
            </div>
          )}
        </div>

        {/* Folder Filter Bar (interactive segmented controls) */}
        {(tab === 'backpack' || tab === 'vault') && (
          <div className="px-5 py-2 border-b border-[#08141C] flex items-center gap-1.5 overflow-x-auto bg-[#0F2430]">
            <button
              type="button"
              onClick={() => setFolderFilter('all')}
              className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                folderFilter === 'all'
                  ? 'bg-[#28536B] text-[#FFF3D1]'
                  : 'text-[#9EB7C5] hover:text-white'
              }`}
            >
              Semua Folder
            </button>
            {BLOCK_FOLDERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFolderFilter(f.id)}
                className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                  folderFilter === f.id
                    ? 'bg-[#28536B] text-[#FFF3D1]'
                    : 'text-[#9EB7C5] hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-hidden flex flex-col md:flex-row">
          {tab === 'shop' ? (
            <div className="flex-1 overflow-y-auto gv-scroll p-5 space-y-5">
              {/* Header Balance + WL/DL/BGL Exchange */}
              <div className="gv-surface-deep rounded-lg p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div>
                  <div className="text-[11px] text-[#8DA9B8] font-semibold">Saldo Aktif</div>
                  <div className="font-mono-num font-extrabold text-2xl text-[#6EE7B7]">
                    {Math.round(gems).toLocaleString('id-ID')} Gems
                  </div>
                  <div className="text-[11px] text-[#9EB7C5] font-mono-num mt-0.5">
                    WL: {getItemCount(backpack, 23)} · DL: {getItemCount(backpack, 24)} · BGL: {getItemCount(backpack, 55)}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="text-[11px] text-[#D6E6EE] font-semibold flex items-center gap-1.5">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[#F5B82E]" />
                    <span>Konversi Cepat Lock (100 WL = 1 DL · 100 DL = 1 BGL)</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={getItemCount(backpack, 23) < 100}
                      onClick={() => onConvertLock('wl_to_dl')}
                      className="gv-btn-slate px-2.5 py-1.5 rounded text-[11px] font-mono-num font-semibold cursor-pointer disabled:opacity-45"
                    >
                      100 WL → 1 DL
                    </button>
                    <button
                      type="button"
                      disabled={getItemCount(backpack, 24) < 1}
                      onClick={() => onConvertLock('dl_to_wl')}
                      className="gv-btn-slate px-2.5 py-1.5 rounded text-[11px] font-mono-num font-semibold cursor-pointer disabled:opacity-45"
                    >
                      1 DL → 100 WL
                    </button>
                    <button
                      type="button"
                      disabled={getItemCount(backpack, 24) < 100}
                      onClick={() => onConvertLock('dl_to_bgl')}
                      className="gv-btn-slate px-2.5 py-1.5 rounded text-[11px] font-mono-num font-semibold cursor-pointer disabled:opacity-45"
                    >
                      100 DL → 1 BGL
                    </button>
                    <button
                      type="button"
                      disabled={getItemCount(backpack, 55) < 1}
                      onClick={() => onConvertLock('bgl_to_dl')}
                      className="gv-btn-slate px-2.5 py-1.5 rounded text-[11px] font-mono-num font-semibold cursor-pointer disabled:opacity-45"
                    >
                      1 BGL → 100 DL
                    </button>
                  </div>
                </div>
              </div>

              {/* Shop Packs Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {SHOP_OFFERS.map((offer) => {
                  const canAfford = gems >= offer.costGems;
                  return (
                    <div
                      key={offer.id}
                      className="gv-surface-deep rounded-lg p-3.5 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 bg-[#09161E] border border-[#1E4154] rounded-lg flex items-center justify-center shrink-0">
                            <BlockIcon blockId={offer.iconBlockId} size={30} />
                          </div>
                          <div className="min-w-0">
                            <div className="font-display font-bold text-sm text-[#FFF3D1] truncate">
                              {offer.name}
                            </div>
                            <div className="font-mono-num text-xs font-bold text-[#6EE7B7]">
                              {offer.costGems.toLocaleString('id-ID')} Gems
                            </div>
                          </div>
                        </div>
                        <p className="text-[11px] text-[#A9C2CF] leading-snug">{offer.description}</p>
                        <div className="text-[11px] text-[#D6E6EE] font-mono-num">
                          {offer.grants
                            .map((g) => `${g.count}× ${getBlock(g.blockId)?.name ?? `#${g.blockId}`}`)
                            .join(' · ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onBuyOffer(offer.id)}
                        className={`w-full py-2 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-45 ${
                          canAfford ? 'gv-btn-emerald' : 'gv-btn-slate'
                        }`}
                      >
                        {canAfford ? `Beli ${offer.name}` : 'Gems Kurang'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : tab === 'avatar' ? (
            <div className="flex-1 overflow-y-auto gv-scroll p-5 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="gv-surface-deep rounded-lg p-4 space-y-3">
                  <div>
                    <h3 className="font-display font-bold text-sm text-[#FFF3D1]">
                      Warna Baju Karakter
                    </h3>
                    <p className="text-xs text-[#9EB7C5]">
                      Tersimpan otomatis saat login Google (atau lewat command <span className="font-mono-num text-[#FDE68A]">/skin emerald</span>).
                    </p>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {AVATAR_COLOR_PRESETS.map((preset) => {
                      const active = avatarColor.toLowerCase() === preset.hex.toLowerCase();
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onChangeAvatarColor(preset.hex)}
                          className={`p-2.5 rounded-lg border-2 flex items-center gap-2.5 cursor-pointer text-left ${
                            active
                              ? 'bg-[#28536B] border-[#F5B82E]'
                              : 'bg-[#0B1B24] border-[#08141C] hover:bg-[#173546]'
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded border border-black/50 shrink-0"
                            style={{ backgroundColor: preset.hex }}
                            aria-hidden="true"
                          />
                          <span className="text-xs font-semibold text-[#FFF3D1]">{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="gv-surface-deep rounded-lg p-4 space-y-3">
                  <div>
                    <h3 className="font-display font-bold text-sm text-[#FFF3D1]">
                      Aksesori Sayap &amp; Halo
                    </h3>
                    <p className="text-xs text-[#9EB7C5]">
                      Tampilkan sayap animasi atau halo zamrud langsung pada sprite karaktermu.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'none', label: 'Polos', desc: 'Tampilan klasik tanpa aksesori.' },
                        { id: 'angel_wings', label: 'Angel Wings', desc: 'Sayap putih klasik mengepak.' },
                        { id: 'gold_wings', label: 'Golden Wings', desc: 'Sayap emas berkilau khas elite.' },
                        { id: 'emerald_halo', label: 'Emerald Halo', desc: 'Lingkaran cahaya zamrud melayang.' },
                      ] as const
                    ).map((item) => {
                      const active = avatarAccessory === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onChangeAvatarAccessory(item.id)}
                          className={`p-3 rounded-lg border-2 text-left cursor-pointer ${
                            active
                              ? 'bg-[#28536B] border-[#F5B82E]'
                              : 'bg-[#0B1B24] border-[#08141C] hover:bg-[#173546]'
                          }`}
                        >
                          <div className="text-xs font-bold text-[#FFF3D1]">{item.label}</div>
                          <div className="text-[11px] text-[#9EB7C5] mt-0.5">{item.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : tab === 'splice' ? (
            <div className="flex-1 overflow-y-auto gv-scroll p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
              {SPLICE_RECIPES.map((r) => {
                const defA = getBlock(r.inputA);
                const defB = getBlock(r.inputB);
                const out = getBlock(r.outputId);
                const haveA = getItemCount(backpack, r.inputA);
                const haveB = getItemCount(backpack, r.inputB);
                const canCraft = haveA >= r.countA && haveB >= r.countB;

                return (
                  <div
                    key={r.id}
                    className="gv-surface-deep rounded-lg p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <div className="text-center">
                          <div className="w-9 h-9 bg-[#153140] border border-[#08141C] rounded flex items-center justify-center">
                            <BlockIcon blockId={r.inputA} size={22} />
                          </div>
                          <span
                            className={`font-mono-num text-[10px] ${
                              haveA >= r.countA ? 'text-[#6EE7B7]' : 'text-[#FCA5A5]'
                            }`}
                          >
                            {haveA}/{r.countA}
                          </span>
                        </div>
                        <span className="text-[#88A5B5] text-xs font-bold">+</span>
                        <div className="text-center">
                          <div className="w-9 h-9 bg-[#153140] border border-[#08141C] rounded flex items-center justify-center">
                            <BlockIcon blockId={r.inputB} size={22} />
                          </div>
                          <span
                            className={`font-mono-num text-[10px] ${
                              haveB >= r.countB ? 'text-[#6EE7B7]' : 'text-[#FCA5A5]'
                            }`}
                          >
                            {haveB}/{r.countB}
                          </span>
                        </div>
                        <span className="text-[#F5B82E] text-xs font-bold">=</span>
                        <div className="text-center">
                          <div className="w-10 h-10 bg-[#204558] border border-[#F5B82E] rounded flex items-center justify-center">
                            <BlockIcon blockId={r.outputId} size={26} />
                          </div>
                          <span className="font-mono-num text-[10px] text-[#FDE68A]">
                            x{r.outputCount}
                          </span>
                        </div>
                      </div>

                      <div className="min-w-0 ml-1">
                        <div className="font-semibold text-sm text-[#FFF3D1] truncate">
                          {out?.name ?? r.label}
                        </div>
                        <div className="text-[11px] text-[#9EB7C5] truncate">
                          {defA?.name} + {defB?.name}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!canCraft}
                      onClick={() => onCraftSplice(r.id)}
                      className={`px-3 py-1.5 rounded text-xs font-bold shrink-0 whitespace-nowrap ${
                        canCraft
                          ? 'gv-btn-emerald cursor-pointer'
                          : 'bg-[#192F3B] text-[#66808F] border border-[#08141C] cursor-not-allowed'
                      }`}
                    >
                      Splice
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <>
              {/* Item Grid */}
              <div className="flex-1 overflow-y-auto gv-scroll p-4">
                {(tab === 'backpack' ? filteredBackpack : filteredVault).length === 0 ? (
                  <div className="h-44 flex flex-col items-center justify-center text-center text-sm text-[#8CA7B6]">
                    <p>Tidak ada blok di kategori ini.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                    {(tab === 'backpack' ? filteredBackpack : filteredVault).map((slot) => {
                      const def = getBlock(slot.blockId);
                      const isActive = activeId === slot.blockId;
                      return (
                        <button
                          key={slot.blockId}
                          type="button"
                          onClick={() => setActiveId(slot.blockId)}
                          onDoubleClick={() => {
                            if (tab === 'backpack') {
                              onEquipBlock(slot.blockId);
                              onClose();
                            }
                          }}
                          className={`p-2 rounded-lg border-2 flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-[#28536B] border-[#F5B82E]'
                              : 'bg-[#0F2430] border-[#08141C] hover:bg-[#193849]'
                          }`}
                        >
                          <BlockIcon blockId={slot.blockId} size={30} />
                          <span className="text-[10px] text-[#E2EDF2] font-medium truncate w-full text-center">
                            {def?.name ?? `#${slot.blockId}`}
                          </span>
                          <span className="font-mono-num text-[11px] font-bold text-[#FDE68A]">
                            {slot.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Inspector & Transfer Actions */}
              <div className="w-full md:w-72 border-t-2 md:border-t-0 md:border-l-2 border-[#08141C] bg-[#102532] p-4 flex flex-col justify-between gap-4 shrink-0">
                {activeDef ? (
                  <>
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="w-14 h-14 gv-surface-deep rounded-lg flex items-center justify-center">
                          <BlockIcon blockId={activeDef.id} size={40} />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-display font-bold text-base text-[#FFF3D1] truncate">
                            {activeDef.name}
                          </h3>
                          <p className="text-[11px] text-[#9EB7C5] font-mono-num">
                            #{activeDef.id} · {activeDef.code}
                          </p>
                          <p className="text-[11px] text-[#7CE08A]">
                            {activeDef.folder}/ · Rarity {activeDef.rarity}
                          </p>
                        </div>
                      </div>

                      <p className="text-xs text-[#C6D8E2] leading-relaxed">
                        {activeDef.description}
                      </p>

                      <div className="border-t border-[#1E4154] pt-2.5 grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <div className="text-[#88A5B5] text-[11px]">Di Backpack</div>
                          <div className="font-mono-num font-bold text-[#FFF3D1]">
                            {activeInBag} / {MAX_STACK_BACKPACK}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#88A5B5] text-[11px]">Di Vault</div>
                          <div className="font-mono-num font-bold text-[#6EE7B7]">
                            {activeInVault} / {MAX_STACK_VAULT}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#88A5B5] text-[11px]">Hardness</div>
                          <div className="font-mono-num text-[#E2EDF2]">
                            {Number.isFinite(activeDef.hardness) ? `${activeDef.hardness} pukulan` : 'Kebal'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#88A5B5] text-[11px]">Drop Gem</div>
                          <div className="font-mono-num text-[#E2EDF2]">
                            {activeDef.gemRange[0]}–{activeDef.gemRange[1]}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {activeInBag > 0 && (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onEquipBlock(activeDef.id);
                              onClose();
                            }}
                            className="gv-btn-gold py-2 px-2.5 rounded text-xs font-bold cursor-pointer"
                          >
                            Pakai Blok
                          </button>
                          <button
                            type="button"
                            onClick={() => onPinToHotbar(activeDef.id)}
                            className="gv-btn-slate py-2 px-2.5 rounded text-xs font-semibold cursor-pointer"
                          >
                            Pin Hotbar #1
                          </button>
                        </div>
                      )}

                      {tab === 'backpack' && activeInBag > 0 && (
                        <div className="space-y-1.5 pt-1 border-t border-[#1E4154]">
                          <div className="text-[11px] text-[#9EB7C5] flex items-center gap-1">
                            <ArrowDownToLine className="w-3 h-3" />
                            <span>Simpan ke Vault Storage</span>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            <button
                              type="button"
                              onClick={() => onDeposit(activeDef.id, 1)}
                              className="gv-btn-slate py-1.5 rounded text-xs font-mono-num cursor-pointer"
                            >
                              +1
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeposit(activeDef.id, 10)}
                              className="gv-btn-slate py-1.5 rounded text-xs font-mono-num cursor-pointer"
                            >
                              +10
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeposit(activeDef.id, activeInBag)}
                              className="gv-btn-emerald py-1.5 rounded text-xs font-semibold cursor-pointer"
                            >
                              Semua
                            </button>
                          </div>
                        </div>
                      )}

                      {tab === 'vault' && activeInVault > 0 && (
                        <div className="space-y-1.5 pt-1 border-t border-[#1E4154]">
                          <div className="text-[11px] text-[#9EB7C5] flex items-center gap-1">
                            <ArrowUpFromLine className="w-3 h-3" />
                            <span>Ambil ke Backpack</span>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            <button
                              type="button"
                              onClick={() => onWithdraw(activeDef.id, 10)}
                              className="gv-btn-slate py-1.5 rounded text-xs font-mono-num cursor-pointer"
                            >
                              10
                            </button>
                            <button
                              type="button"
                              onClick={() => onWithdraw(activeDef.id, 50)}
                              className="gv-btn-slate py-1.5 rounded text-xs font-mono-num cursor-pointer"
                            >
                              50
                            </button>
                            <button
                              type="button"
                              onClick={() => onWithdraw(activeDef.id, Math.min(200, activeInVault))}
                              className="gv-btn-emerald py-1.5 rounded text-xs font-semibold cursor-pointer"
                            >
                              Max
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-[#8CA7B6]">Pilih salah satu blok untuk melihat detail dan transfer.</p>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
