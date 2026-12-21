import { useState } from 'react';
import { Check, Lock, Plus, RefreshCw, Trash2, Users, X } from 'lucide-react';
import { getBlock } from '../assets/blocks/index';
import {
  getLockTileBudget,
  isAreaScopeLock,
  isWorldScopeLock,
  sanitizeAccessName,
  type PlacedLock,
} from '../game/locks';
import { BlockIcon } from './BlockIcon';

interface LockEditModalProps {
  lock: PlacedLock;
  canEdit: boolean;
  onSave: (patch: {
    isPublic: boolean;
    ignoreEmptyAir: boolean;
    accessList: string[];
    reapply: boolean;
  }) => void;
  onClose: () => void;
}

export function LockEditModal({ lock, canEdit, onSave, onClose }: LockEditModalProps) {
  const def = getBlock(lock.blockId);
  const isWorld = isWorldScopeLock(lock.blockId);
  const isArea = isAreaScopeLock(lock.blockId);
  const budget = getLockTileBudget(lock.blockId);

  const [isPublic, setIsPublic] = useState(lock.isPublic);
  const [ignoreEmptyAir, setIgnoreEmptyAir] = useState(lock.ignoreEmptyAir);
  const [accessList, setAccessList] = useState<string[]>(lock.accessList);
  const [newName, setNewName] = useState('');

  const handleAddAccess = () => {
    const clean = sanitizeAccessName(newName);
    if (!clean) return;
    if (accessList.some((n) => n.toLowerCase() === clean.toLowerCase())) {
      setNewName('');
      return;
    }
    setAccessList((prev) => [...prev.slice(0, 23), clean]);
    setNewName('');
  };

  const handleRemoveAccess = (name: string) => {
    setAccessList((prev) => prev.filter((n) => n !== name));
  };

  const handleSubmit = (reapply: boolean) => {
    onSave({ isPublic, ignoreEmptyAir, accessList, reapply });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-[rgba(4,16,24,0.72)] flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lock-edit-title"
    >
      <div className="gt-dialog w-full max-w-md rounded-lg overflow-hidden flex flex-col">
        {/* Classic Growtopia Header */}
        <div className="gt-header px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 gt-slot rounded-md flex items-center justify-center shrink-0">
              <BlockIcon blockId={lock.blockId} size={28} />
            </div>
            <div className="min-w-0">
              <h2
                id="lock-edit-title"
                className="font-display font-black text-base text-[#FFE66D] gt-title-stroke truncate"
              >
                Edit {def?.name ?? 'Lock'}
              </h2>
              <p className="text-[11px] text-[#CFF4FF] font-mono-num gv-text-stroke truncate">
                Pemilik: {lock.ownerName} · ({lock.tx},{lock.ty})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Edit Lock"
            className="gt-btn-red w-8 h-8 rounded flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 stroke-[3]" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3.5 text-xs text-[#E8F9FF]">
          {/* Scope info */}
          <div className="gt-subpanel rounded-lg px-3 py-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-semibold text-[#7CE2F7]">
              <Lock className="w-3.5 h-3.5" />
              {isWorld ? 'World Scope Lock' : isArea ? 'Area BFS Lock' : 'Special Security'}
            </span>
            <span className="font-mono-num text-[#FEF08A] font-bold">
              {isWorld
                ? 'Seluruh World'
                : isArea
                ? `${lock.tiles.length} / ${budget} tile`
                : 'Anti-Jam'}
            </span>
          </div>

          {/* Classic Growtopia Square Checkboxes */}
          <div className="space-y-2">
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => setIsPublic((v) => !v)}
              className="w-full gt-subpanel rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed hover:brightness-105"
            >
              <div>
                <div className="font-bold text-white">Allow anyone to build (Public)</div>
                <div className="text-[10px] text-[#A8DCF0]">
                  Jika aktif, semua pemain boleh break/place di area lock ini.
                </div>
              </div>
              <span
                className={`w-6 h-6 rounded border-2 border-[#071B27] flex items-center justify-center shrink-0 ${
                  isPublic ? 'gt-btn-green' : 'bg-[#082230] shadow-[inset_0_2px_0_rgba(0,0,0,0.45)]'
                }`}
                aria-hidden="true"
              >
                {isPublic && <Check className="w-3.5 h-3.5 stroke-[3.2]" />}
              </span>
            </button>

            {isArea && (
              <button
                type="button"
                disabled={!canEdit}
                onClick={() => setIgnoreEmptyAir((v) => !v)}
                className="w-full gt-subpanel rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed hover:brightness-105"
              >
                <div>
                  <div className="font-bold text-white">Ignore empty air</div>
                  <div className="text-[10px] text-[#A8DCF0]">
                    Hemat kuota tile — hanya mengunci blok padat/wallpaper.
                  </div>
                </div>
                <span
                  className={`w-6 h-6 rounded border-2 border-[#071B27] flex items-center justify-center shrink-0 ${
                    ignoreEmptyAir
                      ? 'gt-btn-green'
                      : 'bg-[#082230] shadow-[inset_0_2px_0_rgba(0,0,0,0.45)]'
                  }`}
                  aria-hidden="true"
                >
                  {ignoreEmptyAir && <Check className="w-3.5 h-3.5 stroke-[3.2]" />}
                </span>
              </button>
            )}
          </div>

          {/* Access List */}
          <div className="gt-subpanel rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#FEF08A] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                Access List ({accessList.length}/24)
              </span>
              <span className="text-[10px] text-[#9DD6EC]">0 Gem drop saat di-break</span>
            </div>

            {canEdit && (
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddAccess();
                    }
                  }}
                  placeholder="Tambah GrowID teman..."
                  maxLength={24}
                  aria-label="Tambah GrowID ke access list"
                  className="gt-input flex-1 rounded-md px-2.5 py-1.5 text-xs font-mono-num"
                />
                <button
                  type="button"
                  onClick={handleAddAccess}
                  className="gt-btn-green px-2.5 py-1.5 rounded-md font-bold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
            )}

            {accessList.length === 0 ? (
              <p className="text-[11px] text-[#9BCDE0] italic">
                Belum ada teman dengan akses di lock ini.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto gv-scroll">
                {accessList.map((name) => (
                  <span
                    key={name}
                    className="inline-flex items-center gap-1 bg-[#12394E] border border-[#7CE2F7]/60 px-2 py-0.5 rounded text-[11px] font-mono-num text-white"
                  >
                    {name}
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleRemoveAccess(name)}
                        aria-label={`Hapus akses ${name}`}
                        className="text-[#FCA5A5] hover:text-white cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>

          {!canEdit && (
            <p className="text-[11px] text-[#FDE68A]">
              Hanya pemilik ({lock.ownerName}) atau Admin/Owner yang dapat mengubah pengaturan lock ini.
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t-2 border-[#071924] bg-[rgba(10,36,52,0.7)] flex flex-wrap items-center justify-end gap-2">
          {canEdit && isArea && (
            <button
              type="button"
              onClick={() => handleSubmit(true)}
              className="gt-btn-cyan px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer mr-auto"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Re-apply Lock</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="gt-btn-cyan px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
          >
            Tutup
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => handleSubmit(false)}
              className="gt-btn-orange px-4 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer"
            >
              OK / Simpan
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
