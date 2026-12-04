import type { EquipSlot, ItemBonus, ItemInstance, ItemKind, RaceId, RarityId } from '../types';
import { RACES } from './races';
import { RARITIES, rollRarity } from './rarities';

export const ALL_ITEM_KINDS: ItemKind[] = [
  'elmo',
  'spada',
  'scudo',
  'arco',
  'falce',
  'gambali',
  'talismano',
];

export const ITEM_KIND_LABELS: Record<ItemKind, string> = {
  elmo: 'Elmo',
  spada: 'Spada',
  scudo: 'Scudo',
  arco: 'Arco',
  falce: 'Falce',
  gambali: 'Gambali',
  talismano: 'Talismano',
};

export const SLOT_LABELS: Record<EquipSlot, string> = {
  elmo: 'Elmo',
  arma: 'Arma',
  scudo: 'Scudo',
  gambali: 'Gambali',
  talismano: 'Talismano',
};

export function kindToSlot(kind: ItemKind): EquipSlot {
  if (kind === 'spada' || kind === 'arco' || kind === 'falce') return 'arma';
  return kind;
}

const RACE_ITEM_FLAVOR: Record<RaceId, Record<ItemKind, string[]>> = {
  umano: {
    elmo: ['Elmo del Bastione', 'Celata di Solaria', 'Corona del Paladino'],
    spada: ['Lama di Solaria', 'Spada Reale', 'Spadone dell’Alba'],
    scudo: ['Egida Reale', 'Scudo del Leone', 'Pavise Solare'],
    arco: ['Arco della Guardia', 'Arco Lungo d’Oro', 'Arco dell’Orizzonte'],
    falce: ['Falce del Mietitore', 'Falce dell’Eclissi', 'Falce Cremisi'],
    gambali: ['Gambali d’Acciaio', 'Schinieri Solari', 'Stivali del Cavaliere'],
    talismano: ['Sigillo di Solaria', 'Medaglione d’Alba', 'Reliquia del Re'],
  },
  nano: {
    elmo: ['Elmo Cornuto', 'Elmo di Mithril', 'Visiera della Forgia'],
    spada: ['Lama Runica', 'Spadone di Khaz', 'Lama di Magma'],
    scudo: ['Muro di Granito', 'Scudo Runico', 'Bastione di Ferro'],
    arco: ['Balestra Nanica', 'Arco d’Acciaio', 'Arco della Miniera'],
    falce: ['Falce da Scavo Runica', 'Falce d’Ossidiana', 'Falce della Forgia'],
    gambali: ['Gambali di Ferro', 'Schinieri di Roccia', 'Stivali Runici'],
    talismano: ['Cuore di Cristallo', 'Pietra della Forgia', 'Runa Ancestrale'],
  },
  elfo: {
    elmo: ['Diadema di Sylvaris', 'Elmo di Foglie', 'Corona Lunare'],
    spada: ['Sciabola d’Argento', 'Lama del Vento', 'Stocco Lunare'],
    scudo: ['Scudo di Radici', 'Barriera d’Argento', 'Scudo di Smeraldo'],
    arco: ['Arco di Sylvaris', 'Arco Lunare', 'Arco del Sussurro'],
    falce: ['Falce di Spine', 'Falce d’Argento', 'Falce del Crepuscolo'],
    gambali: ['Stivali del Vento', 'Gambali Silvani', 'Passo d’Ombra'],
    talismano: ['Lacrima di Luna', 'Gemma di Sylvaris', 'Amuleto del Bosco'],
  },
  robot: {
    elmo: ['Visore Ottico MK-V', 'Calotta in Titanio', 'Casco Neurale'],
    spada: ['Vibrolama MK-IV', 'Spada al Plasma', 'Lama Fotoni-X'],
    scudo: ['Deflettore Ionico', 'Scudo Olografico', 'Barriera Aegis-9'],
    arco: ['Arco Railgun', 'Lancia-Impulsi', 'Arco Laser Ferrum'],
    falce: ['Falce al Plasma', 'Falce Quantica', 'Mietitrice Cyber'],
    gambali: ['Propulsori MK-III', 'Gambali Servo-Tech', 'Stivali Magnetici'],
    talismano: ['Nucleo Energetico', 'Chip Overclock', 'Matrice Xeno-Core'],
  },
  dragonoide: {
    elmo: ['Elmo di Scaglie', 'Corona di Ignis', 'Visiera del Wyrm'],
    spada: ['Spada delle Braci', 'Lama Vulcanica', 'Zanna di Drago'],
    scudo: ['Scudo di Scaglie', 'Egida di Lava', 'Ala Corazzata'],
    arco: ['Arco di Cenere', 'Arco Fiammeggiante', 'Arco d’Ossa di Wyrm'],
    falce: ['Falce Infernale', 'Falce di Magma', 'Artiglio del Drago'],
    gambali: ['Gambali di Ignis', 'Schinieri di Lava', 'Artigli d’Ossidiana'],
    talismano: ['Cuore di Drago', 'Brace Eterna', 'Occhio del Vulcano'],
  },
};

