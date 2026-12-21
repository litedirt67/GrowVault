import { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Backpack,
  Check,
  Crown,
  Package,
  Palette,
  Search,
  ShoppingBag,
  Sparkles,
  Sprout,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALL_BLOCKS,
  ALL_SEEDS,
  BLOCK_FOLDERS,
  getBlock,
  getSeedIdForWearable,
  SPLICE_RECIPES,
  type BlockFolder,
} from '../assets/blocks/index';
import { computeTreeGrowDurationMs } from '../game/farming';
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
  computeTrashGemRefund,
  getGearSeedPrice,
  getSupporterUpgradeCost,
  SHOP_OFFERS,
  SUPPORTER_TIERS,
  type AvatarAccessory,
  type LockConversionKind,
} from '../game/shop';
import { getItemRarityStyle } from '../game/rarity';
import type { InventorySlot, Role, StorageSlot, SupporterTier } from '../game/types';
import {
  computeGearBonuses,
  formatWearableStatPills,
  getWearable,
  WEARABLE_CATALOG,
  WEARABLE_SLOT_META,
  type EquippedGear,
  type WearableSlot,
} from '../game/wearables';
import { BlockIcon } from './BlockIcon';
import { GrowtopiaAvatarPreview } from './GrowtopiaAvatarPreview';
import { WearableIcon } from './WearableIcon';

export type InventoryTabKey = 'backpack' | 'vault' | 'splice' | 'shop' | 'avatar';

interface InventoryModalProps {
  backpack: InventorySlot[];
  vault: StorageSlot[];
  gems: number;
  selectedBlockId: number | null;
  initialTab?: InventoryTabKey;
  playerName?: string;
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
  role?: Role;
  supporterTier?: SupporterTier;
  ownedWearables?: string[];
  equippedGear?: EquippedGear;
  onToggleEquipWearable?: (id: string) => void;
  onBuyWearable?: (id: string) => void;
  onBuyGearSeed?: (wearableId: string) => void;
  onBuySupporter?: (tier: 'supporter' | 'super_supporter') => void;
  onDropItem?: (blockId: number, amount: number) => void;
  onTrashItem?: (blockId: number, amount: number) => void;
  onUnlockAllWearables?: () => void;
}

type TabKey = InventoryTabKey;
type ShopCategoryKey = 'all' | 'supporter' | 'packs' | 'gear_seeds' | 'locks';

