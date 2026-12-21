import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Play,
  Server,
  ShieldCheck,
  Terminal,
  UserPlus,
} from 'lucide-react';
import { ROLE_META } from '../game/roles';
import { evaluatePasswordStrength } from '../game/shop';
import type { Role } from '../game/types';
import type { AuthServerStatus, VaultAccountSummary } from './AuthSecurityModal';

export type TitleStage = 'splash' | 'login' | 'connecting' | 'world_select';

interface TitleOverlayProps {
  stage: TitleStage;
  onChangeStage: (next: TitleStage) => void;
  onConnectReady: () => void;
  onOpenFullSecurity: (tab?: 'auth' | 'security' | 'roles' | 'termux') => void;
  onOpenAppHub?: (tab?: 'servers' | 'download' | 'host') => void;
  playerName: string;
  onSetGuestName: (name: string) => void;
  signedInRole: Role;
  authStatus: AuthServerStatus | null;
  vaultAccount: VaultAccountSummary | null;
  firebaseEmail: string | null;
  firebaseDisplayName: string | null;
  onVaultSessionChange: (token: string | null, account: VaultAccountSummary | null) => void;
  onRefreshAuthStatus: () => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onNotify: (msg: string, kind: 'success' | 'warning' | 'error' | 'system') => void;
}

const CONNECT_STEPS = [
  'Connecting to server...',
  'Connected! Locating server...',
  'Logging on to GrowVault...',
  'Welcome back! Opening World Menu...',
] as const;

/**
 * Shared iconic chunky Growtopia-style emerald & gold GROWVAULT logo crest.
 */
function GrowVaultLogo({ compact = false }: { compact?: boolean }) {
  return (
    <svg
      viewBox="0 0 640 144"
      className={
        compact
          ? 'w-[240px] sm:w-[340px] h-auto drop-shadow-[0_6px_0_rgba(7,25,36,0.46)]'
          : 'w-[320px] sm:w-[520px] md:w-[610px] h-auto drop-shadow-[0_8px_0_rgba(7,25,36,0.46)]'
      }
      role="img"
      aria-label="GrowVault"
    >
      {/* Centered iconic golden World Lock crest above the title */}
      <g transform="translate(296, 2)">
        <rect x="11" y="0" width="26" height="17" rx="5" fill="#071924" />
        <rect x="15" y="4" width="18" height="13" rx="3" fill="#E2EDF4" />
        <rect x="19" y="8" width="10" height="8" fill="#5BC4F2" />
        <rect x="3" y="13" width="42" height="29" rx="5" fill="#071924" />
        <rect x="6" y="16" width="36" height="23" rx="3" fill="#FFBE2E" />
        <rect x="6" y="16" width="36" height="7" fill="#FFF0A8" />
        <rect x="6" y="33" width="36" height="6" fill="#C47400" />
        <rect x="20" y="22" width="8" height="9" rx="1" fill="#071924" />
        <rect x="21.5" y="23.5" width="5" height="6" fill="#5EEAD4" />
      </g>

      {/* Left grass & dirt pixel block flourish + sparkling green Growtopia Gem */}
      <g transform="translate(18, 68)">
        <rect x="0" y="12" width="36" height="36" rx="4" fill="#071924" />
        <rect x="4" y="16" width="28" height="28" rx="2" fill="#8B5A3C" />
        <rect x="4" y="16" width="28" height="11" fill="#32B254" />
        <rect x="4" y="16" width="28" height="4" fill="#86F298" />
        <rect x="10" y="32" width="5" height="4" fill="#6D432B" />
        <rect x="21" y="35" width="5" height="4" fill="#AD7855" />
        <polygon points="30,-2 40,10 30,22 20,10" fill="#071924" />
        <polygon points="30,2 37,10 30,18 23,10" fill="#2BC866" />
        <polygon points="30,2 33.5,10 30,14 26.5,10" fill="#A7F3C9" />
      </g>

      {/* Right Diamond Lock block flourish + crystal blue Gem */}
      <g transform="translate(586, 68)">
        <rect x="0" y="12" width="36" height="36" rx="4" fill="#071924" />
        <rect x="4" y="16" width="28" height="28" rx="2" fill="#3B9EE0" />
        <rect x="4" y="16" width="28" height="6" fill="#A6E6FF" />
        <rect x="4" y="38" width="28" height="6" fill="#186094" />
        <rect x="14" y="24" width="8" height="10" rx="1" fill="#071924" />
        <rect x="16" y="26" width="4" height="6" fill="#FFF0A8" />
        <polygon points="6,-2 16,10 6,22 -4,10" fill="#071924" />
        <polygon points="6,2 13,10 6,18 -1,10" fill="#38BDF8" />
        <polygon points="6,2 9.5,10 6,14 2.5,10" fill="#E0F7FF" />
      </g>

      {/* Hard dark drop extrusion */}
      <text
        x="320"
        y="122"
        textAnchor="middle"
        fontFamily="Outfit, sans-serif"
        fontWeight="900"
        fontSize="76"
        letterSpacing="-0.5"
        fill="#071924"
        stroke="#071924"
        strokeWidth="20"
        strokeLinejoin="round"
        paintOrder="stroke fill"
        aria-hidden="true"
      >
        GROWVAULT
      </text>
      {/* Main Growtopia emerald + golden lettering */}
      <text
        x="320"
        y="115"
        textAnchor="middle"
        fontFamily="Outfit, sans-serif"
        fontWeight="900"
        fontSize="76"
        letterSpacing="-0.5"
        stroke="#071924"
        strokeWidth="12"
        strokeLinejoin="round"
        paintOrder="stroke fill"
        aria-hidden="true"
      >
        <tspan fill="#5EE878">GROW</tspan>
        <tspan fill="#FFD84D">VAULT</tspan>
      </text>
      {/* Glossy top sheen highlight */}
      <text
        x="320"
        y="111"
        textAnchor="middle"
        fontFamily="Outfit, sans-serif"
        fontWeight="900"
        fontSize="76"
        letterSpacing="-0.5"
        fill="rgba(255,255,255,0.22)"
        aria-hidden="true"
        style={{ pointerEvents: 'none' }}
      >
        GROWVAULT
      </text>
    </svg>
  );
}

