import type { RarityId } from '../types';

export interface RarityDef {
  id: RarityId;
  name: string;
  colorHex: string;
  colorInt: number;
  bgHex: string;
  statMult: number;
  sellMult: number;
  bonusSummary: string;
}

export const RARITY_ORDER: RarityId[] = [
  'comune',
  'raro',
  'epico',
  'leggendario',
  'mitico',
  'xeno',
];

export const RARITIES: Record<RarityId, RarityDef> = {
  comune: {
    id: 'comune',
    name: 'Comune',
    colorHex: '#94A3B8',
    colorInt: 0x94a3b8,
    bgHex: 'rgba(148, 163, 184, 0.14)',
    statMult: 1.0,
    sellMult: 1,
    bonusSummary: 'Standard (+2% Velocità)',
  },
  raro: {
    id: 'raro',
    name: 'Raro',
    colorHex: '#3B82F6',
    colorInt: 0x3b82f6,
    bgHex: 'rgba(59, 130, 246, 0.16)',
    statMult: 1.35,
    sellMult: 2.2,
    bonusSummary: 'Tattico (+4% Critico, +5% Velocità)',
  },
  epico: {
    id: 'epico',
    name: 'Epico',
    colorHex: '#A855F7',
    colorInt: 0xa855f7,
    bgHex: 'rgba(168, 85, 247, 0.18)',
    statMult: 1.82,
    sellMult: 4.5,
    bonusSummary: 'Maestria (+14% Danno Abilità Razziale)',
  },
  leggendario: {
    id: 'leggendario',
    name: 'Leggendario',
    colorHex: '#F59E0B',
    colorInt: 0xf59e0b,
    bgHex: 'rgba(245, 158, 11, 0.2)',
    statMult: 2.55,
    sellMult: 10,
    bonusSummary: 'Aura Leggendaria (+5% Furto Vita, +2.5 HP/s)',
  },
  mitico: {
    id: 'mitico',
    name: 'Mitico',
    colorHex: '#F43F5E',
    colorInt: 0xf43f5e,
    bgHex: 'rgba(244, 63, 94, 0.22)',
    statMult: 3.7,
    sellMult: 22,
    bonusSummary: 'Potere Mitico (+22% Elem Razziale, +8% Crit)',
  },
  xeno: {
    id: 'xeno',
    name: 'Xeno',
    colorHex: '#06B6D4',
    colorInt: 0x06b6d4,
    bgHex: 'rgba(6, 182, 212, 0.24)',
    statMult: 5.4,
    sellMult: 45,
    bonusSummary: 'Risonanza Xeno (+12% Tutte Stat, -12% CD, +8% Furto Vita)',
  },
};

/**
 * Drop rate realistici e gratificanti:
 * - Xeno: 0% nelle prime zone! Solo dal Re dei Demoni (1.2%+) o da Prestigio 5+ (rarissimo!)
 * - Mitico: 0% in Zona 1-2 senza Prestigio; raro in Zona 4-6 e sui Boss
 * - Leggendario: raro ma ottenibile dai Boss e nelle zone avanzate
 */
export function rollRarity(zoneIndex: number, prestige: number, isBoss: boolean): RarityId {
  const isDemonKing = isBoss && zoneIndex >= 5;
  const pBonus = Math.min(1, prestige / 100);

  // Probabilità percentuali su base ~100
  let xeno = 0;
  if (isDemonKing) {
    xeno = 1.2 + pBonus * 5.0; // 1.2% al P0 -> 6.2% al P100
  } else if (prestige >= 5) {
    xeno = (isBoss ? 1.0 : 0.14) + pBonus * (isBoss ? 4.5 : 1.1);
  }

  let mitico = 0;
  if (zoneIndex >= 3 || prestige >= 1 || isBoss) {
    if (zoneIndex >= 3 || prestige >= 1) {
      mitico = (isBoss ? 2.6 : 0.4) + zoneIndex * 0.25 + pBonus * (isBoss ? 6.0 : 2.2);
    } else if (isBoss && zoneIndex >= 2) {
      mitico = 0.8;
    }
  }

  let leggendario = 0;
  if (zoneIndex >= 1 || isBoss || prestige >= 1) {
    leggendario = (isBoss ? 6.5 : 1.2) + zoneIndex * 0.65 + pBonus * (isBoss ? 9.0 : 4.0);
  }

  const epico = (isBoss ? 18 : 6.5) + zoneIndex * 1.4 + pBonus * 8;
  const raro = isBoss ? 34 : 25 + zoneIndex * 0.8;
  const comune = Math.max(8, (isBoss ? 36 : 66) - zoneIndex * 2.5 - pBonus * 22);

  const weights: Record<RarityId, number> = {
    comune,
    raro,
    epico,
    leggendario,
    mitico,
    xeno,
  };

  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (const id of RARITY_ORDER) {
    r -= weights[id];
    if (r <= 0) return id;
  }
  return 'comune';
}
