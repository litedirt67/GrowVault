import { Gift, MessageSquare, Server, Sparkles, X } from 'lucide-react';
import { getBlock } from '../assets/blocks/index';
import type { NpcActor } from '../game/npc';

interface NpcModalProps {
  npc: NpcActor;
  rewardClaimed: boolean;
  onClaimReward: (npc: NpcActor) => void;
  onOpenPrivateServer: () => void;
  onOpenCatalog: () => void;
  onClose: () => void;
}

export function NpcModal({
  npc,
  rewardClaimed,
  onClaimReward,
  onOpenPrivateServer,
  onOpenCatalog,
  onClose,
}: NpcModalProps) {
  const bonusBlock = npc.rewardBlockId ? getBlock(npc.rewardBlockId) : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[rgba(4,16,26,0.72)] flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="npc-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="gt-dialog w-full max-w-[430px] rounded-xl overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="gt-header px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border-2 border-white/40 shadow"
              style={{ backgroundColor: npc.color }}
            >
              <MessageSquare className="w-5 h-5 text-white stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <h2
                id="npc-modal-title"
                className="font-display font-black text-base sm:text-lg text-[#FFE66D] gt-title-stroke truncate"
              >
                {npc.name}
              </h2>
              <p className="text-[11px] text-[#CFF4FF] truncate">
                {npc.title} · <span className="font-mono-num text-[#6EE7B7]">Aktif</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="gt-btn-red w-8 h-8 rounded flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 stroke-[3]" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3.5 text-xs text-[#E8F9FF]">
          <div className="gt-subpanel rounded-lg p-3.5 bg-[rgba(10,36,52,0.92)] space-y-1.5">
            <div className="flex items-center gap-1.5 font-display font-bold text-sm text-[#FEF08A]">
              <Sparkles className="w-4 h-4 text-[#38BDF8]" />
              <span>Pesan</span>
            </div>
            <p className="text-[12px] text-[#E8F9FF] leading-relaxed italic">
              &quot;{npc.currentSpeech || npc.dialogueLines[0]}&quot;
            </p>
          </div>

          <div className="space-y-1.5">
            <p className="font-display font-bold text-xs text-[#A7F3D0]">
              Tips &amp; Info Dunia:
            </p>
            <ul className="list-disc list-inside space-y-1 text-[11px] text-[#CFF4FF] pl-1">
              {npc.dialogueLines.map((line, idx) => (
                <li key={idx} className="leading-snug">
                  {line}
                </li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPrivateServer();
              }}
              className="gv-btn-slate py-2 px-3 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Server className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>Private Server</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCatalog();
              }}
              className="gv-btn-slate py-2 px-3 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#FFE66D]" />
              <span>Katalog Item</span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-[#071924] bg-[rgba(8,30,44,0.92)] flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={rewardClaimed}
            onClick={() => onClaimReward(npc)}
            className={`px-3.5 py-2 rounded-lg font-display font-bold text-xs flex items-center gap-1.5 ${
              rewardClaimed
                ? 'gv-btn-slate text-[#9FCBDC] cursor-not-allowed opacity-75'
                : 'gt-btn-cyan cursor-pointer'
            }`}
          >
            <Gift className="w-4 h-4 text-[#FFE66D]" />
            <span>
              {rewardClaimed
                ? 'Sudah Diambil Hari Ini'
                : `Klaim +${npc.rewardGems} Gems${bonusBlock ? ` +${npc.rewardBlockCount ?? 1} ${bonusBlock.name}` : ''}`}
            </span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="gt-btn-green px-4 py-2 rounded-lg font-display font-bold text-xs cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
