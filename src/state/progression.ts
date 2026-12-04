import { RACES } from '../data/races';
import type {
  AccountSave,
  CharacterSave,
  DerivedStats,
  StatAllocation,
  StatKey,
  WeaponKind,
} from '../types';

export const MAX_LEVEL = 100;
export const MAX_PRESTIGE = 100;
export const STAT_POINTS_PER_LEVEL = 3;

/**
 * XP necessaria per completare il livello corrente.
 * Più è alto il Prestigio, più XP è richiesta.
 */
export function xpRequiredForLevel(level: number, prestige: number): number {
  const safeLevel = Math.max(1, Math.min(MAX_LEVEL, level));
  const base = 35 + safeLevel * 18 + Math.pow(safeLevel, 1.42) * 3.2;
  const prestigeXpFactor = 1 + prestige * 0.25 + Math.floor(prestige / 10) * 0.65;
  return Math.round(base * prestigeXpFactor);
}

/**
 * Ogni 10 prestigi gli attributi dei nemici raddoppiano:
 * P0..9 -> x1, P10..19 -> x2, P20..29 -> x4, ..., P100 -> x1024
 */
export function enemyPrestigeMultiplier(prestige: number): number {
  const tier = Math.floor(Math.max(0, prestige) / 10);
  return Math.pow(2, tier);
}

/**
 * Moltiplicatore permanente alle caratteristiche del personaggio per ogni Prestigio.
 * Gratificante ad ogni livello di prestigio e scala bene rispetto ai salti x2 ogni 10 prestigi.
 */
export function prestigeStatMultiplier(prestige: number): number {
  const p = Math.max(0, Math.min(MAX_PRESTIGE, prestige));
  const tier = Math.floor(p / 10);
  // +14% per ogni singolo prestigio + boost esponenziale ogni tier da 10
  return (1 + p * 0.14) * Math.pow(1.62, tier);
}

export function canPrestige(char: CharacterSave): boolean {
  return char.level >= MAX_LEVEL && char.prestige < MAX_PRESTIGE;
}

export function isPrestigeMaxEndgame(char: CharacterSave): boolean {
  return char.level >= MAX_LEVEL && char.prestige >= MAX_PRESTIGE;
}

export function grantXp(
  account: AccountSave,
  char: CharacterSave,
  rawXp: number
): { levelsGained: number; abilityPointsGained: number } {
  const raceDef = RACES[char.race];
  const bonusXp = Math.max(1, Math.round(rawXp * (1 + raceDef.xpBonusPct / 100)));
  char.xp += bonusXp;

  let levelsGained = 0;
  let abilityPointsGained = 0;

  // Livelli normali 1..100
  while (char.level < MAX_LEVEL) {
    const needed = xpRequiredForLevel(char.level, char.prestige);
    if (char.xp < needed) break;
    char.xp -= needed;
    char.level += 1;
    char.statPoints += STAT_POINTS_PER_LEVEL;
    levelsGained += 1;
  }

  // Endgame Prestigio 100 Livello Massimo (100):
  // ogni volta che si completa nuovamente la barra XP del livello massimo si accumula +1 Punto Abilità per la razza giocata
  if (char.prestige >= MAX_PRESTIGE && char.level >= MAX_LEVEL) {
    const capNeeded = xpRequiredForLevel(MAX_LEVEL, MAX_PRESTIGE);
    while (char.xp >= capNeeded) {
      char.xp -= capNeeded;
      account.raceAbilityPoints[char.race] = (account.raceAbilityPoints[char.race] || 0) + 1;
      abilityPointsGained += 1;
    }
  } else if (char.level >= MAX_LEVEL) {
    // A livello 100 (prestige < 100) mantieni barra piena pronta per il Prestigio
    const capNeeded = xpRequiredForLevel(MAX_LEVEL, char.prestige);
    if (char.xp > capNeeded) char.xp = capNeeded;
  }

  return { levelsGained, abilityPointsGained };
}

