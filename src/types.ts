export type RaceId = 'umano' | 'nano' | 'elfo' | 'robot' | 'dragonoide';

export type RarityId = 'comune' | 'raro' | 'epico' | 'leggendario' | 'mitico' | 'xeno';

export type ItemKind =
  | 'elmo'
  | 'spada'
  | 'scudo'
  | 'arco'
  | 'falce'
  | 'gambali'
  | 'talismano';

export type WeaponKind = 'spada' | 'arco' | 'falce';

export type EquipSlot = 'elmo' | 'arma' | 'scudo' | 'gambali' | 'talismano';

export type StatKey = 'vit' | 'forza' | 'dif' | 'agi';

export interface StatAllocation {
  vit: number;
  forza: number;
  dif: number;
  agi: number;
}

export interface ItemBonus {
  label: string;
  atk?: number;
  def?: number;
  hp?: number;
  critPct?: number;
  speedPct?: number;
  skillDmgPct?: number;
  lifestealPct?: number;
  hpRegen?: number;
  elementalDmgPct?: number;
  allStatsPct?: number;
  cdrPct?: number;
}

export interface ItemInstance {
  id: string;
  name: string;
  kind: ItemKind;
  slot: EquipSlot;
  race: RaceId;
  rarity: RarityId;
  itemLevel: number;
  atk: number;
  def: number;
  hp: number;
  critPct: number;
  speedPct: number;
  rarityBonus: ItemBonus;
  sellValue: number;
}

export interface CharacterSave {
  id: string;
  name: string;
  usesAccountName: boolean;
  race: RaceId;
  level: number;
  xp: number;
  prestige: number; // 0..100
  statPoints: number;
  stats: StatAllocation;
  gold: number;
  potions: number;
  highestZoneUnlocked: number; // 0..5
  currentZone?: number; // Zona aperta attuale del personaggio (0..5)
  visitedZones?: number[]; // Zone già visitate da questo personaggio (storia mostrata una sola volta)
  highestStageInZone: Record<number, number>; // retrocompatibilità salvataggi
  clearedSeals: number[]; // zone indices 0..4 cleared
  demonKingDefeats: number;
  demonKingStreak?: number; // Sconfitte consecutive del Re dei Demoni senza morire (10 = apre Stanza Segreta!)
  secretRoomUnlocked?: boolean; // Traguardo nascosto: Stanza del Super Re dei Demoni Lv.1000 aperta
  superDemonKingDefeats?: number;
  xenoBloodDefeats?: number;
  edoDefeats?: number;
  equipment: Partial<Record<EquipSlot, ItemInstance>>;
  inventory: ItemInstance[];
  inventoryCapacity?: number; // Default 40, espandibile con l'oro (+10 slot per upgrade)
  autoEquipBest?: boolean;
  preferredWeapon?: WeaponKind | 'any';
  autoForgeSellRarities?: RarityId[]; // Rarità da vendere automaticamente durante Auto-Forgia (Xeno sempre escluso)
  createdAt: number;
  updatedAt: number;
}

export interface AccountSave {
  version: number;
  accountName: string;
  totalVictories: number; // 1 = sblocca Nano/Elfo/Robot; 3 = sblocca Dragonoide
  raceAbilityPoints: Record<RaceId, number>; // Punti abilità accumulati oltre Liv.MAX Prestigio 100 per razza
  characters: CharacterSave[];
  activeCharacterId: string | null;
  muted: boolean;
}

export interface DerivedStats {
  maxHp: number;
  atk: number;
  def: number;
  critPct: number;
  moveSpeed: number;
  attackCooldownMs: number;
  attacksPerSec: number;
  attackRangePx: number;
  dashCooldownMs: number;
  skillCooldownMs: number;
  skillPowerMult: number;
  lifestealPct: number;
  hpRegenPerSec: number;
  elementalDmgPct: number;
  prestigeBonusPct: number;
  enemyTierMult: number;
  raceMasteryPoints: number;
  weaponKind: WeaponKind;
}

export interface StoryDialogue {
  speaker: string;
  role: string;
  text: string;
}

export interface ZoneDef {
  index: number;
  id: string;
  name: string;
  subtitle: string;
  raceTheme: RaceId | 'demone' | 'lama';
  floorColor: number;
  floorAccent: number;
  wallColor: number;
  wallHighlight: number;
  ambientHex: string;
  baseEnemyLevel: number;
  enemyNames: [string, string, string]; // melee, ranged, heavy
  bossName: string;
  bossTitle: string;
  sealName: string;
  introForRace: (race: RaceId, charName: string) => StoryDialogue[];
  bossDialogue: StoryDialogue[];
}
