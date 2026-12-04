import { createStarterWeapon, itemPowerScore } from '../data/items';
import { isRaceUnlocked } from '../data/races';
import type { AccountSave, CharacterSave, EquipSlot, ItemInstance, RaceId, RarityId } from '../types';

const STORAGE_KEY = 'ep_realms_account_v1';
export const BASE_INVENTORY_SIZE = 40;
export const MAX_INVENTORY_SIZE = 40; // retrocompatibilità
export const MAX_UPGRADED_INVENTORY_SIZE = 200;
export const BAG_UPGRADE_STEP = 10;
export const POTION_COST = 35;

export function getMaxInventorySize(char: CharacterSave): number {
  return Math.max(BASE_INVENTORY_SIZE, char.inventoryCapacity || BASE_INVENTORY_SIZE);
}

export function getBagUpgradeCost(char: CharacterSave): number {
  const cap = getMaxInventorySize(char);
  const stepsBought = Math.max(0, Math.floor((cap - BASE_INVENTORY_SIZE) / BAG_UPGRADE_STEP));
  return Math.round(350 * Math.pow(1.42, stepsBought));
}

export function upgradeInventoryCapacity(char: CharacterSave): { ok: boolean; newCap: number; cost: number } {
  const curCap = getMaxInventorySize(char);
  if (curCap >= MAX_UPGRADED_INVENTORY_SIZE) {
    return { ok: false, newCap: curCap, cost: 0 };
  }
  const cost = getBagUpgradeCost(char);
  if (char.gold < cost) {
    return { ok: false, newCap: curCap, cost };
  }
  char.gold -= cost;
  char.inventoryCapacity = Math.min(MAX_UPGRADED_INVENTORY_SIZE, curCap + BAG_UPGRADE_STEP);
  char.updatedAt = Date.now();
  return { ok: true, newCap: char.inventoryCapacity, cost };
}

export function createEmptyAccount(accountName: string): AccountSave {
  const clean = accountName.trim().slice(0, 20) || 'Eroe';
  return {
    version: 1,
    accountName: clean,
    totalVictories: 0,
    raceAbilityPoints: {
      umano: 0,
      nano: 0,
      elfo: 0,
      robot: 0,
      dragonoide: 0,
    },
    characters: [],
    activeCharacterId: null,
    muted: false,
  };
}