export function performPrestige(char: CharacterSave): boolean {
  if (!canPrestige(char)) return false;
  char.prestige += 1;
  char.level = 1;
  char.xp = 0;
  // Reset statistiche assegnate e progressione zone/sigilli per il nuovo ciclo di Prestigio
  // (mantiene tutto l'equipaggiamento, oro, zaino, zone già visitate e vittorie account!)
  char.stats = { vit: 0, forza: 0, dif: 0, agi: 0 };
  char.statPoints = 6 + char.prestige * 2;
  char.potions = Math.max(char.potions, 3);
  char.currentZone = 0;
  char.highestZoneUnlocked = 0;
  char.clearedSeals = [];
  char.updatedAt = Date.now();
  return true;
}

export function assignSingleStat(char: CharacterSave, key: StatKey, amount = 1): number {
  const toSpend = Math.max(0, Math.min(Math.floor(amount), char.statPoints));
  if (toSpend <= 0) return 0;
  char.stats[key] += toSpend;
  char.statPoints -= toSpend;
  char.updatedAt = Date.now();
  return toSpend;
}

/**
 * Auto-assegna esattamente la quantità scelta (fino ai punti disponibili)
 * secondo i pesi ottimali della razza in uso (metodo dei resti maggiori).
 */
export function autoAssignStatPoints(char: CharacterSave, requestedQty: number): StatAllocation {
  const total = Math.max(0, Math.min(Math.floor(requestedQty), char.statPoints));
  const delta: StatAllocation = { vit: 0, forza: 0, dif: 0, agi: 0 };
  if (total <= 0) return delta;

  const weights = RACES[char.race].autoWeights;
  const keys: StatKey[] = ['vit', 'forza', 'dif', 'agi'];
  const weightSum = keys.reduce((acc, k) => acc + weights[k], 0);

  const exact = keys.map((k) => {
    const raw = (total * weights[k]) / weightSum;
    const floor = Math.floor(raw);
    return { key: k, floor, rem: raw - floor };
  });

  let assigned = 0;
  for (const e of exact) {
    delta[e.key] = e.floor;
    assigned += e.floor;
  }

  exact.sort((a, b) => b.rem - a.rem);
  let idx = 0;
  while (assigned < total) {
    delta[exact[idx % exact.length].key] += 1;
    assigned += 1;
    idx += 1;
  }

  for (const k of keys) {
    char.stats[k] += delta[k];
  }
  char.statPoints -= total;
  char.updatedAt = Date.now();
  return delta;
}

