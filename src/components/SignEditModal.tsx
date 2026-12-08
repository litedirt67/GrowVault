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
      <div className="gv-surface w-full max-w-md rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b-2 border-[#08141C] bg-[#173546] flex items-center justify-between">
          <div>
            <h2 id="sign-modal-title" className="font-display font-bold text-base text-[#FFF3D1]">
              Sign Board ({tx}, {ty})
            </h2>
            <p className="text-[11px] text-[#9EB7C5]">
              {canEdit ? 'Tulis pesan papan yang muncul saat pemain mendekat.' : 'Hanya pemilik world yang bisa mengubah teks papan.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Sign Board"
            className="gv-btn-slate w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          <label htmlFor="sign-text-input" className="block text-xs font-semibold text-[#D6E6EE]">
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
            className="w-full bg-[#0B1B24] border-2 border-[#24495E] rounded-lg px-3 py-2 text-sm text-[#FFF3D1] placeholder-[#6B8B9C] focus:outline-none focus:border-[#F5B82E]"
            autoFocus
          />
          <div className="flex items-center justify-between text-[11px] text-[#9EB7C5]">
            <span className="font-mono-num">{text.length}/60</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="gv-btn-slate px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
              {canEdit && (
                <button
                  type="submit"
                  className="gv-btn-gold px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                >
                  Simpan Teks
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