function buildRarityBonus(rarity: RarityId, race: RaceId, itemLevel: number): ItemBonus {
  const raceDef = RACES[race];
  const scale = 1 + Math.floor(itemLevel / 15) * 0.15;

  switch (rarity) {
    case 'comune':
      return {
        label: 'Standard: +2% Velocità',
        speedPct: 2,
      };
    case 'raro':
      return {
        label: 'Tattico: +4% Crit, +5% Vel',
        critPct: 4,
        speedPct: 5,
      };
    case 'epico':
      return {
        label: `Epico: +${Math.round(14 * scale)}% Danno ${raceDef.skillName}`,
        skillDmgPct: Math.round(14 * scale),
        critPct: 3,
      };
    case 'leggendario':
      return {
        label: `Leggendario: +5% Furto Vita, +${(2.5 * scale).toFixed(1)} HP/s`,
        lifestealPct: 5,
        hpRegen: Number((2.5 * scale).toFixed(1)),
      };
    case 'mitico':
      return {
        label: `Mitico (${raceDef.elementName}): +${Math.round(22 * scale)}% Elem, +8% Crit`,
        elementalDmgPct: Math.round(22 * scale),
        critPct: 8,
        skillDmgPct: 12,
      };
    case 'xeno':
      return {
        label: 'Xeno: +12% Tutte Stat, -12% CD, +8% Furto Vita',
        allStatsPct: 12,
        cdrPct: 12,
        lifestealPct: 8,
        elementalDmgPct: 18,
      };
  }
}