export function computeDerivedStats(account: AccountSave, char: CharacterSave): DerivedStats {
  const race = RACES[char.race];
  const prestigeMult = prestigeStatMultiplier(char.prestige);
  const masteryPts = account.raceAbilityPoints[char.race] || 0;
  const masteryStatMult = 1 + masteryPts * 0.03;

  // Stat base da razza + livello + punti assegnati
  let rawHp = race.baseHp + (char.level - 1) * 14 + char.stats.vit * 18;
  let rawAtk = race.baseAtk + (char.level - 1) * 2.6 + char.stats.forza * 2.8;
  let rawDef = race.baseDef + (char.level - 1) * 1.4 + char.stats.dif * 2.1;
  let critPct = race.baseCrit + char.stats.agi * 0.65;
  let speedPct = char.stats.agi * 0.7;

  let skillDmgPct = masteryPts * 12; // Ogni Punto Abilità Razziale (P100+) potenzia del +12% l'abilità della razza!
  let lifestealPct = 0;
  let hpRegenPerSec = 0.4 + char.stats.vit * 0.12;
  let elementalDmgPct = 0;
  let allStatsPct = 0;
  let cdrPct = Math.min(35, masteryPts * 1.5);

  const eqValues = Object.values(char.equipment).filter(Boolean);
  for (const item of eqValues) {
    if (!item) continue;
    rawHp += item.hp;
    rawAtk += item.atk;
    rawDef += item.def;
    critPct += item.critPct;
    speedPct += item.speedPct;

    const b = item.rarityBonus;
    if (b.hp) rawHp += b.hp;
    if (b.atk) rawAtk += b.atk;
    if (b.def) rawDef += b.def;
    if (b.critPct) critPct += b.critPct;
    if (b.speedPct) speedPct += b.speedPct;
    if (b.skillDmgPct) skillDmgPct += b.skillDmgPct;
    if (b.lifestealPct) lifestealPct += b.lifestealPct;
    if (b.hpRegen) hpRegenPerSec += b.hpRegen;
    if (b.elementalDmgPct) elementalDmgPct += b.elementalDmgPct;
    if (b.allStatsPct) allStatsPct += b.allStatsPct;
    if (b.cdrPct) cdrPct += b.cdrPct;
  }

  const totalMult = prestigeMult * masteryStatMult * (1 + allStatsPct / 100);
  const weaponKind: WeaponKind =
    char.equipment.arma &&
    (char.equipment.arma.kind === 'spada' ||
      char.equipment.arma.kind === 'arco' ||
      char.equipment.arma.kind === 'falce')
      ? char.equipment.arma.kind
      : 'spada';

  const baseAttacksPerSec = weaponKind === 'arco' ? 1.95 : weaponKind === 'falce' ? 1.3 : 1.65;
  const weaponRarityHasteMap = {
    comune: 0,
    raro: 0.08,
    epico: 0.16,
    leggendario: 0.25,
    mitico: 0.36,
    xeno: 0.5,
  };
  const weaponRarityHaste = char.equipment.arma
    ? weaponRarityHasteMap[char.equipment.arma.rarity] || 0
    : 0;
  // Velocità attacco scala con Agilità (AGI), bonus Velocità equip, rarità Arma, Prestigio e Maestria
  const atkSpeedHaste =
    char.stats.agi * 0.018 +
    Math.max(0, speedPct - char.stats.agi * 0.7) * 0.009 +
    weaponRarityHaste +
    char.prestige * 0.006 +
    masteryPts * 0.015;
  const attacksPerSec = Math.min(6.0, Math.round(baseAttacksPerSec * (1 + atkSpeedHaste) * 100) / 100);
  const attackCooldownMs = Math.max(165, Math.round(1000 / attacksPerSec));
  // Range esatto corrispondente alle vecchie armi (Spada 30+52=82px, Falce 82px, Arco 250px)
  const attackRangePx = weaponKind === 'arco' ? 250 : 82;

  const agiSpeedMult = Math.max(0.55, 1 - Math.min(0.45, speedPct / 150));
  const cdrMult = Math.max(0.4, 1 - Math.min(60, cdrPct) / 100);

  return {
    maxHp: Math.max(50, Math.round(rawHp * totalMult)),
    atk: Math.max(5, Math.round(rawAtk * totalMult)),
    def: Math.max(1, Math.round(rawDef * totalMult)),
    critPct: Math.min(85, Math.round(critPct * 10) / 10),
    moveSpeed: Math.min(285, Math.round(race.baseSpeed * (1 + Math.min(0.65, speedPct / 100)))),
    attackCooldownMs,
    attacksPerSec,
    attackRangePx,
    dashCooldownMs: Math.max(650, Math.round(1450 * agiSpeedMult * cdrMult)),
    skillCooldownMs: Math.max(2200, Math.round(race.skillCooldownMs * cdrMult)),
    skillPowerMult: 1 + skillDmgPct / 100,
    lifestealPct: Math.min(35, lifestealPct),
    hpRegenPerSec: Math.round(hpRegenPerSec * Math.sqrt(totalMult) * 10) / 10,
    elementalDmgPct,
    prestigeBonusPct: Math.round((prestigeMult - 1) * 100),
    enemyTierMult: enemyPrestigeMultiplier(char.prestige),
    raceMasteryPoints: masteryPts,
    weaponKind,
  };
}
