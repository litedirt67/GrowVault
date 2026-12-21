import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  PowerOff,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { canAssignRoles, canBanPlayers, canViewSecurityPanel, ROLE_META, ROLE_ORDER } from '../game/roles';
import { evaluatePasswordStrength } from '../game/shop';
import type { Role } from '../game/types';

export interface VaultAccountSummary {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  exclusiveSingleSession: boolean;
  isBanned: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface AuthServerStatus {
  ownerClaimed: boolean;
  envManagedOwner: boolean;
  suggestedOwnerUsername?: string;
  accountCount: number;
  encryption: string;
  rateLimits: { global: string; auth: string; write: string };
  bruteForce: { maxAttempts: number; baseLockoutSeconds: number; maxLockoutSeconds: number };
}

interface SecurityTelemetry {
  bruteForce: {
    activeLocks: Array<{
      key: string;
      scope: 'account' | 'ip';
      failures: number;
      lockoutCount: number;
      retryAfterSeconds: number;
    }>;
    totalBlockedEvents: number;
    totalFailedLogins: number;
  };
  rateLimiters: Array<{
    name: string;
    windowMs: number;
    maxRequests: number;
    activeClients: number;
    totalAllowed: number;
    totalRejected: number;
  }>;
  accounts: VaultAccountSummary[];
  bannedIps?: Array<{
    ip: string;
    reason: string;
    bannedBy: string;
    createdAt: string;
  }>;
  auditLogs: Array<{
    id: string;
    actor: string;
    role: Role;
    action: string;
    detail: string;
    createdAt: string;
  }>;
}

interface AuthSecurityModalProps {
  initialTab?: ModalTab;
  initialAuthMode?: 'login' | 'register';
  activeRole: Role;
  authStatus: AuthServerStatus | null;
  vaultToken: string | null;
  vaultAccount: VaultAccountSummary | null;
  firebaseEmail: string | null;
  firebaseDisplayName: string | null;
  onClose: () => void;
  onVaultSessionChange: (token: string | null, account: VaultAccountSummary | null) => void;
  onRefreshAuthStatus: () => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onNotify: (msg: string, kind: 'success' | 'warning' | 'error' | 'system') => void;
}

type ModalTab = 'auth' | 'security' | 'roles' | 'termux';

export function AuthSecurityModal({
  initialTab = 'auth',
  initialAuthMode = 'login',
  activeRole,
  authStatus,
  vaultToken,
  vaultAccount,
  firebaseEmail,
  firebaseDisplayName,
  onClose,
  onVaultSessionChange,
  onRefreshAuthStatus,
  onGoogleSignIn,
  onGoogleSignOut,
  onNotify,
}: AuthSecurityModalProps) {
  const [tab, setTab] = useState<ModalTab>(initialTab);
  const [authMode, setAuthMode] = useState<'login' | 'register'>(initialAuthMode);
  const [username, setUsername] = useState(
    authStatus && !authStatus.ownerClaimed ? authStatus.suggestedOwnerUsername || 'raihanvgt' : ''
  );
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const [lastRateLimitHeader, setLastRateLimitHeader] = useState<string | null>(null);

  // Password change form
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');

  // Security & Role telemetry
  const [telemetry, setTelemetry] = useState<SecurityTelemetry | null>(null);
  const [loadingTelemetry, setLoadingTelemetry] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [banIpInput, setBanIpInput] = useState('');
  const [banReasonInput, setBanReasonInput] = useState('');
  const [auditFilter, setAuditFilter] = useState('');
  const [secActionMsg, setSecActionMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const ownerClaimed = authStatus?.ownerClaimed ?? true;
  const effectiveRole: Role = vaultAccount?.role ?? activeRole;
  const canInspectSec = Boolean(vaultToken && canViewSecurityPanel(effectiveRole));
  const canManageRoles = Boolean(vaultToken && canAssignRoles(effectiveRole));
  const canModerate = Boolean(vaultToken && canBanPlayers(effectiveRole));
  const passStrength = evaluatePasswordStrength(password);
  const newPassStrength = evaluatePasswordStrength(newPass);

  useEffect(() => {
    if (authStatus && !authStatus.ownerClaimed && !username) {
      setUsername(authStatus.suggestedOwnerUsername || 'raihanvgt');
    }
  }, [authStatus, username]);

  // Countdown timer when brute-force lockout triggers
  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const t = window.setInterval(() => {
      setLockoutSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [lockoutSeconds]);

  const fetchTelemetry = useCallback(async () => {
    if (!vaultToken || !canViewSecurityPanel(effectiveRole)) return;
    setLoadingTelemetry(true);
    try {
      const res = await fetch('/api/security/status', {
        headers: { Authorization: `Bearer ${vaultToken}` },
      });
      const rem = res.headers.get('X-RateLimit-Remaining');
      const lim = res.headers.get('X-RateLimit-Limit');
      if (rem && lim) setLastRateLimitHeader(`${rem}/${lim}`);
      if (res.ok) {
        const data = (await res.json()) as SecurityTelemetry;
        setTelemetry(data);
      }
    } finally {
      setLoadingTelemetry(false);
    }
  }, [vaultToken, effectiveRole]);

  useEffect(() => {
    if ((tab === 'security' || tab === 'roles') && canInspectSec) {
      void fetchTelemetry();
    }
  }, [tab, canInspectSec, fetchTelemetry]);

  const handleVaultAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (lockoutSeconds > 0 && ownerClaimed && authMode === 'login') {
      setErrorMsg(`Tunggu ${lockoutSeconds} detik sampai kunci brute force selesai.`);
      return;
    }

    const endpoint = !ownerClaimed
      ? '/api/auth/claim-owner'
      : authMode === 'register'
      ? '/api/auth/register'
      : '/api/auth/login';

    setBusy(true);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password,
          displayName: displayName.trim() || undefined,
        }),
      });
      const rem = res.headers.get('X-RateLimit-Remaining');
      const lim = res.headers.get('X-RateLimit-Limit');
      if (rem && lim) setLastRateLimitHeader(`${rem}/${lim}`);

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Autentikasi gagal.');
        if (res.status === 429 && typeof data.retryAfterSeconds === 'number') {
          setLockoutSeconds(data.retryAfterSeconds);
        }
        return;
      }

      onVaultSessionChange(data.token, data.account);
      setPassword('');
      setLockoutSeconds(0);
      await onRefreshAuthStatus();
      const label = !ownerClaimed
        ? `Akun Owner "${data.account.username}" berhasil diklaim dan dienkripsi!`
        : authMode === 'register'
        ? `Akun "${data.account.username}" berhasil dibuat.`
        : `Selamat datang kembali, ${data.account.displayName} (${ROLE_META[data.account.role as Role].label}).`;
      setInfoMsg(label);
      onNotify(label, 'success');
    } catch {
      setErrorMsg('Tidak dapat menghubungi server API.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogoutVault = async () => {
    if (!vaultToken) return;
    setBusy(true);
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${vaultToken}` },
      });
    } finally {
      onVaultSessionChange(null, null);
      setTelemetry(null);
      setBusy(false);
      setInfoMsg('Sesi Vault dicabut dan logout berhasil.');
    }
  };

  const handleToggleExclusive = async () => {
    if (!vaultToken || !vaultAccount) return;
    const next = !vaultAccount.exclusiveSingleSession;
    const res = await fetch('/api/auth/exclusive-lock', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${vaultToken}`,
      },
      body: JSON.stringify({ enabled: next }),
    });
    if (res.ok) {
      const data = await res.json();
      onVaultSessionChange(vaultToken, data.account);
      setInfoMsg(
        next
          ? 'Kunci sesi tunggal aktif: login baru otomatis membatalkan perangkat lain.'
          : 'Kunci sesi tunggal dimatikan.'
      );
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vaultToken) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${vaultToken}`,
        },
        body: JSON.stringify({ currentPassword: oldPass, newPassword: newPass }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal mengganti password.');
        return;
      }
      onVaultSessionChange(data.token, data.account);
      setOldPass('');
      setNewPass('');
      setInfoMsg('Password diperbarui dengan salt scrypt baru. Semua sesi lama dicabut.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockBruteForce = async () => {
    if (!vaultToken) return;
    setSecActionMsg(null);
    const res = await fetch('/api/security/unlock', {
      method: 'POST',
      headers: { Authorization: `Bearer ${vaultToken}` },
    });
    if (res.ok) {
      setLockoutSeconds(0);
      await fetchTelemetry();
      setSecActionMsg({ text: 'Semua lockout brute force dibersihkan.', ok: true });
      onNotify('Semua lockout brute force berhasil dibersihkan.', 'success');
    }
  };

  const handleRevokeAllSessions = async () => {
    if (!vaultToken) return;
    setSecActionMsg(null);
    const scope = effectiveRole === 'owner' ? 'all' : 'self';
    try {
      const res = await fetch('/api/auth/revoke-all', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${vaultToken}`,
        },
        body: JSON.stringify({ scope }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSecActionMsg({ text: data.error || 'Gagal mencabut sesi.', ok: false });
        return;
      }
      if (data.token && data.account) {
        onVaultSessionChange(data.token, data.account);
      }
      const msg =
        scope === 'all'
          ? 'Semua sesi aktif di server dicabut. Token kamu otomatis dirotasi.'
          : 'Semua sesi lamamu dicabut dan token dirotasi.';
      setSecActionMsg({ text: msg, ok: true });
      onNotify(msg, 'warning');
      await fetchTelemetry();
    } catch {
      setSecActionMsg({ text: 'Gagal menghubungi endpoint revoke-all.', ok: false });
    }
  };

  const handleBanIpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vaultToken) return;
    const ip = banIpInput.trim();
    if (!ip) return;
    setSecActionMsg(null);
    try {
      const res = await fetch('/api/security/ip-ban', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${vaultToken}`,
        },
        body: JSON.stringify({
          ip,
          reason: banReasonInput.trim() || 'Diblokir dari panel keamanan',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSecActionMsg({ text: data.error || 'Gagal memblokir IP.', ok: false });
        return;
      }
      setBanIpInput('');
      setBanReasonInput('');
      setSecActionMsg({ text: `IP ${ip} berhasil diblokir permanen.`, ok: true });
      onNotify(`IP ${ip} ditambahkan ke daftar blokir.`, 'warning');
      await fetchTelemetry();
    } catch {
      setSecActionMsg({ text: 'Gagal menghubungi API IP ban.', ok: false });
    }
  };

  const handleUnbanIp = async (ip: string) => {
    if (!vaultToken) return;
    setSecActionMsg(null);
    try {
      const res = await fetch('/api/security/ip-ban', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${vaultToken}`,
        },
        body: JSON.stringify({ ip }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSecActionMsg({ text: data.error || 'Gagal membuka blokir IP.', ok: false });
        return;
      }
      setSecActionMsg({ text: `Blokir IP ${ip} berhasil dibuka.`, ok: true });
      onNotify(`Blokir IP ${ip} dibuka.`, 'success');
      await fetchTelemetry();
    } catch {
      setSecActionMsg({ text: 'Gagal menghubungi API IP unban.', ok: false });
    }
  };

  const handleAssignRole = async (targetUsername: string, newRole: Role) => {
    if (!vaultToken) return;
    const res = await fetch('/api/roles/assign', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${vaultToken}`,
      },
      body: JSON.stringify({ username: targetUsername, role: newRole }),
    });
    const data = await res.json();
    if (res.ok) {
      await fetchTelemetry();
      onNotify(`Role ${targetUsername} diubah ke ${ROLE_META[newRole].label}.`, 'success');
    } else {
      onNotify(data.error || 'Gagal mengubah role.', 'error');
    }
  };

  const handleToggleBan = async (targetUsername: string, nextBanned: boolean) => {
    if (!vaultToken) return;
    const res = await fetch('/api/roles/ban', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${vaultToken}`,
      },
      body: JSON.stringify({ username: targetUsername, banned: nextBanned }),
    });
    const data = await res.json();
    if (res.ok) {
      await fetchTelemetry();
      onNotify(
        `${targetUsername} ${nextBanned ? 'berhasil diblokir' : 'dibuka blokirnya'}.`,
        nextBanned ? 'warning' : 'success'
      );
    } else {
      onNotify(data.error || 'Gagal mengubah status ban.', 'error');
    }
  };

  const copySnippet = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1600);
  };

  const githubCmd = `git init
git add .
git commit -m "Update GrowVault V3.7 wearables + action menu + Termux open world"
git branch -M main
git remote add origin https://github.com/litedirt67/GrowVault.git
git push -u origin main`;

  const termuxCmd = `pkg update && pkg upgrade -y
pkg install nodejs-lts git -y
git clone https://github.com/litedirt67/GrowVault.git
cd GrowVault
# Tahan agar HP tidak tidur saat server jalan:
termux-wake-lock
# Jalankan otomatis (membuat .env aman, build, & tampilkan IP LAN Wi-Fi):
bash termux-start.sh`;

  const termuxPublicCmd = `# Mode Open World PUBLIK (teman beda kota/jaringan bisa join, GRATIS!):
pkg install cloudflared tmux -y

# 1. Jalankan server + tunnel langsung dalam 1 perintah:
bash termux-start.sh --public

# --- ATAU jalankan di background (tmux) agar tetap hidup ---
tmux new -s growvault "bash termux-start.sh"
# Tekan Ctrl+B lalu D untuk minimize, lalu buka tunnel publik:
cloudflared tunnel --url http://localhost:3000
# Bagikan link https://xxxx.trycloudflare.com ke temanmu!`;

  return (
    <div
      className="fixed inset-0 z-40 bg-[rgba(6,16,23,0.78)] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="gt-dialog w-full max-w-3xl max-h-[90vh] rounded-lg flex flex-col overflow-hidden">
        {/* Iconic Growtopia Sky-Blue Dialog Header */}
        <div className="gt-header px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded gt-btn-orange flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5 text-[#261200]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="auth-modal-title"
                className="font-display font-black text-base sm:text-xl text-[#FFE66D] gt-title-stroke truncate"
              >
                Log On to GrowVault
              </h2>
              <p className="text-[11px] text-[#CFF4FF] gv-text-stroke truncate">
                GrowID scrypt-v1 · Anti Brute Force · Rate Limit · Firebase Sync
                {lastRateLimitHeader ? ` · Kuota API ${lastRateLimitHeader}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel keamanan"
            className="gt-btn-red w-8 h-8 rounded flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 stroke-[3]" />
          </button>
        </div>

        {/* Classic Growtopia Beveled Navigation Tabs */}
        <div className="px-4 sm:px-5 py-2 border-b-2 border-[#071B27] bg-[rgba(9,35,51,0.8)] flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('auth')}
            className={`px-3 py-1.5 rounded text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              tab === 'auth' ? 'gt-btn-orange' : 'gt-slot text-[#DDF6FF] hover:text-white'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Log On &amp; GrowID</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('security')}
            className={`px-3 py-1.5 rounded text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              tab === 'security' ? 'gt-btn-orange' : 'gt-slot text-[#DDF6FF] hover:text-white'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Proteksi &amp; Rate Limit</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('roles')}
            className={`px-3 py-1.5 rounded text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              tab === 'roles' ? 'gt-btn-orange' : 'gt-slot text-[#DDF6FF] hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Role &amp; Moderasi</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('termux')}
            className={`px-3 py-1.5 rounded text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              tab === 'termux' ? 'gt-btn-orange' : 'gt-slot text-[#DDF6FF] hover:text-white'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>GitHub &amp; Termux</span>
          </button>
        </div>

        {/* Modal Content */}
        <div className="flex-1 overflow-y-auto gv-scroll p-4 sm:p-5 space-y-5">
          {tab === 'auth' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Left: Iconic Growtopia GrowID Log On Box */}
              <div className="gt-subpanel rounded-xl p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#7CE2F7]/30">
                  <h3 className="font-display font-extrabold text-base text-[#FEF08A] gv-text-stroke">
                    {vaultAccount
                      ? 'GrowID Aktif'
                      : !ownerClaimed
                      ? 'Klaim Owner GrowID'
                      : authMode === 'login'
                      ? 'Masuk dengan GrowID'
                      : 'Get a GrowID (Daftar)'}
                  </h3>
                  <Lock className="w-4 h-4 text-[#7CE2F7]" aria-hidden="true" />
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="p-2.5 rounded bg-[#4A1C1F] border border-[#EF4444] text-xs text-[#FECACA]"
                  >
                    {errorMsg}
                    {lockoutSeconds > 0 && (
                      <div className="font-mono-num font-bold mt-1 text-[#FDE68A]">
                        Terkunci: {lockoutSeconds} detik tersisa
                      </div>
                    )}
                  </div>
                )}

                {infoMsg && (
                  <div className="p-2.5 rounded bg-[#0F3A2C] border border-[#10B981] text-xs text-[#A7F3D0]">
                    {infoMsg}
                  </div>
                )}

                {vaultAccount ? (
                  <div className="space-y-4">
                    <div className="space-y-1 text-xs">
                      <div className="text-[#9EB7C5]">Username / GrowID</div>
                      <div className="font-mono-num font-bold text-sm text-[#FFF3D1]">
                        {vaultAccount.username} ({vaultAccount.displayName})
                      </div>
                      <div className="text-[#9EB7C5] pt-1">
                        Role:{' '}
                        <span
                          className="font-bold"
                          style={{ color: ROLE_META[vaultAccount.role].color }}
                        >
                          {ROLE_META[vaultAccount.role].label}
                        </span>
                        <span className="mx-1.5 opacity-60">·</span>
                        <span>Token di memori (aman dari XSS storage)</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 py-2 border-y border-[#1E4154]">
                      <div className="text-xs">
                        <div className="font-semibold text-[#E8F1F5]">Kunci Sesi Tunggal</div>
                        <div className="text-[11px] text-[#8DA9B8]">
                          Otomatis tendang sesi lama saat ada login baru.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleExclusive}
                        className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer whitespace-nowrap ${
                          vaultAccount.exclusiveSingleSession ? 'gv-btn-emerald' : 'gv-btn-slate'
                        }`}
                      >
                        {vaultAccount.exclusiveSingleSession ? 'Aktif' : 'Mati'}
                      </button>
                    </div>

                    <form onSubmit={handleChangePassword} className="space-y-2">
                      <div className="text-xs font-semibold text-[#D6E6EE]">Ganti Password</div>
                      <input
                        type="password"
                        value={oldPass}
                        onChange={(e) => setOldPass(e.target.value)}
                        placeholder="Password lama"
                        aria-label="Password lama"
                        required
                        className="w-full bg-[#09161E] border border-[#24495E] rounded px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#F5B82E]"
                      />
                      <input
                        type="password"
                        value={newPass}
                        onChange={(e) => setNewPass(e.target.value)}
                        placeholder="Password baru (min 8, huruf + angka)"
                        aria-label="Password baru"
                        required
                        className="w-full bg-[#09161E] border border-[#24495E] rounded px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#F5B82E]"
                      />
                      {newPass.length > 0 && (
                        <div className="space-y-1">
                          <div className="grid grid-cols-4 gap-1 h-1">
                            {[1, 2, 3, 4].map((seg) => (
                              <div
                                key={seg}
                                className="rounded-sm transition-colors"
                                style={{
                                  backgroundColor:
                                    newPassStrength.score >= seg ? newPassStrength.color : '#1A3444',
                                }}
                              />
                            ))}
                          </div>
                          <div className="text-[10px] flex justify-between" style={{ color: newPassStrength.color }}>
                            <span className="font-semibold">{newPassStrength.label}</span>
                            <span className="text-[#8DA9B8] truncate ml-2">{newPassStrength.hint}</span>
                          </div>
                        </div>
                      )}
                      <button
                        type="submit"
                        disabled={busy}
                        className="gv-btn-slate w-full py-1.5 rounded text-xs font-semibold cursor-pointer"
                      >
                        Perbarui Password
                      </button>
                    </form>

                    <button
                      type="button"
                      onClick={handleLogoutVault}
                      disabled={busy}
                      className="w-full py-2 rounded bg-[#5A2125] hover:bg-[#70292E] border-2 border-[#08141C] text-xs font-bold text-[#FECACA] flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Logout &amp; Cabut Sesi</span>
                    </button>
                  </div>
                ) : (
                  <>
                    {!ownerClaimed ? (
                      <p className="text-xs text-[#C6D8E2] leading-relaxed">
                        Belum ada Owner di server ini. Buat password kuat untuk mengklaim akun{' '}
                        <span className="text-[#FDE68A] font-semibold">Owner</span> satu kali saja — setelah diklaim, orang lain tidak bisa masuk ke akunmu.
                      </p>
                    ) : (
                      <div className="flex gap-1.5 p-1 bg-[rgba(7,25,37,0.88)] rounded-lg border border-[#7CE2F7]/35">
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode('login');
                            setErrorMsg(null);
                          }}
                          className={`flex-1 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                            authMode === 'login'
                              ? 'gt-btn-cyan gv-text-stroke'
                              : 'text-[#A8DCF0] hover:text-white'
                          }`}
                        >
                          Log On
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode('register');
                            setErrorMsg(null);
                          }}
                          className={`flex-1 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                            authMode === 'register'
                              ? 'gt-btn-green gv-text-stroke'
                              : 'text-[#A8DCF0] hover:text-white'
                          }`}
                        >
                          Get a GrowID
                        </button>
                      </div>
                    )}

                    <form onSubmit={handleVaultAuthSubmit} className="space-y-2.5">
                      <div>
                        <label htmlFor="vault-username" className="block text-[11px] font-bold text-[#FEF08A] mb-1">
                          GrowID
                        </label>
                        <input
                          id="vault-username"
                          type="text"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="raihanvgt"
                          autoComplete="username"
                          required
                          minLength={3}
                          maxLength={20}
                          className="gt-input w-full rounded-md px-3 py-2 text-xs font-mono-num"
                        />
                      </div>

                      {(!ownerClaimed || authMode === 'register') && (
                        <div>
                          <label htmlFor="vault-display" className="block text-[11px] font-bold text-[#7CE2F7] mb-1">
                            Nama Tampilan (opsional)
                          </label>
                          <input
                            id="vault-display"
                            type="text"
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            placeholder="Nama di atas karakter"
                            maxLength={24}
                            className="gt-input w-full rounded-md px-3 py-2 text-xs"
                          />
                        </div>
                      )}

                      <div>
                        <label htmlFor="vault-password" className="block text-[11px] font-bold text-[#FEF08A] mb-1">
                          Password {!ownerClaimed || authMode === 'register' ? '(min 8, huruf & angka)' : ''}
                        </label>
                        <div className="relative">
                          <input
                            id="vault-password"
                            type={showPass ? 'text' : 'password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete={authMode === 'login' && ownerClaimed ? 'current-password' : 'new-password'}
                            required
                            className="gt-input w-full rounded-md pl-3 pr-9 py-2 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPass((v) => !v)}
                            aria-label={showPass ? 'Sembunyikan password' : 'Lihat password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9BE2F5] hover:text-white cursor-pointer"
                          >
                            {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                        {(!ownerClaimed || authMode === 'register') && password.length > 0 && (
                          <div className="mt-1.5 space-y-1" aria-live="polite">
                            <div className="grid grid-cols-4 gap-1 h-1.5">
                              {[1, 2, 3, 4].map((seg) => (
                                <div
                                  key={seg}
                                  className="rounded-sm transition-colors"
                                  style={{
                                    backgroundColor:
                                      passStrength.score >= seg ? passStrength.color : '#103448',
                                  }}
                                />
                              ))}
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[10px]">
                              <span className="font-bold" style={{ color: passStrength.color }}>
                                Kekuatan: {passStrength.label}
                              </span>
                              <span className="text-[#A8DCF0] truncate">{passStrength.hint}</span>
                            </div>
                          </div>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={busy || (lockoutSeconds > 0 && ownerClaimed && authMode === 'login')}
                        className={`w-full py-2.5 rounded-lg font-display text-sm font-extrabold cursor-pointer disabled:opacity-50 ${
                          !ownerClaimed || authMode === 'login' ? 'gt-btn-orange' : 'gt-btn-green gv-text-stroke'
                        }`}
                      >
                        {busy
                          ? 'Connecting (scrypt)...'
                          : !ownerClaimed
                          ? 'Klaim & Kunci Owner GrowID'
                          : authMode === 'register'
                          ? 'Create My GrowID'
                          : 'Connect'}
                      </button>
                    </form>

                    <p className="text-[10.5px] text-[#B3DFEE] leading-snug">
                      Enkripsi <span className="font-mono-num text-[#FEF08A]">scrypt</span> + salt 128-bit. Salah password 5x otomatis blokir brute force (60s → 30m).
                    </p>
                  </>
                )}
              </div>

              {/* Right: Firebase Google Auth + Real-Time Database */}
              <div className="gt-subpanel rounded-xl p-4 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#7CE2F7]/30">
                    <h3 className="font-display font-extrabold text-base text-[#FEF08A] gv-text-stroke">
                      Firebase Cloud Sync
                    </h3>
                    <ShieldCheck className="w-4 h-4 text-[#6EE7B7]" aria-hidden="true" />
                  </div>

                  <p className="text-xs text-[#C6D8E2] leading-relaxed">
                    Masuk dengan Google (terverifikasi email) untuk menyimpan profil pemain, backpack, Vault Storage, World RLE, dan log audit ke Firestore secara real-time.
                  </p>

                  {firebaseEmail ? (
                    <div className="bg-[#0B2A22] border border-[#10B981] rounded-md p-3 text-xs space-y-1">
                      <div className="text-[#6EE7B7] font-semibold">Tersambung ke Firestore</div>
                      <div className="text-[#FFF3D1] font-medium truncate">
                        {firebaseDisplayName || firebaseEmail}
                      </div>
                      <div className="text-[#9EB7C5] font-mono-num text-[11px] truncate">
                        {firebaseEmail}
                      </div>
                    </div>
                  ) : (
                    <div className="bg-[#0A1A24] border border-[#1E4154] rounded-md p-3 text-xs text-[#9EB7C5] space-y-1">
                      <div className="text-[#E2EDF2] font-semibold">Isolasi PII &amp; Aturan Ketat</div>
                      <p className="leading-snug">
                        Email tersimpan terpisah di <span className="font-mono-num">players/uid/private/info</span>. Hanya email owner terverifikasi yang memperoleh role Owner di aturan Firestore.
                      </p>
                    </div>
                  )}

                  <dl className="grid grid-cols-2 gap-2 text-[11px] border-t border-[#1E4154] pt-3">
                    <div>
                      <dt className="text-[#88A5B5]">Enkripsi Vault</dt>
                      <dd className="font-mono-num text-[#E2EDF2]">scrypt + HS256</dd>
                    </div>
                    <div>
                      <dt className="text-[#88A5B5]">Brute Force</dt>
                      <dd className="font-mono-num text-[#FDE68A]">
                        Max {authStatus?.bruteForce.maxAttempts ?? 5} percobaan
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#88A5B5]">Limit Auth API</dt>
                      <dd className="font-mono-num text-[#7DD3FC]">
                        {authStatus?.rateLimits.auth ?? '25 req / 5m'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#88A5B5]">Limit Global API</dt>
                      <dd className="font-mono-num text-[#7DD3FC]">
                        {authStatus?.rateLimits.global ?? '180 req / 60s'}
                      </dd>
                    </div>
                  </dl>
                </div>

                {firebaseEmail ? (
                  <button
                    type="button"
                    onClick={() => void onGoogleSignOut()}
                    className="gv-btn-slate w-full py-2.5 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Putuskan Akun Google
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void onGoogleSignIn()}
                    className="gv-btn-emerald w-full py-2.5 rounded-lg text-xs font-extrabold cursor-pointer"
                  >
                    Login Google (Firebase Real-Time)
                  </button>
                )}
              </div>
            </div>
          )}

          {tab === 'security' && (
            <div className="space-y-4">
              {!canInspectSec ? (
                <div className="gv-surface-deep rounded-lg p-5 text-center space-y-2">
                  <h3 className="font-display font-bold text-base text-[#FFF3D1]">
                    Panel Khusus Moderator, Admin &amp; Owner
                  </h3>
                  <p className="text-xs text-[#9EB7C5] max-w-md mx-auto">
                    Klaim atau login ke akun Owner Vault terlebih dahulu untuk memantau statistik brute-force, kuota rate limiter API, dan log audit server secara langsung.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#FFF3D1]">Status Proteksi Langsung (V2)</h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleRevokeAllSessions()}
                        className="px-3 py-1.5 rounded bg-[#5A2125] hover:bg-[#70292E] border-2 border-[#08141C] text-xs font-semibold text-[#FECACA] flex items-center gap-1.5 cursor-pointer"
                      >
                        <PowerOff className="w-3.5 h-3.5" />
                        <span>
                          {effectiveRole === 'owner' ? 'Cabut Semua Sesi Aktif' : 'Rotasi Sesi Saya'}
                        </span>
                      </button>
                      {canManageRoles && (
                        <button
                          type="button"
                          onClick={() => void handleUnlockBruteForce()}
                          className="gv-btn-slate px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Unlock className="w-3.5 h-3.5 text-[#6EE7B7]" />
                          <span>Bersihkan Lockout</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void fetchTelemetry()}
                        className="gv-btn-slate px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${loadingTelemetry ? 'animate-spin' : ''}`} />
                        <span>Segarkan</span>
                      </button>
                    </div>
                  </div>

                  {secActionMsg && (
                    <div
                      className={`px-3 py-2 rounded text-xs border ${
                        secActionMsg.ok
                          ? 'bg-[#0F3A2C] border-[#10B981] text-[#A7F3D0]'
                          : 'bg-[#4A1C1F] border-[#EF4444] text-[#FECACA]'
                      }`}
                    >
                      {secActionMsg.text}
                    </div>
                  )}

                  {telemetry && (
                    <>
                      <div className="grid grid-cols-3 gap-3">
                        <div className="gv-surface-deep rounded-lg p-3">
                          <div className="text-[11px] text-[#9EB7C5]">Login Gagal</div>
                          <div className="font-mono-num font-bold text-xl text-[#FDE68A]">
                            {telemetry.bruteForce.totalFailedLogins}
                          </div>
                        </div>
                        <div className="gv-surface-deep rounded-lg p-3">
                          <div className="text-[11px] text-[#9EB7C5]">Serangan Diblokir</div>
                          <div className="font-mono-num font-bold text-xl text-[#FCA5A5]">
                            {telemetry.bruteForce.totalBlockedEvents}
                          </div>
                        </div>
                        <div className="gv-surface-deep rounded-lg p-3">
                          <div className="text-[11px] text-[#9EB7C5]">Lockout Aktif</div>
                          <div className="font-mono-num font-bold text-xl text-[#6EE7B7]">
                            {telemetry.bruteForce.activeLocks.length}
                          </div>
                        </div>
                      </div>

                      {/* Rate Limiter Buckets */}
                      <div className="gv-surface-deep rounded-lg overflow-hidden">
                        <div className="px-3.5 py-2 border-b border-[#1E4154] text-xs font-semibold text-[#D6E6EE]">
                          Sliding-Window API Rate Limiters
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs text-left">
                            <thead className="text-[11px] text-[#8DA9B8] border-b border-[#1E4154]">
                              <tr>
                                <th className="px-3.5 py-2">Policy</th>
                                <th className="px-3.5 py-2">Batas</th>
                                <th className="px-3.5 py-2">Diterima</th>
                                <th className="px-3.5 py-2">Ditolak (429)</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#153140] font-mono-num">
                              {telemetry.rateLimiters.map((rl) => (
                                <tr key={rl.name}>
                                  <td className="px-3.5 py-2 text-[#FFF3D1]">{rl.name}</td>
                                  <td className="px-3.5 py-2 text-[#9EB7C5]">
                                    {rl.maxRequests} / {Math.round(rl.windowMs / 1000)}s
                                  </td>
                                  <td className="px-3.5 py-2 text-[#6EE7B7]">{rl.totalAllowed}</td>
                                  <td className="px-3.5 py-2 text-[#FCA5A5]">{rl.totalRejected}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Persistent IP Ban Manager (Admin / Owner) */}
                      {canManageRoles && (
                        <div className="gv-surface-deep rounded-lg overflow-hidden">
                          <div className="px-3.5 py-2 border-b border-[#1E4154] flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#D6E6EE] flex items-center gap-1.5">
                              <Ban className="w-3.5 h-3.5 text-[#FCA5A5]" />
                              Blokir Alamat IP (IP Ban Persisten)
                            </span>
                            <span className="font-mono-num text-[11px] text-[#9EB7C5]">
                              {telemetry.bannedIps?.length ?? 0} diblokir
                            </span>
                          </div>
                          <form
                            onSubmit={(e) => void handleBanIpSubmit(e)}
                            className="p-3 border-b border-[#153140] flex flex-col sm:flex-row gap-2"
                          >
                            <input
                              type="text"
                              value={banIpInput}
                              onChange={(e) => setBanIpInput(e.target.value)}
                              placeholder="IPv4 / IPv6 (mis. 203.0.113.55)"
                              aria-label="Alamat IP yang akan diblokir"
                              required
                              className="sm:w-52 bg-[#09161E] border border-[#24495E] rounded px-2.5 py-1.5 text-xs font-mono-num text-white focus:outline-none focus:border-[#F5B82E]"
                            />
                            <input
                              type="text"
                              value={banReasonInput}
                              onChange={(e) => setBanReasonInput(e.target.value)}
                              placeholder="Alasan blokir (opsional)"
                              aria-label="Alasan blokir IP"
                              maxLength={80}
                              className="flex-1 bg-[#09161E] border border-[#24495E] rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#F5B82E]"
                            />
                            <button
                              type="submit"
                              className="px-3 py-1.5 rounded bg-[#5A2125] hover:bg-[#70292E] border-2 border-[#08141C] text-xs font-bold text-[#FECACA] cursor-pointer whitespace-nowrap"
                            >
                              Blokir IP
                            </button>
                          </form>
                          {telemetry.bannedIps && telemetry.bannedIps.length > 0 ? (
                            <div className="max-h-36 overflow-y-auto gv-scroll divide-y divide-[#153140] text-xs">
                              {telemetry.bannedIps.map((b) => (
                                <div
                                  key={b.ip}
                                  className="px-3.5 py-2 flex items-center justify-between gap-3"
                                >
                                  <div className="min-w-0">
                                    <span className="font-mono-num font-bold text-[#FCA5A5] mr-2">
                                      {b.ip}
                                    </span>
                                    <span className="text-[#B4CBD7]">{b.reason}</span>
                                    <span className="text-[10px] text-[#7D9BAC] ml-2">
                                      oleh {b.bannedBy}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => void handleUnbanIp(b.ip)}
                                    className="gv-btn-slate px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer shrink-0"
                                  >
                                    Buka Blokir
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="px-3.5 py-2.5 text-[11px] text-[#8DA9B8]">
                              Tidak ada IP diblokir. Server otomatis menolak self-ban terhadap IP aktif milikmu.
                            </p>
                          )}
                        </div>
                      )}

                      {/* Recent Audit Logs with Filter */}
                      <div className="gv-surface-deep rounded-lg overflow-hidden">
                        <div className="px-3.5 py-2 border-b border-[#1E4154] flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#D6E6EE]">
                            Log Audit Terbaru (Append-Only)
                          </span>
                          <div className="relative">
                            <Search className="w-3 h-3 text-[#7D9BAC] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={auditFilter}
                              onChange={(e) => setAuditFilter(e.target.value)}
                              placeholder="Filter aksi / user..."
                              aria-label="Filter log audit"
                              className="bg-[#09161E] border border-[#24495E] rounded pl-6 pr-2 py-1 text-[11px] text-white placeholder-[#6B8B9C] w-44 focus:outline-none focus:border-[#F5B82E]"
                            />
                          </div>
                        </div>
                        <div className="max-h-48 overflow-y-auto gv-scroll divide-y divide-[#153140] text-xs">
                          {(() => {
                            const q = auditFilter.trim().toLowerCase();
                            const rows = q
                              ? telemetry.auditLogs.filter(
                                  (l) =>
                                    l.action.toLowerCase().includes(q) ||
                                    l.actor.toLowerCase().includes(q) ||
                                    l.detail.toLowerCase().includes(q)
                                )
                              : telemetry.auditLogs;
                            if (rows.length === 0) {
                              return (
                                <p className="p-3 text-[#8DA9B8]">
                                  {q ? `Tidak ada log cocok dengan "${auditFilter}".` : 'Belum ada aktivitas tercatat.'}
                                </p>
                              );
                            }
                            return rows.map((log) => (
                              <div key={log.id} className="px-3.5 py-2 flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <span className="font-mono-num text-[#7DD3FC] mr-2">
                                    {log.action}
                                  </span>
                                  <span className="font-semibold text-[#FFF3D1] mr-1.5">
                                    {log.actor}
                                  </span>
                                  <span className="text-[#B4CBD7]">{log.detail}</span>
                                </div>
                                <span className="font-mono-num text-[10px] text-[#7D9BAC] shrink-0">
                                  {new Date(log.createdAt).toLocaleTimeString('id-ID')}
                                </span>
                              </div>
                            ));
                          })()}
                        </div>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          )}

          {tab === 'roles' && (
            <div className="space-y-4">
              {/* Role Hierarchy Reference */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {ROLE_ORDER.map((r) => {
                  const meta = ROLE_META[r];
                  return (
                    <div key={r} className="gv-surface-deep rounded-lg p-3 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-display font-bold text-sm" style={{ color: meta.color }}>
                          {meta.label}
                        </span>
                        <span className="font-mono-num text-[10px] text-[#8DA9B8]">
                          Rank {meta.rank}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#B2C9D6] leading-snug">{meta.description}</p>
                    </div>
                  );
                })}
              </div>

              {/* Accounts Table (Mod/Admin/Owner) */}
              {canInspectSec && telemetry ? (
                <div className="gv-surface-deep rounded-lg overflow-hidden">
                  <div className="px-3.5 py-2 border-b border-[#1E4154] text-xs font-semibold text-[#D6E6EE]">
                    Daftar Akun Terdaftar ({telemetry.accounts.length})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="text-[11px] text-[#8DA9B8] border-b border-[#1E4154]">
                        <tr>
                          <th className="px-3.5 py-2">Username</th>
                          <th className="px-3.5 py-2">Role</th>
                          <th className="px-3.5 py-2">Status</th>
                          <th className="px-3.5 py-2 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#153140]">
                        {telemetry.accounts.map((acc) => (
                          <tr key={acc.id}>
                            <td className="px-3.5 py-2 font-mono-num text-[#FFF3D1]">
                              {acc.username}
                            </td>
                            <td className="px-3.5 py-2">
                              {canManageRoles && acc.id !== vaultAccount?.id ? (
                                <select
                                  value={acc.role}
                                  aria-label={`Ubah role untuk ${acc.username}`}
                                  onChange={(e) => void handleAssignRole(acc.username, e.target.value as Role)}
                                  className="bg-[#09161E] border border-[#24495E] rounded px-2 py-1 text-xs text-[#F3EAD8]"
                                >
                                  {ROLE_ORDER.filter((r) => r !== 'owner' || effectiveRole === 'owner').map((r) => (
                                    <option key={r} value={r}>
                                      {ROLE_META[r].label}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span style={{ color: ROLE_META[acc.role].color }} className="font-semibold">
                                  {ROLE_META[acc.role].label}
                                </span>
                              )}
                            </td>
                            <td className="px-3.5 py-2">
                              <span className={acc.isBanned ? 'text-[#FCA5A5]' : 'text-[#6EE7B7]'}>
                                {acc.isBanned ? 'Diblokir' : 'Aktif'}
                              </span>
                            </td>
                            <td className="px-3.5 py-2 text-right">
                              {canModerate && acc.role !== 'owner' && acc.id !== vaultAccount?.id && (
                                <button
                                  type="button"
                                  onClick={() => void handleToggleBan(acc.username, !acc.isBanned)}
                                  className="gv-btn-slate px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer"
                                >
                                  {acc.isBanned ? 'Unban' : 'Ban'}
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#9EB7C5] gv-surface-deep rounded-lg p-3">
                  Login sebagai Moderator, Admin, atau Owner untuk mengelola role akun dan ban pemain. Bisa juga lewat command <span className="font-mono-num text-[#FDE68A]">/setrole user vip</span> dan <span className="font-mono-num text-[#FDE68A]">/ban user</span>.
                </p>
              )}
            </div>
          )}

          {tab === 'termux' && (
            <div className="space-y-4 text-xs">
              <div className="gv-surface-deep rounded-lg p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-sm text-[#FFF3D1]">
                    1. Push ke GitHub
                  </h3>
                  <button
                    type="button"
                    onClick={() => copySnippet('gh', githubCmd)}
                    className="text-[#7DD3FC] hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    {copiedId === 'gh' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === 'gh' ? 'Tersalin' : 'Salin'}</span>
                  </button>
                </div>
                <pre className="bg-[#08131A] p-3 rounded border border-[#1B3A4B] font-mono-num text-[11px] text-[#DCEAF2] overflow-x-auto">
                  {githubCmd}
                </pre>
                <p className="text-[#9EB7C5]">
                  File <span className="font-mono-num">.env</span> dan folder <span className="font-mono-num">data/</span> (penyimpanan hash vault lokal) sudah diabaikan otomatis di <span className="font-mono-num">.gitignore</span>.
                </p>
              </div>

              <div className="gv-surface-deep rounded-lg p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-sm text-[#FFF3D1]">
                    2. Server Termux — Lokal &amp; Open World Wi-Fi / Hotspot (LAN)
                  </h3>
                  <button
                    type="button"
                    onClick={() => copySnippet('tx', termuxCmd)}
                    className="text-[#7DD3FC] hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    {copiedId === 'tx' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === 'tx' ? 'Tersalin' : 'Salin'}</span>
                  </button>
                </div>
                <pre className="bg-[#08131A] p-3 rounded border border-[#1B3A4B] font-mono-num text-[11px] text-[#A7F3D0] overflow-x-auto">
                  {termuxCmd}
                </pre>
                <p className="text-[#9EB7C5] leading-relaxed">
                  Server otomatis bind ke <span className="font-mono-num text-[#FDE68A]">0.0.0.0:3000</span>. HP kamu buka <span className="font-mono-num text-[#FDE68A]">http://localhost:3000</span>, sedangkan teman satu Wi-Fi/Hotspot cukup buka alamat <span className="font-mono-num text-[#6EE7B7]">http://192.168.x.x:3000</span> yang tampil otomatis di layar Termux!
                </p>
              </div>

              <div className="gv-surface-deep rounded-lg p-4 space-y-2 border border-sky-400/35">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-sm text-[#7DD3FC]">
                    3. Open World Publik Internet (Cloudflare Tunnel — Gratis)
                  </h3>
                  <button
                    type="button"
                    onClick={() => copySnippet('txpub', termuxPublicCmd)}
                    className="text-[#7DD3FC] hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    {copiedId === 'txpub' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === 'txpub' ? 'Tersalin' : 'Salin'}</span>
                  </button>
                </div>
                <pre className="bg-[#08131A] p-3 rounded border border-[#1B3A4B] font-mono-num text-[11px] text-[#BAE6FD] overflow-x-auto">
                  {termuxPublicCmd}
                </pre>
                <p className="text-[#9EB7C5] leading-relaxed">
                  Tanpa port-forwarding router! Semua world yang disimpan ke <strong className="text-[#FFF3D1]">Firebase Firestore</strong> langsung tersinkron real-time antar pemain. Jika memakai <em>Login Google</em> lewat domain tunnel baru, tambahkan domain tunnel di <span className="font-mono-num text-[#FDE68A]">Firebase Console → Authentication → Settings → Authorized domains</span> (atau gunakan <strong>Create GrowID / scrypt Vault</strong> yang langsung jalan di semua link!).
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
