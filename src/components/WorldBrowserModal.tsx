import { useEffect, useRef, useState } from 'react';
import {
  CloudUpload,
  Compass,
  Download,
  Lock,
  RefreshCw,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { sanitizeWorldName } from '../game/worldGen';
import type { HudSnapshot, WorldSummary } from '../game/types';

interface WorldBrowserModalProps {
  hud: HudSnapshot;
  isCloudSynced: boolean;
  cloudWorlds: WorldSummary[];
  loadingCloud: boolean;
  onRenderMinimap: (canvas: HTMLCanvasElement) => void;
  onExportBackup: () => void;
  onImportBackup: (rawJson: string) => { ok: boolean; message: string };
  onClose: () => void;
  onVisitWorld: (worldName: string) => void;
  onSaveCurrentWorld: () => void;
  onRefreshCloudWorlds: () => void;
}

const PRESET_WORLDS = [
  { name: 'START', subtitle: 'Plaza utama, rumah vault, chandelier, portal & cuaca', theme: 'Daylight' },
  { name: 'BUYWL', subtitle: 'Pasar trade vending machine, display lock & BGL', theme: 'Sunset' },
  { name: 'FARM', subtitle: '4 tingkat platform kayu penuh Gem Sapling', theme: 'Harvest' },
  { name: 'CAVE', subtitle: 'Tambang kristal gelap, obor, lava & danau bawah tanah', theme: 'Night' },
  { name: 'TRADE', subtitle: 'Aula marmer catur dengan Display Box & Lock', theme: 'Sunset' },
  { name: 'SKY', subtitle: 'Pulau melayang bersalju dan Pinball Bumper', theme: 'Crystal' },
];

export function WorldBrowserModal({
  hud,
  isCloudSynced,
  cloudWorlds,
  loadingCloud,
  onRenderMinimap,
  onExportBackup,
  onImportBackup,
  onClose,
  onVisitWorld,
  onSaveCurrentWorld,
  onRefreshCloudWorlds,
}: WorldBrowserModalProps) {
  const [customName, setCustomName] = useState('');
  const [backupNotice, setBackupNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (minimapRef.current) {
      onRenderMinimap(minimapRef.current);
    }
  }, [hud.worldName, hud.rleRuns, hud.worldTheme, onRenderMinimap]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = sanitizeWorldName(customName);
    if (!clean) return;
    onVisitWorld(clean);
    onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 256 * 1024) {
      setBackupNotice({ ok: false, text: 'File terlalu besar (maksimal 256 KB).' });
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const res = onImportBackup(text);
      setBackupNotice({ ok: res.ok, text: res.message });
      if (res.ok && minimapRef.current) {
        setTimeout(() => {
          if (minimapRef.current) onRenderMinimap(minimapRef.current);
        }, 40);
      }
    };
    reader.onerror = () => {
      setBackupNotice({ ok: false, text: 'Gagal membaca file backup.' });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const ratio =
    hud.rawBytes > 0 ? Math.max(0, Math.round((1 - hud.rleBytes / hud.rawBytes) * 100)) : 0;

  return (
    <div
      className="fixed inset-0 z-30 bg-[rgba(6,16,23,0.74)] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="world-modal-title"
    >
      <div className="gv-surface w-full max-w-3xl max-h-[88vh] rounded-xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b-2 border-[#08141C] flex items-center justify-between gap-4 bg-[#173546]">
          <div>
            <h2 id="world-modal-title" className="font-display font-extrabold text-lg sm:text-xl text-[#FFF3D1]">
              Pilih &amp; Kelola World
            </h2>
            <p className="text-xs text-[#9EB7C5]">
              Aktif: <span className="font-mono-num text-[#FDE68A]">{hud.worldName}</span> · RLE {hud.rleRuns} run ({ratio}% lebih ringkas)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Daftar World"
            className="gv-btn-slate w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto gv-scroll p-5 space-y-5">
          {/* Enter custom world name */}
          <form onSubmit={handleSubmit} className="space-y-2">
            <label htmlFor="world-name-input" className="block text-xs font-semibold text-[#D6E6EE]">
              Masuk atau Buat World Baru
            </label>
            <div className="flex gap-2">
              <input
                id="world-name-input"
                type="text"
                value={customName}
                maxLength={20}
                onChange={(e) => setCustomName(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))}
                placeholder="Contoh: MYVAULT, KEBUN1, BASE"
                className="flex-1 bg-[#0B1B24] border-2 border-[#24495E] rounded-lg px-3 py-2 text-sm font-mono-num text-[#FFF3D1] placeholder-[#6B8B9C] focus:outline-none focus:border-[#F5B82E]"
              />
              <button
                type="submit"
                disabled={!sanitizeWorldName(customName)}
                className="gv-btn-gold px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Compass className="w-4 h-4" />
                <span>Masuk</span>
              </button>
            </div>
          </form>

          {/* Active World Live Minimap + Cloud Sync + RLE Backup Export/Import */}
          <div className="gv-surface-deep rounded-lg p-3.5 flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <canvas
              ref={minimapRef}
              width={192}
              height={108}
              aria-label={`Pratinjau minimap world ${hud.worldName}`}
              className="w-44 h-[99px] rounded border-2 border-[#08141C] shrink-0"
              style={{ imageRendering: 'pixelated' }}
            />
            <div className="flex-1 min-w-0 space-y-2.5 text-xs w-full">
              <div>
                <div className="font-semibold text-[#FFF3D1]">
                  {hud.worldName} · {hud.isLocked ? `Terkunci (${hud.ownerName})` : 'Terbuka'}
                </div>
                <div className="text-[#9EB7C5] mt-0.5">
                  {isCloudSynced
                    ? 'Otomatis tersimpan ke Firestore (debounce 1.5s) atau unduh backup RLE.'
                    : 'Login Google di Keamanan [K] untuk sync Firebase, atau ekspor backup RLE lokal.'}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onSaveCurrentWorld}
                  className="gv-btn-emerald px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  <span>Simpan Cloud</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onExportBackup();
                    setBackupNotice({ ok: true, text: `Backup ${hud.worldName}.gvworld.json diunduh.` });
                  }}
                  className="gv-btn-slate px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Ekspor RLE</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="gv-btn-slate px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Impor RLE</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.gvworld.json"
                  onChange={handleFileChange}
                  className="hidden"
                  aria-label="Pilih file backup world RLE"
                />
              </div>
              {backupNotice && (
                <p className={`text-[11px] font-medium ${backupNotice.ok ? 'text-[#6EE7B7]' : 'text-[#FCA5A5]'}`}>
                  {backupNotice.text}
                </p>
              )}
            </div>
          </div>

          {/* Preset Worlds (6 curated V2 worlds) */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-[#B4CBD7]">World Bawaan (6 Preset)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {PRESET_WORLDS.map((w) => {
                const isCurrent = hud.worldName === w.name;
                return (
                  <button
                    key={w.name}
                    type="button"
                    onClick={() => {
                      onVisitWorld(w.name);
                      onClose();
                    }}
                    className={`p-3 rounded-lg border-2 text-left cursor-pointer transition-colors ${
                      isCurrent
                        ? 'bg-[#28536B] border-[#F5B82E]'
                        : 'bg-[#0F2430] border-[#08141C] hover:bg-[#193849]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-sm text-[#FFF3D1]">
                        {w.name}
                      </span>
                      <span className="text-[11px] text-[#7DD3FC]">
                        {isCurrent ? 'Aktif' : w.theme}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#9EB7C5] mt-1 leading-snug">{w.subtitle}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Public Firebase Cloud Worlds */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#B4CBD7]">World Publik di Firebase</h3>
              {isCloudSynced && (
                <button
                  type="button"
                  onClick={onRefreshCloudWorlds}
                  className="text-xs text-[#7DD3FC] hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingCloud ? 'animate-spin' : ''}`} />
                  <span>Segarkan</span>
                </button>
              )}
            </div>

            {!isCloudSynced ? (
              <p className="text-xs text-[#8BA7B7] gv-surface-deep rounded-lg p-3">
                Masuk dengan akun Google untuk melihat daftar world publik yang tersimpan di Firestore secara real-time.
              </p>
            ) : cloudWorlds.length === 0 ? (
              <p className="text-xs text-[#8BA7B7] gv-surface-deep rounded-lg p-3">
                Belum ada world tersimpan di cloud. Klik &ldquo;Simpan Cloud&rdquo; untuk mengunggah world pertamamu!
              </p>
            ) : (
              <div className="space-y-1.5">
                {cloudWorlds.map((cw) => (
                  <button
                    key={cw.name}
                    type="button"
                    onClick={() => {
                      onVisitWorld(cw.name);
                      onClose();
                    }}
                    className="w-full p-2.5 rounded-lg bg-[#0F2430] hover:bg-[#193849] border border-[#08141C] flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {cw.isLocked ? (
                        <Lock className="w-3.5 h-3.5 text-[#F5B82E] shrink-0" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5 text-[#6EE7B7] shrink-0" />
                      )}
                      <span className="font-mono-num font-bold text-xs text-[#FFF3D1] truncate">
                        {cw.name}
                      </span>
                      <span className="text-[11px] text-[#9EB7C5] truncate">
                        · {cw.ownerName}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#7DD3FC] capitalize shrink-0">
                      {cw.theme}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
