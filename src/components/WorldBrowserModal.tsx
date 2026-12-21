import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CloudUpload,
  Compass,
  Download,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  Shuffle,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { ROLE_META } from '../game/roles';
import { sanitizeWorldName } from '../game/worldGen';
import type { HudSnapshot, Role, SupporterTier, WorldSummary } from '../game/types';

type WorldTab = 'all' | 'recent' | 'featured' | 'cloud' | 'backup';

interface WorldBrowserModalProps {
  /** 'fullscreen' = authentic Growtopia World Select after Log On / Exit World; 'overlay' = opened inside a world */
  mode?: 'fullscreen' | 'overlay';
  hud: HudSnapshot;
  gems: number;
  playerName: string;
  role: Role;
  supporterTier?: SupporterTier;
  recentWorlds?: string[];
  isCloudSynced: boolean;
  cloudWorlds: WorldSummary[];
  loadingCloud: boolean;
  onRenderMinimap: (canvas: HTMLCanvasElement) => void;
  onExportBackup: () => void;
  onImportBackup: (rawJson: string) => { ok: boolean; message: string };
  onClose: () => void;
  onBackToTitle?: () => void;
  onOpenAuth?: () => void;
  onVisitWorld: (worldName: string) => void;
  onSaveCurrentWorld: () => void;
  onRefreshCloudWorlds: () => void;
}

interface PresetWorldDef {
  name: string;
  subtitle: string;
  category: 'Main' | 'Trade' | 'Farm' | 'Adventure';
  theme: string;
  gradient: string;
  biome: 'plaza' | 'bazaar' | 'farm' | 'cave' | 'marble' | 'sky' | 'fishing' | 'lava';
  locked?: boolean;
}

const PRESET_WORLDS: readonly PresetWorldDef[] = [
  {
    name: 'START',
    subtitle: 'Plaza utama, rumah vault, chandelier & portal',
    category: 'Main',
    theme: 'Daylight',
    gradient: 'from-[#38B6E8] via-[#248EC4] to-[#135F8C]',
    biome: 'plaza',
    locked: true,
  },
  {
    name: 'BUYWL',
    subtitle: 'Pasar trade vending machine, lock & BGL',
    category: 'Trade',
    theme: 'Sunset',
    gradient: 'from-[#F09235] via-[#CE631E] to-[#8F350B]',
    biome: 'bazaar',
  },
  {
    name: 'FARM',
    subtitle: '4 tingkat platform kayu penuh Gem Sapling',
    category: 'Farm',
    theme: 'Harvest',
    gradient: 'from-[#34C76E] via-[#1FA052] to-[#116434]',
    biome: 'farm',
  },
  {
    name: 'TRADE',
    subtitle: 'Aula marmer catur dengan Display Box & Lock',
    category: 'Trade',
    theme: 'Golden',
    gradient: 'from-[#E8B12E] via-[#BD7F12] to-[#7D4B07]',
    biome: 'marble',
  },
  {
    name: 'CAVE',
    subtitle: 'Tambang kristal, obor, lava & danau bawah tanah',
    category: 'Adventure',
    theme: 'Night',
    gradient: 'from-[#6462B0] via-[#454184] to-[#26234F]',
    biome: 'cave',
  },
  {
    name: 'SKY',
    subtitle: 'Pulau melayang bersalju dan Pinball Bumper',
    category: 'Adventure',
    theme: 'Crystal',
    gradient: 'from-[#44CDD4] via-[#2396A6] to-[#125E6E]',
    biome: 'sky',
  },
  {
    name: 'FISH',
    subtitle: 'World terbuka untuk mancing & aura farming',
    category: 'Farm',
    theme: 'Ocean',
    gradient: 'from-[#28A8D8] via-[#1778A8] to-[#0D466E]',
    biome: 'fishing',
  },
  {
    name: 'BUYROD',
    subtitle: 'Buat atau kunjungi pusat pancingan & gear seed',
    category: 'Trade',
    theme: 'Crimson',
    gradient: 'from-[#DC5C4D] via-[#B23B32] to-[#6E1F1B]',
    biome: 'lava',
  },
];