export function generateRacialDrop(opts: {
  race: RaceId;
  zoneIndex: number;
  charLevel: number;
  prestige: number;
  isBoss?: boolean;
  forcedKind?: ItemKind;
  forcedRarity?: RarityId;
}): ItemInstance {
  const raceDef = RACES[opts.race];
  const kind =
    opts.forcedKind ||
    ALL_ITEM_KINDS[Math.floor(Math.random() * ALL_ITEM_KINDS.length)];
  const rarity =
    opts.forcedRarity ||
    rollRarity(opts.zoneIndex, opts.prestige, Boolean(opts.isBoss));
  const rarityDef = RARITIES[rarity];

  const names = RACE_ITEM_FLAVOR[opts.race][kind];
  const baseName = names[Math.floor(Math.random() * names.length)];
  const rawLevel = Math.max(1, opts.charLevel + opts.zoneIndex * 2);
  // Livello cumulativo con Prestigio: ogni Prestigio aggiunge 115 livelli base + un passo moltiplicativo
  // così un drop P(N+1) Lv.1 parte SEMPRE più forte del corrispondente drop P(N) Lv.100 (Zona 6)!
  const itemLevel = opts.prestige * 115 + rawLevel;

  // Scaling strettamente crescente tra livelli e prestigi (+ boost ogni tier da 10 prestigi)
  const prestigeStep = 1 + opts.prestige * 0.08;
  const tierScale = Math.pow(1.18, Math.floor(opts.prestige / 10));
  const power = (1 + itemLevel * 0.16) * rarityDef.statMult * prestigeStep * tierScale;
  const raceAffinity = raceDef.favoredItems.includes(kind) ? 1.18 : 1.0;
  const jitter = 0.96 + Math.random() * 0.08;
  const m = power * raceAffinity * jitter;

  let atk = 0;
  let def = 0;
  let hp = 0;
  let critPct = 0;
  let speedPct = 0;

  switch (kind) {
    case 'spada':
      atk = Math.max(4, Math.round(9 * m));
      critPct = Math.round(2 + rarityDef.statMult * 1.1);
      break;
    case 'arco':
      atk = Math.max(3, Math.round(7.8 * m));
      critPct = Math.round(4 + rarityDef.statMult * 1.8);
      speedPct = Math.round(3 + rarityDef.statMult * 1.2);
      break;
    case 'falce':
      atk = Math.max(5, Math.round(10.8 * m));
      critPct = Math.round(5 + rarityDef.statMult * 1.9);
      break;
    case 'elmo':
      hp = Math.max(12, Math.round(24 * m));
      def = Math.max(2, Math.round(4.5 * m));
      break;
    case 'scudo':
      def = Math.max(3, Math.round(7.2 * m));
      hp = Math.max(10, Math.round(18 * m));
      break;
    case 'gambali':
      def = Math.max(2, Math.round(4.2 * m));
      hp = Math.max(8, Math.round(14 * m));
      speedPct = Math.round(4 + rarityDef.statMult * 2.2);
      break;
    case 'talismano':
      atk = Math.max(2, Math.round(4.5 * m));
      hp = Math.max(10, Math.round(20 * m));
      critPct = Math.round(3 + rarityDef.statMult * 2.1);
      break;
  }

  // Piccola firma razziale extra sulle stat
  if (opts.race === 'nano') def = Math.round(def * 1.15);
  if (opts.race === 'elfo') critPct += 2;
  if (opts.race === 'dragonoide') atk = Math.round(atk * 1.15);
  if (opts.race === 'robot') hp = Math.round(hp * 1.1);

  const bonusLevel = Math.min(110, rawLevel) + opts.prestige * 6;
  const rarityBonus = buildRarityBonus(rarity, opts.race, bonusLevel);
  const sellValue = Math.max(8, Math.round((10 + itemLevel * 2.4) * rarityDef.sellMult));

  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: `${baseName}${opts.prestige > 0 ? ` +P${opts.prestige}` : ''}`,
    kind,
    slot: kindToSlot(kind),
    race: opts.race,
    rarity,
    itemLevel,
    atk,
    def,
    hp,
    critPct,
    speedPct,
    rarityBonus,
    sellValue,
  };
}

export function createStarterWeapon(race: RaceId): ItemInstance {
  const starterKind: Record<RaceId, ItemKind> = {
    umano: 'spada',
    nano: 'spada',
    elfo: 'arco',
    robot: 'falce',
    dragonoide: 'falce',
  };
  return generateRacialDrop({
    race,
    zoneIndex: 0,
    charLevel: 1,
    prestige: 0,
    forcedKind: starterKind[race],
    forcedRarity: 'comune',
  });
}

export function itemPowerScore(item: ItemInstance): number {
  const rIdx = ['comune', 'raro', 'epico', 'leggendario', 'mitico', 'xeno'].indexOf(item.rarity);
  return Math.round(
    item.atk * 3.5 +
      item.def * 3 +
      item.hp * 0.45 +
      item.critPct * 4 +
      item.speedPct * 2 +
      rIdx * 35
  );
}
