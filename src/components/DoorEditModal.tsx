import { useState } from 'react';
import { DoorOpen, X } from 'lucide-react';
import { getBlock } from '../assets/blocks/index';
import type { DoorConfig } from '../game/doors';
import { BlockIcon } from './BlockIcon';

interface DoorEditModalProps {
  door: DoorConfig;
  blockId: number;
  canEdit: boolean;
  onSave: (patch: {
    label: string;
    doorId: string;
    destination: string;
    isPublic: boolean;
  }) => void;
  onClose: () => void;
}

const QUICK_WORLDS = ['START', 'BUYWL', 'FARM', 'TRADE', 'SKY', 'CAVE'];

export function DoorEditModal({ door, blockId, canEdit, onSave, onClose }: DoorEditModalProps) {
  const def = getBlock(blockId);
  const [label, setLabel] = useState(door.label);
  const [doorId, setDoorId] = useState(door.doorId);
  const [destination, setDestination] = useState(door.destination);
  const [isPublic, setIsPublic] = useState(door.isPublic);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({ label, doorId, destination, isPublic });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-[rgba(4,16,24,0.72)] flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="door-edit-title"
    >
      <form
        onSubmit={handleSubmit}
        className="gt-dialog w-full max-w-md rounded-xl overflow-hidden flex flex-col"
      >
        <div className="px-4 py-3 border-b-2 border-[#071924] bg-[rgba(12,48,68,0.65)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 gt-slot rounded-lg flex items-center justify-center shrink-0">
              <BlockIcon blockId={blockId} size={28} />
            </div>
            <div className="min-w-0">
              <h2
                id="door-edit-title"
                className="font-display font-extrabold text-base text-[#FEF08A] gv-text-stroke truncate"
              >
                Edit {def?.name ?? 'Door'}
              </h2>
              <p className="text-[11px] text-[#CFF4FF] font-mono-num">
                Blok pintu 1×1 · ({door.tx},{door.ty})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Edit Door"
            className="gt-btn-cyan w-8 h-8 rounded-md flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs text-[#E8F9FF]">
          <div>
            <label htmlFor="door-label" className="block font-bold text-[#FEF08A] mb-1">
              Label Pintu (tampil di atas pintu)
            </label>
            <input
              id="door-label"
              type="text"
              value={label}
              disabled={!canEdit}
              maxLength={32}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Contoh: TOKO, FARM, VIP ROOM"
              className="gt-input w-full rounded-md px-3 py-1.5 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="door-id" className="block font-bold text-[#7CE2F7] mb-1">
                Door ID (opsional)
              </label>
              <input
                id="door-id"
                type="text"
                value={doorId}
                disabled={!canEdit}
                maxLength={16}
                onChange={(e) => setDoorId(e.target.value.toUpperCase())}
                placeholder="ROOM1"
                className="gt-input w-full rounded-md px-3 py-1.5 text-xs font-mono-num"
              />
            </div>

            <div>
              <label htmlFor="door-dest" className="block font-bold text-[#6EE7B7] mb-1">
                Destination (Tujuan)
              </label>
              <input
                id="door-dest"
                type="text"
                value={destination}
                disabled={!canEdit}
                maxLength={36}
                onChange={(e) => setDestination(e.target.value.toUpperCase())}
                placeholder="BUYWL atau :ROOM2"
                className="gt-input w-full rounded-md px-3 py-1.5 text-xs font-mono-num"
              />
            </div>
          </div>

          <p className="text-[10px] text-[#BEEBF8] leading-snug">
            Format Growtopia: <span className="font-mono-num text-[#FEF08A]">WORLD</span>,{' '}
            <span className="font-mono-num text-[#FEF08A]">WORLD:ID</span>, atau{' '}
            <span className="font-mono-num text-[#FEF08A]">:ID</span> (teleport dalam world yang sama).
          </p>

          {canEdit && (
            <div className="flex flex-wrap gap-1.5">
              {QUICK_WORLDS.map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => {
                    setDestination(w);
                    if (!label) setLabel(w);
                  }}
                  className="px-2 py-1 rounded bg-[#0E394E] hover:bg-[#195775] border border-[#7CE2F7]/50 text-[10px] font-mono-num font-bold text-[#D9F7FF] cursor-pointer"
                >
                  {w}
                </button>
              ))}
            </div>
          )}

          <label className="gt-subpanel rounded-lg px-3 py-2 flex items-center justify-between gap-2 cursor-pointer">
            <span className="font-bold text-white flex items-center gap-1.5">
              <DoorOpen className="w-3.5 h-3.5 text-[#7CE2F7]" />
              Is open to public (Semua boleh masuk)
            </span>
            <input
              type="checkbox"
              checked={isPublic}
              disabled={!canEdit}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="w-4 h-4 accent-[#34D399] cursor-pointer"
            />
          </label>
        </div>

        <div className="px-4 py-3 border-t-2 border-[#071924] bg-[rgba(10,36,52,0.7)] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="gt-btn-cyan px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
          >
            Batal
          </button>
          {canEdit && (
            <button
              type="submit"
              className="gt-btn-orange px-4 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer"
            >
              OK / Simpan
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
