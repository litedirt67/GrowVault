import type { WearableItem } from '../game/wearables';
import { PixelRodIcon } from './PixelRodIcon';

interface WearableIconProps {
  item: WearableItem;
  size?: number;
  className?: string;
}

/**
 * Crisp inline icon for every GrowVault wearable slot & item variant.
 * Fishing rods use 16x16 block-style pixel-art canvas sprites!
 */
export function WearableIcon({ item, size = 32, className = '' }: WearableIconProps) {
  if (item.subtype === 'rod') {
    return <PixelRodIcon rodId={item.id} size={size} className={className} />;
  }

  const p = item.primaryColor;
  const s = item.secondaryColor;
  const g = item.glowColor;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Subtle rarity glow halo for epic+ items */}
      {item.rarity >= 55 && (
        <circle cx="16" cy="16" r="13" fill={g} fillOpacity="0.18" />
      )}

      {/* ── PICKAXE ── */}
      {item.id === 'wpn_pickaxe' && (
        <>
          <path d="M7 25 L21 11" stroke="#0F172A" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M7 25 L21 11" stroke={s} strokeWidth="2.6" strokeLinecap="round" />
          <path
            d="M11 7 Q19 6 25 13 L23 19 Q19 13 13 11 Z"
            fill={p}
            stroke="#0F172A"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path d="M14 8.5 Q19 8.5 23 13" stroke="#E0F2FE" strokeWidth="1.2" strokeLinecap="round" />
        </>
      )}

      {/* ── GROWSABER ── */}
      {item.id === 'wpn_growsaber' && (
        <>
          <path d="M12 20 L26 6" stroke={g} strokeWidth="7" strokeOpacity="0.38" strokeLinecap="round" />
          <path d="M12 20 L26 6" stroke={p} strokeWidth="3.6" strokeLinecap="round" />
          <path d="M13 19 L25 7" stroke={s} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M5 27 L12 20" stroke="#334155" strokeWidth="4" strokeLinecap="round" />
          <path d="M9 17 L15 23" stroke="#94A3B8" strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}

      {/* ── FLAME KATANA ── */}
      {item.id === 'wpn_flame_katana' && (
        <>
          <path d="M12 21 Q20 13 27 5" stroke={g} strokeWidth="6" strokeOpacity="0.35" strokeLinecap="round" fill="none" />
          <path d="M12 21 Q20 13 27 5" stroke={p} strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <path d="M13 20 Q20 13 26 6" stroke={s} strokeWidth="1.2" strokeLinecap="round" fill="none" />
          <path d="M6 27 L12 21" stroke="#7F1D1D" strokeWidth="3.4" strokeLinecap="round" />
          <path d="M9.5 18.5 L14.5 23.5" stroke="#FACC15" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}

      {/* ── THUNDER WAND ── */}
      {item.id === 'wpn_thunder_wand' && (
        <>
          <path d="M6 26 L20 12" stroke="#1E293B" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M6 26 L20 12" stroke={p} strokeWidth="2" strokeLinecap="round" />
          <polygon points="22,3 25,10 29,9 21,17 22,12 17,12" fill={s} stroke={p} strokeWidth="1" />
        </>
      )}

      {/* ── CELESTIAL SCYTHE ── */}
      {item.id === 'wpn_celestial_scythe' && (
        <>
          <path d="M6 27 L23 7" stroke="#0F172A" strokeWidth="4" strokeLinecap="round" />
          <path d="M6 27 L23 7" stroke="#312E81" strokeWidth="2.2" strokeLinecap="round" />
          <path
            d="M23 7 C14 4 8 8 6 16 C12 12 18 11 24 13 Z"
            fill={p}
            stroke={s}
            strokeWidth="1.2"
          />
          <circle cx="22.5" cy="8.5" r="2.2" fill={s} />
        </>
      )}

      {/* ── SHIRTS ── */}
      {item.slot === 'shirt' && (
        <>
          <path
            d="M9 8 L13 6 Q16 9 19 6 L23 8 L28 14 L24 18 L22 15 L22 26 L10 26 L10 15 L8 18 L4 14 Z"
            fill={p}
            stroke="#0F172A"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <rect x="10.5" y="19.5" width="11" height="2.8" fill={s} rx="0.8" />
          <path d="M14 9 L16 12 L18 9" stroke={s} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          {item.id === 'shirt_nebula' && (
            <>
              <circle cx="13" cy="15" r="1" fill="#FEF08A" />
              <circle cx="19" cy="14" r="1.2" fill="#E0F2FE" />
              <circle cx="16" cy="24" r="0.9" fill="#F472B6" />
            </>
          )}
        </>
      )}

      {/* ── SHOES ── */}
      {item.slot === 'shoes' && (
        <>
          <path
            d="M7 12 L15 12 L16 19 L25 20 Q27 21 27 24 L6 24 Z"
            fill={p}
            stroke="#0F172A"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <rect x="6" y="22.5" width="21" height="3" rx="1" fill={s} stroke="#0F172A" strokeWidth="1" />
          <path d="M13 15 L17 15 M14 17.5 L18.5 17.5" stroke={s} strokeWidth="1.3" strokeLinecap="round" />
          {item.id === 'shoes_angel' && (
            <path d="M7 15 L3 12 L5 17 L2 18 L7 19" fill={s} stroke="#38BDF8" strokeWidth="0.7" />
          )}
          {item.id === 'shoes_flame' && (
            <path d="M7 14 L3 11 L6 16 L3 19 L7 20" fill={s} />
          )}
        </>
      )}

      {/* ── HATS ── */}
      {item.id === 'hat_straw' && (
        <>
          <ellipse cx="16" cy="21" rx="13" ry="4" fill={p} stroke="#0F172A" strokeWidth="1.4" />
          <path d="M9 20 Q10 10 16 10 Q22 10 23 20 Z" fill={p} stroke="#0F172A" strokeWidth="1.4" />
          <rect x="9.3" y="17.2" width="13.4" height="2.8" fill={s} />
        </>
      )}
      {item.id === 'hat_viking' && (
        <>
          <path d="M8 17 C3 14 3 8 7 6 C6 11 8 13 10 14" fill={s} stroke="#0F172A" strokeWidth="1.3" />
          <path d="M24 17 C29 14 29 8 25 6 C26 11 24 13 22 14" fill={s} stroke="#0F172A" strokeWidth="1.3" />
          <path d="M8 22 Q8 10 16 10 Q24 10 24 22 Z" fill={p} stroke="#0F172A" strokeWidth="1.5" />
          <rect x="7" y="20" width="18" height="3.2" fill="#94A3B8" stroke="#0F172A" strokeWidth="1.2" />
        </>
      )}
      {item.id === 'hat_wizard' && (
        <>
          <ellipse cx="16" cy="24" rx="12" ry="3.4" fill={p} stroke="#0F172A" strokeWidth="1.4" />
          <path d="M8 23 L16 5 L24 23 Z" fill={p} stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round" />
          <rect x="9.5" y="20" width="13" height="2.6" fill={s} />
          <circle cx="16" cy="14" r="1.7" fill={s} />
        </>
      )}
      {item.id === 'hat_visor' && (
        <>
          <rect x="4" y="12" width="24" height="9" rx="3" fill={p} stroke="#0F172A" strokeWidth="1.4" />
          <rect x="6.5" y="14.2" width="19" height="4.6" rx="1.6" fill={s} />
          <path d="M8 15.5 L15 15.5" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" />
        </>
      )}
      {item.id === 'hat_horns' && (
        <>
          <path d="M12 22 C6 20 4 12 8 6 C8 12 10 15 14 17 Z" fill={p} stroke="#0F172A" strokeWidth="1.4" />
          <path d="M20 22 C26 20 28 12 24 6 C24 12 22 15 18 17 Z" fill={p} stroke="#0F172A" strokeWidth="1.4" />
        </>
      )}
      {item.id === 'hat_crown' && (
        <>
          <path
            d="M5 23 L6 10 L11 16 L16 7 L21 16 L26 10 L27 23 Z"
            fill={p}
            stroke="#0F172A"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="19" r="2.1" fill={s} />
          <circle cx="10" cy="19.5" r="1.4" fill="#38BDF8" />
          <circle cx="22" cy="19.5" r="1.4" fill="#38BDF8" />
        </>
      )}

      {/* ── HAIR ── */}
      {item.slot === 'hair' && (
        <>
          <path
            d={
              item.id === 'hair_sakura'
                ? 'M7 22 Q6 8 16 7 Q26 8 25 22 L21 22 L21 15 Q16 13 11 15 L11 22 Z'
                : item.id === 'hair_gold'
                  ? 'M6 25 Q6 8 16 7 Q26 8 26 25 L22 24 L21 14 Q16 12 11 14 L10 24 Z'
                  : 'M6 20 L8 11 L12 13 L15 6 L19 12 L24 8 L26 20 L21 16 L16 14 L11 16 Z'
            }
            fill={p}
            stroke="#0F172A"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M11 12 Q16 9 21 12" stroke={s} strokeWidth="1.8" strokeLinecap="round" fill="none" />
          {item.id === 'hair_inferno' && (
            <path d="M14 9 L16 3 L19 9" fill={s} />
          )}
        </>
      )}

      {/* ── BACK / WINGS ── */}
      {item.slot === 'back' && item.id === 'wing_halo' && (
        <>
          <ellipse cx="16" cy="16" rx="11" ry="4.5" stroke={g} strokeWidth="4.8" strokeOpacity="0.35" />
          <ellipse cx="16" cy="16" rx="11" ry="4.5" stroke={p} strokeWidth="2.8" />
          <ellipse cx="16" cy="16" rx="11" ry="4.5" stroke={s} strokeWidth="1" strokeDasharray="4 4" />
        </>
      )}
      {item.slot === 'back' && item.id !== 'wing_halo' && (
        <>
          <path
            d="M15 18 C11 11 6 7 3 8 C3 14 5 18 9 20 C6 21 6 24 9 25 C12 24 14 21 15 18 Z"
            fill={item.id === 'wing_rainbow' ? '#EC4899' : p}
            stroke="#0F172A"
            strokeWidth="1.2"
          />
          <path
            d="M17 18 C21 11 26 7 29 8 C29 14 27 18 23 20 C26 21 26 24 23 25 C20 24 18 21 17 18 Z"
            fill={item.id === 'wing_rainbow' ? '#38BDF8' : p}
            stroke="#0F172A"
            strokeWidth="1.2"
          />
          <path d="M6 12 L13 17 M26 12 L19 17" stroke={item.id === 'wing_rainbow' ? '#FDE047' : s} strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}

      {/* ── ANCES / ANCESTRAL COMPANIONS ── */}
      {item.slot === 'ances' && item.id === 'ances_tesseract' && (
        <>
          <circle cx="16" cy="16" r="11" stroke={g} strokeWidth="1.4" strokeDasharray="3 3" />
          <polygon points="16,5 25,11 25,21 16,27 7,21 7,11" fill={p} fillOpacity="0.82" stroke={s} strokeWidth="1.4" />
          <polygon points="16,10 21,13 21,19 16,22 11,19 11,13" fill={s} fillOpacity="0.9" />
          <circle cx="6" cy="8" r="1.6" fill="#FDE047" />
          <circle cx="26" cy="24" r="1.6" fill="#38BDF8" />
        </>
      )}
      {item.slot === 'ances' && item.id === 'ances_lens' && (
        <>
          <circle cx="16" cy="16" r="10.5" stroke={s} strokeWidth="1.8" strokeDasharray="5 2.5" />
          <path d="M6 16 Q16 8 26 16 Q16 24 6 16 Z" fill={p} stroke="#0F172A" strokeWidth="1.2" />
          <circle cx="16" cy="16" r="3.6" fill={s} />
          <circle cx="16" cy="16" r="1.6" fill="#78350F" />
        </>
      )}
      {item.slot === 'ances' && item.id === 'ances_totem' && (
        <>
          <circle cx="16" cy="16" r="10.5" stroke={s} strokeWidth="1.3" strokeOpacity="0.8" />
          <polygon points="16,4 24,16 16,28 8,16" fill={p} stroke="#0F172A" strokeWidth="1.4" />
          <polygon points="16,9 20,16 16,23 12,16" fill={s} />
        </>
      )}
      {item.slot === 'ances' && item.id === 'ances_seed' && (
        <>
          <circle cx="16" cy="16" r="10.5" fill={g} fillOpacity="0.24" stroke={s} strokeWidth="1.3" />
          <circle cx="16" cy="17" r="6.5" fill={p} stroke="#0F172A" strokeWidth="1.3" />
          <path d="M16 11 C15 6 20 4 22 7 C19 9 18 10 16 11 Z" fill={s} />
          <path d="M16 11 C17 7 12 5 10 8 C13 9 14 10 16 11 Z" fill={g} />
          <circle cx="14" cy="15" r="1.6" fill="#FFFFFF" fillOpacity="0.7" />
        </>
      )}
    </svg>
  );
}
