import { useState } from 'react';
import { Box, PackageOpen, Sparkles, X } from 'lucide-react';
import { getBlock } from '../assets/blocks/index';
import { getItemRarityStyle } from '../game/rarity';
import type { InventorySlot } from '../game/types';
import type { DisplayBoxData } from '../game/displayBox';
import { BlockIcon } from './BlockIcon';

interface DisplayBoxModalProps {
  box: DisplayBoxData;
  backpack: InventorySlot[];
  isOwnerOrAdmin: boolean;
  onSetItem: (blockId: number, count: number) => void;
  onTakeItem: () => void;
  onClose: () => void;
}

export function DisplayBoxModal({
  box,
  backpack,
  isOwnerOrAdmin,
  onSetItem,
  onTakeItem,
  onClose,
}: DisplayBoxModalProps) {
  const currentDef = box.itemBlockId ? getBlock(box.itemBlockId) : null;
  const currentRarity = currentDef ? getItemRarityStyle(currentDef.rarity) : null;
  const [selectingItem, setSelectingItem] = useState(!box.itemBlockId && isOwnerOrAdmin);

  return (
    <div
      className="fixed inset-0 z-40 bg-[rgba(4,16,24,0.78)] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="displaybox-title"
    >
      <div className="gt-dialog w-full max-w-lg rounded-lg flex flex-col overflow-hidden shadow-2xl">
        {/* Classic Growtopia Header */}
        <div className="gt-header px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 gt-slot rounded-md flex items-center justify-center shrink-0">
              <Box className="w-5 h-5 text-[#FFE66D]" />
            </div>
            <div className="min-w-0">
              <h2
                id="displaybox-title"
                className="font-display font-black text-base sm:text-lg text-[#FFE66D] gt-title-stroke truncate"
              >
                Display Box
              </h2>
              <p className="text-[11px] text-[#CFF4FF] font-mono-num gv-text-stroke truncate">
                Pemilik: {box.ownerName} · ({box.tx},{box.ty})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Display Box"
            className="gt-btn-red w-8 h-8 rounded flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 stroke-[3]" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 space-y-4 text-xs text-[#E8F9FF]">
          {/* Main Showcase Pedestal */}
          <div className="gt-subpanel rounded-xl p-4 flex flex-col items-center text-center relative overflow-hidden bg-[rgba(8,26,38,0.85)]">
            <div className="absolute top-2 right-2 flex items-center gap-1 text-[10px] text-[#9DD6EC]">
              <Sparkles className="w-3 h-3 text-[#FEF08A]" />
              <span>Pajangan World</span>
            </div>

            {currentDef && currentRarity ? (
              <div className="flex flex-col items-center space-y-2.5 w-full">
                <div
                  className="w-20 h-20 rounded-2xl flex items-center justify-center border-2 my-1"
                  style={{
                    borderColor: currentRarity.borderColor,
                    backgroundColor: currentRarity.badgeBg,
                    boxShadow: `0 0 16px ${currentRarity.glowColor}`,
                  }}
                >
                  <BlockIcon blockId={currentDef.id} size={52} />
                </div>
                <div>
                  <h3 className="font-display font-extrabold text-lg text-[#FFF3D1] gv-text-stroke">
                    {currentDef.name}
                  </h3>
                  <div className="font-mono-num text-xs font-bold" style={{ color: currentRarity.textColor }}>
                    #{currentDef.id} · {currentRarity.label} (R{currentDef.rarity})
                  </div>
                </div>
                <p className="text-[11.5px] text-[#C6ECF8] max-w-sm leading-relaxed px-2">
                  {currentDef.description}
                </p>

                {isOwnerOrAdmin && (
                  <div className="pt-2 flex flex-wrap gap-2 justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        onTakeItem();
                        setSelectingItem(true);
                      }}
                      className="gt-btn-orange px-3.5 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer text-xs"
                    >
                      <PackageOpen className="w-3.5 h-3.5" />
                      <span>Ambil Kembali Item</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectingItem((v) => !v)}
                      className="gt-btn-cyan px-3.5 py-1.5 rounded-lg font-bold cursor-pointer text-xs"
                    >
                      {selectingItem ? 'Batal Ganti' : 'Ganti Item Pajangan'}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-6 flex flex-col items-center space-y-2">
                <div className="w-16 h-16 rounded-xl border-2 border-dashed border-[#24617F] bg-[rgba(12,39,56,0.6)] flex items-center justify-center">
                  <Box className="w-8 h-8 text-[#5FA5C4] opacity-60" />
                </div>
                <div className="font-bold text-sm text-[#FDE68A]">Kotak Pajangan Kosong</div>
                <p className="text-[11px] text-[#9FCBDC] max-w-xs">
                  {isOwnerOrAdmin
                    ? 'Pilih item dari tas ranselmu di bawah ini untuk dipamerkan di dalam kotak kaca!'
                    : 'Belum ada item yang dipamerkan di kotak display ini.'}
                </p>
              </div>
            )}
          </div>

          {/* Selecting item from backpack (owner or admin) */}
          {isOwnerOrAdmin && (selectingItem || !box.itemBlockId) && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-[#FEF08A]">
                <span>Pilih Item dari Tas untuk Dipajang:</span>
                <span className="font-mono-num text-[10px] text-[#A2D4E8] font-normal">
                  {backpack.length} slot tersedia
                </span>
              </div>
              <div className="gt-subpanel rounded-xl p-2.5 max-h-48 overflow-y-auto gv-scroll">
                {backpack.length === 0 ? (
                  <p className="text-center py-4 text-[#8CBBCF] italic">Tas ranselmu kosong.</p>
                ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                    {backpack.map((slot) => {
                      const def = getBlock(slot.blockId);
                      if (!def) return null;
                      const rarity = getItemRarityStyle(def.rarity);
                      return (
                        <button
                          key={slot.blockId}
                          type="button"
                          onClick={() => {
                            onSetItem(slot.blockId, 1);
                            setSelectingItem(false);
                          }}
                          className="gt-slot p-2 rounded-lg flex flex-col items-center gap-1 cursor-pointer hover:border-[#F5B82E] transition-colors relative"
                          title={`Pajang ${def.name}`}
                        >
                          <div
                            className="w-10 h-10 rounded flex items-center justify-center border"
                            style={{
                              borderColor: rarity.borderColor,
                              backgroundColor: rarity.badgeBg,
                            }}
                          >
                            <BlockIcon blockId={slot.blockId} size={28} />
                          </div>
                          <span className="text-[10px] font-semibold text-[#FFF7E1] truncate w-full text-center">
                            {def.name}
                          </span>
                          <span className="font-mono-num text-[9.5px] font-bold text-[#FDE68A]">
                            x{slot.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t-2 border-[#071924] bg-[rgba(10,36,52,0.75)] flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="gt-btn-cyan px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
          >
            Selesai / Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
