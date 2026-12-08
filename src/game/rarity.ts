/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type RarityTier = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';

export interface RarityStyle {
  tier: RarityTier;
  label: string;
  borderColor: string;
  borderClassName: string;
  glowColor: string;
  textColor: string;
  badgeBg: string;
}

export function getItemRarityStyle(rarity: number): RarityStyle {
  if (rarity <= 10) {
    return {
      tier: 'common',
      label: 'Common',
      borderColor: '#64748B',
      borderClassName: 'border-[#64748B]',
      glowColor: 'rgba(100, 116, 139, 0.25)',
      textColor: '#94A3B8',
      badgeBg: '#334155',
    };
  } else if (rarity <= 25) {
    return {
      tier: 'uncommon',
      label: 'Uncommon',
      borderColor: '#22C55E',
      borderClassName: 'border-[#22C55E]',
      glowColor: 'rgba(34, 197, 94, 0.3)',
      textColor: '#4ADE80',
      badgeBg: '#14532D',
    };
  } else if (rarity <= 50) {
    return {
      tier: 'rare',
      label: 'Rare',
      borderColor: '#0EA5E9',
      borderClassName: 'border-[#0EA5E9]',
      glowColor: 'rgba(14, 165, 233, 0.35)',
      textColor: '#38BDF8',
      badgeBg: '#0369A1',
    };
  } else if (rarity <= 75) {
    return {
      tier: 'epic',
      label: 'Epic',
      borderColor: '#A855F7',
      borderClassName: 'border-[#A855F7]',
      glowColor: 'rgba(168, 85, 247, 0.4)',
      textColor: '#C084FC',
      badgeBg: '#581C87',
    };
  } else if (rarity <= 95) {
    return {
      tier: 'legendary',
      label: 'Legendary',
      borderColor: '#F59E0B',
      borderClassName: 'border-[#F59E0B]',
      glowColor: 'rgba(245, 158, 11, 0.5)',
      textColor: '#FBBF24',
      badgeBg: '#78350F',
    };
  } else {
    return {
      tier: 'mythic',
      label: 'Mythic',
      borderColor: '#EC4899',
      borderClassName: 'border-[#EC4899]',
      glowColor: 'rgba(236, 72, 153, 0.6)',
      textColor: '#F472B6',
      badgeBg: '#831843',
    };
  }
}
