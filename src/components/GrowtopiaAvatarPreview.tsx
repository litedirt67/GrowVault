import { ROLE_META } from '../game/roles';
import type { Role, SupporterTier } from '../game/types';
import { getWearable, type EquippedGear } from '../game/wearables';
import { PixelRodIcon } from './PixelRodIcon';

interface GrowtopiaAvatarPreviewProps {
  playerName: string;
  role: Role;
  supporterTier?: SupporterTier;
  avatarColor: string;
  equippedGear: EquippedGear;
}

/**
 * Live classic Growtopia-style blocky paper-doll avatar preview standing on a
 * dirt & grass pedestal. Reflects all 7 equipped gear slots, base shirt color,
 * role tag, and Super Supporter BIG glowing golden nickname in real time.
 */
export function GrowtopiaAvatarPreview({
  playerName,
  role,
  supporterTier = 'none',
  avatarColor,
  equippedGear,
}: GrowtopiaAvatarPreviewProps) {
  const hat = getWearable(equippedGear.hat);
  const hair = getWearable(equippedGear.hair);
  const shirt = getWearable(equippedGear.shirt);
  const shoes = getWearable(equippedGear.shoes);
  const wing = getWearable(equippedGear.back);
  const hand = getWearable(equippedGear.hand);
  const ances = getWearable(equippedGear.ances);

  const isSuper = supporterTier === 'super_supporter';
  const isSup = supporterTier === 'supporter';
  const roleMeta = ROLE_META[role];
  const shirtFill = shirt?.primaryColor ?? avatarColor ?? '#2563EB';
  const shirtTrim = shirt?.secondaryColor ?? '#93C5FD';
  const shoeFill = shoes?.primaryColor ?? '#3B281B';
  const shoeTrim = shoes?.secondaryColor ?? '#78563C';

  const prefix = `${isSuper ? '[SS] ' : isSup ? '[SUP] ' : ''}${
    role !== 'player' ? `[${roleMeta.shortLabel}] ` : ''
  }`;

  return (
    <div className="relative rounded-lg border-2 border-[#071924] overflow-hidden flex flex-col items-center justify-between min-h-[214px] w-full select-none shadow-[inset_0_0_0_1.5px_rgba(155,238,255,0.65)] bg-gradient-to-b from-[#45B6E8] via-[#83DAF9] to-[#D4F4FF]">
      {/* Soft classic Growtopia pixel clouds */}
      <svg
        viewBox="0 0 220 120"
        className="absolute inset-x-0 top-0 w-full h-auto pointer-events-none opacity-85"
        aria-hidden="true"
      >
        <g fill="#FFFFFF" fillOpacity="0.88">
          <rect x="16" y="18" width="38" height="11" rx="2" />
          <rect x="24" y="12" width="22" height="8" rx="2" />
          <rect x="158" y="28" width="44" height="12" rx="2" />
          <rect x="168" y="21" width="24" height="9" rx="2" />
        </g>
        <g fill="#C6EEFC" fillOpacity="0.7">
          <rect x="16" y="27" width="38" height="3" />
          <rect x="158" y="38" width="44" height="3" />
        </g>
        {/* Distant sunlit hill silhouette */}
        <path
          d="M0 120 L0 94 Q55 72 115 92 Q170 76 220 90 L220 120 Z"
          fill="#68C394"
          fillOpacity="0.4"
        />
      </svg>

      {/* Floating Nameplate matching in-world engine styling */}
      <div className="relative z-10 pt-2.5 px-2 text-center max-w-full">
        <span
          className={
            isSuper
              ? 'inline-block font-display font-black text-[15px] sm:text-[17px] tracking-wide truncate max-w-full gv-text-stroke'
              : 'inline-block font-bold text-[11px] sm:text-xs truncate max-w-full gv-text-stroke'
          }
          style={{
            color: isSuper
              ? '#FDE047'
              : isSup && role === 'player'
                ? '#7DD3FC'
                : roleMeta.nameColor,
            textShadow: isSuper
              ? '-1px -1px 0 #071924, 1px -1px 0 #071924, -1px 1px 0 #071924, 1px 1px 0 #071924, 0 2px 0 #071924, 0 0 12px rgba(253,224,71,0.85)'
              : undefined,
          }}
        >
          {prefix}
          {playerName}
        </span>
      </div>

      {/* Blocky Growtopia Character Paper-Doll */}
      <div className="relative z-10 flex items-end justify-center my-auto pt-1 pb-0.5">
        <svg
          width="138"
          height="128"
          viewBox="0 0 138 128"
          className="overflow-visible drop-shadow-[0_4px_0_rgba(7,25,36,0.28)]"
          role="img"
          aria-label={`Pratinjau karakter ${playerName}`}
        >
          {/* Ances Floating Dimensional Artifact behind right shoulder */}
          {ances && (
            <g className="gt-avatar-float">
              <circle
                cx="102"
                cy="34"
                r="14"
                fill={ances.glowColor}
                fillOpacity="0.28"
              />
              <polygon
                points="102,21 113,34 102,47 91,34"
                fill="#071924"
              />
              <polygon
                points="102,24 110,34 102,44 94,34"
                fill={ances.primaryColor}
              />
              <polygon
                points="102,27 107,34 102,41 97,34"
                fill={ances.secondaryColor}
              />
              <rect x="100" y="29" width="3" height="3" fill="#FFFFFF" />
            </g>
          )}

          {/* Back / Wings behind torso */}
          {wing && (
            <g>
              {/* Left wing */}
              <path
                d="M52 68 L18 46 L14 60 L26 68 L19 79 L36 82 L52 78 Z"
                fill={wing.primaryColor}
                stroke="#071924"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <path
                d="M49 69 L24 53 L22 61 L35 70 L49 74 Z"
                fill={wing.secondaryColor}
                fillOpacity="0.85"
              />
              {/* Right wing */}
              <path
                d="M86 68 L120 46 L124 60 L112 68 L119 79 L102 82 L86 78 Z"
                fill={wing.primaryColor}
                stroke="#071924"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <path
                d="M89 69 L114 53 L116 61 L103 70 L89 74 Z"
                fill={wing.secondaryColor}
                fillOpacity="0.85"
              />
            </g>
          )}

          {/* Ground shadow */}
          <ellipse cx="69" cy="118" rx="22" ry="4" fill="rgba(7,25,36,0.32)" />

          {/* Left & Right Legs + Shoes */}
          <g>
            <rect x="52" y="96" width="14" height="20" rx="2" fill="#071924" />
            <rect x="72" y="96" width="14" height="20" rx="2" fill="#071924" />
            {/* Pants segment */}
            <rect x="55" y="97" width="8" height="8" fill="#1F3B52" />
            <rect x="75" y="97" width="8" height="8" fill="#1F3B52" />
            {/* Shoes */}
            <rect x="54" y="104" width="11" height="9" fill={shoeFill} />
            <rect x="54" y="104" width="11" height="3" fill={shoeTrim} />
            <rect x="74" y="104" width="11" height="9" fill={shoeFill} />
            <rect x="74" y="104" width="11" height="3" fill={shoeTrim} />
            {shoes && shoes.rarity >= 70 && (
              <>
                <rect x="50" y="105" width="4" height="4" fill={shoes.glowColor} />
                <rect x="85" y="105" width="4" height="4" fill={shoes.glowColor} />
              </>
            )}
          </g>

          {/* Back Arm */}
          <g>
            <rect x="42" y="69" width="11" height="22" rx="2" fill="#071924" />
            <rect x="45" y="72" width="6" height="9" fill={shirtFill} />
            <rect x="45" y="81" width="6" height="7" fill="#FAD2B4" />
          </g>

          {/* Blocky Torso / Shirt / Armor */}
          <g>
            <rect x="49" y="65" width="40" height="34" rx="3" fill="#071924" />
            <rect x="52" y="68" width="34" height="28" rx="1" fill={shirtFill} />
            {/* Top specular bevel */}
            <rect x="52" y="68" width="34" height="5" fill="#FFFFFF" fillOpacity="0.22" />
            {/* Shirt / Armor center crest & trim */}
            <rect x="65" y="68" width="8" height="28" fill={shirtTrim} fillOpacity="0.45" />
            <rect x="52" y="89" width="34" height="4" fill="#071924" fillOpacity="0.35" />
            <rect x="65" y="88" width="8" height="6" fill={shirtTrim} />
            {shirt && shirt.rarity >= 60 && (
              <polygon
                points="69,73 74,79 69,85 64,79"
                fill={shirt.glowColor}
                stroke="#071924"
                strokeWidth="1.2"
              />
            )}
          </g>

          {/* Front Arm */}
          <g>
            <rect x="85" y="69" width="11" height="22" rx="2" fill="#071924" />
            <rect x="87" y="72" width="6" height="9" fill={shirtFill} />
            <rect x="87" y="81" width="6" height="7" fill="#FAD2B4" />
          </g>

          {/* Non-rod Weapon in Hand */}
          {hand && hand.subtype !== 'rod' && (
            <g transform="translate(86, 46)">
              <path
                d="M6 39 L30 9"
                stroke={hand.glowColor}
                strokeWidth="9"
                strokeOpacity="0.35"
                strokeLinecap="round"
              />
              <path
                d="M6 39 L30 9"
                stroke="#071924"
                strokeWidth="6.5"
                strokeLinecap="round"
              />
              <path
                d="M6 39 L30 9"
                stroke={hand.primaryColor}
                strokeWidth="3.6"
                strokeLinecap="round"
              />
              <path
                d="M11 33 L29 10"
                stroke={hand.secondaryColor}
                strokeWidth="1.4"
                strokeLinecap="round"
              />
              <rect
                x="5"
                y="32"
                width="10"
                height="4"
                rx="1"
                fill={hand.secondaryColor}
                stroke="#071924"
                strokeWidth="1.2"
                transform="rotate(-48 10 34)"
              />
            </g>
          )}

          {/* Classic Square Growtopia Head */}
          <g>
            <rect x="46" y="27" width="46" height="41" rx="4" fill="#071924" />
            <rect x="49" y="30" width="40" height="35" rx="2" fill="#FAD2B4" />
            {/* Face shading & specular */}
            <rect x="49" y="30" width="40" height="4" fill="#FFE8D6" />
            <rect x="49" y="61" width="40" height="4" fill="#E3AD88" />
            {/* Big expressive Growtopia eyes */}
            <rect x="56" y="42" width="8" height="10" rx="1" fill="#071924" />
            <rect x="57" y="43" width="6" height="8" fill="#FFFFFF" />
            <rect x="59" y="45" width="4" height="5" fill="#071924" />
            <rect x="59" y="44" width="2" height="2" fill="#FFFFFF" />

            <rect x="74" y="42" width="8" height="10" rx="1" fill="#071924" />
            <rect x="75" y="43" width="6" height="8" fill="#FFFFFF" />
            <rect x="77" y="45" width="4" height="5" fill="#071924" />
            <rect x="77" y="44" width="2" height="2" fill="#FFFFFF" />

            {/* Subtle blush & cheerful Growtopia grin */}
            <rect x="53" y="53" width="5" height="2.5" rx="1" fill="#F48FB1" fillOpacity="0.55" />
            <rect x="80" y="53" width="5" height="2.5" rx="1" fill="#F48FB1" fillOpacity="0.55" />
            <path
              d="M63 56 Q69 61 75 56"
              stroke="#071924"
              strokeWidth="2.4"
              strokeLinecap="round"
              fill="none"
            />
          </g>

          {/* Hair layer */}
          {hair ? (
            <g>
              <path
                d="M44 37 L46 22 L56 17 L64 23 L73 16 L84 22 L93 29 L94 42 L88 40 L87 32 L78 36 L68 31 L58 37 L50 32 L49 41 Z"
                fill={hair.primaryColor}
                stroke="#071924"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
              <path
                d="M52 24 L62 27 L73 21 L82 26"
                stroke={hair.secondaryColor}
                strokeWidth="2.4"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          ) : (
            <g>
              <rect x="46" y="25" width="46" height="10" rx="3" fill="#4A2E1A" stroke="#071924" strokeWidth="2.4" />
              <rect x="50" y="28" width="12" height="3" fill="#6F472B" />
            </g>
          )}

          {/* Hat / Crown layer */}
          {hat && (
            <g>
              {hat.id === 'hat_crown' || hat.rarity >= 80 ? (
                <>
                  <path
                    d="M48 27 L51 10 L61 19 L69 7 L77 19 L87 10 L90 27 Z"
                    fill={hat.primaryColor}
                    stroke="#071924"
                    strokeWidth="2.6"
                    strokeLinejoin="round"
                  />
                  <rect x="51" y="21" width="36" height="4" fill={hat.secondaryColor} />
                  <circle cx="69" cy="19" r="3" fill={hat.glowColor} stroke="#071924" strokeWidth="1" />
                </>
              ) : (
                <>
                  <rect
                    x="41"
                    y="22"
                    width="56"
                    height="7"
                    rx="2"
                    fill={hat.secondaryColor}
                    stroke="#071924"
                    strokeWidth="2.4"
                  />
                  <rect
                    x="50"
                    y="9"
                    width="38"
                    height="15"
                    rx="3"
                    fill={hat.primaryColor}
                    stroke="#071924"
                    strokeWidth="2.4"
                  />
                  <rect x="54" y="13" width="12" height="3" fill="#FFFFFF" fillOpacity="0.3" />
                </>
              )}
            </g>
          )}
        </svg>

        {/* Crisp 16x16 pixel-art Fishing Rod overlay when a rod is equipped */}
        {hand && hand.subtype === 'rod' && (
          <div className="absolute right-[10px] bottom-[34px] pointer-events-none rotate-[8deg] drop-shadow-[0_2px_0_rgba(7,25,36,0.55)]">
            <PixelRodIcon rodId={hand.id} size={46} />
          </div>
        )}
      </div>

      {/* Classic Growtopia Grass & Dirt Block Pedestal */}
      <div className="relative z-10 w-full h-7 border-t-2 border-[#071924] flex overflow-hidden">
        {Array.from({ length: 7 }).map((_, i) => (
          <div
            key={i}
            className="flex-1 h-full relative border-r border-[#071924]/25 last:border-r-0 bg-[#8B5A3C]"
          >
            <div className="absolute inset-x-0 top-0 h-2.5 bg-[#3BA55C] border-b border-[#226B39]" />
            <div className="absolute inset-x-0 top-0 h-1 bg-[#7CE08A]/70" />
            <div
              className="absolute w-1.5 h-1 bg-[#6B4128]"
              style={{ left: `${18 + (i * 19) % 55}%`, top: '14px' }}
            />
            <div
              className="absolute w-1.5 h-1 bg-[#A87452]"
              style={{ left: `${45 + (i * 13) % 40}%`, top: '20px' }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
