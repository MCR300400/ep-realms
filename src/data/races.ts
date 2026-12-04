import type { ItemKind, RaceId, StatAllocation } from '../types';

export interface RaceDef {
  id: RaceId;
  name: string;
  title: string;
  homeland: string;
  requiredVictories: number; // 0 = Umano, 1 = Nano/Elfo/Robot, 3 = Dragonoide
  accentHex: string;
  primaryColor: number;
  secondaryColor: number;
  skinColor: number;
  eyeColor: number;
  baseHp: number;
  baseAtk: number;
  baseDef: number;
  baseCrit: number;
  baseSpeed: number;
  xpBonusPct: number;
  favoredItems: ItemKind[];
  autoWeights: StatAllocation; // pesi per auto-assegnazione punti statistica
  skillName: string;
  skillDesc: string;
  skillCooldownMs: number;
  elementName: string;
  itemAdjective: string;
  loreSummary: string;
}

export const RACE_ORDER: RaceId[] = ['umano', 'nano', 'elfo', 'robot', 'dragonoide'];

export const RACES: Record<RaceId, RaceDef> = {
  umano: {
    id: 'umano',
    name: 'Umano',
    title: 'Cavaliere di Solaria',
    homeland: 'Regno di Solaria',
    requiredVictories: 0,
    accentHex: '#3B82F6',
    primaryColor: 0x3b82f6,
    secondaryColor: 0x1e3a8a,
    skinColor: 0xf4c7a1,
    eyeColor: 0x1e293b,
    baseHp: 120,
    baseAtk: 15,
    baseDef: 9,
    baseCrit: 10,
    baseSpeed: 155,
    xpBonusPct: 15,
    favoredItems: ['spada', 'scudo', 'elmo'],
    autoWeights: { vit: 25, forza: 30, dif: 25, agi: 20 },
    skillName: 'Volontà Solare',
    skillDesc: 'Recupera il 32% degli HP e rilascia un’onda luminosa che danneggia i nemici vicini.',
    skillCooldownMs: 7500,
    elementName: 'Luce',
    itemAdjective: 'di Solaria',
    loreSummary: 'Bilanciati e determinati: guadagnano +15% XP e padroneggiano ogni arma.',
  },
  nano: {
    id: 'nano',
    name: 'Nano',
    title: 'Guardiano di Khaz-Iron',
    homeland: 'Picchi di Khaz-Iron',
    requiredVictories: 1,
    accentHex: '#D97706',
    primaryColor: 0xd97706,
    secondaryColor: 0x78350f,
    skinColor: 0xe6b48c,
    eyeColor: 0x451a03,
    baseHp: 165,
    baseAtk: 16,
    baseDef: 15,
    baseCrit: 7,
    baseSpeed: 136,
    xpBonusPct: 0,
    favoredItems: ['elmo', 'scudo', 'spada'],
    autoWeights: { vit: 35, forza: 25, dif: 30, agi: 10 },
    skillName: 'Martello Sismico',
    skillDesc: 'Scudo di pietra (-55% danni per 4s) e schianto a terra che travolge tutti i nemici intorno.',
    skillCooldownMs: 8000,
    elementName: 'Terra',
    itemAdjective: 'Nanico',
    loreSummary: 'Corazza vivente delle montagne: HP e Difesa altissimi, devastanti negli scontri ravvicinati.',
  },
  elfo: {
    id: 'elfo',
    name: 'Elfo',
    title: 'Sentinella di Sylvaris',
    homeland: 'Boschi di Sylvaris',
    requiredVictories: 1,
    accentHex: '#22C55E',
    primaryColor: 0x22c55e,
    secondaryColor: 0x14532d,
    skinColor: 0xf7dfc4,
    eyeColor: 0x15803d,
    baseHp: 102,
    baseAtk: 17,
    baseDef: 7,
    baseCrit: 20,
    baseSpeed: 178,
    xpBonusPct: 0,
    favoredItems: ['arco', 'gambali', 'talismano'],
    autoWeights: { vit: 15, forza: 30, dif: 15, agi: 40 },
    skillName: 'Pioggia Lunare',
    skillDesc: 'Scaglia 7 frecce critiche a ventaglio che attraversano i nemici con danno maggiorato.',
    skillCooldownMs: 6200,
    elementName: 'Vento',
    itemAdjective: 'Elfico',
    loreSummary: 'Agilità letale e colpi critici continui: nati per dominare con arco e falce.',
  },
  robot: {
    id: 'robot',
    name: 'Robot',
    title: 'Unità Ferrum-9',
    homeland: 'Cittadella Ferrum-9',
    requiredVictories: 1,
    accentHex: '#06B6D4',
    primaryColor: 0x06b6d4,
    secondaryColor: 0x164e63,
    skinColor: 0x94a3b8,
    eyeColor: 0x22d3ee,
    baseHp: 132,
    baseAtk: 18,
    baseDef: 12,
    baseCrit: 14,
    baseSpeed: 158,
    xpBonusPct: 5,
    favoredItems: ['talismano', 'falce', 'arco'],
    autoWeights: { vit: 20, forza: 35, dif: 25, agi: 20 },
    skillName: 'Impulso EMP',
    skillDesc: 'Scarica elettrica ad ampia area che infligge danno plasma e rallenta i nemici per 3.5s.',
    skillCooldownMs: 7000,
    elementName: 'Plasma',
    itemAdjective: 'Cyber-MK',
    loreSummary: 'Ingegneria perfetta: alta precisione, rigenerazione scudi e sinergia suprema con i talismani.',
  },
  dragonoide: {
    id: 'dragonoide',
    name: 'Dragonoide',
    title: 'Erede di Ignis',
    homeland: 'Caldere di Ignis',
    requiredVictories: 3,
    accentHex: '#EF4444',
    primaryColor: 0xef4444,
    secondaryColor: 0x7f1d1d,
    skinColor: 0xdc2626,
    eyeColor: 0xfacc15,
    baseHp: 155,
    baseAtk: 24,
    baseDef: 13,
    baseCrit: 16,
    baseSpeed: 164,
    xpBonusPct: 10,
    favoredItems: ['falce', 'spada', 'elmo'],
    autoWeights: { vit: 25, forza: 40, dif: 20, agi: 15 },
    skillName: 'Soffio Cremisi',
    skillDesc: 'Esplosione di fuoco draconico in avanti e ad area con ustione prolungata e danno massiccio.',
    skillCooldownMs: 6500,
    elementName: 'Fuoco',
    itemAdjective: 'Draconico',
    loreSummary: 'Razza leggendaria sbloccata dalla 3ª vittoria: forza travolgente e fiamme ancestrali.',
  },
};

export function isRaceUnlocked(race: RaceId, totalVictories: number): boolean {
  return totalVictories >= RACES[race].requiredVictories;
}