export function createCharacter(
  account: AccountSave,
  race: RaceId,
  customName: string | null
): CharacterSave | null {
  if (!isRaceUnlocked(race, account.totalVictories)) {
    return null;
  }

  const trimmed = (customName || '').trim().slice(0, 20);
  const usesAccountName = trimmed.length === 0;
  const finalName = usesAccountName ? account.accountName : trimmed;

  const starterWeapon = createStarterWeapon(race);
  const now = Date.now();

  const char: CharacterSave = {
    id: `c-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: finalName,
    usesAccountName,
    race,
    level: 1,
    xp: 0,
    prestige: 0,
    statPoints: 3, // Subito 3 punti iniziali per provare l'assegnazione / auto-assegnazione!
    stats: { vit: 0, forza: 0, dif: 0, agi: 0 },
    gold: 50,
    potions: 3,
    highestZoneUnlocked: 0,
    currentZone: 0,
    visitedZones: [],
    highestStageInZone: { 0: 0 },
    clearedSeals: [],
    demonKingDefeats: 0,
    demonKingStreak: 0,
    secretRoomUnlocked: false,
    superDemonKingDefeats: 0,
    equipment: {
      arma: starterWeapon,
    },
    inventory: [],
    inventoryCapacity: BASE_INVENTORY_SIZE,
    autoEquipBest: false,
    preferredWeapon: 'any',
    autoForgeSellRarities: ['comune', 'raro'],
    createdAt: now,
    updatedAt: now,
  };

  account.characters.unshift(char);
  account.activeCharacterId = char.id;
  saveAccount(account);
  return char;
}

export function getActiveCharacter(account: AccountSave | null): CharacterSave | null {
  if (!account || !account.activeCharacterId) return null;
  return account.characters.find((c) => c.id === account.activeCharacterId) || null;
}

export function loadAccount(): AccountSave | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AccountSave;
    if (!parsed || typeof parsed.accountName !== 'string' || !Array.isArray(parsed.characters)) {
      return null;
    }
    const rawPts = parsed.raceAbilityPoints as Partial<Record<RaceId, number>> | undefined;
    parsed.raceAbilityPoints = {
      umano: rawPts?.umano ?? 0,
      nano: rawPts?.nano ?? 0,
      elfo: rawPts?.elfo ?? 0,
      robot: rawPts?.robot ?? 0,
      dragonoide: rawPts?.dragonoide ?? 0,
    };
    for (const c of parsed.characters) {
      if (!Array.isArray(c.visitedZones)) c.visitedZones = [];
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveAccount(account: AccountSave): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(account));
  } catch {
    // Quota exceeded o modalità privata
  }
}

export function equipItem(char: CharacterSave, itemId: string): boolean {
  const idx = char.inventory.findIndex((i) => i.id === itemId);
  if (idx === -1) return false;
  const item = char.inventory[idx];
  const prev = char.equipment[item.slot];
  char.inventory.splice(idx, 1);
  if (prev) {
    char.inventory.unshift(prev);
  }
  char.equipment[item.slot] = item;
  char.updatedAt = Date.now();
  return true;
}

export function sellItem(char: CharacterSave, itemId: string): number {
  const idx = char.inventory.findIndex((i) => i.id === itemId);
  if (idx === -1) return 0;
  const [removed] = char.inventory.splice(idx, 1);
  char.gold += removed.sellValue;
  char.updatedAt = Date.now();
  return removed.sellValue;
}

/**
 * Vende in blocco gli oggetti dello zaino delle rarità indicate.
 * Di default gli Xeno sono protetti, salvo quando `allowXeno = true` (es. bottone esplicito "Vendi Xeno").
 */
export function sellItemsByRarity(
  char: CharacterSave,
  rarities: RarityId[],
  allowXeno = false
): { count: number; gold: number } {
  const allowed = new Set<RarityId>(allowXeno ? rarities : rarities.filter((r) => r !== 'xeno'));
  if (allowed.size === 0) return { count: 0, gold: 0 };

  let count = 0;
  let gold = 0;
  const keep: ItemInstance[] = [];
  for (const item of char.inventory) {
    if ((allowXeno || item.rarity !== 'xeno') && allowed.has(item.rarity)) {
      count += 1;
      gold += item.sellValue;
    } else {
      keep.push(item);
    }
  }
  if (count > 0) {
    char.inventory = keep;
    char.gold += gold;
    char.updatedAt = Date.now();
  }
  return { count, gold };
}

export function addItemToInventory(char: CharacterSave, item: ItemInstance): 'added' | 'sold_full' {
  if (char.inventory.length >= getMaxInventorySize(char)) {
    char.gold += item.sellValue;
    return 'sold_full';
  }
  char.inventory.unshift(item);
  return 'added';
}

/**
 * Se l'oggetto è più forte di quello attualmente indossato nello stesso slot,
 * lo equipaggia automaticamente e sposta il vecchio nello zaino (o lo vende se pieno).
 * Per lo slot 'arma', rispetta la tipologia preferita scelta dal giocatore (`preferredWeapon`).
 */
export function tryAutoEquipItem(
  char: CharacterSave,
  item: ItemInstance
): { equipped: boolean; oldSoldGold: number } {
  const pref = char.preferredWeapon || 'any';
  const cur = char.equipment[item.slot];

  if (item.slot === 'arma' && pref !== 'any') {
    if (item.kind !== pref) {
      return { equipped: false, oldSoldGold: 0 };
    }
    // Se l'arma attuale è di un tipo diverso da quello preferito, sostituiscila sempre con la preferita!
    const curMatchesPref = cur && cur.kind === pref;
    if (curMatchesPref && itemPowerScore(item) <= itemPowerScore(cur)) {
      return { equipped: false, oldSoldGold: 0 };
    }
  } else if (cur && itemPowerScore(item) <= itemPowerScore(cur)) {
    return { equipped: false, oldSoldGold: 0 };
  }

  char.equipment[item.slot] = item;
  let oldSoldGold = 0;
  if (cur) {
    const res = addItemToInventory(char, cur);
    if (res === 'sold_full') oldSoldGold = cur.sellValue;
  }
  char.updatedAt = Date.now();
  return { equipped: true, oldSoldGold };
}

/**
 * Equipaggia automaticamente gli oggetti migliori presenti nello zaino per tutti i 5 slot,
 * rispettando la tipologia d'arma preferita (`preferredWeapon`) se impostata.
 */
export function equipBestFromInventory(char: CharacterSave): number {
  const slots: EquipSlot[] = ['elmo', 'arma', 'scudo', 'gambali', 'talismano'];
  const pref = char.preferredWeapon || 'any';
  let changed = 0;

  for (const slot of slots) {
    let cands = char.inventory.filter((i) => i.slot === slot);
    if (slot === 'arma' && pref !== 'any') {
      cands = cands.filter((i) => i.kind === pref);
    }
    if (cands.length === 0) continue;
    cands.sort((a, b) => itemPowerScore(b) - itemPowerScore(a));
    const best = cands[0];
    const cur = char.equipment[slot];

    if (slot === 'arma' && pref !== 'any') {
      const curMatchesPref = cur && cur.kind === pref;
      if (!curMatchesPref || itemPowerScore(best) > itemPowerScore(cur)) {
        if (equipItem(char, best.id)) changed += 1;
      }
    } else if (!cur || itemPowerScore(best) > itemPowerScore(cur)) {
      if (equipItem(char, best.id)) changed += 1;
    }
  }
  return changed;
}

export function buyPotion(char: CharacterSave): boolean {
  if (char.gold < POTION_COST || char.potions >= 9) return false;
  char.gold -= POTION_COST;
  char.potions += 1;
  char.updatedAt = Date.now();
  return true;
}

export function exportSaveCode(account: AccountSave): string {
  const json = JSON.stringify(account);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export function importSaveCode(code: string): AccountSave | null {
  try {
    const bin = atob(code.trim());
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as AccountSave;
    if (!parsed || typeof parsed.accountName !== 'string' || !Array.isArray(parsed.characters)) {
      return null;
    }
    const rawPts = parsed.raceAbilityPoints as Partial<Record<RaceId, number>> | undefined;
    parsed.raceAbilityPoints = {
      umano: rawPts?.umano ?? 0,
      nano: rawPts?.nano ?? 0,
      elfo: rawPts?.elfo ?? 0,
      robot: rawPts?.robot ?? 0,
      dragonoide: rawPts?.dragonoide ?? 0,
    };
    saveAccount(parsed);
    return parsed;
  } catch {
    return null;
  }
}