export function InventoryModal({
  backpack,
  vault,
  gems,
  selectedBlockId,
  initialTab = 'backpack',
  playerName = 'Player',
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
  role = 'player',
  supporterTier = 'none',
  ownedWearables = [],
  equippedGear = {},
  onToggleEquipWearable,
  onBuyWearable,
  onBuyGearSeed,
  onBuySupporter,
  onDropItem,
  onTrashItem,
  onUnlockAllWearables,
}: InventoryModalProps) {
  const [tab, setTab] = useState<TabKey>(initialTab);
  const [folderFilter, setFolderFilter] = useState<BlockFolder | 'all'>('all');
  const [gearSlotFilter, setGearSlotFilter] = useState<WearableSlot | 'all'>('all');
  const [inspectedGearId, setInspectedGearId] = useState<string>(
    equippedGear.hand || WEARABLE_CATALOG[0].id
  );
  const [shopCategory, setShopCategory] = useState<ShopCategoryKey>('all');
  const [shopQuery, setShopQuery] = useState('');
  const [shopGearSlot, setShopGearSlot] = useState<WearableSlot | 'all'>('all');
  const [spliceQuery, setSpliceQuery] = useState('');
  const [actionQty, setActionQty] = useState('1');
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<InventorySortMode>('folder');
  const [activeId, setActiveId] = useState<number | null>(
    selectedBlockId ?? backpack[0]?.blockId ?? null
  );

  const filteredBackpack = useMemo(() => {
    const rawQ = search.trim().toLowerCase();
    const aliasMap: Record<string, string> = {
      bgl: 'blue_gem_lock',
      dl: 'diamond_lock',
      wl: 'world_lock',
      mag: 'magplant_5000',
      magplant: 'magplant_5000',
    };
    const q = aliasMap[rawQ] ?? rawQ;
    return sortBackpack(backpack, sortMode).filter((slot) => {
      const def = getBlock(slot.blockId);
      if (!def) return false;
      if (folderFilter !== 'all' && def.folder !== folderFilter) return false;
      if (
        q &&
        !def.name.toLowerCase().includes(q) &&
        !def.code.toLowerCase().includes(q) &&
        String(def.id) !== q
      ) {
        return false;
      }
      return true;
    });
  }, [backpack, folderFilter, search, sortMode]);

  const filteredVault = useMemo(() => {
    const rawQ = search.trim().toLowerCase();
    const aliasMap: Record<string, string> = {
      bgl: 'blue_gem_lock',
      dl: 'diamond_lock',
      wl: 'world_lock',
      mag: 'magplant_5000',
      magplant: 'magplant_5000',
    };
    const q = aliasMap[rawQ] ?? rawQ;
    return vault
      .filter((slot) => {
        const def = getBlock(slot.blockId);
        if (!def) return false;
        if (folderFilter !== 'all' && slot.folder !== folderFilter) return false;
        if (
          q &&
          !def.name.toLowerCase().includes(q) &&
          !def.code.toLowerCase().includes(q) &&
          String(def.id) !== q
        ) {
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

  const modalTitle =
    tab === 'backpack'
      ? 'Backpack'
      : tab === 'vault'
      ? 'Vault Storage'
      : tab === 'splice'
      ? 'Splice Guide'
      : tab === 'shop'
      ? 'Gem Store'
      : 'Character & Gear';

  return (
    <div
      className="fixed inset-0 z-30 bg-[rgba(4,16,26,0.72)] flex items-center justify-center p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inv-modal-title"
    >
      <div className="gt-dialog w-full max-w-4xl max-h-[89vh] rounded-lg flex flex-col overflow-hidden">
        {/* Classic Growtopia Header */}
        <div className="gt-header px-4 sm:px-5 py-3 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="inv-modal-title"
              className="font-display font-black text-lg sm:text-xl text-[#FFE66D] gt-title-stroke tracking-wide truncate"
            >
              {modalTitle}
            </h2>
            <p className="text-[11px] text-[#CFF4FF] font-mono-num gv-text-stroke truncate">
              Bag {backpack.length}/{MAX_BACKPACK_SLOTS} ({totalBackpackItems}) · Vault {vault.length} tipe ({totalVaultItems}) · {Math.round(gems).toLocaleString('id-ID')} Gems
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Inventory"
            className="gt-btn-red w-8 h-8 rounded flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 stroke-[3]" />
          </button>
        </div>

        {/* Classic Growtopia Beveled Tabs + Filter Toolbar */}
        <div className="px-4 sm:px-5 py-2.5 border-b-2 border-[#071B27] flex flex-wrap items-center justify-between gap-2.5 bg-[rgba(11,44,64,0.72)]">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
            <button
              type="button"
              onClick={() => setTab('backpack')}
              className={`px-3 py-1.5 rounded text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                tab === 'backpack' ? 'gt-btn-orange' : 'gt-slot text-[#DDF6FF] hover:text-white'
              }`}
            >
              <Backpack className="w-3.5 h-3.5" />
              <span>Backpack</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('vault')}
              className={`px-3 py-1.5 rounded text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                tab === 'vault' ? 'gt-btn-orange' : 'gt-slot text-[#DDF6FF] hover:text-white'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Vault Storage</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('splice')}
              className={`px-3 py-1.5 rounded text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                tab === 'splice' ? 'gt-btn-orange' : 'gt-slot text-[#DDF6FF] hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Splice</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('shop')}
              className={`px-3 py-1.5 rounded text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                tab === 'shop' ? 'gt-btn-green' : 'gt-slot text-[#DDF6FF] hover:text-white'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Toko Gem</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('avatar')}
              className={`px-3 py-1.5 rounded text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                tab === 'avatar' ? 'gt-btn-orange' : 'gt-slot text-[#DDF6FF] hover:text-white'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Gear &amp; Avatar</span>
            </button>
          </div>

          {(tab === 'backpack' || tab === 'vault') && (
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#7CE2F7] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari blok..."
                  aria-label="Cari blok di inventory"
                  className="gt-input rounded pl-8 pr-3 py-1.5 text-xs w-40"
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
                  className="gt-input rounded px-2.5 py-1.5 text-xs cursor-pointer"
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
          <div className="px-4 sm:px-5 py-2 border-b-2 border-[#071B27] flex items-center gap-1.5 overflow-x-auto bg-[rgba(8,33,49,0.78)]">
            <button
              type="button"
              onClick={() => setFolderFilter('all')}
              className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                folderFilter === 'all'
                  ? 'gt-btn-cyan'
                  : 'gt-slot text-[#B8E6F5] hover:text-white'
              }`}
            >
              Semua Folder
            </button>
            {BLOCK_FOLDERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFolderFilter(f.id)}
                className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                  folderFilter === f.id
                    ? 'gt-btn-cyan'
                    : 'gt-slot text-[#B8E6F5] hover:text-white'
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
            (() => {
              const q = shopQuery.trim().toLowerCase();
              const starterOffers = SHOP_OFFERS.filter(
                (o) =>
                  o.category === 'packs' &&
                  (!q ||
                    o.name.toLowerCase().includes(q) ||
                    o.description.toLowerCase().includes(q))
              );
              const luxuryOffers = SHOP_OFFERS.filter(
                (o) =>
                  o.category === 'luxury' &&
                  (!q ||
                    o.name.toLowerCase().includes(q) ||
                    o.description.toLowerCase().includes(q))
              );
              const lockOffers = SHOP_OFFERS.filter(
                (o) =>
                  o.category === 'locks' &&
                  (!q ||
                    o.name.toLowerCase().includes(q) ||
                    o.description.toLowerCase().includes(q))
              );
              const filteredGearSeeds = WEARABLE_CATALOG.filter((w) => {
                if (shopGearSlot !== 'all' && w.slot !== shopGearSlot) return false;
                if (!q) return true;
                return (
                  w.name.toLowerCase().includes(q) ||
                  w.description.toLowerCase().includes(q) ||
                  w.slot.toLowerCase().includes(q) ||
                  (w.subtype ?? '').toLowerCase().includes(q)
                );
              });

              const wlCount = getItemCount(backpack, 23);
              const dlCount = getItemCount(backpack, 24);
              const bglCount = getItemCount(backpack, 7188);

              const showSupporter = shopCategory === 'all' || shopCategory === 'supporter';
              const showPacks = shopCategory === 'all' || shopCategory === 'packs';
              const showGearSeeds = shopCategory === 'all' || shopCategory === 'gear_seeds';
              const showLocks = shopCategory === 'all' || shopCategory === 'locks';

              const GemDiamond = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
                <svg viewBox="0 0 24 24" className={`${className} shrink-0`} aria-hidden="true">
                  <polygon points="12,1.5 22,12 12,22.5 2,12" fill="#071B27" />
                  <polygon points="12,4 19.2,12 12,20 4.8,12" fill="#2BC866" />
                  <polygon points="12,4 12,12 4.8,12" fill="#9BF5BE" />
                  <polygon points="12,12 19.2,12 12,20" fill="#15803D" />
                  <rect x="8.6" y="7.8" width="2.4" height="2.4" fill="#FFFFFF" />
                </svg>
              );

              const renderOfferCard = (offer: (typeof SHOP_OFFERS)[number]) => {
                const canAfford = gems >= offer.costGems;
                const accentBar =
                  offer.category === 'locks'
                    ? 'from-[#FACC15] via-[#F59E0B] to-[#D97706]'
                    : offer.category === 'luxury'
                    ? 'from-[#38BDF8] via-[#0EA5E9] to-[#0284C7]'
                    : 'from-[#4ADE80] via-[#22C55E] to-[#16A34A]';
                const catTag =
                  offer.category === 'locks'
                    ? 'LOCKS & STUFF'
                    : offer.category === 'luxury'
                    ? 'LUXURY PACK'
                    : 'ITEM PACK';
                return (
                  <div
                    key={offer.id}
                    className="gt-subpanel rounded-lg overflow-hidden flex flex-col justify-between border-2 border-[#3C8FB1] shadow-[0_3px_0_#071B27]"
                  >
                    <div>
                      <div className={`h-1.5 w-full bg-gradient-to-r ${accentBar}`} />
                      <div className="p-3.5 space-y-2.5">
                        <div className="flex items-center gap-3">
                          <div className="w-14 h-14 gt-slot rounded-md flex items-center justify-center shrink-0">
                            <BlockIcon blockId={offer.iconBlockId} size={38} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-[9.5px] font-extrabold tracking-wider uppercase text-[#8FE3F9]">
                              {catTag}
                            </div>
                            <div className="font-display font-black text-sm text-[#FFE66D] gv-text-stroke leading-tight truncate">
                              {offer.name}
                            </div>
                            <div className="text-[11px] text-[#CFF4FF] leading-snug mt-0.5 line-clamp-2">
                              {offer.description}
                            </div>
                          </div>
                        </div>

                        <div className="border-t border-[#24637F]/80 pt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10.5px] font-mono-num text-[#E9F9FF]">
                          {offer.grants.map((g) => (
                            <span
                              key={`${offer.id}_${g.blockId}`}
                              className="inline-flex items-center gap-1"
                            >
                              <BlockIcon blockId={g.blockId} size={14} />
                              <span className="font-bold">
                                {g.count}x {getBlock(g.blockId)?.name ?? `#${g.blockId}`}
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="px-3.5 pb-3.5">
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onBuyOffer(offer.id)}
                        className={`w-full py-2 px-3 rounded text-xs font-black font-mono-num cursor-pointer disabled:opacity-55 whitespace-nowrap flex items-center justify-center gap-1.5 ${
                          canAfford
                            ? 'gt-btn-green text-white gv-text-stroke'
                            : 'gt-slot text-[#9CC5D6] cursor-not-allowed'
                        }`}
                      >
                        <GemDiamond className="w-4 h-4" />
                        <span>
                          {canAfford
                            ? offer.costGems.toLocaleString('id-ID')
                            : `Kurang (${offer.costGems.toLocaleString('id-ID')})`}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              };

              return (
                <div className="flex-1 overflow-y-auto gv-scroll p-3.5 sm:p-4 space-y-4">
                  {/* Classic Growtopia Store Glossy Header Banner */}
                  <div className="rounded-lg border-2 border-[#72DF9E] bg-gradient-to-b from-[#1A7A58] via-[#135D53] to-[#0B3B45] shadow-[inset_0_2px_0_rgba(255,255,255,0.28),0_4px_0_#071B27] p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-lg bg-gradient-to-b from-[#2BC866] to-[#15803D] border-2 border-[#B9FAD1] shadow-[0_2px_0_#071B27] flex items-center justify-center shrink-0">
                          <GemDiamond className="w-8 h-8 drop-shadow-[0_2px_0_#071B27]" />
                        </div>
                        <div>
                          <div className="font-display font-black text-xl sm:text-2xl text-[#FFE66D] gt-title-stroke leading-none tracking-wide">
                            GrowVault Store
                          </div>
                          <div className="text-[11px] font-bold text-[#D5FBF0] mt-1">
                            {ALL_BLOCKS.length.toLocaleString('id-ID')} Blok · {ALL_SEEDS.length.toLocaleString('id-ID')} Seed · {WEARABLE_CATALOG.length} Gear Seed · Pure Gem Economy
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                      <div className="gt-gem-box px-3.5 py-1.5 rounded-md flex items-center gap-2">
                        <GemDiamond className="w-5 h-5" />
                        <span className="font-mono-num font-black text-lg text-[#FFFFFF] gv-text-stroke leading-none">
                          {Math.round(gems).toLocaleString('id-ID')}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 font-mono-num text-xs font-extrabold">
                        <span className="inline-flex items-center gap-1 text-[#FFE66D] gv-text-stroke">
                          <BlockIcon blockId={23} size={16} /> {wlCount} WL
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#7DD3FC] gv-text-stroke">
                          <BlockIcon blockId={24} size={16} /> {dlCount} DL
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#BAE6FD] gv-text-stroke">
                          <BlockIcon blockId={7188} size={16} /> {bglCount} BGL
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Classic Growtopia Store Category Tabs + Search + Supporter Status */}
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { key: 'all', label: 'Featured' },
                            { key: 'locks', label: 'Locks & Stuff' },
                            { key: 'packs', label: 'Item Packs' },
                            { key: 'gear_seeds', label: `Seed Gear (${WEARABLE_CATALOG.length})` },
                            { key: 'supporter', label: 'Supporter' },
                          ] as const
                        ).map((cat) => (
                          <button
                            key={cat.key}
                            type="button"
                            onClick={() => setShopCategory(cat.key)}
                            className={`px-3 py-1.5 rounded text-xs font-extrabold cursor-pointer whitespace-nowrap ${
                              shopCategory === cat.key
                                ? 'gt-btn-orange text-white gv-text-stroke'
                                : 'gt-slot text-[#DDF6FF] hover:text-white'
                            }`}
                          >
                            {cat.label}
                          </button>
                        ))}
                      </div>
                      <div className="relative sm:w-56">
                        <Search className="w-3.5 h-3.5 text-[#7CE2F7] absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={shopQuery}
                          onChange={(e) => setShopQuery(e.target.value)}
                          onKeyDown={(e) => e.stopPropagation()}
                          placeholder="Cari item pack / seed gear..."
                          className="gt-input w-full pl-8 pr-3 py-1.5 rounded text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[#BEEBF8] px-0.5">
                      <span className="inline-flex items-center gap-1.5 gv-text-stroke">
                        <Crown
                          className={`w-3.5 h-3.5 shrink-0 ${
                            supporterTier === 'super_supporter'
                              ? 'text-[#FFE66D]'
                              : supporterTier === 'supporter'
                              ? 'text-[#7DD3FC]'
                              : 'text-[#8EC3D6]'
                          }`}
                        />
                        <span
                          className={
                            supporterTier === 'super_supporter'
                              ? 'text-[#FFE66D]'
                              : supporterTier === 'supporter'
                              ? 'text-[#BAE6FD]'
                              : 'text-[#B8E6F5]'
                          }
                        >
                          Status:{' '}
                          {supporterTier === 'super_supporter'
                            ? 'SUPER SUPPORTER [SS] · Trash 50% + Big Name'
                            : supporterTier === 'supporter'
                            ? 'SUPPORTER [SUP] · Trash 25% Gems'
                            : 'Regular Player · Trash 0 Gems'}
                        </span>
                      </span>
                      <span className="text-[#9FD7EA]">
                        Blok Lock selalu 0 Gems saat di-trash (anti-exploit)
                      </span>
                    </div>
                  </div>

                  {/* 1. ITEM PACKS SECTION (Growtopia Featured Order) */}
                  {showPacks && (starterOffers.length > 0 || luxuryOffers.length > 0) && (
                    <section className="space-y-4">
                      {starterOffers.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between border-b-2 border-[#2A6F8C] pb-1">
                            <div className="flex items-center gap-2">
                              <Package className="w-4 h-4 text-[#6EE7B7]" />
                              <h3 className="font-display font-black text-sm text-[#FFE66D] gv-text-stroke uppercase tracking-wide">
                                Item Packs · Farming &amp; Builder
                              </h3>
                            </div>
                            <span className="text-[11px] font-mono-num text-[#9FD7EA]">
                              {starterOffers.length} paket
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {starterOffers.map(renderOfferCard)}
                          </div>
                        </div>
                      )}
                      {luxuryOffers.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between border-b-2 border-[#2A6F8C] pb-1">
                            <div className="flex items-center gap-2">
                              <Sparkles className="w-4 h-4 text-[#FFE66D]" />
                              <h3 className="font-display font-black text-sm text-[#FFE66D] gv-text-stroke uppercase tracking-wide">
                                Luxury &amp; Royal Packs
                              </h3>
                            </div>
                            <span className="text-[11px] font-mono-num text-[#9FD7EA]">
                              {luxuryOffers.length} paket
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {luxuryOffers.map(renderOfferCard)}
                          </div>
                        </div>
                      )}
                    </section>
                  )}

                  {/* 2. LOCKS & STUFF + CONVERTER SECTION */}
                  {showLocks && (
                    <section className="space-y-3">
                      <div className="flex items-center justify-between border-b-2 border-[#2A6F8C] pb-1">
                        <div className="flex items-center gap-2">
                          <ArrowLeftRight className="w-4 h-4 text-[#FFE66D]" />
                          <h3 className="font-display font-black text-sm text-[#FFE66D] gv-text-stroke uppercase tracking-wide">
                            Locks &amp; Stuff
                          </h3>
                        </div>
                        <span className="text-[11px] font-mono-num text-[#9FD7EA]">
                          {lockOffers.length} lock offer
                        </span>
                      </div>

                      <div className="gt-subpanel rounded-lg p-3.5 border-2 border-[#3C8FB1] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="text-xs text-[#E2F7FF]">
                          <div className="font-display font-extrabold text-sm text-[#FFE66D] gv-text-stroke">
                            Konversi Cepat Lock (Gratis)
                          </div>
                          <div className="text-[11px] text-[#B8E6F5] font-mono-num">
                            100 WL = 1 DL · 100 DL = 1 BGL · Stok: {wlCount} WL · {dlCount} DL · {bglCount} BGL
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            disabled={wlCount < 100}
                            onClick={() => onConvertLock('wl_to_dl')}
                            className={`px-2.5 py-1.5 rounded text-[11px] font-mono-num font-extrabold cursor-pointer disabled:opacity-45 ${
                              wlCount >= 100 ? 'gt-btn-cyan text-white gv-text-stroke' : 'gt-slot text-[#9CC5D6]'
                            }`}
                          >
                            100 WL -&gt; 1 DL
                          </button>
                          <button
                            type="button"
                            disabled={dlCount < 1}
                            onClick={() => onConvertLock('dl_to_wl')}
                            className={`px-2.5 py-1.5 rounded text-[11px] font-mono-num font-extrabold cursor-pointer disabled:opacity-45 ${
                              dlCount >= 1 ? 'gt-btn-orange text-white gv-text-stroke' : 'gt-slot text-[#9CC5D6]'
                            }`}
                          >
                            1 DL -&gt; 100 WL
                          </button>
                          <button
                            type="button"
                            disabled={dlCount < 100}
                            onClick={() => onConvertLock('dl_to_bgl')}
                            className={`px-2.5 py-1.5 rounded text-[11px] font-mono-num font-extrabold cursor-pointer disabled:opacity-45 ${
                              dlCount >= 100 ? 'gt-btn-cyan text-white gv-text-stroke' : 'gt-slot text-[#9CC5D6]'
                            }`}
                          >
                            100 DL -&gt; 1 BGL
                          </button>
                          <button
                            type="button"
                            disabled={bglCount < 1}
                            onClick={() => onConvertLock('bgl_to_dl')}
                            className={`px-2.5 py-1.5 rounded text-[11px] font-mono-num font-extrabold cursor-pointer disabled:opacity-45 ${
                              bglCount >= 1 ? 'gt-btn-orange text-white gv-text-stroke' : 'gt-slot text-[#9CC5D6]'
                            }`}
                          >
                            1 BGL -&gt; 100 DL
                          </button>
                        </div>
                      </div>

                      {lockOffers.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          {lockOffers.map(renderOfferCard)}
                        </div>
                      )}
                    </section>
                  )}

                  {/* 3. SEED GEAR (ALL 41 WEARABLES) SECTION */}
                  {showGearSeeds && (
                    <section className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#2A6F8C] pb-1">
                        <div className="flex items-center gap-2">
                          <Sprout className="w-4 h-4 text-[#FFE66D]" />
                          <h3 className="font-display font-black text-sm text-[#FFE66D] gv-text-stroke uppercase tracking-wide">
                            Seed Gear &amp; Pancingan ({filteredGearSeeds.length}/{WEARABLE_CATALOG.length})
                          </h3>
                        </div>
                        <span className="text-[11px] text-[#BEEBF8]">
                          Tanam di atas blok · Panen matang = buka Gear atau bonus Gems (+50% seed balik)
                        </span>
                      </div>

                      {/* Gear Slot Filter Bar */}
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShopGearSlot('all')}
                          className={`px-2.5 py-1 rounded text-[11px] font-extrabold cursor-pointer ${
                            shopGearSlot === 'all'
                              ? 'gt-btn-orange text-white gv-text-stroke'
                              : 'gt-slot text-[#D4F3FF] hover:text-white'
                          }`}
                        >
                          Semua Slot
                        </button>
                        {WEARABLE_SLOT_META.map((meta) => (
                          <button
                            key={meta.slot}
                            type="button"
                            onClick={() => setShopGearSlot(meta.slot)}
                            className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                              shopGearSlot === meta.slot
                                ? 'gt-btn-orange text-white gv-text-stroke'
                                : 'gt-slot text-[#D4F3FF] hover:text-white'
                            }`}
                          >
                            {meta.shortLabel}
                          </button>
                        ))}
                      </div>

                      {filteredGearSeeds.length === 0 ? (
                        <div className="gt-subpanel rounded-lg p-6 text-center text-xs text-[#BEEBF8]">
                          Tidak ada Seed Gear yang cocok dengan pencarian &ldquo;{shopQuery}&rdquo;.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {filteredGearSeeds.map((w) => {
                            const seedId = getSeedIdForWearable(w.id);
                            if (!seedId) return null;
                            const price = getGearSeedPrice(w);
                            const canAfford = gems >= price;
                            const seedInBag = getItemCount(backpack, seedId);
                            const gearOwned = ownedWearables.includes(w.id);
                            const rStyle = getItemRarityStyle(w.rarity);
                            const growSec = Math.ceil(computeTreeGrowDurationMs(seedId) / 1000);
                            const slotMeta = WEARABLE_SLOT_META.find((m) => m.slot === w.slot);
                            const statusParts: string[] = [];
                            if (seedInBag > 0) statusParts.push(`Tas: ${seedInBag}`);
                            if (gearOwned) statusParts.push('Dimiliki');
                            return (
                              <div
                                key={w.id}
                                className="gt-subpanel rounded-lg p-3 border-2 border-[#327E9E] shadow-[0_2px_0_#071B27] flex flex-col justify-between gap-2.5"
                                style={{
                                  borderColor: w.rarity >= 70 ? rStyle.borderColor : undefined,
                                }}
                              >
                                <div className="flex items-start gap-2.5">
                                  <div className="relative w-12 h-12 gt-slot rounded-md flex items-center justify-center shrink-0">
                                    <BlockIcon blockId={seedId} size={30} />
                                    <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded bg-[#0A2535] border border-[#FFE66D] flex items-center justify-center">
                                      <WearableIcon item={w} size={14} />
                                    </div>
                                  </div>
                                  <div className="min-w-0 flex-1 leading-tight space-y-0.5">
                                    <div className="font-display font-extrabold text-xs text-[#FFE66D] gv-text-stroke truncate">
                                      {w.name} Seed
                                    </div>
                                    <div className="text-[10.5px] flex flex-wrap items-center gap-1">
                                      <span style={{ color: rStyle.textColor }} className="font-extrabold">
                                        {rStyle.label} R{w.rarity}
                                      </span>
                                      <span className="text-[#7BB8CE]">·</span>
                                      <span className="text-[#D4F3FF]">
                                        {w.subtype === 'rod' ? 'Rod' : slotMeta?.shortLabel ?? w.slot}
                                      </span>
                                      <span className="text-[#7BB8CE]">·</span>
                                      <span className="font-mono-num text-[#FFF3B0]">{growSec}d</span>
                                    </div>
                                    {statusParts.length > 0 && (
                                      <div className="text-[10px] font-mono-num font-bold text-[#86EFAC]">
                                        {statusParts.join(' · ')}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  disabled={!canAfford || !onBuyGearSeed}
                                  onClick={() => onBuyGearSeed?.(w.id)}
                                  className={`w-full py-1.5 rounded text-[11px] font-black cursor-pointer disabled:opacity-50 font-mono-num flex items-center justify-center gap-1.5 ${
                                    canAfford
                                      ? 'gt-btn-green text-white gv-text-stroke'
                                      : 'gt-slot text-[#9CC5D6] cursor-not-allowed'
                                  }`}
                                >
                                  <GemDiamond className="w-3.5 h-3.5" />
                                  <span>
                                    {canAfford
                                      ? price.toLocaleString('id-ID')
                                      : `Kurang (${price.toLocaleString('id-ID')})`}
                                  </span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  )}

                  {/* 4. SUPPORTER & SUPER SUPPORTER SECTION */}
                  {showSupporter && (
                    <section className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#2A6F8C] pb-1">
                        <div className="flex items-center gap-2">
                          <Crown className="w-4 h-4 text-[#FFE66D]" />
                          <h3 className="font-display font-black text-sm text-[#FFE66D] gv-text-stroke uppercase tracking-wide">
                            Supporter &amp; Super Supporter
                          </h3>
                        </div>
                        <span className="text-[11px] text-[#BEEBF8]">
                          Trash item dapat Gems + Nickname besar emas
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {SUPPORTER_TIERS.map((tier) => {
                          const isSuper = tier.id === 'super_supporter';
                          const upgradeCost = getSupporterUpgradeCost(supporterTier, tier.id);
                          const isOwned =
                            supporterTier === tier.id ||
                            (tier.id === 'supporter' && supporterTier === 'super_supporter');
                          const canAfford = upgradeCost !== null && gems >= upgradeCost;
                          return (
                            <div
                              key={tier.id}
                              className={`rounded-lg overflow-hidden border-2 shadow-[0_3px_0_#071B27] flex flex-col justify-between ${
                                isSuper
                                  ? 'bg-gradient-to-b from-[#4E310B] via-[#2B1F0E] to-[#132938] border-[#FDE047]'
                                  : 'bg-gradient-to-b from-[#175577] via-[#103E59] to-[#0B2B3E] border-[#7CE2F7]'
                              }`}
                            >
                              <div>
                                <div
                                  className={`h-1.5 w-full bg-gradient-to-r ${
                                    isSuper
                                      ? 'from-[#FEF08A] via-[#FACC15] to-[#D97706]'
                                      : 'from-[#BAE6FD] via-[#38BDF8] to-[#0284C7]'
                                  }`}
                                />
                                <div className="p-4 space-y-2.5">
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <div className="flex items-baseline gap-1.5">
                                        <span
                                          className="font-mono-num text-xs font-black gv-text-stroke"
                                          style={{ color: tier.accentColor }}
                                        >
                                          [{tier.tag}]
                                        </span>
                                        <h4 className="font-display font-black text-base text-[#FFE66D] gv-text-stroke">
                                          {tier.name}
                                        </h4>
                                      </div>
                                      <div className="text-[11px] text-[#D7F5FF] font-mono-num mt-0.5">
                                        Trash Refund: {tier.trashRateLabel}
                                      </div>
                                    </div>
                                    <div className="text-right shrink-0">
                                      {isOwned ? (
                                        <span className="inline-flex items-center gap-1 text-[#86EFAC] text-xs font-black gv-text-stroke">
                                          <Check className="w-3.5 h-3.5" /> AKTIF
                                        </span>
                                      ) : (
                                        <div>
                                          <div className="font-mono-num font-black text-sm text-[#86EFAC] gv-text-stroke flex items-center justify-end gap-1">
                                            <GemDiamond className="w-3.5 h-3.5" />
                                            <span>{(upgradeCost ?? tier.costGems).toLocaleString('id-ID')}</span>
                                          </div>
                                          {isSuper && supporterTier === 'supporter' && (
                                            <div className="text-[10px] text-[#FEF08A] font-mono-num">
                                              Harga upgrade (hemat 1.500)
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {/* Classic Nameplate Preview */}
                                  <div className="gt-slot rounded px-3 py-2 flex items-center justify-between">
                                    <span className="text-[10.5px] font-bold text-[#A5D7EA]">
                                      Preview Nickname:
                                    </span>
                                    {isSuper ? (
                                      <span className="font-display font-black text-base tracking-wide text-[#FFE66D] gt-title-stroke">
                                        [SS] GrowVaultPro
                                      </span>
                                    ) : (
                                      <span className="font-extrabold text-xs text-[#7DD3FC] gv-text-stroke">
                                        [SUP] GrowVaultPro
                                      </span>
                                    )}
                                  </div>

                                  <ul className="space-y-1">
                                    {tier.perks.map((perk) => (
                                      <li
                                        key={perk}
                                        className="text-[11px] text-[#E8F8FF] flex items-start gap-1.5 leading-snug"
                                      >
                                        <Check
                                          className="w-3.5 h-3.5 shrink-0 mt-0.5"
                                          style={{ color: tier.accentColor }}
                                        />
                                        <span>{perk}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              </div>

                              <div className="px-4 pb-4">
                                <button
                                  type="button"
                                  disabled={isOwned || !canAfford || !onBuySupporter}
                                  onClick={() => onBuySupporter?.(tier.id)}
                                  className={`w-full py-2.5 rounded text-xs font-black cursor-pointer disabled:opacity-55 flex items-center justify-center gap-1.5 ${
                                    isOwned
                                      ? 'gt-slot text-[#A8D6E6]'
                                      : isSuper && canAfford
                                      ? 'gt-btn-orange text-white gv-text-stroke'
                                      : canAfford
                                      ? 'gt-btn-green text-white gv-text-stroke'
                                      : 'gt-slot text-[#9CC5D6] cursor-not-allowed'
                                  }`}
                                >
                                  {!isOwned && <GemDiamond className="w-4 h-4" />}
                                  <span>
                                    {isOwned
                                      ? supporterTier === 'super_supporter' && tier.id === 'supporter'
                                        ? 'Termasuk di Super Supporter'
                                        : `${tier.name} Sudah Aktif`
                                      : canAfford
                                      ? isSuper && supporterTier === 'supporter'
                                        ? `Upgrade · ${upgradeCost?.toLocaleString('id-ID')} Gems`
                                        : `Beli ${tier.name} · ${(upgradeCost ?? tier.costGems).toLocaleString('id-ID')} Gems`
                                      : `Gems Kurang (${(upgradeCost ?? tier.costGems).toLocaleString('id-ID')})`}
                                  </span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}
                </div>
              );
            })()
          ) : tab === 'avatar' ? (
            (() => {
              const bonuses = computeGearBonuses(equippedGear);
              const isStaffDev = role === 'owner' || role === 'admin';
              const hasUnowned = ownedWearables.length < WEARABLE_CATALOG.length;
              const leftSlots: WearableSlot[] = ['hat', 'hair', 'shirt', 'shoes'];
              const rightSlots: WearableSlot[] = ['hand', 'back', 'ances'];
              const visibleWearables = WEARABLE_CATALOG.filter((item) =>
                gearSlotFilter === 'all' ? true : item.slot === gearSlotFilter
              );
              const inspectedGear =
                getWearable(inspectedGearId) ?? visibleWearables[0] ?? WEARABLE_CATALOG[0];
              const inspectedOwned = ownedWearables.includes(inspectedGear.id);
              const inspectedEquipped = equippedGear[inspectedGear.slot] === inspectedGear.id;
              const inspectedRarity = getItemRarityStyle(inspectedGear.rarity);
              const inspectedStats = formatWearableStatPills(inspectedGear.stats);
              const inspectedCanAfford = gems >= inspectedGear.costGems;
              const inspectedSlotMeta = WEARABLE_SLOT_META.find(
                (m) => m.slot === inspectedGear.slot
              );
              const inspectedSeedId = getSeedIdForWearable(inspectedGear.id);

              const renderPaperDollSlot = (slotKey: WearableSlot) => {
                const meta = WEARABLE_SLOT_META.find((m) => m.slot === slotKey)!;
                const eqId = equippedGear[slotKey];
                const eqItem = getWearable(eqId);
                const rStyle = eqItem ? getItemRarityStyle(eqItem.rarity) : null;
                return (
                  <button
                    key={slotKey}
                    type="button"
                    onClick={() => {
                      if (eqItem) {
                        setInspectedGearId(eqItem.id);
                        onToggleEquipWearable?.(eqItem.id);
                      } else {
                        setGearSlotFilter(slotKey);
                      }
                    }}
                    title={
                      eqItem
                        ? `${meta.label}: ${eqItem.name} (klik untuk lepas)`
                        : `${meta.label}: Kosong (klik untuk filter)`
                    }
                    className={`relative w-full h-14 sm:h-[58px] rounded-md px-1.5 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition ${
                      eqItem ? 'gt-slot-worn' : 'gt-slot hover:brightness-110'
                    }`}
                    style={
                      eqItem && rStyle
                        ? { boxShadow: `inset 0 0 12px ${rStyle.glowColor}, 0 2px 0 #071B27` }
                        : undefined
                    }
                  >
                    {eqItem && (
                      <span className="absolute top-0.5 right-0.5 px-1 rounded-[3px] bg-[#FFE14D] border border-[#071B27] text-[6.5px] font-black text-[#1E1302] leading-tight">
                        EQ
                      </span>
                    )}
                    <div className="w-7 h-7 flex items-center justify-center">
                      {eqItem ? (
                        <WearableIcon item={eqItem} size={26} />
                      ) : (
                        <span className="text-[11px] font-mono-num text-[#6FA5BC]">-</span>
                      )}
                    </div>
                    <span className="text-[8.5px] font-extrabold uppercase tracking-wide text-[#FFE66D] gv-text-stroke leading-none truncate w-full text-center">
                      {meta.shortLabel}
                    </span>
                  </button>
                );
              };

              return (
                <div className="flex-1 overflow-y-auto gv-scroll p-3.5 sm:p-4 space-y-3.5">
                  {/* Authentic Growtopia Paper-Doll Showcase */}
                  <div className="gt-subpanel rounded-lg p-3 sm:p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-[#DDF6FF]">
                        <span className="font-display font-extrabold text-[#FFE66D] gv-text-stroke">
                          Wardrobe ({ownedWearables.length}/{WEARABLE_CATALOG.length})
                        </span>
                        <span className="text-[#8FC6DA] mx-1.5">·</span>
                        <span className="text-[11px] text-[#BCE8F7]">
                          Klik slot terpakai untuk lepas, klik slot kosong untuk filter.
                        </span>
                      </div>
                      {isStaffDev && hasUnowned && onUnlockAllWearables && (
                        <button
                          type="button"
                          onClick={onUnlockAllWearables}
                          className="gt-btn-orange px-2.5 py-1 rounded text-[11px] font-extrabold cursor-pointer whitespace-nowrap"
                        >
                          Unlock Semua (Dev)
                        </button>
                      )}
                    </div>

                    {/* 3-Column Paper-Doll Stage */}
                    <div className="grid grid-cols-[74px_1fr_74px] sm:grid-cols-[104px_1fr_104px] gap-2.5 items-center">
                      {/* Left Column: Hat, Hair, Shirt, Shoes */}
                      <div className="grid grid-cols-1 gap-1.5">
                        {leftSlots.map(renderPaperDollSlot)}
                      </div>

                      {/* Center Live Growtopia Character Pedestal */}
                      <div className="flex flex-col items-center justify-center rounded-lg border-2 border-[#071B27] bg-gradient-to-b from-[#34A8D8] via-[#6FD3F5] to-[#B7EEFF] py-2 px-2 shadow-[inset_0_2px_0_rgba(255,255,255,0.45)] min-h-[246px]">
                        <GrowtopiaAvatarPreview
                          playerName={playerName}
                          role={role}
                          supporterTier={supporterTier}
                          avatarColor={avatarColor}
                          equippedGear={equippedGear}
                        />
                      </div>

                      {/* Right Column: Hand, Back, Ances */}
                      <div className="grid grid-cols-1 gap-1.5">
                        {rightSlots.map(renderPaperDollSlot)}
                        <div className="h-14 sm:h-[58px] rounded-md border border-dashed border-[#539AB4]/50 bg-[#092434]/55 flex flex-col items-center justify-center px-1 text-center">
                          <span className="text-[9px] font-mono-num font-bold text-[#9BD8EC]">
                            {Object.values(equippedGear).filter(Boolean).length}/7
                          </span>
                          <span className="text-[8px] text-[#7FB8CD] leading-tight">
                            Aktif
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Unboxed Inline Passive Bonus Summary */}
                    <div className="pt-1.5 border-t border-[#1D556E]/70 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono-num text-[#DDF6FF]">
                      <span className="font-sans font-bold text-[#FFE66D]">Bonus Aktif:</span>
                      <span className="text-[#7DD3FC]">Luck +{bonuses.fishingLuck}</span>
                      <span className="text-[#4F8CA4]" aria-hidden="true">·</span>
                      <span className="text-[#FDE68A]">Break +{bonuses.breakPower}</span>
                      <span className="text-[#4F8CA4]" aria-hidden="true">·</span>
                      <span className="text-[#6EE7B7]">
                        Gems +{Math.round(bonuses.gemBonusPct * 100)}%
                      </span>
                      <span className="text-[#4F8CA4]" aria-hidden="true">·</span>
                      <span className="text-[#F0ABFC]">
                        Jump +{Math.round(bonuses.jumpBonus * 100)}%
                      </span>
                      <span className="text-[#4F8CA4]" aria-hidden="true">·</span>
                      <span className="text-[#67E8F9]">
                        Speed +{Math.round(bonuses.speedBonus * 100)}%
                      </span>
                      <span className="text-[#4F8CA4]" aria-hidden="true">·</span>
                      <span className="text-[#FDA4AF]">Regen +{bonuses.hpRegenBonus}/s</span>
                    </div>
                  </div>

                  {/* Slot Filter Tabs */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    <button
                      type="button"
                      onClick={() => setGearSlotFilter('all')}
                      className={`px-2.5 py-1 rounded text-[11px] font-extrabold whitespace-nowrap cursor-pointer ${
                        gearSlotFilter === 'all'
                          ? 'gt-btn-orange'
                          : 'gt-slot text-[#D4F3FF] hover:text-white'
                      }`}
                    >
                      Semua ({WEARABLE_CATALOG.length})
                    </button>
                    {WEARABLE_SLOT_META.map((meta) => {
                      const count = WEARABLE_CATALOG.filter((i) => i.slot === meta.slot).length;
                      return (
                        <button
                          key={meta.slot}
                          type="button"
                          onClick={() => setGearSlotFilter(meta.slot)}
                          className={`px-2.5 py-1 rounded text-[11px] font-extrabold whitespace-nowrap cursor-pointer ${
                            gearSlotFilter === meta.slot
                              ? 'gt-btn-orange'
                              : 'gt-slot text-[#D4F3FF] hover:text-white'
                          }`}
                        >
                          {meta.shortLabel} ({count})
                        </button>
                      );
                    })}
                  </div>

                  {/* 2-Pane Square Growtopia Gear Grid + Inspector */}
                  <div className="grid grid-cols-1 md:grid-cols-[1fr_272px] gap-3 items-start">
                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                      {visibleWearables.map((item) => {
                        const owned = ownedWearables.includes(item.id);
                        const equipped = equippedGear[item.slot] === item.id;
                        const isSelected = inspectedGear.id === item.id;
                        const rStyle = getItemRarityStyle(item.rarity);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setInspectedGearId(item.id)}
                            onDoubleClick={() => {
                              if (owned) {
                                onToggleEquipWearable?.(item.id);
                              }
                            }}
                            title={`${item.name} · ${rStyle.label} R${item.rarity}${
                              equipped ? ' (Sedang Dipakai)' : owned ? ' (2x klik untuk pakai)' : ` (${item.costGems.toLocaleString('id-ID')} Gems)`
                            }`}
                            className={`relative aspect-square rounded-md p-1.5 flex flex-col items-center justify-center cursor-pointer transition ${
                              isSelected
                                ? 'gt-slot-active'
                                : equipped
                                ? 'gt-slot-worn'
                                : 'gt-slot hover:brightness-110'
                            } ${!owned ? 'opacity-75' : ''}`}
                            style={
                              !isSelected && !equipped && item.rarity > 25
                                ? {
                                    borderColor: rStyle.borderColor,
                                    boxShadow: `inset 0 0 10px ${rStyle.glowColor}`,
                                  }
                                : undefined
                            }
                          >
                            {equipped ? (
                              <span className="absolute top-0.5 left-0.5 px-1 rounded-[3px] bg-[#FFE14D] border border-[#071B27] text-[7px] font-black text-[#1E1302] leading-tight">
                                EQ
                              </span>
                            ) : owned ? (
                              <span className="absolute top-0.5 left-0.5 px-1 rounded-[3px] bg-[#0B3A4D]/90 border border-[#56C6E6]/60 text-[6.5px] font-bold text-[#A5F3FC] leading-tight">
                                OWN
                              </span>
                            ) : null}
                            <WearableIcon item={item} size={34} />
                            <span
                              className={`mt-0.5 font-mono-num text-[8.5px] font-bold leading-none truncate w-full text-center gv-text-stroke ${
                                owned ? 'text-[#E6F8FF]' : 'text-[#FFE66D]'
                              }`}
                            >
                              {owned
                                ? `R${item.rarity}`
                                : item.costGems >= 1000
                                ? `${(item.costGems / 1000).toFixed(item.costGems % 1000 === 0 ? 0 : 1)}k`
                                : item.costGems}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Right Gear Inspector */}
                    <div className="gt-subpanel rounded-lg p-3.5 space-y-3 md:sticky md:top-0">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-14 h-14 rounded-md flex items-center justify-center shrink-0 ${
                            inspectedEquipped ? 'gt-slot-worn' : 'gt-slot'
                          }`}
                          style={{
                            borderColor: inspectedEquipped ? '#FFE14D' : inspectedRarity.borderColor,
                            boxShadow: `inset 0 0 12px ${inspectedRarity.glowColor}`,
                          }}
                        >
                          <WearableIcon item={inspectedGear} size={42} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-display font-extrabold text-sm text-[#FFE66D] gv-text-stroke leading-tight truncate">
                            {inspectedGear.name}
                          </h3>
                          <p
                            className="text-[11px] font-bold mt-0.5"
                            style={{ color: inspectedRarity.textColor }}
                          >
                            {inspectedRarity.label} · R{inspectedGear.rarity}
                          </p>
                          <p className="text-[10px] text-[#9ED7EB]">
                            Slot: {inspectedGear.subtype === 'rod' ? 'Hand (Fishing Rod)' : inspectedSlotMeta?.label ?? inspectedGear.slot}
                          </p>
                        </div>
                      </div>

                      <p className="text-[11px] text-[#D8F3FF] leading-relaxed">
                        {inspectedGear.description}
                      </p>

                      {inspectedStats.length > 0 && (
                        <div className="text-[11px] font-mono-num font-bold text-[#6EE7B7] border-t border-[#1D556E]/70 pt-2">
                          {inspectedStats.join(' · ')}
                        </div>
                      )}

                      <div className="space-y-1.5 pt-1">
                        {inspectedOwned ? (
                          <button
                            type="button"
                            onClick={() => onToggleEquipWearable?.(inspectedGear.id)}
                            className={`w-full py-2 px-3 rounded text-xs font-extrabold cursor-pointer whitespace-nowrap ${
                              inspectedEquipped ? 'gt-btn-red' : 'gt-btn-green'
                            }`}
                          >
                            {inspectedEquipped
                              ? 'Lepas Gear'
                              : inspectedGear.subtype === 'rod'
                              ? 'Pakai & Mancing'
                              : 'Pakai Gear'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!inspectedCanAfford}
                            onClick={() => onBuyWearable?.(inspectedGear.id)}
                            className={`w-full py-2 px-3 rounded text-xs font-extrabold whitespace-nowrap ${
                              inspectedCanAfford
                                ? 'gt-btn-orange cursor-pointer'
                                : 'bg-[#122D3C] text-[#6B90A3] border-2 border-[#071B27] cursor-not-allowed'
                            }`}
                          >
                            Beli · {inspectedGear.costGems.toLocaleString('id-ID')} Gems
                          </button>
                        )}

                        {inspectedSeedId !== null && (
                          <button
                            type="button"
                            onClick={() => {
                              setTab('shop');
                              setShopCategory('gear_seeds');
                              setShopGearSlot('all');
                              setShopQuery(inspectedGear.name);
                            }}
                            className="gt-btn-cyan w-full py-1.5 px-3 rounded text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Sprout className="w-3.5 h-3.5 text-[#A7F3D0]" />
                            <span>Beli Seed di Toko</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Compact Classic Tunic Base Colors */}
                  <div className="gt-subpanel rounded-lg p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11px] text-[#CFF4FF]">
                        <span className="font-display font-bold text-[#FFE66D]">
                          Classic Tunic Base
                        </span>
                        <span className="text-[#6BA9C2] mx-1.5">·</span>
                        <span>Aktif saat slot baju kosong (atau /skin emerald)</span>
                      </div>
                      {avatarAccessory !== 'none' && (
                        <button
                          type="button"
                          onClick={() => onChangeAvatarAccessory('none')}
                          className="text-[10.5px] underline text-[#7CE2F7] cursor-pointer"
                        >
                          Reset Legacy Wing ({avatarAccessory})
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                      {AVATAR_COLOR_PRESETS.map((preset) => {
                        const active = avatarColor.toLowerCase() === preset.hex.toLowerCase();
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => onChangeAvatarColor(preset.hex)}
                            className={`px-2 py-1.5 rounded flex items-center gap-2 cursor-pointer text-left ${
                              active ? 'gt-slot-active' : 'gt-slot hover:brightness-110'
                            }`}
                          >
                            <span
                              className="w-3.5 h-3.5 rounded-sm border border-[#071B27] shrink-0"
                              style={{ backgroundColor: preset.hex }}
                              aria-hidden="true"
                            />
                            <span className="text-[10.5px] font-bold text-[#E6F8FF] truncate">
                              {preset.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()
          ) : tab === 'splice' ? (
            (() => {
              const sq = spliceQuery.trim().toLowerCase();
              const filteredRecipes = sq
                ? SPLICE_RECIPES.filter((r) => {
                    const out = getBlock(r.outputId);
                    const defA = getBlock(r.inputA);
                    const defB = getBlock(r.inputB);
                    return (
                      r.label.toLowerCase().includes(sq) ||
                      (out?.name.toLowerCase().includes(sq) ?? false) ||
                      (defA?.name.toLowerCase().includes(sq) ?? false) ||
                      (defB?.name.toLowerCase().includes(sq) ?? false) ||
                      String(r.outputId) === sq
                    );
                  })
                : SPLICE_RECIPES;
              const craftableCount = filteredRecipes.filter(
                (r) =>
                  getItemCount(backpack, r.inputA) >= r.countA &&
                  getItemCount(backpack, r.inputB) >= r.countB
              ).length;

              return (
                <div className="flex-1 overflow-y-auto gv-scroll p-4 sm:p-5 space-y-3">
                  <div className="gt-subpanel rounded-lg px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-display font-bold text-sm text-[#FFE66D] gv-text-stroke">
                        Splice Workshop ({SPLICE_RECIPES.length} Resep)
                      </div>
                      <p className="text-[11px] text-[#BEEBF8]">
                        Siap splice: <span className="font-mono-num font-bold text-[#86EFAC]">{craftableCount}</span> · Bisa juga tanam 2 seed langsung di tile yang sama!
                      </p>
                    </div>
                    <div className="relative shrink-0">
                      <Search className="w-3.5 h-3.5 text-[#7CE2F7] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={spliceQuery}
                        onChange={(e) => setSpliceQuery(e.target.value)}
                        placeholder="Cari resep / bahan..."
                        aria-label="Cari resep splice"
                        className="gt-input pl-8 pr-2.5 py-1.5 rounded-md text-xs w-full sm:w-52"
                      />
                    </div>
                  </div>

                  {filteredRecipes.length === 0 ? (
                    <div className="gt-subpanel rounded-lg p-6 text-center text-xs text-[#BEEBF8]">
                      Tidak ada resep splice yang cocok dengan pencarian.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
                      {filteredRecipes.map((r) => {
                        const defA = getBlock(r.inputA);
                        const defB = getBlock(r.inputB);
                        const out = getBlock(r.outputId);
                        const haveA = getItemCount(backpack, r.inputA);
                        const haveB = getItemCount(backpack, r.inputB);
                        const canCraft = haveA >= r.countA && haveB >= r.countB;

                        return (
                          <div
                            key={r.id}
                            className="gt-subpanel rounded-lg p-3 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="flex items-center gap-1.5">
                                <div className="text-center">
                                  <div className="w-9 h-9 gt-slot rounded flex items-center justify-center">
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
                                <span className="text-[#9EDCF2] text-xs font-bold">+</span>
                                <div className="text-center">
                                  <div className="w-9 h-9 gt-slot rounded flex items-center justify-center">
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
                                <span className="text-[#FFE66D] text-xs font-bold">=</span>
                                <div className="text-center">
                                  <div className="w-10 h-10 gt-slot-active rounded flex items-center justify-center">
                                    <BlockIcon blockId={r.outputId} size={26} />
                                  </div>
                                  <span className="font-mono-num text-[10px] text-[#FFE66D]">
                                    x{r.outputCount}
                                  </span>
                                </div>
                              </div>

                              <div className="min-w-0 ml-1">
                                <div className="font-semibold text-sm text-[#FFF3D1] truncate gv-text-stroke">
                                  {out?.name ?? r.label}
                                </div>
                                <div className="text-[11px] text-[#B6E4F4] truncate">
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
                                  ? 'gt-btn-green cursor-pointer'
                                  : 'bg-[#102E40] text-[#608294] border border-[#071924] cursor-not-allowed'
                              }`}
                            >
                              Splice
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()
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
                      const rStyle = def ? getItemRarityStyle(def.rarity) : null;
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
                          style={
                            !isActive && rStyle
                              ? {
                                  borderColor: rStyle.borderColor,
                                  boxShadow:
                                    def && def.rarity > 25
                                      ? `inset 0 0 10px ${rStyle.glowColor}`
                                      : undefined,
                                }
                              : undefined
                          }
                          className={`relative p-2 rounded-md flex flex-col items-center gap-1 cursor-pointer transition ${
                            isActive ? 'gt-slot-active' : 'gt-slot hover:brightness-110'
                          }`}
                        >
                          {def?.seedOfWearable && (
                            <span className="absolute top-0.5 left-0.5 px-1 rounded-[3px] bg-[#FFE14D] border border-[#071B27] text-[7px] font-black text-[#1E1302] leading-tight">
                              G
                            </span>
                          )}
                          <BlockIcon blockId={slot.blockId} size={30} />
                          <span className="text-[10px] text-[#E6F8FF] font-semibold truncate w-full text-center gv-text-stroke">
                            {def?.name ?? `#${slot.blockId}`}
                          </span>
                          <span className="font-mono-num text-[11px] font-bold text-[#FFE66D] gv-text-stroke">
                            {slot.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Inspector & Transfer Actions */}
              <div className="w-full md:w-72 border-t-2 md:border-t-0 md:border-l-2 border-[#071B27] bg-[rgba(10,40,58,0.88)] p-4 flex flex-col justify-between gap-4 shrink-0">
                {activeDef ? (
                  <>
                    <div className="space-y-3">
                      {(() => {
                        const activeRarity = getItemRarityStyle(activeDef.rarity);
                        return (
                          <div className="flex items-center gap-3">
                            <div
                              className="w-14 h-14 gt-slot rounded-lg flex items-center justify-center border-2 shrink-0"
                              style={{
                                borderColor: activeRarity.borderColor,
                                boxShadow: `0 0 12px ${activeRarity.glowColor}`,
                              }}
                            >
                              <BlockIcon blockId={activeDef.id} size={40} />
                            </div>
                            <div className="min-w-0">
                              <h3 className="font-display font-bold text-base text-[#FFF3D1] truncate">
                                {activeDef.name}
                              </h3>
                              <p className="text-[11px] text-[#9EB7C5] font-mono-num">
                                #{activeDef.id} · {activeDef.code}
                              </p>
                              <p className="text-[11px] font-semibold" style={{ color: activeRarity.textColor }}>
                                {activeRarity.label} (R{activeDef.rarity}) · {activeDef.folder}/
                              </p>
                            </div>
                          </div>
                        );
                      })()}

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
                        <>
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

                          {(onDropItem || onTrashItem) && (() => {
                            const rawQty = Number.parseInt(actionQty, 10);
                            const safeQty = Number.isFinite(rawQty)
                              ? Math.max(1, Math.min(activeInBag, rawQty))
                              : 1;
                            const trashRefund = computeTrashGemRefund(activeDef, safeQty, supporterTier);
                            return (
                              <div className="space-y-2 pt-2 border-t border-[#1E4154]">
                                <div className="flex items-center justify-between text-[11px] text-[#9EB7C5]">
                                  <span>Drop / Trash Jumlah</span>
                                  <span className="font-mono-num text-[#FEF08A]">maks {activeInBag}</span>
                                </div>
                                <div className="flex items-center gap-1">
                                  <input
                                    type="number"
                                    min={1}
                                    max={activeInBag}
                                    inputMode="numeric"
                                    value={actionQty}
                                    onChange={(e) => {
                                      const cleaned = e.target.value.replace(/[^0-9]/g, '');
                                      if (cleaned === '') {
                                        setActionQty('');
                                        return;
                                      }
                                      const clamped = Math.min(
                                        activeInBag,
                                        Math.max(1, Number.parseInt(cleaned, 10))
                                      );
                                      setActionQty(String(clamped));
                                    }}
                                    onKeyDown={(e) => e.stopPropagation()}
                                    aria-label="Jumlah drop atau trash"
                                    className="w-16 px-2 py-1 rounded bg-[#071924] border border-[#24495E] text-white font-mono-num font-bold text-xs text-center focus:outline-none focus:border-[#7CE2F7]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setActionQty('1')}
                                    className="flex-1 py-1 rounded bg-[#0C2636] hover:bg-[#143B52] text-[10px] font-mono-num text-[#E2EDF2] cursor-pointer"
                                  >
                                    1
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setActionQty(String(Math.max(1, Math.floor(activeInBag / 2))))
                                    }
                                    className="flex-1 py-1 rounded bg-[#0C2636] hover:bg-[#143B52] text-[10px] font-mono-num text-[#E2EDF2] cursor-pointer"
                                  >
                                    1/2
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setActionQty(String(activeInBag))}
                                    className="flex-1 py-1 rounded bg-[#0C2636] hover:bg-[#143B52] text-[10px] font-mono-num text-[#FEF08A] cursor-pointer"
                                  >
                                    Max
                                  </button>
                                </div>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {onDropItem && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onDropItem(activeDef.id, safeQty);
                                        setActionQty('1');
                                      }}
                                      className="py-1.5 px-2 rounded bg-[#B45309] hover:bg-[#D97706] border border-[#F59E0B]/60 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                                    >
                                      <ArrowDownToLine className="w-3 h-3" />
                                      <span>Drop {safeQty}</span>
                                    </button>
                                  )}
                                  {onTrashItem && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onTrashItem(activeDef.id, safeQty);
                                        setActionQty('1');
                                      }}
                                      className="py-1.5 px-2 rounded bg-[#7F1D1D] hover:bg-[#991B1B] border border-[#EF4444]/60 text-[#FEE2E2] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span>Trash {safeQty}</span>
                                    </button>
                                  )}
                                </div>
                                <div className="text-[10px] leading-snug">
                                  {activeDef.isLock ? (
                                    <span className="text-[#FCA5A5]">
                                      Trash: 0 Gems (Blok Lock tidak menghasilkan Gems).
                                    </span>
                                  ) : supporterTier === 'none' ? (
                                    <span className="text-[#9EB7C5]">
                                      Trash: <strong className="text-[#FCA5A5]">0 Gems</strong> · Upgrade{' '}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setTab('shop');
                                          setShopCategory('supporter');
                                        }}
                                        className="underline text-[#FDE047] font-bold cursor-pointer"
                                      >
                                        Supporter
                                      </button>{' '}
                                      agar dapat Gems.
                                    </span>
                                  ) : (
                                    <span className="font-mono-num font-bold text-[#6EE7B7]">
                                      Trash Refund: +{trashRefund.toLocaleString('id-ID')} Gems (
                                      {supporterTier === 'super_supporter' ? 'SS 50%' : 'SUP 25%'})
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })()}
                        </>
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
