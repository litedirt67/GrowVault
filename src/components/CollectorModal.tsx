import { useMemo, useState } from 'react';
import {
  Cpu,
  Globe,
  Layers,
  Lock,
  Magnet,
  PackageOpen,
  PackagePlus,
  Power,
  Radio,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { getBlock } from '../assets/blocks/index';
import {
  getCollectorLabel,
  isItemCompatibleWithCollector,
  type CollectorMachineData,
} from '../game/collectors';
import { getItemRarityStyle } from '../game/rarity';
import type { InventorySlot } from '../game/types';
import { BlockIcon } from './BlockIcon';

interface CollectorModalProps {
  machine: CollectorMachineData;
  allMachines: CollectorMachineData[];
  backpack: InventorySlot[];
  activeRemoteTileKey: string | null;
  canEdit: boolean;
  onSelectMachine: (tx: number, ty: number) => void;
  onDeposit: (blockId: number, amount: number) => void;
  onWithdraw: (amount: number) => void;
  onClearFilter: () => void;
  onUpdateSettings: (
    patch: Partial<Pick<CollectorMachineData, 'active' | 'autoLockFirst' | 'allowPublicRemote'>>
  ) => void;
  onToggleEquipRemote: (tileKey: string | null) => void;
  onClose: () => void;
}

export function CollectorModal({
  machine,
  allMachines,
  backpack,
  activeRemoteTileKey,
  canEdit,
  onSelectMachine,
  onDeposit,
  onWithdraw,
  onClearFilter,
  onUpdateSettings,
  onToggleEquipRemote,
  onClose,
}: CollectorModalProps) {
  const isMagplant = machine.kind === 'magplant';
  const isGaia = machine.kind === 'gaia';
  const currentDef = machine.itemBlockId ? getBlock(machine.itemBlockId) : null;
  const currentRarity = currentDef ? getItemRarityStyle(currentDef.rarity) : null;
  const isRemoteLinked = isMagplant && activeRemoteTileKey === machine.tileKey;
  const capacityPct = Math.min(
    100,
    Math.round((machine.itemCount / Math.max(1, machine.maxCapacity)) * 100)
  );

  // Separate peer machines strictly by group: Magplants list Magplants; GAUTs list GAUTs
  const peerMachines = useMemo(() => {
    if (isMagplant) {
      return allMachines.filter((m) => m.kind === 'magplant');
    }
    return allMachines.filter((m) => m.kind === 'gaia' || m.kind === 'tesseract');
  }, [allMachines, isMagplant]);

  // Compatible backpack items for insertion
  const compatibleSlots = useMemo(() => {
    return backpack.filter((slot) => {
      if (slot.count <= 0) return false;
      if (!isItemCompatibleWithCollector(machine.kind, slot.blockId)) return false;
      if (machine.itemBlockId !== null && slot.blockId !== machine.itemBlockId) return false;
      return true;
    });
  }, [backpack, machine.kind, machine.itemBlockId]);

  const [selectedDepositId, setSelectedDepositId] = useState<number | null>(
    machine.itemBlockId ?? compatibleSlots[0]?.blockId ?? null
  );

  const activeDepositSlot =
    compatibleSlots.find((s) => s.blockId === (machine.itemBlockId ?? selectedDepositId)) ??
    compatibleSlots[0] ??
    null;
  const activeDepositDef = activeDepositSlot ? getBlock(activeDepositSlot.blockId) : null;

  const badgeText = isMagplant
    ? 'MAGPLANT 5000 · KAPASITAS 100.000'
    : isGaia
    ? 'GAUT · SEED ONLY · 5.000'
    : 'GAUT · BLOCK ONLY · 5.000';

  const ruleDescription = isMagplant
    ? 'Masukkan item dulu agar Magplant hanya menyedot drop item tersebut (radius 14 tile). Gems & item lain tidak ikut tersedot.'
    : isGaia
    ? "Gaia's Beacon adalah mesin GAUT khusus Seed (tanpa Remote). Masukkan Seed yang ingin dikumpulkan dalam radius 12 tile."
    : 'Unstable Tesseract adalah mesin GAUT khusus Block non-Seed (tanpa Remote). Masukkan Block yang ingin dikumpulkan dalam radius 12 tile.';

  return (
    <div
      className="fixed inset-0 z-40 bg-[rgba(4,16,24,0.82)] flex items-center justify-center p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="collector-modal-title"
      data-testid="collector-modal"
    >
      <div className="gt-dialog w-full max-w-2xl max-h-[92vh] rounded-xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="gt-header px-4 py-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 gt-slot rounded-lg flex items-center justify-center shrink-0 border-2 border-[#38BDF8]/60">
              <BlockIcon blockId={machine.blockId} size={30} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="collector-modal-title"
                  className="font-display font-black text-base sm:text-lg text-[#FFE66D] gt-title-stroke truncate"
                >
                  {getCollectorLabel(machine.kind)}
                </h2>
                <span
                  className={`px-2 py-0.5 rounded text-[9.5px] font-mono-num font-black tracking-wide border ${
                    isMagplant
                      ? 'bg-[#064E3B] border-[#34D399] text-[#A7F3D0]'
                      : 'bg-[#312E81] border-[#A78BFA] text-[#DDD6FE]'
                  }`}
                >
                  {badgeText}
                </span>
              </div>
              <p className="text-[11px] text-[#CFF4FF] font-mono-num gv-text-stroke truncate">
                Pemilik: {machine.ownerName} · Posisi ({machine.tx},{machine.ty}) · ID #{machine.blockId}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Panel Mesin"
            className="gt-btn-red w-8 h-8 rounded flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 stroke-[3]" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto gv-scroll p-3.5 sm:p-4 space-y-3.5 text-xs text-[#E8F9FF]">
          {/* Rule Callout & Status Controls */}
          <div className="gt-subpanel rounded-xl p-3 bg-[rgba(8,28,42,0.88)] space-y-2.5">
            <p className="text-[11.5px] text-[#BEEBF8] leading-relaxed">{ruleDescription}</p>

            <div className="flex flex-wrap items-center gap-2">
              {canEdit && (
                <button
                  type="button"
                  data-testid="collector-toggle-active"
                  onClick={() => onUpdateSettings({ active: !machine.active })}
                  className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer text-[11px] ${
                    machine.active ? 'gt-btn-green' : 'gt-btn-orange'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{machine.active ? 'Penyedot: AKTIF' : 'Penyedot: JEDA'}</span>
                </button>
              )}

              {isMagplant ? (
                <>
                  <button
                    type="button"
                    data-testid="collector-remote-btn"
                    disabled={!canEdit && !machine.allowPublicRemote && !isRemoteLinked}
                    onClick={() =>
                      onToggleEquipRemote(isRemoteLinked ? null : machine.tileKey)
                    }
                    className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 text-[11px] ${
                      !canEdit && !machine.allowPublicRemote && !isRemoteLinked
                        ? 'gt-slot text-[#7B9DB0] opacity-60 cursor-not-allowed'
                        : isRemoteLinked
                        ? 'gt-btn-orange cursor-pointer'
                        : 'gt-btn-cyan cursor-pointer'
                    }`}
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span>
                      {isRemoteLinked
                        ? 'Remote Terhubung (Lepas)'
                        : !canEdit && !machine.allowPublicRemote
                        ? 'Remote Terkunci (Privat)'
                        : 'Ambil / Pakai Magplant Remote'}
                    </span>
                  </button>

                  {canEdit && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ allowPublicRemote: !machine.allowPublicRemote })
                      }
                      className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer text-[11px] ${
                        machine.allowPublicRemote ? 'gt-btn-green' : 'gt-slot text-[#CFF4FF]'
                      }`}
                    >
                      {machine.allowPublicRemote ? (
                        <Globe className="w-3.5 h-3.5 text-[#A7F3D0]" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-[#FDE68A]" />
                      )}
                      <span>
                        {machine.allowPublicRemote ? 'BFG Remote: Publik' : 'BFG Remote: Privat'}
                      </span>
                    </button>
                  )}
                </>
              ) : (
                canEdit && (
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ autoLockFirst: !machine.autoLockFirst })}
                    className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer text-[11px] ${
                      machine.autoLockFirst ? 'gt-btn-green' : 'gt-slot text-[#CFF4FF]'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {machine.autoLockFirst
                        ? 'Auto-Kunci Drop Pertama: ON'
                        : 'Auto-Kunci Drop Pertama: OFF'}
                    </span>
                  </button>
                )
              )}
            </div>
          </div>

          {/* World Machine Switcher (Magplant lists other Magplants; GAUT lists other GAUTs) */}
          {peerMachines.length > 1 && (
            <div className="gt-subpanel rounded-xl p-3 bg-[rgba(7,24,36,0.82)] space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#FEF08A]">
                <span className="flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-[#7CE2F7]" />
                  <span>
                    {isMagplant
                      ? `Daftar Magplant di World Ini (${peerMachines.length})`
                      : `Daftar Mesin GAUT di World Ini (${peerMachines.length})`}
                  </span>
                </span>
                <span className="text-[10px] font-normal text-[#9DD6EC]">
                  Klik unit untuk pindah kelola
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-32 overflow-y-auto gv-scroll">
                {peerMachines.map((peer, idx) => {
                  const isCurrent = peer.tileKey === machine.tileKey;
                  const peerItem = peer.itemBlockId ? getBlock(peer.itemBlockId) : null;
                  const peerRemote = activeRemoteTileKey === peer.tileKey;
                  return (
                    <button
                      key={peer.tileKey}
                      type="button"
                      onClick={() => onSelectMachine(peer.tx, peer.ty)}
                      className={`p-2 rounded-lg flex items-center justify-between gap-2 text-left cursor-pointer border transition-colors ${
                        isCurrent
                          ? 'bg-[rgba(14,74,104,0.85)] border-[#FDE047]'
                          : 'gt-slot hover:border-[#38BDF8]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded bg-[#071924] border border-[#1E4F6B] flex items-center justify-center shrink-0">
                          {peerItem ? (
                            <BlockIcon blockId={peerItem.id} size={20} />
                          ) : (
                            <BlockIcon blockId={peer.blockId} size={20} />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-[11px] text-[#FFF7E1] truncate">
                            {peer.kind === 'magplant'
                              ? `Magplant #${idx + 1}`
                              : peer.kind === 'gaia'
                              ? `Gaia #${idx + 1}`
                              : `Tesseract #${idx + 1}`}{' '}
                            <span className="font-mono-num text-[10px] text-[#7CE2F7]">
                              ({peer.tx},{peer.ty})
                            </span>
                          </div>
                          <div className="text-[10px] text-[#BEEBF8] truncate">
                            {peerItem
                              ? `${peerItem.name} x${peer.itemCount.toLocaleString('id-ID')}`
                              : 'Belum diisi item'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {peerRemote && (
                          <span className="px-1.5 py-0.5 rounded bg-[#0284C7] text-[9px] font-mono-num font-black text-white">
                            REMOTE
                          </span>
                        )}
                        {isCurrent && (
                          <span className="px-1.5 py-0.5 rounded bg-[#F59E0B] text-[9px] font-black text-[#1E1302]">
                            AKTIF
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Internal Storage Pedestal & Retrieve Controls */}
          <div className="gt-subpanel rounded-xl p-3.5 bg-[rgba(8,26,38,0.9)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#FEF08A] flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#6EE7B7]" />
                <span>Penyimpanan Internal Mesin</span>
              </span>
              <span className="font-mono-num text-[11px] font-bold text-[#A7F3D0]">
                {machine.itemCount.toLocaleString('id-ID')} /{' '}
                {machine.maxCapacity.toLocaleString('id-ID')}
              </span>
            </div>

            <div className="w-full h-2 rounded-full bg-[#071924] overflow-hidden border border-[#14435E]">
              <div
                className="h-full transition-[width] duration-200"
                style={{
                  width: `${capacityPct}%`,
                  backgroundColor: isMagplant ? '#10B981' : '#8B5CF6',
                }}
              />
            </div>

            {currentDef && currentRarity ? (
              <div className="flex flex-col sm:flex-row items-center gap-3.5 pt-1">
                <div
                  className="w-16 h-16 rounded-xl flex items-center justify-center border-2 shrink-0"
                  style={{
                    borderColor: currentRarity.borderColor,
                    backgroundColor: currentRarity.badgeBg,
                    boxShadow: `0 0 14px ${currentRarity.glowColor}`,
                  }}
                >
                  <BlockIcon blockId={currentDef.id} size={44} />
                </div>

                <div className="flex-1 min-w-0 text-center sm:text-left space-y-1">
                  <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                    <h3 className="font-display font-extrabold text-base text-[#FFF7E1] gv-text-stroke">
                      {currentDef.name}
                    </h3>
                    <span
                      className="font-mono-num text-[11px] font-bold"
                      style={{ color: currentRarity.textColor }}
                    >
                      #{currentDef.id} · R{currentDef.rarity}
                    </span>
                  </div>
                  <div className="font-mono-num text-sm font-black text-[#6EE7B7]">
                    Tersimpan: {machine.itemCount.toLocaleString('id-ID')} unit
                  </div>
                  <p className="text-[10.5px] text-[#9FCBDC]">
                    {machine.itemCount > 0
                      ? `Hanya drop ${currentDef.name} yang akan tersedot ke mesin ini.`
                      : `Filter masih terkunci ke ${currentDef.name} (stok 0) untuk BFG atau reset filter di bawah.`}
                  </p>
                </div>

                {canEdit && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5 shrink-0">
                    {machine.itemCount > 0 ? (
                      <>
                        <button
                          type="button"
                          data-testid="collector-withdraw-1"
                          onClick={() => onWithdraw(1)}
                          className="gt-btn-orange px-2.5 py-1.5 rounded-lg font-bold text-[11px] cursor-pointer flex items-center gap-1"
                        >
                          <PackageOpen className="w-3.5 h-3.5" />
                          <span>Ambil 1</span>
                        </button>
                        {machine.itemCount >= 50 && (
                          <button
                            type="button"
                            onClick={() => onWithdraw(50)}
                            className="gt-btn-orange px-2.5 py-1.5 rounded-lg font-bold text-[11px] cursor-pointer"
                          >
                            Ambil 50
                          </button>
                        )}
                        <button
                          type="button"
                          data-testid="collector-withdraw-all"
                          onClick={() => onWithdraw(Math.min(200, machine.itemCount))}
                          className="gt-btn-cyan px-2.5 py-1.5 rounded-lg font-bold text-[11px] cursor-pointer"
                        >
                          {machine.itemCount > 200 ? 'Ambil 200 (1 Slot)' : 'Ambil Semua'}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        data-testid="collector-clear-filter"
                        onClick={onClearFilter}
                        className="gt-btn-red px-3 py-1.5 rounded-lg font-bold text-[11px] cursor-pointer flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Reset Filter</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="py-3 flex flex-col items-center text-center gap-1.5">
                <div className="w-12 h-12 rounded-xl border-2 border-dashed border-[#24617F] bg-[rgba(12,39,56,0.6)] flex items-center justify-center">
                  <Magnet className="w-6 h-6 text-[#7CE2F7]" />
                </div>
                <div className="font-bold text-sm text-[#FDE68A]">
                  Belum Ada Item yang Dimasukkan
                </div>
                <p className="text-[11px] text-[#9FCBDC] max-w-md">
                  {isMagplant
                    ? 'Sesuai aturan Magplant 5000: masukkan minimal 1x item dari tas di bawah dulu agar mesin tahu item mana yang harus ditarik!'
                    : 'Masukkan item yang sesuai dari tas di bawah untuk mengunci filter penyedotan mesin ini.'}
                </p>
              </div>
            )}
          </div>

          {/* Insert Item From Backpack */}
          {canEdit && (
            <div className="gt-subpanel rounded-xl p-3 bg-[rgba(9,32,48,0.88)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#FEF08A] flex items-center gap-1.5">
                  <PackagePlus className="w-4 h-4 text-[#38BDF8]" />
                  <span>
                    {machine.itemBlockId
                      ? `Tambah Stok ${currentDef?.name ?? `#${machine.itemBlockId}`} dari Tas:`
                      : 'Masukkan Item dari Tas ke Mesin:'}
                  </span>
                </span>
                <span className="font-mono-num text-[10px] text-[#A2D4E8]">
                  {compatibleSlots.length} item cocok
                </span>
              </div>

              {compatibleSlots.length === 0 ? (
                <p className="text-center py-3 text-[#8CBBCF] italic">
                  {machine.itemBlockId
                    ? `Tidak ada ${currentDef?.name ?? `#${machine.itemBlockId}`} di tasmu saat ini.`
                    : isGaia
                    ? 'Tidak ada Seed yang kompatibel di tas ranselmu.'
                    : machine.kind === 'tesseract'
                    ? 'Tidak ada Block non-Seed yang kompatibel di tas ranselmu.'
                    : 'Tas ranselmu kosong.'}
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 max-h-36 overflow-y-auto gv-scroll">
                    {compatibleSlots.map((slot) => {
                      const def = getBlock(slot.blockId);
                      if (!def) return null;
                      const rarity = getItemRarityStyle(def.rarity);
                      const isPicked = activeDepositSlot?.blockId === slot.blockId;
                      return (
                        <button
                          key={slot.blockId}
                          type="button"
                          data-testid={`collector-bag-item-${slot.blockId}`}
                          onClick={() => setSelectedDepositId(slot.blockId)}
                          className={`p-1.5 rounded-lg flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                            isPicked
                              ? 'gt-slot-active ring-2 ring-[#FDE047]'
                              : 'gt-slot hover:border-[#38BDF8]'
                          }`}
                          title={`Pilih ${def.name} (x${slot.count})`}
                        >
                          <div
                            className="w-9 h-9 rounded flex items-center justify-center border"
                            style={{
                              borderColor: rarity.borderColor,
                              backgroundColor: rarity.badgeBg,
                            }}
                          >
                            <BlockIcon blockId={slot.blockId} size={26} />
                          </div>
                          <span className="text-[9.5px] font-semibold text-[#FFF7E1] truncate w-full text-center">
                            {def.name}
                          </span>
                          <span className="font-mono-num text-[9px] font-bold text-[#FDE68A]">
                            x{slot.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {activeDepositSlot && activeDepositDef && (
                    <div className="pt-2 border-t border-[#14435E] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <BlockIcon blockId={activeDepositDef.id} size={22} />
                        <span className="font-bold text-[#FFF7E1] truncate">
                          {activeDepositDef.name}{' '}
                          <span className="font-mono-num text-[#FDE68A]">
                            (Di tas: x{activeDepositSlot.count})
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          data-testid="collector-deposit-1"
                          onClick={() => onDeposit(activeDepositSlot.blockId, 1)}
                          className="gt-btn-green px-2.5 py-1 rounded text-[11px] font-extrabold cursor-pointer"
                        >
                          +1
                        </button>
                        {activeDepositSlot.count >= 50 && (
                          <button
                            type="button"
                            onClick={() => onDeposit(activeDepositSlot.blockId, 50)}
                            className="gt-btn-green px-2.5 py-1 rounded text-[11px] font-extrabold cursor-pointer"
                          >
                            +50
                          </button>
                        )}
                        <button
                          type="button"
                          data-testid="collector-deposit-all"
                          onClick={() =>
                            onDeposit(activeDepositSlot.blockId, activeDepositSlot.count)
                          }
                          className="gt-btn-cyan px-3 py-1 rounded text-[11px] font-extrabold cursor-pointer"
                        >
                          Masukkan Semua ({activeDepositSlot.count})
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t-2 border-[#071924] bg-[rgba(10,36,52,0.85)] flex items-center justify-between gap-2 shrink-0">
          <span className="text-[10.5px] text-[#9FCBDC] truncate">
            {machine.itemCount > 0
              ? 'Ambil semua isi mesin sebelum menghancurkan bloknya.'
              : 'Mesin kosong — aman dipindahkan atau diisi ulang.'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="gt-btn-cyan px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