/**
 * Classic Growtopia start-to-world entry sequence sitting directly over the live panning pixel world:
 * 1. splash     -> Sunlit GROWVAULT logo + big glossy orange Play Online CTA + Log On / Termux buttons
 * 2. login      -> Authentic translucent sky-teal "Log On" dialog with [✓] I have a GrowID checkbox,
 *                  Guest Name play, inline Get a GrowID / Claim Owner, Google Cloud Sync, and Connect!
 * 3. connecting -> Nostalgic stepping server handshake log ("Connecting to server..." -> World Select)
 */
export function TitleOverlay({
  stage,
  onChangeStage,
  onConnectReady,
  onOpenFullSecurity,
  onOpenAppHub,
  playerName,
  onSetGuestName,
  signedInRole,
  authStatus,
  vaultAccount,
  firebaseEmail,
  firebaseDisplayName,
  onVaultSessionChange,
  onRefreshAuthStatus,
  onGoogleSignIn,
  onNotify,
}: TitleOverlayProps) {
  const ownerClaimed = authStatus?.ownerClaimed ?? true;
  const isSignedIn = Boolean(vaultAccount || firebaseEmail);

  const [hasGrowId, setHasGrowId] = useState(false);
  const [registerMode, setRegisterMode] = useState(false);
  const [guestNameInput, setGuestNameInput] = useState(playerName || 'GuestBuilder');
  const [username, setUsername] = useState(
    authStatus && !authStatus.ownerClaimed ? authStatus.suggestedOwnerUsername || 'raihanvgt' : ''
  );
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const [connectStepIdx, setConnectStepIdx] = useState(0);

  const passStrength = evaluatePasswordStrength(password);

  useEffect(() => {
    if (authStatus && !authStatus.ownerClaimed && !username) {
      setUsername(authStatus.suggestedOwnerUsername || 'raihanvgt');
    }
  }, [authStatus, username]);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const t = window.setInterval(() => {
      setLockoutSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [lockoutSeconds]);

  // Keep latest callback in a ref so parent HUD ticks never reset the short handshake timer
  const onConnectReadyRef = useRef(onConnectReady);
  onConnectReadyRef.current = onConnectReady;

  // Nostalgic snappy Growtopia connection handshake (~560ms total)
  useEffect(() => {
    if (stage !== 'connecting') {
      setConnectStepIdx(0);
      return;
    }
    setConnectStepIdx(0);
    const t1 = window.setTimeout(() => setConnectStepIdx(1), 130);
    const t2 = window.setTimeout(() => setConnectStepIdx(2), 270);
    const t3 = window.setTimeout(() => setConnectStepIdx(3), 410);
    const done = window.setTimeout(() => onConnectReadyRef.current(), 580);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(done);
    };
  }, [stage]);

  const handlePlayClick = () => {
    if (isSignedIn) {
      onChangeStage('connecting');
    } else {
      setErrorMsg(null);
      onChangeStage('login');
    }
  };

  const handleLogOnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    // Already authenticated or playing as Guest (unchecked "I have a GrowID")
    if (isSignedIn) {
      onChangeStage('connecting');
      return;
    }

    if (!hasGrowId && !registerMode) {
      const cleaned = guestNameInput
        .trim()
        .replace(/[^A-Za-z0-9_ ]/g, '')
        .slice(0, 20);
      if (cleaned.length >= 2) {
        onSetGuestName(cleaned);
      }
      onChangeStage('connecting');
      return;
    }

    if (lockoutSeconds > 0 && ownerClaimed && !registerMode) {
      setErrorMsg(`Tunggu ${lockoutSeconds} detik sampai kunci brute force selesai.`);
      return;
    }

    const endpoint =
      registerMode && !ownerClaimed
        ? '/api/auth/claim-owner'
        : registerMode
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
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Log on gagal. Periksa GrowID & password.');
        if (res.status === 429 && typeof data.retryAfterSeconds === 'number') {
          setLockoutSeconds(data.retryAfterSeconds);
        }
        return;
      }

      onVaultSessionChange(data.token, data.account);
      setPassword('');
      setLockoutSeconds(0);
      await onRefreshAuthStatus();
      const label =
        registerMode && !ownerClaimed
          ? `Owner GrowID "${data.account.username}" berhasil diklaim!`
          : registerMode
          ? `GrowID "${data.account.username}" berhasil dibuat.`
          : `Selamat datang kembali, ${data.account.displayName}!`;
      onNotify(label, 'success');
      onChangeStage('connecting');
    } catch {
      setErrorMsg('Server API tidak dapat dihubungi. Coba main sebagai Guest.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleConnect = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await onGoogleSignIn();
      onChangeStage('connecting');
    } catch {
      setErrorMsg('Login Google dibatalkan atau gagal.');
    } finally {
      setBusy(false);
    }
  };

  if (stage === 'world_select') {
    return null;
  }

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between px-4 sm:px-6 py-6 sm:py-9">
      {stage === 'splash' && (
        <>
          {/* Classic Growtopia sunlit splash focal anchor */}
          <div className="flex flex-col items-center text-center mt-2 sm:mt-7 pointer-events-auto">
            <GrowVaultLogo />

            <div className="mt-6 flex flex-col items-center gap-2.5 w-full max-w-[270px]">
              <button
                type="button"
                data-start="true"
                onClick={handlePlayClick}
                className="gt-btn-orange w-full px-8 py-3.5 rounded-lg font-display font-black text-2xl tracking-wide flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <Play className="w-6 h-6 fill-current" aria-hidden="true" />
                <span>Play Online</span>
              </button>

              <div className="grid grid-cols-2 gap-2 w-full">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setHasGrowId(true);
                    setRegisterMode(false);
                    onChangeStage('login');
                  }}
                  className="gt-btn-cyan px-3 py-2.5 rounded-lg font-display font-extrabold text-xs sm:text-sm tracking-wide flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap gv-text-stroke"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[#FFE66D] shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {isSignedIn ? 'Account' : ownerClaimed ? 'Log On' : 'Claim Owner'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenFullSecurity('termux')}
                  className="gt-btn-cyan px-3 py-2.5 rounded-lg font-display font-extrabold text-xs sm:text-sm tracking-wide flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap gv-text-stroke"
                >
                  <Terminal className="w-3.5 h-3.5 text-[#A7F3D0] shrink-0" aria-hidden="true" />
                  <span>Termux</span>
                </button>
              </div>

              {onOpenAppHub && (
                <div className="grid grid-cols-2 gap-2 w-full">
                  <button
                    type="button"
                    onClick={() => onOpenAppHub('servers')}
                    className="gt-btn-green px-3 py-2 rounded-lg font-display font-extrabold text-xs tracking-wide flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Server className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Private Server</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAppHub('download')}
                    className="gv-btn-slate px-3 py-2 rounded-lg font-display font-extrabold text-xs tracking-wide flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5 text-[#FFE66D] shrink-0" aria-hidden="true" />
                    <span>Download App</span>
                  </button>
                </div>
              )}

              {isSignedIn && (
                <p className="text-xs font-bold text-[#FFF7C2] gv-text-stroke mt-0.5 truncate max-w-full">
                  Signed in as {vaultAccount?.displayName ?? firebaseDisplayName ?? playerName} ·{' '}
                  {ROLE_META[signedInRole].label}
                </p>
              )}
            </div>
          </div>

          {/* Clean unboxed inline control guide anchored at bottom */}
          <div className="flex justify-center">
            <p className="text-xs sm:text-[13px] font-semibold text-white gv-text-stroke tracking-wide text-center">
              A/D Gerak · W/Spasi Lompat · Klik Hancur/Pasang · I Tas &amp; Gear · B Katalog · / Chat · Esc Menu
            </p>
          </div>
        </>
      )}

      {stage === 'login' && (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 pointer-events-auto">
          <div className="hidden sm:block -mb-1">
            <GrowVaultLogo compact />
          </div>

          {/* Classic Growtopia Translucent Sky-Teal "Log On" Box */}
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="gt-logon-title"
            className="gt-dialog w-full max-w-[430px] rounded-lg overflow-hidden"
          >
            <div className="gt-header px-4 py-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded gt-btn-orange flex items-center justify-center shrink-0">
                  {registerMode ? (
                    <UserPlus className="w-4 h-4 text-[#261200]" aria-hidden="true" />
                  ) : (
                    <KeyRound className="w-4 h-4 text-[#261200]" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2
                    id="gt-logon-title"
                    className="font-display font-black text-xl text-[#FFE66D] gt-title-stroke leading-none truncate"
                  >
                    {isSignedIn
                      ? 'Ready to Connect'
                      : registerMode && !ownerClaimed
                      ? 'Claim Owner GrowID'
                      : registerMode
                      ? 'Get a GrowID'
                      : 'Log On'}
                  </h2>
                  <p className="text-[11px] text-[#CFF4FF] gv-text-stroke truncate mt-0.5">
                    {isSignedIn
                      ? `${ROLE_META[signedInRole].label} · ${firebaseEmail ? 'Cloud Sync Aktif' : 'Vault Aktif'}`
                      : registerMode
                      ? 'Simpan progres & lindungi akun dengan GrowID'
                      : 'Masuk sebagai Guest atau gunakan GrowID milikmu'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenFullSecurity('security')}
                title="Pengaturan Keamanan & Server"
                aria-label="Buka panel keamanan lengkap"
                className="gt-btn-cyan px-2 py-1 rounded text-[10.5px] font-bold gv-text-stroke cursor-pointer shrink-0 flex items-center gap-1"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#FFE66D]" />
                <span>Server</span>
              </button>
            </div>

            <form onSubmit={(e) => void handleLogOnSubmit(e)} className="p-4 space-y-3">
              {errorMsg && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded bg-[#561B1F] border-2 border-[#EF4444] text-xs font-semibold text-[#FECACA]"
                >
                  {errorMsg}
                  {lockoutSeconds > 0 && (
                    <div className="font-mono-num font-bold text-[#FFE66D] mt-0.5">
                      Coba lagi dalam {lockoutSeconds} detik
                    </div>
                  )}
                </div>
              )}

              {isSignedIn ? (
                <div className="gt-subpanel rounded-md p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#BCE6F5] font-semibold">GrowID / Player</span>
                    <span className="font-display font-extrabold text-sm text-[#FFE66D] gv-text-stroke truncate">
                      {vaultAccount?.displayName ?? firebaseDisplayName ?? playerName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#BCE6F5] font-semibold">Role</span>
                    <span
                      className="font-bold gv-text-stroke"
                      style={{ color: ROLE_META[signedInRole].nameColor }}
                    >
                      {ROLE_META[signedInRole].label}
                    </span>
                  </div>
                  {firebaseEmail && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#BCE6F5] font-semibold">Firebase Sync</span>
                      <span className="font-mono-num text-[#6EE7B7] text-[11px] truncate max-w-[200px]">
                        {firebaseEmail}
                      </span>
                    </div>
                  )}
                  <div className="pt-1.5 border-t border-[#87ECFF]/25 flex justify-end">
                    <button
                      type="button"
                      onClick={() => onOpenFullSecurity('auth')}
                      className="text-[11px] font-bold text-[#87ECFF] hover:text-[#FFE66D] cursor-pointer underline"
                    >
                      Ganti Akun / Logout
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Authentic Growtopia Square Checkbox: [✓] I have a GrowID */}
                  {!registerMode && (
                    <button
                      type="button"
                      onClick={() => {
                        setHasGrowId((v) => !v);
                        setErrorMsg(null);
                      }}
                      className="w-full gt-subpanel rounded-md px-3 py-2 flex items-center justify-between gap-3 cursor-pointer text-left"
                    >
                      <span className="text-xs sm:text-[13px] font-extrabold text-white gv-text-stroke">
                        I have a GrowID
                      </span>
                      <span
                        className={`w-6 h-6 rounded border-2 border-[#071924] flex items-center justify-center shrink-0 transition-colors ${
                          hasGrowId
                            ? 'bg-[#2BC866] text-white shadow-[inset_0_1px_0_#C7FAD7]'
                            : 'bg-[#082231] text-transparent shadow-[inset_0_2px_0_rgba(0,0,0,0.5)]'
                        }`}
                      >
                        <Check className="w-4 h-4 stroke-[3]" />
                      </span>
                    </button>
                  )}

                  {!hasGrowId && !registerMode ? (
                    /* Classic Growtopia Guest "Name:" Row */
                    <div className="gt-subpanel rounded-md p-3 space-y-2">
                      <div className="flex items-center gap-2.5">
                        <label
                          htmlFor="gt-guest-name"
                          className="w-20 text-xs font-extrabold text-[#FFE66D] gv-text-stroke shrink-0 text-right"
                        >
                          Name:
                        </label>
                        <input
                          id="gt-guest-name"
                          type="text"
                          value={guestNameInput}
                          maxLength={20}
                          onChange={(e) => setGuestNameInput(e.target.value)}
                          onKeyDown={(e) => e.stopPropagation()}
                          placeholder="GuestBuilder"
                          className="gt-input flex-1 rounded px-3 py-2 text-sm font-bold min-w-0"
                        />
                      </div>
                      <p className="text-[11px] text-[#BCE6F5] leading-snug text-center">
                        Main langsung sebagai Guest! Kamu bisa membuat GrowID kapan saja lewat Menu [ESC].
                      </p>
                    </div>
                  ) : (
                    /* Classic Growtopia GrowID + Password Form */
                    <div className="gt-subpanel rounded-md p-3 space-y-2.5">
                      <div className="flex items-center gap-2.5">
                        <label
                          htmlFor="gt-growid"
                          className="w-20 text-xs font-extrabold text-[#FFE66D] gv-text-stroke shrink-0 text-right"
                        >
                          GrowID:
                        </label>
                        <input
                          id="gt-growid"
                          type="text"
                          value={username}
                          required
                          minLength={3}
                          maxLength={20}
                          autoComplete="username"
                          onChange={(e) => setUsername(e.target.value)}
                          onKeyDown={(e) => e.stopPropagation()}
                          placeholder="raihanvgt"
                          className="gt-input flex-1 rounded px-3 py-1.5 text-sm font-mono-num min-w-0"
                        />
                      </div>

                      {registerMode && (
                        <div className="flex items-center gap-2.5">
                          <label
                            htmlFor="gt-display-name"
                            className="w-20 text-xs font-extrabold text-[#87ECFF] gv-text-stroke shrink-0 text-right"
                          >
                            Nick:
                          </label>
                          <input
                            id="gt-display-name"
                            type="text"
                            value={displayName}
                            maxLength={24}
                            onChange={(e) => setDisplayName(e.target.value)}
                            onKeyDown={(e) => e.stopPropagation()}
                            placeholder="Opsional (di atas kepala)"
                            className="gt-input flex-1 rounded px-3 py-1.5 text-sm min-w-0"
                          />
                        </div>
                      )}

                      <div className="flex items-center gap-2.5">
                        <label
                          htmlFor="gt-password"
                          className="w-20 text-xs font-extrabold text-[#FFE66D] gv-text-stroke shrink-0 text-right"
                        >
                          Password:
                        </label>
                        <div className="relative flex-1 min-w-0">
                          <input
                            id="gt-password"
                            type={showPass ? 'text' : 'password'}
                            value={password}
                            required
                            autoComplete={registerMode ? 'new-password' : 'current-password'}
                            onChange={(e) => setPassword(e.target.value)}
                            onKeyDown={(e) => e.stopPropagation()}
                            placeholder={registerMode ? 'Min 8 huruf & angka' : 'Masukkan password'}
                            className="gt-input w-full rounded pl-3 pr-9 py-1.5 text-sm"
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
                      </div>

                      {registerMode && password.length > 0 && (
                        <div className="pl-[90px] space-y-1" aria-live="polite">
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
                          <div className="text-[10px] font-bold" style={{ color: passStrength.color }}>
                            {passStrength.label} · {passStrength.hint}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* Primary Growtopia Action Buttons (Back / Connect) */}
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (registerMode) {
                      setRegisterMode(false);
                      setErrorMsg(null);
                    } else {
                      onChangeStage('splash');
                    }
                  }}
                  className="gt-btn-cyan py-2.5 px-4 rounded-md font-display font-extrabold text-sm gv-text-stroke cursor-pointer"
                >
                  {registerMode ? 'Back to Log On' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={busy || (lockoutSeconds > 0 && hasGrowId && !registerMode && ownerClaimed)}
                  className="gt-btn-orange py-2.5 px-4 rounded-md font-display font-black text-sm tracking-wide cursor-pointer disabled:opacity-50"
                >
                  {busy
                    ? 'Connecting...'
                    : registerMode && !ownerClaimed
                    ? 'Claim Owner'
                    : registerMode
                    ? 'Create GrowID'
                    : 'Connect'}
                </button>
              </div>

              {/* Secondary Account Actions: Get a GrowID + Google Cloud Sync */}
              {!isSignedIn && (
                <div className="pt-2 border-t border-[#87ECFF]/30 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setRegisterMode((v) => !v);
                      setHasGrowId(true);
                      setErrorMsg(null);
                    }}
                    className="gt-btn-green py-2 px-3 rounded-md text-xs font-extrabold cursor-pointer whitespace-nowrap truncate"
                  >
                    {registerMode
                      ? 'Sudah punya GrowID'
                      : !ownerClaimed
                      ? 'Claim Owner'
                      : 'Get a GrowID'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleGoogleConnect()}
                    className="gv-btn-slate py-2 px-3 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap truncate"
                  >
                    Google Cloud Sync
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {stage === 'connecting' && (
        <div className="flex-1 flex flex-col items-center justify-center gap-4 pointer-events-auto">
          <GrowVaultLogo compact />
          <div className="gt-dialog w-full max-w-[380px] rounded-lg overflow-hidden">
            <div className="gt-header px-4 py-2.5 text-center">
              <h2 className="font-display font-black text-lg text-[#FFE66D] gt-title-stroke">
                Logging On...
              </h2>
            </div>
            <div className="p-4 space-y-3">
              <div className="gt-subpanel rounded-md p-3 font-mono-num text-xs space-y-1 min-h-[82px]">
                {CONNECT_STEPS.slice(0, connectStepIdx + 1).map((line, i) => (
                  <div
                    key={line}
                    className={
                      i === connectStepIdx
                        ? 'text-[#FFE66D] font-bold'
                        : 'text-[#CFF4FF]'
                    }
                  >
                    {i === 2 ? `Logging on as ${playerName}...` : line}
                  </div>
                ))}
              </div>
              <div className="h-3 rounded bg-[#071924] border-2 border-[#071924] overflow-hidden p-0.5">
                <div
                  className="h-full rounded-sm bg-gradient-to-r from-[#2BC866] via-[#5EEAD4] to-[#FFE66D] transition-[width] duration-150"
                  style={{ width: `${Math.min(100, (connectStepIdx + 1) * 25)}%` }}
                />
              </div>
              <button
                type="button"
                onClick={() => onChangeStage('login')}
                className="gt-btn-red w-full py-1.5 rounded-md font-display font-extrabold text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