const RANDOM_PREFIXES = ['VAULT', 'GROW', 'GEM', 'FARM', 'FISH', 'SKY', 'LOCK', 'MYTH'];

/**
 * Tiny crisp pixel-art biome silhouette strip rendered inside classic Growtopia world tiles.
 */
function BiomeSilhouette({ biome }: { biome: PresetWorldDef['biome'] }) {
  switch (biome) {
    case 'plaza':
      return (
        <svg viewBox="0 0 120 22" className="w-full h-4 opacity-45" preserveAspectRatio="none" aria-hidden="true">
          <rect x="0" y="14" width="120" height="8" fill="#071924" />
          <rect x="14" y="6" width="16" height="10" fill="#071924" />
          <polygon points="12,6 22,0 32,6" fill="#071924" />
          <rect x="52" y="8" width="16" height="8" fill="#071924" />
          <rect x="86" y="4" width="6" height="12" fill="#071924" />
          <rect x="82" y="2" width="14" height="6" fill="#071924" />
        </svg>
      );
    case 'bazaar':
      return (
        <svg viewBox="0 0 120 22" className="w-full h-4 opacity-45" preserveAspectRatio="none" aria-hidden="true">
          <rect x="0" y="15" width="120" height="7" fill="#071924" />
          <rect x="10" y="7" width="22" height="8" fill="#071924" />
          <rect x="44" y="5" width="30" height="10" fill="#071924" />
          <rect x="86" y="8" width="22" height="7" fill="#071924" />
          <rect x="48" y="2" width="22" height="3" fill="#FFF0A8" />
        </svg>
      );
    case 'farm':
      return (
        <svg viewBox="0 0 120 22" className="w-full h-4 opacity-45" preserveAspectRatio="none" aria-hidden="true">
          <rect x="0" y="16" width="120" height="6" fill="#071924" />
          <rect x="6" y="10" width="108" height="2" fill="#071924" />
          <rect x="16" y="4" width="10" height="6" fill="#071924" />
          <rect x="40" y="4" width="10" height="6" fill="#071924" />
          <rect x="64" y="4" width="10" height="6" fill="#071924" />
          <rect x="88" y="4" width="10" height="6" fill="#071924" />
        </svg>
      );
    case 'cave':
      return (
        <svg viewBox="0 0 120 22" className="w-full h-4 opacity-50" preserveAspectRatio="none" aria-hidden="true">
          <polygon points="0,22 14,6 28,16 46,2 64,14 82,4 102,14 120,8 120,22" fill="#071924" />
          <polygon points="46,4 49,10 43,10" fill="#A5F3FC" />
          <polygon points="82,6 85,12 79,12" fill="#FDE047" />
        </svg>
      );
    case 'marble':
      return (
        <svg viewBox="0 0 120 22" className="w-full h-4 opacity-45" preserveAspectRatio="none" aria-hidden="true">
          <rect x="0" y="15" width="120" height="7" fill="#071924" />
          <rect x="16" y="4" width="6" height="11" fill="#071924" />
          <rect x="42" y="4" width="6" height="11" fill="#071924" />
          <rect x="72" y="4" width="6" height="11" fill="#071924" />
          <rect x="98" y="4" width="6" height="11" fill="#071924" />
          <rect x="12" y="2" width="96" height="3" fill="#071924" />
        </svg>
      );
    case 'sky':
      return (
        <svg viewBox="0 0 120 22" className="w-full h-4 opacity-55" preserveAspectRatio="none" aria-hidden="true">
          <rect x="8" y="10" width="28" height="6" fill="#FFFFFF" />
          <rect x="14" y="6" width="16" height="5" fill="#FFFFFF" />
          <rect x="52" y="13" width="32" height="6" fill="#FFFFFF" />
          <rect x="60" y="9" width="16" height="5" fill="#FFFFFF" />
          <rect x="94" y="8" width="20" height="5" fill="#FFFFFF" />
        </svg>
      );
    case 'fishing':
      return (
        <svg viewBox="0 0 120 22" className="w-full h-4 opacity-50" preserveAspectRatio="none" aria-hidden="true">
          <rect x="0" y="13" width="120" height="9" fill="#071924" />
          <rect x="0" y="9" width="44" height="3" fill="#071924" />
          <rect x="12" y="12" width="4" height="8" fill="#071924" />
          <rect x="34" y="12" width="4" height="8" fill="#071924" />
          <rect x="56" y="11" width="14" height="2" fill="#BAE6FD" />
          <rect x="84" y="11" width="18" height="2" fill="#BAE6FD" />
        </svg>
      );
    case 'lava':
      return (
        <svg viewBox="0 0 120 22" className="w-full h-4 opacity-45" preserveAspectRatio="none" aria-hidden="true">
          <rect x="0" y="15" width="120" height="7" fill="#071924" />
          <polygon points="10,15 24,4 38,15" fill="#071924" />
          <polygon points="62,15 78,2 94,15" fill="#071924" />
          <rect x="44" y="13" width="12" height="3" fill="#FDE047" />
        </svg>
      );
  }
}

