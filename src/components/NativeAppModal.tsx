import { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Download,
  FileCode2,
  Globe,
  Lock,
  Plus,
  RefreshCw,
  Server,
  Smartphone,
  Terminal,
  Trash2,
  Users,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import type { NpcKind } from '../game/npc';
import type { PrivateServerInfo } from '../game/realtimeClient';
import { usePWAInstall } from '../hooks/usePWAInstall';

export type HubTab = 'servers' | 'download' | 'host';

interface NativeAppModalProps {
  initialTab?: HubTab;
  activeServer: PrivateServerInfo | null;
  connectionStatus: 'disconnected' | 'connecting' | 'connected';
  latencyMs?: number;
  onlinePeersCount: number;
  playerName: string;
  onJoinServer: (code: string, passcode?: string) => void;
  onSpawnBot: (kind: NpcKind, name?: string) => void;
  onClearCustomBots: () => void;
  onNotify: (text: string, kind: 'success' | 'warning' | 'error' | 'system') => void;
  onClose: () => void;
}

const HOST_SECRETS_KEY = 'gv_private_server_secrets_v1';

function loadHostSecrets(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(HOST_SECRETS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveHostSecret(code: string, secret: string | null): void {
  try {
    const map = loadHostSecrets();
    if (secret) map[code] = secret;
    else delete map[code];
    window.localStorage.setItem(HOST_SECRETS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage failures
  }
}

export function NativeAppModal({
  initialTab = 'servers',
  activeServer,
  connectionStatus,
  latencyMs,
  onlinePeersCount,
  playerName,
  onJoinServer,
  onSpawnBot,
  onClearCustomBots,
  onNotify,
  onClose,
}: NativeAppModalProps) {
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [servers, setServers] = useState<PrivateServerInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [passcodeDrafts, setPasscodeDrafts] = useState<Record<string, string>>({});
  const [hostSecrets, setHostSecrets] = useState<Record<string, string>>(() => loadHostSecrets());

  // Create form state
  const [newName, setNewName] = useState(`${playerName} Private Server`);
  const [newCode, setNewCode] = useState('');
  const [newMotd, setNewMotd] = useState('Selamat datang! Gems x2, bebas bangun bareng teman.');
  const [newPasscode, setNewPasscode] = useState('');
  const [newGemsRate, setNewGemsRate] = useState(2);
  const [newSpeedRate, setNewSpeedRate] = useState(1.15);
  const [newStartingGems, setNewStartingGems] = useState(1500);
  const [newMaxPlayers, setNewMaxPlayers] = useState(20);
  const [newBotCount, setNewBotCount] = useState(3);
  const [newFreeBuild, setNewFreeBuild] = useState(true);
  const [creating, setCreating] = useState(false);

  // Bot spawner form
  const [botKind, setBotKind] = useState<NpcKind>('helper');
  const [botName, setBotName] = useState('');

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const fetchServers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/private-servers');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.servers)) {
        setServers(data.servers);
      }
    } catch {
      onNotify('Gagal memuat daftar private server.', 'warning');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void fetchServers();
  }, [fetchServers]);

  const activeCode = activeServer?.code || 'OFFICIAL';
  const buildDownloadUrl = (target: string) => {
    const q = new URLSearchParams({
      code: activeCode,
      name: activeServer?.name || 'GrowVault Private Server',
      motd: activeServer?.motd || 'Selamat datang di GrowVault!',
      gems: String(activeServer?.gemMultiplier ?? 2),
      speed: String(activeServer?.speedMultiplier ?? 1.1),
      maxPlayers: String(activeServer?.maxPlayers ?? 20),
      freeBuild: String(activeServer?.freeBuild ?? true),
      bots: String(activeServer?.botCount ?? 3),
    });
    return `/api/download/${target}?${q.toString()}`;
  };

  const copyText = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    onNotify('Disalin ke clipboard!', 'success');
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
  };

  const handleCreateServer = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const res = await fetch('/api/private-servers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName.trim() || `${playerName} Server`,
          code: newCode.trim() || undefined,
          hostName: playerName,
          passcode: newPasscode.trim() || undefined,
          settings: {
            motd: newMotd.trim(),
            gemMultiplier: newGemsRate,
            speedMultiplier: newSpeedRate,
            startingGems: newStartingGems,
            maxPlayers: newMaxPlayers,
            botCount: newBotCount,
            freeBuild: newFreeBuild,
            defaultWorld: 'START',
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Gagal membuat private server.', 'error');
        return;
      }
      const created: PrivateServerInfo = data.room;
      const secret: string = data.hostSecret;
      saveHostSecret(created.code, secret);
      setHostSecrets(loadHostSecrets());
      setShowCreate(false);
      setNewCode('');
      await fetchServers();
      onJoinServer(created.code, newPasscode.trim() || undefined);
      onNotify(`Private Server "${created.name}" (${created.code}) berhasil dibuat!`, 'success');
    } catch {
      onNotify('Tidak dapat menghubungi server.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteServer = async (code: string) => {
    const secret = hostSecrets[code];
    if (!secret) return;
    try {
      const res = await fetch(`/api/private-servers/${encodeURIComponent(code)}`, {
        method: 'DELETE',
        headers: { 'x-host-secret': secret },
      });
      if (res.ok) {
        saveHostSecret(code, null);
        setHostSecrets(loadHostSecrets());
        onNotify(`Private Server ${code} ditutup.`, 'system');
        await fetchServers();
        if (activeCode === code) {
          onJoinServer('OFFICIAL');
        }
      }
    } catch {
      onNotify('Gagal menutup server.', 'error');
    }
  };

  const inviteUrl = `${window.location.origin}/?server=${encodeURIComponent(activeCode)}&autostart=1`;

  return (
    <div
      className="fixed inset-0 z-50 bg-[rgba(4,16,24,0.84)] flex items-center justify-center p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-server-hub-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="gt-dialog w-full max-w-2xl max-h-[92vh] rounded-xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="gt-header px-4 py-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 gt-slot rounded-lg flex items-center justify-center shrink-0">
              <Server className="w-5 h-5 text-[#FFE66D]" />
            </div>
            <div className="min-w-0">
              <h2
                id="app-server-hub-title"
                className="font-display font-black text-base sm:text-lg text-[#FFE66D] gt-title-stroke truncate"
              >
                App Download &amp; Private Server
              </h2>
              <p className="text-[11px] text-[#CFF4FF] font-mono-num truncate">
                {connectionStatus === 'connected'
                  ? `Terhubung: ${activeCode}${latencyMs !== undefined ? ` · ${latencyMs}ms` : ''} · ${onlinePeersCount + 1} pemain`
                  : connectionStatus === 'connecting'
                  ? 'Menghubungkan WebSocket...'
                  : 'Mode Lokal · Siap terhubung'}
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

        {/* Navigation Tabs */}
        <div className="px-3 pt-2.5 pb-2 border-b border-[#071924] bg-[rgba(7,25,36,0.65)] flex items-center gap-1.5 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setTab('servers')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'servers' ? 'gt-btn-orange text-[#261200]' : 'gv-btn-slate text-[#CFF4FF]'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Private Server</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('download')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'download' ? 'gt-btn-orange text-[#261200]' : 'gv-btn-slate text-[#CFF4FF]'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download App</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('host')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'host' ? 'gt-btn-orange text-[#261200]' : 'gv-btn-slate text-[#CFF4FF]'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Host Mandiri</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto gv-scroll p-3.5 sm:p-4 space-y-3.5 text-xs text-[#E8F9FF]">
          {tab === 'servers' && (
            <>
              {/* Active Server Summary & Quick Invite */}
              <div className="gt-subpanel rounded-lg p-3 bg-[rgba(8,28,42,0.92)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm text-[#FEF08A] truncate">
                    {activeServer?.name || 'GrowVault Public Realm'}
                  </div>
                  <div className="text-[11px] text-[#BEEBF8] truncate mt-0.5">
                    Kode: <strong className="font-mono-num text-white">{activeCode}</strong> · Gems{' '}
                    <strong className="text-[#6EE7B7]">x{activeServer?.gemMultiplier ?? 1}</strong> · Speed{' '}
                    <strong className="text-[#87ECFF]">x{activeServer?.speedMultiplier ?? 1}</strong> ·{' '}
                    {activeServer?.freeBuild ? 'Free Build' : 'Lock Rules'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyText('invite', inviteUrl)}
                    className="gt-btn-cyan px-2.5 py-1.5 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    {copiedKey === 'invite' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'invite' ? 'Disalin' : 'Link Invite'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreate((v) => !v)}
                    className="gt-btn-green px-2.5 py-1.5 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showCreate ? 'Batal' : 'Buat Server'}</span>
                  </button>
                </div>
              </div>

              {/* Create Private Server Form */}
              {showCreate && (
                <div className="gt-subpanel rounded-lg p-3.5 bg-[rgba(10,36,52,0.95)] space-y-2.5">
                  <div className="font-display font-bold text-sm text-[#FFE66D]">
                    Buat Private Server Baru
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#BEEBF8]">Nama Server</span>
                      <input
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        maxLength={36}
                        className="w-full px-2.5 py-1.5 rounded bg-[#071924] border border-[#1B4965] text-white text-xs focus:outline-none focus:border-[#38BDF8]"
                        placeholder="Nama private server"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#BEEBF8]">Kode Unik (opsional)</span>
                      <input
                        value={newCode}
                        onChange={(e) => setNewCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16))}
                        className="w-full px-2.5 py-1.5 rounded bg-[#071924] border border-[#1B4965] text-white text-xs font-mono-num focus:outline-none focus:border-[#38BDF8]"
                        placeholder="Otomatis jika kosong"
                      />
                    </label>
                    <label className="space-y-1 sm:col-span-2">
                      <span className="text-[11px] text-[#BEEBF8]">Pesan MOTD</span>
                      <input
                        value={newMotd}
                        onChange={(e) => setNewMotd(e.target.value)}
                        maxLength={140}
                        className="w-full px-2.5 py-1.5 rounded bg-[#071924] border border-[#1B4965] text-white text-xs focus:outline-none focus:border-[#38BDF8]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#BEEBF8]">Passcode (kosong = terbuka)</span>
                      <input
                        type="password"
                        value={newPasscode}
                        onChange={(e) => setNewPasscode(e.target.value)}
                        maxLength={32}
                        className="w-full px-2.5 py-1.5 rounded bg-[#071924] border border-[#1B4965] text-white text-xs focus:outline-none focus:border-[#38BDF8]"
                        placeholder="Opsional"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#BEEBF8]">Starting Gems</span>
                      <input
                        type="number"
                        min={0}
                        max={100000}
                        value={newStartingGems}
                        onChange={(e) => setNewStartingGems(Number(e.target.value) || 0)}
                        className="w-full px-2.5 py-1.5 rounded bg-[#071924] border border-[#1B4965] text-white text-xs font-mono-num focus:outline-none focus:border-[#38BDF8]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#BEEBF8]">Rate Gems: x{newGemsRate}</span>
                      <input
                        type="range"
                        min={0.5}
                        max={10}
                        step={0.5}
                        value={newGemsRate}
                        onChange={(e) => setNewGemsRate(Number(e.target.value))}
                        className="w-full accent-[#FFE66D]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#BEEBF8]">Kecepatan Lari: x{newSpeedRate.toFixed(2)}</span>
                      <input
                        type="range"
                        min={0.8}
                        max={2.0}
                        step={0.05}
                        value={newSpeedRate}
                        onChange={(e) => setNewSpeedRate(Number(e.target.value))}
                        className="w-full accent-[#38BDF8]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#BEEBF8]">Maks Pemain: {newMaxPlayers}</span>
                      <input
                        type="range"
                        min={2}
                        max={50}
                        step={1}
                        value={newMaxPlayers}
                        onChange={(e) => setNewMaxPlayers(Number(e.target.value))}
                        className="w-full accent-[#34D399]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#BEEBF8]">Jumlah Bot NPC Awal: {newBotCount}</span>
                      <input
                        type="range"
                        min={0}
                        max={8}
                        step={1}
                        value={newBotCount}
                        onChange={(e) => setNewBotCount(Number(e.target.value))}
                        className="w-full accent-[#EC4899]"
                      />
                    </label>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <label className="flex items-center gap-2 text-[11px] text-[#CFF4FF] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newFreeBuild}
                        onChange={(e) => setNewFreeBuild(e.target.checked)}
                        className="accent-[#34D399]"
                      />
                      <span>Aktifkan Free Build (bebas bangun)</span>
                    </label>
                    <button
                      type="button"
                      disabled={creating}
                      onClick={() => void handleCreateServer()}
                      className="gt-btn-orange px-4 py-1.5 rounded-md font-display font-bold text-xs text-[#261200] cursor-pointer disabled:opacity-60"
                    >
                      {creating ? 'Membuat...' : 'Luncurkan Server'}
                    </button>
                  </div>
                </div>
              )}

              {/* Server List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-xs text-[#CFF4FF]">
                    Daftar Server Aktif ({servers.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => void fetchServers()}
                    className="text-[11px] text-[#87ECFF] hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                    <span>Muat Ulang</span>
                  </button>
                </div>

                {servers.map((srv) => {
                  const isCurrent = srv.code === activeCode;
                  const isOwner = Boolean(hostSecrets[srv.code]);
                  return (
                    <div
                      key={srv.code}
                      className={`gt-subpanel rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                        isCurrent ? 'bg-[rgba(14,56,76,0.92)]' : 'bg-[rgba(8,28,42,0.85)]'
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {srv.hasPasscode && <Lock className="w-3 h-3 text-[#FFE66D] shrink-0" />}
                          <span className="font-display font-bold text-sm text-white truncate">
                            {srv.name}
                          </span>
                          <span className="text-[10.5px] font-mono-num text-[#87ECFF] shrink-0">
                            · {srv.code}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#BEEBF8] truncate">{srv.motd}</p>
                        <div className="text-[10.5px] text-[#9FCBDC] font-mono-num flex flex-wrap items-center gap-x-1.5">
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3 h-3" />
                            {srv.playerCount}/{srv.maxPlayers}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Gems x{srv.gemMultiplier}</span>
                          <span aria-hidden="true">·</span>
                          <span>Speed x{srv.speedMultiplier}</span>
                          <span aria-hidden="true">·</span>
                          <span>Bots {srv.botCount}</span>
                          <span aria-hidden="true">·</span>
                          <span>Host: {srv.hostName}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {srv.hasPasscode && !isCurrent && (
                          <input
                            type="password"
                            placeholder="Passcode"
                            value={passcodeDrafts[srv.code] || ''}
                            onChange={(e) =>
                              setPasscodeDrafts((prev) => ({ ...prev, [srv.code]: e.target.value }))
                            }
                            className="w-24 px-2 py-1 rounded bg-[#071924] border border-[#1B4965] text-white text-[11px]"
                          />
                        )}
                        {isOwner && !srv.isOfficial && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteServer(srv.code)}
                            title="Tutup server"
                            className="gt-btn-red p-1.5 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onJoinServer(srv.code, passcodeDrafts[srv.code])}
                          className={`px-3 py-1.5 rounded text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                            isCurrent ? 'gv-btn-slate text-[#6EE7B7]' : 'gt-btn-cyan'
                          }`}
                        >
                          {isCurrent ? 'Aktif' : 'Gabung'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Quick Bot / NPC Spawner */}
              <div className="gt-subpanel rounded-lg p-3 bg-[rgba(8,28,42,0.88)] space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-display font-bold text-xs text-[#FEF08A]">
                    <Bot className="w-4 h-4 text-[#EC4899]" />
                    <span>Kelola Bot &amp; NPC di World Ini</span>
                  </div>
                  <button
                    type="button"
                    onClick={onClearCustomBots}
                    className="text-[11px] text-[#FCA5A5] hover:text-white cursor-pointer"
                  >
                    Hapus Bot Tambahan
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={botKind}
                    onChange={(e) => setBotKind(e.target.value as NpcKind)}
                    className="px-2.5 py-1.5 rounded bg-[#071924] border border-[#1B4965] text-white text-xs"
                  >
                    <option value="helper">Helper (Tips &amp; Panduan)</option>
                    <option value="merchant">Merchant (Trader WL/DL)</option>
                    <option value="bot">Rover Bot (Loncat &amp; Sapa)</option>
                    <option value="farmer">Farm Bot (BFG &amp; Panen)</option>
                    <option value="guard">Guard (Keamanan)</option>
                  </select>
                  <input
                    value={botName}
                    onChange={(e) => setBotName(e.target.value)}
                    maxLength={20}
                    placeholder="Nama bot (opsional)"
                    className="px-2.5 py-1.5 rounded bg-[#071924] border border-[#1B4965] text-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onSpawnBot(botKind, botName.trim() || undefined);
                      setBotName('');
                    }}
                    className="gt-btn-cyan px-3 py-1.5 rounded text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    + Spawn Bot NPC
                  </button>
                </div>
              </div>
            </>
          )}

          {tab === 'download' && (
            <>
              {/* Native Web App (PWA) Install Banner */}
              <div className="gt-subpanel rounded-lg p-3.5 bg-[rgba(8,34,52,0.95)] space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-start gap-2.5">
                    <div className="w-10 h-10 gt-slot rounded-lg flex items-center justify-center shrink-0">
                      <Smartphone className="w-5 h-5 text-[#38BDF8]" />
                    </div>
                    <div>
                      <div className="font-display font-bold text-sm text-[#FEF08A]">
                        Install GrowVault App (PWA Standalone)
                      </div>
                      <p className="text-[11px] text-[#BEEBF8] leading-relaxed">
                        {isInstalled
                          ? 'Aplikasi sudah terpasang dalam mode standalone di perangkat kamu.'
                          : 'Jalankan GrowVault langsung dari layar utama tanpa bar browser, lengkap dengan cache offline & ikon aplikasi.'}
                      </p>
                    </div>
                  </div>
                  {!isInstalled && isInstallable && (
                    <button
                      type="button"
                      onClick={() => void install()}
                      className="gt-btn-orange px-4 py-2 rounded-lg font-display font-extrabold text-xs text-[#261200] flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <Zap className="w-4 h-4" />
                      <span>Install Sekarang</span>
                    </button>
                  )}
                </div>
                {!isInstalled && !isInstallable && (
                  <p className="text-[11px] text-[#CFF4FF] leading-relaxed pt-1 border-t border-[#14435E]">
                    {isIOS
                      ? 'Pengguna iPhone / iPad (Safari): ketuk ikon Share lalu pilih "Add to Home Screen".'
                      : 'Desktop / Android Chrome: ketuk ikon install (+) di address bar atau menu titik tiga lalu pilih "Install app". Atau unduh file launcher di bawah!'}
                  </p>
                )}
              </div>

              {/* Direct File Downloads */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <a
                  href={buildDownloadUrl('windows-launcher')}
                  download
                  className="gt-subpanel rounded-lg p-3 bg-[rgba(8,28,42,0.9)] hover:bg-[rgba(14,44,64,0.95)] transition flex items-start gap-2.5 no-underline text-[#E8F9FF]"
                >
                  <Download className="w-5 h-5 text-[#38BDF8] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-display font-bold text-xs text-[#FFE66D]">
                      Windows Desktop App (.bat)
                    </div>
                    <p className="text-[10.5px] text-[#BEEBF8] mt-0.5">
                      Membuka GrowVault di jendela aplikasi Edge/Chrome frameless langsung ke server {activeCode}.
                    </p>
                  </div>
                </a>

                <a
                  href={buildDownloadUrl('unix-launcher')}
                  download
                  className="gt-subpanel rounded-lg p-3 bg-[rgba(8,28,42,0.9)] hover:bg-[rgba(14,44,64,0.95)] transition flex items-start gap-2.5 no-underline text-[#E8F9FF]"
                >
                  <Terminal className="w-5 h-5 text-[#34D399] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-display font-bold text-xs text-[#FFE66D]">
                      macOS / Linux / Termux (.sh)
                    </div>
                    <p className="text-[10.5px] text-[#BEEBF8] mt-0.5">
                      Launcher otomatis dengan dukungan wake-lock di Termux Android dan app mode desktop.
                    </p>
                  </div>
                </a>

                <a
                  href={buildDownloadUrl('private-server')}
                  download
                  className="gt-subpanel rounded-lg p-3 bg-[rgba(8,28,42,0.9)] hover:bg-[rgba(14,44,64,0.95)] transition flex items-start gap-2.5 no-underline text-[#E8F9FF]"
                >
                  <FileCode2 className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-display font-bold text-xs text-[#FFE66D]">
                      Private Server Engine (.mjs)
                    </div>
                    <p className="text-[10.5px] text-[#BEEBF8] mt-0.5">
                      Server Node.js mandiri tanpa npm install! Sudah termasuk WebSocket multiplayer &amp; deteksi LAN.
                    </p>
                  </div>
                </a>

                <a
                  href={buildDownloadUrl('server-config')}
                  download
                  className="gt-subpanel rounded-lg p-3 bg-[rgba(8,28,42,0.9)] hover:bg-[rgba(14,44,64,0.95)] transition flex items-start gap-2.5 no-underline text-[#E8F9FF]"
                >
                  <Server className="w-5 h-5 text-[#A78BFA] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-display font-bold text-xs text-[#FFE66D]">
                      Config Server ({activeCode}.json)
                    </div>
                    <p className="text-[10.5px] text-[#BEEBF8] mt-0.5">
                      Simpan pengaturan MOTD, rate Gems, speed, kapasitas pemain, dan bot untuk server lokal.
                    </p>
                  </div>
                </a>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <a
                  href={buildDownloadUrl('readme')}
                  download
                  className="gt-btn-cyan px-3 py-1.5 rounded text-[11px] font-bold flex items-center gap-1.5 no-underline"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Panduan (.md)</span>
                </a>
                <a
                  href="/manifest.json"
                  download="growvault.webmanifest"
                  className="gv-btn-slate px-3 py-1.5 rounded text-[11px] font-bold flex items-center gap-1.5 no-underline text-[#CFF4FF]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Manifest PWA</span>
                </a>
              </div>
            </>
          )}

          {tab === 'host' && (
            <>
              <div className="gt-subpanel rounded-lg p-3.5 bg-[rgba(8,28,42,0.9)] space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-display font-bold text-sm text-[#FEF08A]">
                    <Server className="w-4 h-4 text-[#34D399]" />
                    <span>1. Jalankan Private Server Mandiri (Zero Install)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText('nodeCmd', 'node growvault-private-server.mjs')}
                    className="text-[11px] text-[#87ECFF] hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'nodeCmd' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>Salin</span>
                  </button>
                </div>
                <p className="text-[11px] text-[#BEEBF8] leading-relaxed">
                  Unduh file <strong>Private Server Engine (.mjs)</strong> di tab Download App, lalu jalankan di terminal komputer atau Termux Android (cukup Node.js 18+):
                </p>
                <div className="bg-[#071924] rounded p-2.5 font-mono text-[11px] text-[#6EE7B7]">
                  node growvault-private-server.mjs
                </div>
              </div>

              <div className="gt-subpanel rounded-lg p-3.5 bg-[rgba(8,28,42,0.9)] space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-display font-bold text-sm text-[#FEF08A]">
                    <Terminal className="w-4 h-4 text-[#38BDF8]" />
                    <span>2. Full Server + Termux Open World</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        'termuxCmd',
                        'pkg update && pkg install -y nodejs-lts git && git clone https://github.com/litedirt67/GrowVault.git && cd GrowVault && bash termux-start.sh'
                      )
                    }
                    className="text-[11px] text-[#87ECFF] hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'termuxCmd' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>Salin</span>
                  </button>
                </div>
                <div className="bg-[#071924] rounded p-2.5 font-mono text-[10.5px] text-[#BAE6FD] space-y-1 overflow-x-auto">
                  <div>pkg update &amp;&amp; pkg install -y nodejs-lts git</div>
                  <div>git clone https://github.com/litedirt67/GrowVault.git &amp;&amp; cd GrowVault</div>
                  <div>bash termux-start.sh</div>
                </div>
              </div>

              <div className="gt-subpanel rounded-lg p-3.5 bg-[rgba(8,28,42,0.9)] space-y-1.5">
                <div className="flex items-center gap-2 font-display font-bold text-sm text-[#FEF08A]">
                  <Wifi className="w-4 h-4 text-[#F59E0B]" />
                  <span>3. Multiplayer WebSocket + Firebase Sync</span>
                </div>
                <p className="text-[11px] text-[#BEEBF8] leading-relaxed">
                  Server ini sudah menjalankan WebSocket real-time langsung di <code className="text-[#38BDF8]">/ws</code>. Semua pemain di kode server &amp; world yang sama langsung terlihat bergerak, melompat, chat, membangun blok, dan memunculkan bot NPC bersama secara sinkron!
                </p>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t-2 border-[#071924] bg-[rgba(10,36,52,0.88)] flex items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-[#BEEBF8] truncate">
            Active: <strong className="text-[#FFE66D] font-mono-num">{activeCode}</strong>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="gt-btn-green px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
