import { useState } from 'react';
import { X } from 'lucide-react';
import { sanitizeSignText } from '../game/backup';

interface SignEditModalProps {
  tx: number;
  ty: number;
  initialText: string;
  canEdit: boolean;
  onSave: (text: string) => void;
  onClose: () => void;
}

export function SignEditModal({
  tx,
  ty,
  initialText,
  canEdit,
  onSave,
  onClose,
}: SignEditModalProps) {
  const [text, setText] = useState(initialText);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(sanitizeSignText(text));
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-[rgba(6,16,23,0.72)] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sign-modal-title"
    >
      <div className="gt-dialog w-full max-w-md rounded-lg overflow-hidden">
        <div className="gt-header px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="sign-modal-title"
              className="font-display font-black text-base text-[#FFE66D] gt-title-stroke truncate"
            >
              Edit Sign ({tx}, {ty})
            </h2>
            <p className="text-[11px] text-[#CFF4FF] gv-text-stroke truncate">
              {canEdit
                ? 'Tulis pesan papan yang muncul saat pemain mendekat.'
                : 'Hanya pemilik world yang bisa mengubah teks papan.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Sign Board"
            className="gt-btn-red w-8 h-8 rounded flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 stroke-[3]" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          <label htmlFor="sign-text-input" className="block text-xs font-bold text-[#FFE66D] gv-text-stroke">
            Teks Papan (maks 60 karakter)
          </label>
          <input
            id="sign-text-input"
            type="text"
            maxLength={60}
            value={text}
            readOnly={!canEdit}
            onChange={(e) => setText(e.target.value)}
            placeholder="Contoh: Jual WL 150 Gem · Selamat datang!"
            className="gt-input w-full rounded px-3 py-2 text-sm"
            autoFocus
          />
          <div className="flex items-center justify-between text-[11px] text-[#CFF4FF] pt-1">
            <span className="font-mono-num font-bold">{text.length}/60</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="gt-btn-cyan px-3.5 py-1.5 rounded text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                Batal
              </button>
              {canEdit && (
                <button
                  type="submit"
                  className="gt-btn-orange px-4 py-1.5 rounded text-xs font-extrabold cursor-pointer whitespace-nowrap"
                >
                  OK / Simpan
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