/**
 * Authentic classic Growtopia "Select World" ("Where would you like to go?") screen:
 * - In 'fullscreen' mode (after Log On or Exit World), expands smoothly over the sunlit panning world
 *   just like Growtopia's iconic World Menu with top player/gem bar and Log Out button.
 * - In 'overlay' mode (opened inside a world via [G] or world plaque), opens with Back/Close button.
 */
export function WorldBrowserModal({
  mode = 'overlay',
  hud,
  gems,
  playerName,
  role,
  supporterTier = 'none',
  recentWorlds = [],
  isCloudSynced,
  cloudWorlds,
  loadingCloud,
  onRenderMinimap,
  onExportBackup,
  onImportBackup,
  onClose,
  onBackToTitle,
  onOpenAuth,
  onVisitWorld,
  onSaveCurrentWorld,
  onRefreshCloudWorlds,
}: WorldBrowserModalProps) {
  const [tab, setTab] = useState<WorldTab>('all');
  const [customName, setCustomName] = useState('');
  const [backupNotice, setBackupNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const roleMeta = ROLE_META[role];

  useEffect(() => {
    if (tab === 'backup' && minimapRef.current) {
      onRenderMinimap(minimapRef.current);
    }
  }, [tab, hud.worldName, hud.rleRuns, hud.worldTheme, onRenderMinimap]);

  const cleanInput = sanitizeWorldName(customName);

  const filteredPresets = useMemo(() => {
    if (!cleanInput) return PRESET_WORLDS;
    return PRESET_WORLDS.filter(
      (w) =>
        w.name.includes(cleanInput) ||
        w.subtitle.toUpperCase().includes(cleanInput) ||
        w.category.toUpperCase().includes(cleanInput)
    );
  }, [cleanInput]);

  const filteredRecent = useMemo(() => {
    const list = recentWorlds.filter((n) => n && n.length > 0);
    if (!cleanInput) return list;
    return list.filter((n) => n.includes(cleanInput));
  }, [recentWorlds, cleanInput]);

  const filteredCloud = useMemo(() => {
    if (!cleanInput) return cloudWorlds;
    return cloudWorlds.filter(
      (cw) =>
        cw.name.toUpperCase().includes(cleanInput) ||
        cw.ownerName.toUpperCase().includes(cleanInput)
    );
  }, [cloudWorlds, cleanInput]);

  const handleEnter = (worldName: string) => {
    const clean = sanitizeWorldName(worldName);
    if (!clean) return;
    onVisitWorld(clean);
    if (mode === 'overlay') onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleanInput) return;
    handleEnter(cleanInput);
  };

  const handleRandomWorld = () => {
    const prefix = RANDOM_PREFIXES[Math.floor(Math.random() * RANDOM_PREFIXES.length)];
    const num = Math.floor(100 + Math.random() * 899);
    const name = `${prefix}${num}`;
    setCustomName(name);
    handleEnter(name);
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

  const isFullscreen = mode === 'fullscreen';

  return (
    <div
      className={`fixed inset-0 z-30 flex flex-col ${
        isFullscreen
          ? 'bg-[rgba(7,28,44,0.34)] p-2.5 sm:p-5'
          : 'bg-[rgba(4,16,26,0.68)] items-center justify-center p-2.5 sm:p-5'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="world-modal-title"
      onClick={(e) => {
        if (!isFullscreen && e.target === e.currentTarget) onClose();
      }}
    >
      {/* Top Growtopia Perimeter Bar (Fullscreen World Select) */}
      {isFullscreen && (
        <div className="w-full max-w-5xl mx-auto mb-2.5 flex items-center justify-between gap-2 shrink-0">
          <div className="gt-drawer rounded-lg px-3 py-1.5 flex items-center gap-2 min-w-0">
            <div className="min-w-0 flex items-center gap-1.5 text-xs sm:text-sm">
              {supporterTier === 'super_supporter' && (
                <span className="font-mono-num text-[10px] font-black text-[#FEF08A] gv-text-stroke">
                  [SS]
                </span>
              )}
              {supporterTier === 'supporter' && (
                <span className="font-mono-num text-[10px] font-black text-[#7DD3FC] gv-text-stroke">
                  [SUP]
                </span>
              )}
              <span
                className="font-display font-black truncate gv-text-stroke"
                style={{
                  color:
                    supporterTier === 'super_supporter'
                      ? '#FDE047'
                      : supporterTier === 'supporter' && role === 'player'
                      ? '#7DD3FC'
                      : roleMeta.nameColor,
                }}
              >
                {playerName}
              </span>
              <span className="hidden sm:inline text-[#BCE6F5] text-xs gv-text-stroke">
                · {roleMeta.label}
              </span>
            </div>
            {onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="gt-btn-cyan px-2 py-1 rounded text-[11px] font-bold gv-text-stroke flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <KeyRound className="w-3 h-3 text-[#FFE66D]" />
                <span>GrowID</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="gt-gem-box rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
              <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                <polygon points="12,2 21,12 12,22 3,12" fill="#071924" />
                <polygon points="12,4.5 18.5,12 12,19.5 5.5,12" fill="#10B981" />
                <polygon points="12,4.5 15.2,12 12,15.5 8.8,12" fill="#6EE7B7" />
                <rect x="9" y="8" width="2.5" height="2.5" fill="#FFFFFF" />
              </svg>
              <span className="font-mono-num font-bold text-xs sm:text-sm text-[#A7F3D0] gv-text-stroke">
                {Math.round(gems).toLocaleString('id-ID')}
              </span>
            </div>
            {onBackToTitle && (
              <button
                type="button"
                onClick={onBackToTitle}
                className="gt-btn-red px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log Out</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Classic Growtopia Translucent Sky-Teal World Menu Dialog */}
      <div
        className={`gt-dialog w-full rounded-lg flex flex-col overflow-hidden ${
          isFullscreen
            ? 'max-w-5xl mx-auto flex-1 min-h-0'
            : 'max-w-4xl max-h-[89vh]'
        }`}
      >
        {/* Classic Yellow-Stroked World Menu Header + Search Bar */}
        <div className="gt-header px-4 sm:px-6 py-3.5 space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="world-modal-title"
                className="font-display font-black text-xl sm:text-2xl text-[#FFE66D] gt-title-stroke leading-tight truncate"
              >
                Where would you like to go?
              </h2>
              <p className="text-[11px] sm:text-xs text-[#D9F6FF] gv-text-stroke truncate mt-0.5">
                {isFullscreen
                  ? 'Ketik nama world untuk masuk atau membuat world baru, lalu tekan Enter World.'
                  : `World aktif: ${hud.worldName} · ${hud.isLocked ? `Terkunci (${hud.ownerName})` : 'Terbuka'}`}
              </p>
            </div>
            {!isFullscreen && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Kembali ke world"
                className="gt-btn-red w-8 h-8 rounded-md flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4 stroke-[3]" />
              </button>
            )}
          </div>

          {/* Iconic Inline Growtopia "World: [INPUT] [Enter World]" Row */}
          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <label
                htmlFor="world-name-input"
                className="font-display font-extrabold text-sm text-white gv-text-stroke shrink-0 hidden sm:inline"
              >
                World:
              </label>
              <input
                id="world-name-input"
                type="text"
                autoFocus={isFullscreen}
                value={customName}
                maxLength={20}
                onChange={(e) =>
                  setCustomName(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))
                }
                onKeyDown={(e) => e.stopPropagation()}
                placeholder="KETIK NAMA WORLD (MIS. START, BUYWL, KEBUN1)..."
                className="gt-input flex-1 rounded-md px-3.5 py-2.5 text-sm sm:text-base font-mono-num font-extrabold tracking-wider min-w-0"
              />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="submit"
                disabled={!cleanInput}
                className="gt-btn-orange flex-1 sm:flex-none px-6 py-2.5 rounded-md font-display text-sm sm:text-base font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 whitespace-nowrap"
              >
                <Compass className="w-4 h-4 shrink-0" />
                <span>Enter World</span>
              </button>
              <button
                type="button"
                onClick={handleRandomWorld}
                title="Masuk ke world acak baru"
                className="gt-btn-cyan px-3.5 py-2.5 rounded-md font-display text-xs sm:text-sm font-extrabold gv-text-stroke flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Shuffle className="w-4 h-4 text-[#FFE66D] shrink-0" />
                <span>Random</span>
              </button>
            </div>
          </form>

          {/* Compact unboxed GrowVault Gazette 1-line strip */}
          <div className="text-[11px] text-[#E6F9FF] gv-text-stroke flex items-center justify-between gap-2 overflow-hidden">
            <span className="truncate">
              <strong className="text-[#FFE66D]">GrowVault Gazette:</strong> Ketik nama bebas untuk buat world baru · Tekan [R] dekat air untuk mancing aura legendaris
            </span>
            {cleanInput && !PRESET_WORLDS.some((w) => w.name === cleanInput) && (
              <span className="font-mono-num text-[#6EE7B7] font-bold shrink-0 hidden md:inline">
                Enter untuk masuk / buat {cleanInput}
              </span>
            )}
          </div>
        </div>

        {/* Classic Beveled Filter Tab Bar */}
        <div className="px-4 sm:px-6 py-2 border-b-2 border-[#071B27] bg-[rgba(9,35,51,0.82)] flex items-center justify-between gap-2 overflow-x-auto shrink-0">
          <div className="flex items-center gap-1.5">
            {(
              [
                { key: 'all', label: 'All Worlds' },
                { key: 'recent', label: `Recent (${recentWorlds.length})` },
                { key: 'featured', label: 'Top & Trade' },
                { key: 'cloud', label: `Cloud (${cloudWorlds.length})` },
                { key: 'backup', label: 'Minimap & RLE' },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`px-3 py-1.5 rounded text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === item.key
                    ? 'gt-btn-orange'
                    : 'gt-slot text-[#DDF6FF] hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {!isFullscreen && (
            <button
              type="button"
              onClick={onSaveCurrentWorld}
              className="gt-btn-green px-3 py-1.5 rounded text-xs font-extrabold hidden sm:flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>Save {hud.worldName}</span>
            </button>
          )}
        </div>

        {/* Scrollable World Tile Wall */}
        <div className="flex-1 overflow-y-auto gv-scroll p-4 sm:p-5 space-y-5">
          {/* Quick Direct Create / Visit Card when user types a custom world name */}
          {cleanInput &&
            tab !== 'backup' &&
            !PRESET_WORLDS.some((w) => w.name === cleanInput) && (
              <button
                type="button"
                onClick={() => handleEnter(cleanInput)}
                className="gt-world-tile w-full rounded-lg p-3.5 text-left cursor-pointer bg-gradient-to-r from-[#28B865] via-[#1C9452] to-[#13693B] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-display font-black text-lg text-white gv-text-stroke tracking-wider truncate">
                    {cleanInput}
                  </div>
                  <p className="text-xs text-[#E8FFF2] drop-shadow-[0_1px_0_rgba(7,25,36,0.75)]">
                    Klik untuk langsung masuk atau generate world baru bernama {cleanInput}
                  </p>
                </div>
                <span className="gt-btn-orange px-4 py-1.5 rounded font-display font-black text-xs shrink-0 whitespace-nowrap">
                  Enter World
                </span>
              </button>
            )}

          {/* RECENT / MY WORLDS SHELF (Authentic Growtopia golden-bordered row) */}
          {(tab === 'all' || tab === 'recent') && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-[#FFE66D] gv-text-stroke">
                  Your Recent Worlds
                </h3>
                <span className="text-[11px] text-[#BCE6F5] font-mono-num">
                  {filteredRecent.length} world
                </span>
              </div>
              {filteredRecent.length === 0 ? (
                tab === 'recent' && (
                  <p className="text-xs text-[#BCE6F5] gt-subpanel rounded-lg p-3.5">
                    Belum ada riwayat world. Pilih salah satu world di bawah atau ketik nama baru untuk mulai menjelajah!
                  </p>
                )
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {filteredRecent.map((wName) => {
                    const isHere = !isFullscreen && hud.worldName === wName;
                    return (
                      <button
                        key={wName}
                        type="button"
                        onClick={() => handleEnter(wName)}
                        className={`gt-world-tile rounded-lg px-3 py-2.5 text-left cursor-pointer bg-gradient-to-b from-[#2A89B8] to-[#154E70] ${
                          isHere
                            ? 'ring-2 ring-[#FFE66D] ring-offset-1 ring-offset-[#071924]'
                            : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-display font-black text-sm text-[#FFF7C2] gv-text-stroke tracking-wide truncate">
                            {wName}
                          </span>
                          <span className="text-[9.5px] font-mono-num font-bold text-[#CFF4FF] gv-text-stroke shrink-0">
                            {isHere ? 'HERE' : 'GO'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ICONIC GROWTOPIA COLORFUL GLOSSY WORLD TILES */}
          {(tab === 'all' || tab === 'featured') && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-[#FFE66D] gv-text-stroke">
                  Featured &amp; Top Worlds
                </h3>
                <span className="text-[11px] text-[#BCE6F5]">
                  Klik kartu untuk masuk world
                </span>
              </div>
              {filteredPresets.length === 0 ? (
                <p className="text-xs text-[#BCE6F5] gt-subpanel rounded-lg p-3.5">
                  Tidak ada preset yang cocok dengan &ldquo;{cleanInput}&rdquo;. Tekan <strong>Enter World</strong> di atas untuk langsung membukanya!
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {filteredPresets.map((w) => {
                    const isCurrent = !isFullscreen && hud.worldName === w.name;
                    return (
                      <button
                        key={w.name}
                        type="button"
                        onClick={() => handleEnter(w.name)}
                        className={`gt-world-tile rounded-lg overflow-hidden text-left cursor-pointer bg-gradient-to-b ${w.gradient} flex flex-col justify-between min-h-[96px] ${
                          isCurrent
                            ? 'ring-2 ring-[#FFE66D] ring-offset-1 ring-offset-[#071924]'
                            : ''
                        }`}
                      >
                        <div className="p-2.5 pb-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-display font-black text-base text-white gv-text-stroke tracking-wide truncate">
                              {w.name}
                            </span>
                            <span className="flex items-center gap-0.5 text-[9.5px] font-bold text-[#FFF7C2] gv-text-stroke shrink-0">
                              {w.locked ? (
                                <Lock className="w-3 h-3 text-[#FFE66D]" aria-hidden="true" />
                              ) : (
                                <Unlock className="w-3 h-3 text-[#A7F3D0]" aria-hidden="true" />
                              )}
                              <span>{isCurrent ? 'HERE' : w.category}</span>
                            </span>
                          </div>
                          <p className="text-[11px] text-[#F2FCFF] mt-1 leading-snug line-clamp-2 drop-shadow-[0_1px_0_rgba(7,25,36,0.75)]">
                            {w.subtitle}
                          </p>
                        </div>
                        <BiomeSilhouette biome={w.biome} />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* PUBLIC FIREBASE CLOUD WORLDS */}
          {(tab === 'all' || tab === 'cloud') && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-[#FFE66D] gv-text-stroke">
                  Public Cloud Worlds
                </h3>
                {isCloudSynced && (
                  <button
                    type="button"
                    onClick={onRefreshCloudWorlds}
                    className="text-xs text-[#E0F7FF] hover:text-[#FFE66D] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingCloud ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                )}
              </div>

              {!isCloudSynced ? (
                <div className="gt-subpanel rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#BCE6F5]">
                  <span>
                    Login dengan Google untuk melihat &amp; menyimpan world publik secara real-time di Firestore.
                  </span>
                  {onOpenAuth && (
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="gt-btn-green px-3 py-1.5 rounded text-xs font-extrabold cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      Login Google
                    </button>
                  )}
                </div>
              ) : filteredCloud.length === 0 ? (
                <p className="text-xs text-[#BCE6F5] gt-subpanel rounded-lg p-3">
                  Belum ada world cloud yang cocok. Masuk ke world lalu klik &ldquo;Simpan Cloud&rdquo; untuk membagikannya!
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {filteredCloud.map((cw) => (
                    <button
                      key={cw.name}
                      type="button"
                      onClick={() => handleEnter(cw.name)}
                      className="gt-world-tile rounded-lg p-2.5 bg-gradient-to-b from-[#1E7599] to-[#104159] flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {cw.isLocked ? (
                          <Lock className="w-3.5 h-3.5 text-[#FFE66D] shrink-0" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5 text-[#6EE7B7] shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="font-display font-black text-sm text-white gv-text-stroke truncate">
                            {cw.name}
                          </div>
                          <div className="text-[10.5px] text-[#CFF4FF] truncate">
                            Owner: {cw.ownerName}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10.5px] text-[#FFE66D] capitalize shrink-0 font-bold gv-text-stroke">
                        {cw.theme}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* LIVE MINIMAP + CLOUD SYNC + RLE BACKUP TAB */}
          {tab === 'backup' && (
            <div className="gt-subpanel rounded-lg p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <canvas
                ref={minimapRef}
                width={192}
                height={108}
                aria-label={`Pratinjau minimap world ${hud.worldName}`}
                className="w-48 h-[108px] rounded border-2 border-[#071924] shrink-0 shadow-[0_0_0_1px_rgba(135,236,255,0.45)]"
                style={{ imageRendering: 'pixelated' }}
              />
              <div className="flex-1 min-w-0 space-y-2.5 text-xs w-full">
                <div>
                  <div className="font-display font-black text-base text-[#FFE66D] gv-text-stroke">
                    {hud.worldName} · {hud.isLocked ? `Terkunci (${hud.ownerName})` : 'Terbuka'}
                  </div>
                  <div className="text-[#BCE6F5] mt-0.5 text-[11px] font-mono-num">
                    Kompresi RLE: {hud.rleRuns} run · {hud.rleBytes}B / {hud.rawBytes}B ({ratio}% hemat)
                  </div>
                  <div className="text-[#BCE6F5] mt-1 text-[11px]">
                    {isCloudSynced
                      ? 'Tersimpan otomatis ke Firestore atau ekspor backup file RLE lokal.'
                      : 'Login Google di menu GrowID untuk cloud sync, atau ekspor backup RLE lokal.'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onSaveCurrentWorld}
                    className="gt-btn-green px-3 py-1.5 rounded-md text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <CloudUpload className="w-3.5 h-3.5" />
                    <span>Simpan Cloud</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onExportBackup();
                      setBackupNotice({
                        ok: true,
                        text: `Backup ${hud.worldName}.gvworld.json diunduh.`,
                      });
                    }}
                    className="gt-btn-cyan px-3 py-1.5 rounded-md text-xs font-bold gv-text-stroke flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Ekspor RLE</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="gv-btn-slate px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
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
                  <p
                    className={`text-[11px] font-bold ${
                      backupNotice.ok ? 'text-[#6EE7B7]' : 'text-[#FCA5A5]'
                    }`}
                  >
                    {backupNotice.text}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
