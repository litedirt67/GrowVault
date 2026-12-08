import { CloudUpload, Home, Play, RotateCcw } from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface PauseModalProps {
  hud: HudSnapshot;
  gems: number;
  isCloudSynced: boolean;
  onResume: () => void;
  onSaveCloud: () => void;
  onRespawn: () => void;
  onReturnTitle: () => void;
}

export function PauseModal({
  hud,
  gems,
  isCloudSynced,
  onResume,
  onSaveCloud,
  onRespawn,
  onReturnTitle,
}: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 bg-[rgba(6,16,23,0.72)] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
    >
      <div className="gv-surface w-full max-w-md rounded-xl p-6 space-y-5">
        <div className="text-center space-y-1">
          <h2 id="pause-title" className="font-display font-extrabold text-2xl text-[#FFF3D1]">
            Permainan Dijeda
          </h2>
          <p className="text-xs text-[#9EB7C5]">
            World {hud.worldName} · {hud.isLocked ? `Terkunci (${hud.ownerName})` : 'Terbuka'}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="gv-surface-deep rounded-lg p-3 text-center">
            <div className="font-mono-num font-bold text-lg text-[#6EE7B7]">
              {Math.round(gems).toLocaleString('id-ID')}
            </div>
            <div className="text-[11px] text-[#9EB7C5]">Gems</div>
          </div>
          <div className="gv-surface-deep rounded-lg p-3 text-center">
            <div className="font-mono-num font-bold text-lg text-[#FDE68A]">
              {hud.blocksBroken}
            </div>
            <div className="text-[11px] text-[#9EB7C5]">Hancur</div>
          </div>
          <div className="gv-surface-deep rounded-lg p-3 text-center">
            <div className="font-mono-num font-bold text-lg text-[#7DD3FC]">
              {hud.blocksPlaced}
            </div>
            <div className="text-[11px] text-[#9EB7C5]">Terpasang</div>
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            className="gv-btn-gold w-full py-2.5 px-4 rounded-lg font-display font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Lanjutkan</span>
          </button>

          <button
            type="button"
            onClick={onSaveCloud}
            className="gv-btn-emerald w-full py-2.5 px-4 rounded-lg font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <CloudUpload className="w-4 h-4" />
            <span>{isCloudSynced ? 'Simpan ke Firebase' : 'Simpan World (Lokal)'}</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onRespawn}
              className="gv-btn-slate py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Ke Main Door</span>
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="gv-btn-slate py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Layar Utama</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
