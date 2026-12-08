import { ShieldCheck, Play } from 'lucide-react';
import { ROLE_META } from '../game/roles';
import type { Role } from '../game/types';

interface TitleOverlayProps {
  onStart: () => void;
  onOpenAuth: () => void;
  signedInName: string | null;
  signedInRole: Role;
  ownerClaimed: boolean;
}

export function TitleOverlay({
  onStart,
  onOpenAuth,
  signedInName,
  signedInRole,
  ownerClaimed,
}: TitleOverlayProps) {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between px-6 py-8 sm:py-10">
      {/* Upper calm sky negative space: bespoke SVG emblem + compact CTA row */}
      <div className="flex flex-col items-center text-center mt-2 sm:mt-6 pointer-events-auto">
        {/* Custom inline SVG GrowVault wooden/gold-and-emerald title plaque */}
        <svg
          viewBox="0 0 640 142"
          className="w-[330px] sm:w-[520px] md:w-[600px] h-auto drop-shadow-[0_8px_0_rgba(8,20,28,0.48)]"
          role="img"
          aria-label="GrowVault"
        >
          {/* Decorative pixel World Lock icon crest + V2.01 emerald seal centered above title */}
          <g transform="translate(262, 2)">
            <rect x="9" y="0" width="26" height="16" rx="4" fill="#08141C" />
            <rect x="13" y="4" width="18" height="12" rx="2" fill="#DCE7EE" />
            <rect x="17" y="8" width="10" height="8" fill="#52B6E8" />
            <rect x="2" y="13" width="40" height="27" rx="4" fill="#08141C" />
            <rect x="5" y="16" width="34" height="21" rx="2" fill="#F5B82E" />
            <rect x="5" y="16" width="34" height="5" fill="#FFE694" />
            <rect x="5" y="32" width="34" height="5" fill="#B8770A" />
            <rect x="18" y="22" width="8" height="7" fill="#08141C" />
            <rect x="19" y="23" width="6" height="5" fill="#38BDF8" />
            {/* Crafted V2.01 emerald plate */}
            <g transform="translate(48, 14)">
              <rect x="0" y="0" width="64" height="24" rx="4" fill="#08141C" />
              <rect x="3" y="3" width="58" height="18" rx="2" fill="#10B981" />
              <rect x="3" y="3" width="58" height="4" fill="#6EE7B7" />
              <rect x="3" y="17" width="58" height="4" fill="#047857" />
              <text
                x="32"
                y="16.5"
                textAnchor="middle"
                fontFamily="Outfit, sans-serif"
                fontWeight="800"
                fontSize="12.5"
                fill="#06221A"
                aria-hidden="true"
              >
                V2.01
              </text>
            </g>
          </g>

          {/* Left grass & emerald pixel block flourish */}
          <g transform="translate(18, 70)">
            <rect x="0" y="10" width="34" height="34" rx="4" fill="#08141C" />
            <rect x="4" y="14" width="26" height="26" rx="2" fill="#8B5A3C" />
            <rect x="4" y="14" width="26" height="10" fill="#3BA55C" />
            <rect x="4" y="14" width="26" height="4" fill="#7CE08A" />
            <rect x="10" y="29" width="5" height="4" fill="#6D432B" />
            <rect x="20" y="32" width="5" height="4" fill="#A87452" />
            <rect x="20" y="0" width="16" height="16" rx="2" fill="#08141C" transform="rotate(14 28 8)" />
            <rect x="23" y="3" width="10" height="10" rx="1" fill="#10B981" transform="rotate(14 28 8)" />
          </g>

          {/* Right crystal ore & diamond gem flourish */}
          <g transform="translate(588, 70)">
            <rect x="0" y="10" width="34" height="34" rx="4" fill="#08141C" />
            <rect x="4" y="14" width="26" height="26" rx="2" fill="#4E6171" />
            <rect x="4" y="14" width="26" height="4" fill="#718596" />
            <rect x="8" y="20" width="7" height="7" fill="#10B981" />
            <rect x="9" y="21" width="3" height="3" fill="#A7F3D0" />
            <rect x="19" y="27" width="7" height="7" fill="#38BDF8" />
            <rect x="20" y="28" width="3" height="3" fill="#E0F2FE" />
            <polygon points="8,-2 17,7 8,16 -1,7" fill="#08141C" />
            <polygon points="8,1 14,7 8,13 2,7" fill="#38BDF8" />
          </g>

          {/* Chunky timber-and-gold lettering with hard dark outline */}
          <text
            x="320"
            y="120"
            textAnchor="middle"
            fontFamily="Outfit, sans-serif"
            fontWeight="800"
            fontSize="74"
            letterSpacing="-1"
            fill="#08141C"
            stroke="#08141C"
            strokeWidth="19"
            strokeLinejoin="round"
            paintOrder="stroke fill"
            aria-hidden="true"
          >
            GROWVAULT
          </text>
          <text
            x="320"
            y="115"
            textAnchor="middle"
            fontFamily="Outfit, sans-serif"
            fontWeight="800"
            fontSize="74"
            letterSpacing="-1"
            fill="#FFF3D1"
            stroke="#08141C"
            strokeWidth="12"
            strokeLinejoin="round"
            paintOrder="stroke fill"
            aria-hidden="true"
          >
            <tspan fill="#7CE08A">GROW</tspan>
            <tspan fill="#FCD34D">VAULT</tspan>
          </text>
          {/* Subtle top specular highlight */}
          <text
            x="320"
            y="112"
            textAnchor="middle"
            fontFamily="Outfit, sans-serif"
            fontWeight="800"
            fontSize="74"
            letterSpacing="-1"
            fill="rgba(255,255,255,0.2)"
            aria-hidden="true"
            style={{ pointerEvents: 'none' }}
          >
            GROWVAULT
          </text>
        </svg>

        {/* Primary CTA cluster — iconic Growtopia glossy orange Play & sky-cyan Log On */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="gt-btn-orange px-9 py-3.5 rounded-xl font-display font-extrabold text-lg tracking-wide flex items-center gap-2.5 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Play className="w-5 h-5 fill-current" aria-hidden="true" />
            <span>Play Online</span>
          </button>

          <button
            type="button"
            onClick={onOpenAuth}
            className="gt-btn-cyan px-6 py-3.5 rounded-xl font-display font-bold text-sm tracking-wide flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white gv-text-stroke"
          >
            <ShieldCheck className="w-4 h-4 text-[#FEF08A]" aria-hidden="true" />
            <span>
              {signedInName
                ? `${signedInName} · ${ROLE_META[signedInRole].label}`
                : ownerClaimed
                ? 'Log On (GrowID)'
                : 'Klaim Akun Owner'}
            </span>
          </button>
        </div>
      </div>

      {/* Flat borderless inline control hint anchored to bottom safe margin */}
      <div className="flex justify-center">
        <p className="text-xs sm:text-[13px] font-medium text-[#F8FAFC] gv-text-stroke tracking-wide text-center">
          A/D Gerak · W/Spasi Lompat · Klik Hancur/Pasang · I Inventory · B Folder Blok · / Command · Esc Jeda
        </p>
      </div>
    </div>
  );
}
