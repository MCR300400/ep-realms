import Phaser from 'phaser';
import { sfx } from '../audio/retroSfx';
import { generateRacialDrop } from '../data/items';
import { RACES } from '../data/races';
import { RARITIES } from '../data/rarities';
import {
  TILE_SIZE,
  buildZoneMapLayout,
  type MobCampDef,
  type ZoneMapLayout,
} from '../data/worldMaps';
import { ZONES } from '../data/zones';
import {
  buildHeroTexture,
  ensureCommonTextures,
  ensureZoneSprites32,
  ensureZoneTiles,
} from '../gfx/pixelFactory';
import { computeDerivedStats } from '../state/progression';
import { formatNum } from '../utils/formatNumber';
import type { AccountSave, CharacterSave, DerivedStats, ItemInstance, ZoneDef } from '../types';

export interface MinimapDot {
  nx: number; // 0..1
  ny: number; // 0..1
  kind: 'mob' | 'boss' | 'chest' | 'portal';
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  zoneIdx: number;
  zoneName: string;
  zoneLevelRange: string;
  bossName: string | null;
  bossLevel: number;
  bossLevelLabel?: string;
  bossHp: number;
  bossMaxHp: number;
  bossRespawnSec: number;
  skillCdPct: number;
  potions: number;
  inSanctuary: boolean;
  attacksPerSec: number;
  playerNx: number;
  playerNy: number;
  dots: MinimapDot[];
}

export interface DungeonCallbacks {
  getAccount: () => AccountSave;
  getCharacter: () => CharacterSave;
  onHudUpdate: (snap: HudSnapshot) => void;
  onKillReward: (xp: number, gold: number, isBoss: boolean) => void;
  onItemPicked: (item: ItemInstance) => void;
  onPotionUsed: () => boolean;
  onBossDefeated: (zoneIdx: number, bossKind: 'boss' | 'superboss' | 'miniboss_edo') => void;
  onPortalTravel: (targetZoneIdx: number) => void;
  onSignpostRead: (zoneIdx: number) => void;
  onPlayerDefeated: () => void;
}

export interface VirtualInputState {
  moveX: number;
  moveY: number;
  skillPressed: boolean;
  potionPressed: boolean;
}

interface EnemyEntity {
  sprite: Phaser.Physics.Arcade.Sprite;
  hpBarBg: Phaser.GameObjects.Rectangle;
  hpBarFill: Phaser.GameObjects.Rectangle;
  lvlText: Phaser.GameObjects.Text;
  kind: 'melee' | 'ranged' | 'heavy' | 'boss' | 'superboss' | 'miniboss_edo';
  campId: string | null;
  homeX: number;
  homeY: number;
  level: number;
  levelLabel?: string;
  name: string;
  hp: number;
  maxHp: number;
  atk: number;
  speed: number;
  nextAttackAt: number;
  nextSpecialAt: number;
  nextRegenAt: number;
  slowUntil: number;
  armorUntil: number;
  burnUntil: number;
  burnTickAt: number;
  burnDps: number;
  dashUntil: number;
  dashVx: number;
  dashVy: number;
  phase2: boolean;
  phase3: boolean;
  spiralAngle: number;
  xpReward: number;
  goldReward: number;
}

interface CampRuntime {
  def: MobCampDef;
  respawnAt: number; // 0 = attivo
}

interface ChestRuntime {
  sprite: Phaser.GameObjects.Sprite;
  opened: boolean;
  respawnAt: number;
}

interface DroppedLoot {
  sprite: Phaser.GameObjects.Sprite;
  label: Phaser.GameObjects.Text;
  item: ItemInstance;
  spawnedAt: number;
}

const ZONE_PALETTES = [
  { floor: '#233227', path: '#4B5563', wall: '#334155', wallTop: '#64748B', hazard: '#1E3A8A', hazardHi: '#3B82F6', accent: '#3B82F6' },
  { floor: '#142921', path: '#5C4033', wall: '#14532D', wallTop: '#166534', hazard: '#0C4A6E', hazardHi: '#38BDF8', accent: '#22C55E' },
  { floor: '#29221E', path: '#44403C', wall: '#1C1917', wallTop: '#57534E', hazard: '#9A3412', hazardHi: '#F97316', accent: '#D97706' },
  { floor: '#111A29', path: '#1E293B', wall: '#0F172A', wallTop: '#334155', hazard: '#08101C', hazardHi: '#06B6D4', accent: '#06B6D4' },
  { floor: '#281414', path: '#443232', wall: '#450A0A', wallTop: '#7F1D1D', hazard: '#B91C1C', hazardHi: '#FACC15', accent: '#EF4444' },
  { floor: '#1A0F24', path: '#2E1A42', wall: '#2E1065', wallTop: '#581C87', hazard: '#09040E', hazardHi: '#F43F5E', accent: '#F43F5E' },
  { floor: '#263826', path: '#7C4A1D', wall: '#5C2D0C', wallTop: '#D97706', hazard: '#0E7490', hazardHi: '#22D3EE', accent: '#EC4899' },
];

const BOSS_RESPAWN_MS = 45000;
const CHEST_RESPAWN_MS = 50000;

export class DungeonScene extends Phaser.Scene {
  private cb!: DungeonCallbacks;
  private vInput!: VirtualInputState;
  private zoneIdx = 0;
  private layout!: ZoneMapLayout;

  private player!: Phaser.Physics.Arcade.Sprite;
  private playerHpBg!: Phaser.GameObjects.Rectangle;
  private playerHpFill!: Phaser.GameObjects.Rectangle;
  private attackRangeRing!: Phaser.GameObjects.Arc;
  private stats!: DerivedStats;
  private hp = 100;
  private facingAngle = -Math.PI / 2;

  private enemies: EnemyEntity[] = [];
  private camps: CampRuntime[] = [];
  private bossRespawnAt = 0;
  private bossAltarText: Phaser.GameObjects.Text | null = null;
  private superBossRespawnAt = 0;
  private superBossAltarText: Phaser.GameObjects.Text | null = null;
  private edoBossRespawnAt = 0;
  private edoBossAltarText: Phaser.GameObjects.Text | null = null;
  private secretRoomOpen = false;
  private secretGateSolidSprites: Phaser.Physics.Arcade.Sprite[] = [];
  private secretGateWallSprites: Phaser.Physics.Arcade.Sprite[] = [];
  private worldW = 38 * TILE_SIZE;
  private worldH = 34 * TILE_SIZE;

  private enemyGroup!: Phaser.Physics.Arcade.Group;
  private heroProjectiles!: Phaser.Physics.Arcade.Group;
  private enemyProjectiles!: Phaser.Physics.Arcade.Group;
  private solidTiles!: Phaser.Physics.Arcade.StaticGroup;
  private wallTiles!: Phaser.Physics.Arcade.StaticGroup;
  private activeFloatingTexts = 0;
  private lastTargetCheckAt = 0;
  private cachedHasTarget = false;
  private chests: ChestRuntime[] = [];
  private shrineSprite: Phaser.GameObjects.Sprite | null = null;
  private shrineNextUseAt = 0;
  private signpostSprite: Phaser.GameObjects.Sprite | null = null;
  private signpostNearLock = false;
  private signpostCooldownUntil = 0;
  private drops: DroppedLoot[] = [];

  private prevPortalSprite: Phaser.GameObjects.Sprite | null = null;
  private nextPortalSprite: Phaser.GameObjects.Sprite | null = null;
  private nextPortalLabel: Phaser.GameObjects.Text | null = null;
  private portalCooldownUntil = 0;

  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private nextAttackAt = 0;
  private nextDashAt = 0;
  private nextSkillAt = 0;
  private dashUntil = 0;
  private dashVx = 0;
  private dashVy = 0;
  private invulnUntil = 0;
  private stoneShieldUntil = 0;
  private regenAccum = 0;
  private swordComboStep = 0;
  private walkPhase = 0;
  private dead = false;
  private paused = false;
  private lastHudPush = 0;

  constructor() {
    super('DungeonScene');
  }

  public configure(cb: DungeonCallbacks, vInput: VirtualInputState): void {
    this.cb = cb;
    this.vInput = vInput;
  }

  public loadZone(zoneIdx: number): void {
    this.zoneIdx = Math.max(0, Math.min(ZONES.length - 1, zoneIdx));
    this.dead = false;
    this.paused = false;
    this.activeFloatingTexts = 0;
    this.lastTargetCheckAt = 0;
    this.cachedHasTarget = false;
    if (this.physics?.world) {
      this.physics.world.resume();
    }
    if (this.sys?.isActive()) {
      this.scene.restart();
    }
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    if (this.physics?.world) {
      if (p) this.physics.world.pause();
      else this.physics.world.resume();
    }
  }

  public respawnAtSanctuary(): void {
    if (!this.player || !this.layout) return;
    this.dead = false;
    this.paused = false;
    this.activeFloatingTexts = 0;
    this.lastTargetCheckAt = 0;
    this.cachedHasTarget = false;
    if (this.physics?.world) {
      this.physics.world.resume();
    }
    this.hp = this.stats.maxHp;
    this.invulnUntil = this.time.now + 1500;
    this.player.setPosition(
      this.layout.playerSpawn.tx * TILE_SIZE + 16,
      this.layout.playerSpawn.ty * TILE_SIZE + 16
    );
    this.player.setVelocity(0, 0);
    this.player.clearTint();
    this.setPaused(false);
    this.pushHud(this.time.now, true);
  }

  public refreshPlayerStats(fullHeal = false): void {
    if (!this.cb) return;
    const prevMax = this.stats?.maxHp || 100;
    this.stats = computeDerivedStats(this.cb.getAccount(), this.cb.getCharacter());
    if (fullHeal) {
      this.hp = this.stats.maxHp;
    } else if (this.stats.maxHp > prevMax) {
      this.hp = Math.min(this.stats.maxHp, this.hp + (this.stats.maxHp - prevMax));
    }
    this.rebuildHeroSprite();
    if (this.attackRangeRing) {
      this.attackRangeRing.setRadius(this.stats.attackRangePx);
    }
    this.pushHud(this.time.now, true);
  }

  create(): void {
    if (!this.cb) return;
    ensureCommonTextures(this);

    const account = this.cb.getAccount();
    const char = this.cb.getCharacter();
    const zone = ZONES[this.zoneIdx] || ZONES[0];
    this.layout = buildZoneMapLayout(zone.index);
    this.worldW = this.layout.cols * TILE_SIZE;
    this.worldH = this.layout.rows * TILE_SIZE;
    this.secretRoomOpen = Boolean(this.layout.secretRoom && char.secretRoomUnlocked);
    this.secretGateSolidSprites = [];
    this.secretGateWallSprites = [];
    this.superBossRespawnAt = 0;
    this.superBossAltarText = null;
    this.edoBossRespawnAt = 0;
    this.edoBossAltarText = null;

    // Se la stanza segreta è già sbloccata per questo personaggio, apri subito il varco nel muro!
    if (this.layout.secretRoom && this.secretRoomOpen) {
      for (const gt of this.layout.secretRoom.gateTiles) {
        this.layout.grid[gt.ty][gt.tx] = 1;
      }
    }

    this.stats = computeDerivedStats(account, char);
    this.hp = this.stats.maxHp;

    this.enemies = [];
    this.camps = [];
    this.chests = [];
    this.drops = [];
    this.bossRespawnAt = 0;
    this.dead = false;
    this.paused = false;
    this.activeFloatingTexts = 0;
    this.lastTargetCheckAt = 0;
    this.cachedHasTarget = false;
    if (this.physics?.world) {
      this.physics.world.resume();
    }
    this.nextAttackAt = 0;
    this.nextDashAt = 0;
    this.nextSkillAt = 0;
    this.invulnUntil = 0;
    this.stoneShieldUntil = 0;
    this.dashUntil = 0;
    this.shrineNextUseAt = 0;
    this.signpostNearLock = false;
    this.signpostCooldownUntil = this.time.now + 800;
    this.portalCooldownUntil = this.time.now + 1400;

    ensureZoneTiles(this, zone.index, ZONE_PALETTES[zone.index]);
    ensureZoneSprites32(this, zone.index);

    this.physics.world.setBounds(0, 0, this.worldW, this.worldH);
    this.solidTiles = this.physics.add.staticGroup();
    this.wallTiles = this.physics.add.staticGroup();
    this.renderTileMap(zone.index);

    // Hero 32x32
    const heroKey = this.makeHeroTextureKey(char);
    const startX = this.layout.playerSpawn.tx * TILE_SIZE + 16;
    const startY = this.layout.playerSpawn.ty * TILE_SIZE + 16;
    this.player = this.physics.add.sprite(startX, startY, heroKey);
    this.player.setScale(1.25);
    this.player.setCollideWorldBounds(true);
    this.player.body?.setSize(18, 18);
    this.player.body?.setOffset(7, 10);
    this.player.setDepth(12);

    // Cerchio range attacco automatico (corrisponde esattamente al range arma)
    this.attackRangeRing = this.add.circle(startX, startY, this.stats.attackRangePx, 0x38bdf8, 0.03).setDepth(5);
    this.attackRangeRing.setStrokeStyle(1.5, 0x38bdf8, 0.22);

    // Barra HP mondo direttamente sopra l'eroe (sempre ben visibile)
    this.playerHpBg = this.add.rectangle(startX, startY - 28, 40, 6, 0x070b14, 0.92).setDepth(21);
    this.playerHpBg.setStrokeStyle(1, 0x334155, 0.9);
    this.playerHpFill = this.add
      .rectangle(startX - 19, startY - 28, 38, 4, 0x22c55e)
      .setOrigin(0, 0.5)
      .setDepth(22);

    this.enemyGroup = this.physics.add.group();
    this.heroProjectiles = this.physics.add.group();
    this.enemyProjectiles = this.physics.add.group();

    this.physics.add.collider(this.player, this.solidTiles);
    // UN SOLO collider condiviso per tutti i nemici + UN SOLO overlap proiettili (zero leak al respawn!)
    this.physics.add.collider(this.enemyGroup, this.solidTiles);
    this.physics.add.overlap(this.heroProjectiles, this.enemyGroup, (a, b) => {
      const spA = a as Phaser.Physics.Arcade.Sprite;
      const spB = b as Phaser.Physics.Arcade.Sprite;
      const entA = spA.getData('entity') as EnemyEntity | undefined;
      const entity = entA || (spB.getData('entity') as EnemyEntity | undefined);
      const proj = entA ? spB : spA;
      if (!entity || !proj.active || entity.hp <= 0) return;
      const dmg = (proj.getData('dmg') as number) || this.stats.atk;
      const crit = Boolean(proj.getData('crit'));
      const pierce = Boolean(proj.getData('pierce'));
      const hitIds = (proj.getData('hitIds') as Set<object>) || new Set();
      if (hitIds.has(entity)) return;
      hitIds.add(entity);
      proj.setData('hitIds', hitIds);
      this.damageEnemy(entity, dmg, crit);
      if (!pierce) proj.destroy();
    });
    this.physics.add.collider(this.heroProjectiles, this.wallTiles, (proj) => {
      (proj as Phaser.Physics.Arcade.Sprite).destroy();
    });
    this.physics.add.collider(this.enemyProjectiles, this.wallTiles, (proj) => {
      (proj as Phaser.Physics.Arcade.Sprite).destroy();
    });

    // Portali + Altare cura + Forzieri + Tana Boss
    this.buildWorldObjects(zone, char);

    // Spawn campi mob + boss
    for (const campDef of this.layout.camps) {
      this.camps.push({ def: campDef, respawnAt: 0 });
      this.spawnCampMobs(zone, campDef);
    }
    this.spawnZoneBoss(zone);
    if (this.layout.secretRoom && this.secretRoomOpen) {
      this.spawnSuperDemonBoss(zone);
    }
    if (this.layout.lateralMiniBoss && this.isEdoUser()) {
      this.spawnEdoMiniBoss(zone);
    }

    // Camera (nasconde la Stanza Segreta sopra riga 12 finché non viene sbloccata!)
    if (this.layout.secretRoom && !this.secretRoomOpen) {
      const minY = this.layout.secretRoom.lockedCameraMinRow * TILE_SIZE;
      this.cameras.main.setBounds(0, minY, this.worldW, this.worldH - minY);
    } else {
      this.cameras.main.setBounds(0, 0, this.worldW, this.worldH);
    }
    this.cameras.main.startFollow(this.player, true, 0.14, 0.14);
    this.cameras.main.setBackgroundColor('#070B14');

    // Keyboard
    const kb = this.input.keyboard!;
    this.keys = {
      W: kb.addKey('W'),
      A: kb.addKey('A'),
      S: kb.addKey('S'),
      D: kb.addKey('D'),
      UP: kb.addKey('UP'),
      DOWN: kb.addKey('DOWN'),
      LEFT: kb.addKey('LEFT'),
      RIGHT: kb.addKey('RIGHT'),
      SPACE: kb.addKey('SPACE'),
      SHIFT: kb.addKey('SHIFT'),
      Q: kb.addKey('Q'),
      E: kb.addKey('E'),
    };

    this.pushHud(this.time.now, true);
  }

  private renderTileMap(zoneIndex: number): void {
    const g = this.layout.grid;
    const gateKeySet = new Set(
      (this.layout.secretRoom?.gateTiles || []).map((p) => `${p.tx},${p.ty}`)
    );

    const hasWalkableNeighbor = (cx: number, cy: number): boolean => {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nt = g[cy + dy]?.[cx + dx];
          if (nt !== undefined && nt !== 2 && nt !== 3) return true;
        }
      }
      return false;
    };

    for (let y = 0; y < this.layout.rows; y++) {
      for (let x = 0; x < this.layout.cols; x++) {
        const t = g[y][x];
        const wx = x * TILE_SIZE + 16;
        const wy = y * TILE_SIZE + 16;
        const isGate = gateKeySet.has(`${x},${y}`);
        if (t === 2 || t === 3) {
          // Crea un corpo fisico SOLO se il tile è un bordo raggiungibile (riduce ~10x i corpi fisici!)
          if (isGate || hasWalkableNeighbor(x, y)) {
            const tile = this.solidTiles.create(wx, wy, `tile-z${zoneIndex}-${t}`) as Phaser.Physics.Arcade.Sprite;
            tile.setDepth(2);
            tile.refreshBody();
            if (t === 2) {
              const wall = this.wallTiles.create(wx, wy, `tile-z${zoneIndex}-2`) as Phaser.Physics.Arcade.Sprite;
              wall.setVisible(false);
              wall.refreshBody();
              if (isGate) {
                this.secretGateSolidSprites.push(tile);
                this.secretGateWallSprites.push(wall);
              }
            }
          } else {
            this.add.image(wx, wy, `tile-z${zoneIndex}-${t}`).setDepth(2);
          }
        } else {
          this.add.image(wx, wy, `tile-z${zoneIndex}-${t}`).setDepth(1);
        }
      }
    }

    // Etichetta Santuario
    this.add
      .text(
        this.layout.playerSpawn.tx * TILE_SIZE + 16,
        (this.layout.playerSpawn.ty - 2) * TILE_SIZE + 8,
        'SANTUARIO SICURO',
        {
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: '9px',
          fontStyle: 'bold',
          color: '#7DD3FC',
          stroke: '#070B14',
          strokeThickness: 3,
        }
      )
      .setOrigin(0.5)
      .setDepth(4);
  }

  private isEdoUser(): boolean {
    if (!this.layout.lateralMiniBoss || !this.cb) return false;
    const target = this.layout.lateralMiniBoss.onlyForUsernameLower.toLowerCase();
    const accName = this.cb.getAccount().accountName.trim().toLowerCase();
    const charName = this.cb.getCharacter().name.trim().toLowerCase();
    return accName === target || charName === target;
  }

  private isNextPortalUnlocked(char: CharacterSave): boolean {
    if (!this.layout.nextPortal) return false;
    const nextIdx = this.zoneIdx + 1;
    if (nextIdx === 6) {
      return (char.superDemonKingDefeats || 0) >= 1;
    }
    if (nextIdx === 5) {
      return char.clearedSeals.length >= 5;
    }
    return char.clearedSeals.includes(this.zoneIdx);
  }

  private buildWorldObjects(zone: ZoneDef, char: CharacterSave): void {
    // Altare di cura nel Santuario
    const sx = this.layout.shrine.tx * TILE_SIZE + 16;
    const sy = this.layout.shrine.ty * TILE_SIZE + 16;
    this.shrineSprite = this.add.sprite(sx, sy, 'shrine-heal').setDepth(6);

    // Cartello storia nello spawn del Santuario
    const lpx = this.layout.signpost.tx * TILE_SIZE + 16;
    const lpy = this.layout.signpost.ty * TILE_SIZE + 16;
    this.signpostSprite = this.add.sprite(lpx, lpy, 'signpost-lore').setDepth(6);
    this.add
      .text(lpx, lpy - 20, '📜 Storia', {
        fontFamily: 'Plus Jakarta Sans, sans-serif',
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#FDE68A',
        stroke: '#070B14',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(7);

    // Forzieri respawning
    for (const cPos of this.layout.chests) {
      const sp = this.add.sprite(cPos.tx * TILE_SIZE + 16, cPos.ty * TILE_SIZE + 16, 'chest-closed').setDepth(6);
      this.chests.push({ sprite: sp, opened: false, respawnAt: 0 });
    }

    // Portale regione precedente
    if (this.layout.prevPortal) {
      const px = this.layout.prevPortal.tx * TILE_SIZE + 16;
      const py = this.layout.prevPortal.ty * TILE_SIZE + 16;
      this.prevPortalSprite = this.add.sprite(px, py, 'portal-open').setScale(1.15).setDepth(6);
      this.add
        .text(px, py - 24, `← ${ZONES[this.zoneIdx - 1].name}`, {
          fontFamily: 'Plus Jakarta Sans, sans-serif',
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#7DD3FC',
          stroke: '#070B14',
          strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setDepth(7);
    }

    // Portale regione successiva
    if (this.layout.nextPortal) {
      const nx = this.layout.nextPortal.tx * TILE_SIZE + 16;
      const ny = this.layout.nextPortal.ty * TILE_SIZE + 16;
      const open = this.isNextPortalUnlocked(char);
      this.nextPortalSprite = this.add
        .sprite(nx, ny, open ? 'portal-open' : 'portal-locked')
        .setScale(1.15)
        .setDepth(6);
      const lockedBossLabel = this.zoneIdx === 5 ? 'Super Re dei Demoni' : zone.bossName;
      this.nextPortalLabel = this.add
        .text(
          nx,
          ny - 24,
          open ? `→ ${ZONES[this.zoneIdx + 1].name}` : `🔒 Batti ${lockedBossLabel}`,
          {
            fontFamily: 'Plus Jakarta Sans, sans-serif',
            fontSize: '10px',
            fontStyle: 'bold',
            color: open ? '#4ADE80' : '#FDA4AF',
            stroke: '#070B14',
            strokeThickness: 3,
          }
        )
        .setOrigin(0.5)
        .setDepth(7);
    }

    // Cerchio tana Boss + testo respawn
    const bx = this.layout.bossSpawn.tx * TILE_SIZE + 16;
    const by = this.layout.bossSpawn.ty * TILE_SIZE + 16;
    const ring = this.add.circle(bx, by, 72, 0xf43f5e, 0.06).setDepth(3);
    ring.setStrokeStyle(2, 0xf43f5e, 0.35);
    this.bossAltarText = this.add
      .text(bx, by, '', {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#FDE68A',
        stroke: '#070B14',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(7);

    // Altare Stanza Segreta (Super Re dei Demoni Lv. 1000)
    if (this.layout.secretRoom) {
      const sbx = this.layout.secretRoom.bossSpawn.tx * TILE_SIZE + 16;
      const sby = this.layout.secretRoom.bossSpawn.ty * TILE_SIZE + 16;
      const sRing = this.add.circle(sbx, sby, 84, 0x06b6d4, 0.08).setDepth(3);
      sRing.setStrokeStyle(2.5, 0x06b6d4, 0.5);
      this.superBossAltarText = this.add
        .text(sbx, sby, '', {
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#67E8F9',
          stroke: '#070B14',
          strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setDepth(7);
      this.add
        .text(sbx, 2 * TILE_SIZE + 12, '⚡ SANTUARIO DEL SUPER RE DEI DEMONI ⚡', {
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#67E8F9',
          stroke: '#070B14',
          strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setDepth(7);
    }

    // Alcova Laterale Mini-Boss EDO (Lv. 1B) — visibile SOLO se l'utente è "edo" (lowercase)!
    if (this.layout.lateralMiniBoss && this.isEdoUser()) {
      const ex = this.layout.lateralMiniBoss.tx * TILE_SIZE + 16;
      const ey = this.layout.lateralMiniBoss.ty * TILE_SIZE + 16;
      const eRing = this.add.circle(ex, ey, 62, 0xfacc15, 0.08).setDepth(3);
      eRing.setStrokeStyle(2, 0xfacc15, 0.55);
      this.edoBossAltarText = this.add
        .text(ex, ey, '', {
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#FDE047',
          stroke: '#070B14',
          strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setDepth(7);
      this.add
        .text(ex, (this.layout.lateralMiniBoss.ty - 3) * TILE_SIZE + 8, '🕶️ ALCOVA DI EDO', {
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: '9px',
          fontStyle: 'bold',
          color: '#FDE047',
          stroke: '#070B14',
          strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setDepth(7);
    }
  }

  public unlockSecretChamberLive(): void {
    if (!this.layout.secretRoom || this.secretRoomOpen) return;
    this.secretRoomOpen = true;

    // Espandi la camera per rivelare la Stanza Segreta a nord!
    this.cameras.main.setBounds(0, 0, this.worldW, this.worldH);
    this.cameras.main.shake(480, 0.016);
    sfx.prestige();

    // Distruggi fisicamente le mura del varco segreto con particelle esplosive!
    for (const sp of this.secretGateSolidSprites) {
      if (sp.active) sp.destroy();
    }
    for (const sp of this.secretGateWallSprites) {
      if (sp.active) sp.destroy();
    }
    this.secretGateSolidSprites = [];
    this.secretGateWallSprites = [];

    for (const gt of this.layout.secretRoom.gateTiles) {
      this.layout.grid[gt.ty][gt.tx] = 1;
      const wx = gt.tx * TILE_SIZE + 16;
      const wy = gt.ty * TILE_SIZE + 16;
      this.add.image(wx, wy, `tile-z${this.zoneIdx}-1`).setDepth(1);
      for (let i = 0; i < 4; i++) {
        const dot = this.add.sprite(wx, wy, 'px-dot').setTint(i % 2 === 0 ? 0x06b6d4 : 0xf43f5e).setDepth(18);
        const a = Math.random() * Math.PI * 2;
        this.tweens.add({
          targets: dot,
          x: wx + Math.cos(a) * Phaser.Math.Between(18, 48),
          y: wy + Math.sin(a) * Phaser.Math.Between(18, 48),
          alpha: 0,
          duration: 500,
          onComplete: () => dot.destroy(),
        });
      }
    }

    const midX = 19 * TILE_SIZE + 16;
    const midY = 12 * TILE_SIZE + 16;
    this.add
      .text(midX, midY, '⚡ VARCO SEGRETO APERTO ↑', {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#67E8F9',
        stroke: '#070B14',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(8);

    this.spawnSuperDemonBoss(ZONES[this.zoneIdx]);
    this.pushHud(this.time.now, true);
  }

  private refreshPortalVisuals(): void {
    if (!this.nextPortalSprite || !this.nextPortalLabel) return;
    const open = this.isNextPortalUnlocked(this.cb.getCharacter());
    const lockedBossLabel = this.zoneIdx === 5 ? 'Super Re dei Demoni' : ZONES[this.zoneIdx].bossName;
    this.nextPortalSprite.setTexture(open ? 'portal-open' : 'portal-locked');
    this.nextPortalLabel.setText(
      open ? `→ ${ZONES[this.zoneIdx + 1].name}` : `🔒 Batti ${lockedBossLabel}`
    );
    this.nextPortalLabel.setColor(open ? '#4ADE80' : '#FDA4AF');
  }

  private makeHeroTextureKey(char: CharacterSave): string {
    const weapon = this.stats.weaponKind;
    const weaponColor = char.equipment.arma ? RARITIES[char.equipment.arma.rarity].colorHex : '#CBD5E1';
    const helmColor = char.equipment.elmo ? RARITIES[char.equipment.elmo.rarity].colorHex : null;
    const shieldColor = char.equipment.scudo ? RARITIES[char.equipment.scudo.rarity].colorHex : null;
    const legsColor = char.equipment.gambali ? RARITIES[char.equipment.gambali.rarity].colorHex : null;
    const key = `hero32-${char.race}-${weapon}-${weaponColor}-${helmColor || 'n'}-${shieldColor || 'n'}`;
    buildHeroTexture(this, key, {
      race: char.race,
      weapon,
      weaponColor,
      helmColor,
      shieldColor,
      legsColor,
    });
    return key;
  }

  private rebuildHeroSprite(): void {
    if (!this.player || !this.cb) return;
    this.player.setTexture(this.makeHeroTextureKey(this.cb.getCharacter()));
  }

  private spawnCampMobs(zone: ZoneDef, camp: MobCampDef): void {
    const cx = camp.tx * TILE_SIZE + 16;
    const cy = camp.ty * TILE_SIZE + 16;
    const rawMobLv = zone.baseEnemyLevel + camp.levelOffset;
    const mobLevel = zone.index < 6 ? Math.min(100, rawMobLv) : rawMobLv;

    camp.mobs.forEach((kind, idx) => {
      const ang = (idx * Math.PI * 2) / camp.mobs.length + 0.4;
      const ox = Math.cos(ang) * 34;
      const oy = Math.sin(ang) * 28;
      this.spawnEnemy(zone, kind, cx + ox, cy + oy, mobLevel, camp.id);
    });
  }

  private spawnZoneBoss(zone: ZoneDef): void {
    const bx = this.layout.bossSpawn.tx * TILE_SIZE + 16;
    const by = this.layout.bossSpawn.ty * TILE_SIZE + 16;
    this.spawnEnemy(zone, 'boss', bx, by, this.layout.bossLevel, null);
  }

  private spawnSuperDemonBoss(zone: ZoneDef): void {
    if (!this.layout.secretRoom) return;
    if (this.enemies.some((e) => e.kind === 'superboss')) return;
    const bx = this.layout.secretRoom.bossSpawn.tx * TILE_SIZE + 16;
    const by = this.layout.secretRoom.bossSpawn.ty * TILE_SIZE + 16;
    this.spawnEnemy(zone, 'superboss', bx, by, this.layout.secretRoom.bossLevel, null);
  }

  private spawnEdoMiniBoss(zone: ZoneDef): void {
    if (!this.layout.lateralMiniBoss || !this.isEdoUser()) return;
    if (this.enemies.some((e) => e.kind === 'miniboss_edo')) return;
    const ex = this.layout.lateralMiniBoss.tx * TILE_SIZE + 16;
    const ey = this.layout.lateralMiniBoss.ty * TILE_SIZE + 16;
    this.spawnEnemy(zone, 'miniboss_edo', ex, ey, this.layout.lateralMiniBoss.level, null);
  }

  private spawnEnemy(
    zone: ZoneDef,
    kind: 'melee' | 'ranged' | 'heavy' | 'boss' | 'superboss' | 'miniboss_edo',
    x: number,
    y: number,
    enemyLevel: number,
    campId: string | null
  ): void {
    const char = this.cb.getCharacter();
    const isAnyBoss = kind === 'boss' || kind === 'superboss' || kind === 'miniboss_edo';
    const isXenoBlood = kind === 'boss' && zone.index === 6;
    const key =
      kind === 'miniboss_edo'
        ? 'boss-edo'
        : kind === 'superboss'
          ? 'boss-super-demon'
          : kind === 'boss'
            ? `boss-z${zone.index}`
            : `mob-z${zone.index}-${kind}`;
    const sprite = this.enemyGroup.create(x, y, key) as Phaser.Physics.Arcade.Sprite;
    const scale =
      kind === 'superboss' || isXenoBlood
        ? 1.55
        : kind === 'miniboss_edo'
          ? 1.4
          : kind === 'boss'
            ? zone.index === 5
              ? 1.3
              : 1.35
            : kind === 'heavy'
              ? 1.32
              : 1.18;
    sprite.setScale(scale);
    sprite.setCollideWorldBounds(true);
    sprite.setDepth(isAnyBoss ? 11 : 9);

    // Scaling impegnativo calibrato su Liv. 1 -> 100, Super Re Lv.1000, XenoBlood Lv.1M ed EDO Lv.1B
    // Cresce fluidamente con ogni Prestigio + raddoppia x2 ogni 10 prestigi!
    const tierMult = this.stats.enemyTierMult;
    const prestigeSmooth = 1 + char.prestige * 0.45;
    const enemyPrestigeFactor = tierMult * prestigeSmooth;
    const cappedLv = Math.min(2500, enemyLevel);
    const lvlScale = 1 + (cappedLv - 1) * 0.24 + Math.pow(cappedLv, 1.48) * 0.045;
    const zoneScale = 1 + zone.index * 0.45;
    const power = lvlScale * zoneScale * enemyPrestigeFactor;

    const baseHp = kind === 'superboss' ? 620 : kind === 'boss' ? 420 : kind === 'heavy' ? 115 : kind === 'ranged' ? 62 : 78;
    const baseAtk = kind === 'superboss' ? 32 : kind === 'boss' ? 25 : kind === 'heavy' ? 18 : kind === 'ranged' ? 14 : 13;
    const baseSpd = kind === 'miniboss_edo' ? 128 : isXenoBlood || kind === 'superboss' ? 120 : kind === 'boss' ? 102 : kind === 'heavy' ? 76 : kind === 'ranged' ? 86 : 108;

    let maxHp = Math.round(baseHp * power);
    let atk = Math.round(baseAtk * Math.pow(lvlScale * zoneScale, 0.84) * enemyPrestigeFactor);

    if (isXenoBlood) {
      maxHp = Math.round(140_000_000 * enemyPrestigeFactor);
      atk = Math.round(240_000 * enemyPrestigeFactor);
    } else if (kind === 'miniboss_edo') {
      // Easter Egg EDO Lv.1B: 1 HP — muore in 1 colpo!
      maxHp = 1;
      atk = Math.round(900_000 * enemyPrestigeFactor);
    }

    const barW = isXenoBlood || kind === 'superboss' ? 92 : kind === 'miniboss_edo' ? 82 : kind === 'boss' ? 74 : 36;
    const hpBarBg = this.add.rectangle(x, y - 26, barW, 5, 0x090d16).setDepth(16);
    const hpBarFill = this.add
      .rectangle(
        x - barW / 2,
        y - 26,
        barW,
        5,
        kind === 'miniboss_edo'
          ? 0xfacc15
          : isXenoBlood
            ? 0xec4899
            : kind === 'superboss'
              ? 0x06b6d4
              : kind === 'boss'
                ? 0xf43f5e
                : 0xef4444
      )
      .setOrigin(0, 0.5)
      .setDepth(17);

    const levelLabel =
      kind === 'miniboss_edo'
        ? 'Lv.1B'
        : isXenoBlood
          ? 'Lv.1M'
          : `Lv.${formatNum(enemyLevel)}`;

    const lvlText = this.add
      .text(
        x,
        y - 34,
        kind === 'miniboss_edo'
          ? `🕶️ EDO ${levelLabel}`
          : isXenoBlood
            ? `🦙👑 ${levelLabel}`
            : kind === 'superboss'
              ? `🔥👑 ${levelLabel}`
              : kind === 'boss'
                ? `👑 ${levelLabel}`
                : levelLabel,
        {
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: isAnyBoss ? '10px' : '9px',
          fontStyle: 'bold',
          color:
            kind === 'miniboss_edo'
              ? '#FDE047'
              : isXenoBlood
                ? '#F472B6'
                : kind === 'superboss'
                  ? '#67E8F9'
                  : kind === 'boss'
                    ? '#FDE047'
                    : '#CBD5E1',
          stroke: '#070B14',
          strokeThickness: 3,
        }
      )
      .setOrigin(0.5)
      .setDepth(18);

    const name =
      kind === 'miniboss_edo'
        ? this.layout.lateralMiniBoss?.name || 'EDO'
        : kind === 'superboss'
          ? 'SUPER RE DEI DEMONI'
          : kind === 'boss'
            ? zone.bossName
            : kind === 'melee'
              ? zone.enemyNames[0]
              : kind === 'ranged'
                ? zone.enemyNames[1]
                : zone.enemyNames[2];

    const prestigeXpBoost = 1 + char.prestige * 0.24 + Math.floor(char.prestige / 10) * 0.65;
    let xpReward: number;
    let goldReward: number;
    if (kind === 'miniboss_edo') {
      xpReward = Math.round(280_000 * prestigeXpBoost);
      goldReward = Math.round(150_000 * (1 + char.prestige * 0.22));
    } else if (isXenoBlood) {
      xpReward = Math.round(65_000 * prestigeXpBoost);
      goldReward = Math.round(35_000 * (1 + char.prestige * 0.18));
    } else {
      const baseXp = kind === 'superboss' ? 1800 : kind === 'boss' ? 280 : kind === 'heavy' ? 68 : 42;
      xpReward = Math.round(baseXp * (1 + Math.min(250, enemyLevel) * 0.14) * prestigeXpBoost);
      goldReward = Math.round(
        (kind === 'superboss' ? 950 : kind === 'boss' ? 120 : kind === 'heavy' ? 24 : 14) *
          (1 + Math.min(250, enemyLevel) * 0.08 + char.prestige * 0.12)
      );
    }

    const entity: EnemyEntity = {
      sprite,
      hpBarBg,
      hpBarFill,
      lvlText,
      kind,
      campId,
      homeX: x,
      homeY: y,
      level: enemyLevel,
      levelLabel,
      name,
      hp: maxHp,
      maxHp,
      atk,
      speed: baseSpd,
      nextAttackAt: this.time.now + Phaser.Math.Between(600, 1400),
      nextSpecialAt: this.time.now + 2400,
      nextRegenAt: this.time.now + 1000,
      slowUntil: 0,
      armorUntil: 0,
      burnUntil: 0,
      burnTickAt: 0,
      burnDps: 0,
      dashUntil: 0,
      dashVx: 0,
      dashVy: 0,
      phase2: false,
      phase3: false,
      spiralAngle: 0,
      xpReward,
      goldReward,
    };

    sprite.setData('entity', entity);
    this.enemies.push(entity);
  }

  private isPointInSanctuary(x: number, y: number): boolean {
    const tx = Math.floor(x / TILE_SIZE);
    const ty = Math.floor(y / TILE_SIZE);
    return this.layout.grid[ty]?.[tx] === 4;
  }

  update(time: number, delta: number): void {
    if (!this.player || !this.cb || this.paused || this.dead) return;

    const inSanctuary = this.isPointInSanctuary(this.player.x, this.player.y);
    const regenRate = this.stats.hpRegenPerSec + (inSanctuary ? this.stats.maxHp * 0.14 : 0);
    if (this.hp > 0 && this.hp < this.stats.maxHp && regenRate > 0) {
      this.regenAccum += (regenRate * delta) / 1000;
      if (this.regenAccum >= 1) {
        const heal = Math.floor(this.regenAccum);
        this.regenAccum -= heal;
        this.hp = Math.min(this.stats.maxHp, this.hp + heal);
      }
    }

    this.handlePlayerMovement(time, delta);
    this.handlePlayerActions(time);
    this.updatePlayerOverlays();
    this.updateRespawns(time);
    this.updateEnemies(time, inSanctuary);
    this.updateEnemyProjectiles(time);
    this.updateWorldInteractions(time);
    this.updateDrops(time);

    if (time - this.lastHudPush > 90) {
      this.pushHud(time);
    }
  }

  private updatePlayerOverlays(): void {
    if (!this.player) return;
    const px = this.player.x;
    const py = this.player.y;

    if (this.playerHpBg && this.playerHpFill) {
      const ratio = Math.max(0, Math.min(1, this.hp / Math.max(1, this.stats.maxHp)));
      this.playerHpBg.setPosition(px, py - 28);
      this.playerHpFill.setPosition(px - 19, py - 28);
      this.playerHpFill.width = Math.max(0, 38 * ratio);
      const col = ratio <= 0.25 ? 0xef4444 : ratio <= 0.5 ? 0xfacc15 : 0x22c55e;
      this.playerHpFill.setFillStyle(col);
    }

    if (this.attackRangeRing) {
      this.attackRangeRing.setPosition(px, py);
      if (this.attackRangeRing.radius !== this.stats.attackRangePx) {
        this.attackRangeRing.setRadius(this.stats.attackRangePx);
      }
      const now = this.time.now;
      if (now - this.lastTargetCheckAt > 140) {
        this.lastTargetCheckAt = now;
        this.cachedHasTarget =
          this.findNearestTargetInRange(
            this.stats.attackRangePx,
            this.stats.weaponKind === 'arco'
          ) !== null;
        if (this.cachedHasTarget) {
          this.attackRangeRing.setStrokeStyle(1.5, 0xf87171, 0.36);
          this.attackRangeRing.setFillStyle(0xf87171, 0.04);
        } else {
          this.attackRangeRing.setStrokeStyle(1.2, 0x38bdf8, 0.2);
          this.attackRangeRing.setFillStyle(0x38bdf8, 0.025);
        }
      }
    }
  }

  private hasLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
    const dist = Phaser.Math.Distance.Between(x1, y1, x2, y2);
    const steps = Math.max(1, Math.ceil(dist / 16));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = x1 + (x2 - x1) * t;
      const sy = y1 + (y2 - y1) * t;
      const tx = Math.floor(sx / TILE_SIZE);
      const ty = Math.floor(sy / TILE_SIZE);
      if (this.layout.grid[ty]?.[tx] === 2) {
        return false;
      }
    }
    return true;
  }

  private findNearestTargetInRange(rangePx: number, requireLos: boolean): EnemyEntity | null {
    let nearest: EnemyEntity | null = null;
    let bestDist = rangePx;
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, e.sprite.x, e.sprite.y);
      if (d <= bestDist) {
        if (requireLos && !this.hasLineOfSight(this.player.x, this.player.y, e.sprite.x, e.sprite.y)) {
          continue;
        }
        bestDist = d;
        nearest = e;
      }
    }
    return nearest;
  }

  private handlePlayerMovement(time: number, delta: number): void {
    let mx = this.vInput.moveX;
    let my = this.vInput.moveY;
    if (this.keys.A.isDown || this.keys.LEFT.isDown) mx -= 1;
    if (this.keys.D.isDown || this.keys.RIGHT.isDown) mx += 1;
    if (this.keys.W.isDown || this.keys.UP.isDown) my -= 1;
    if (this.keys.S.isDown || this.keys.DOWN.isDown) my += 1;

    if (time < this.dashUntil) {
      this.player.setVelocity(this.dashVx, this.dashVy);
      return;
    }

    const len = Math.hypot(mx, my);
    if (len > 0.08) {
      const nx = mx / Math.max(1, len);
      const ny = my / Math.max(1, len);
      this.player.setVelocity(nx * this.stats.moveSpeed, ny * this.stats.moveSpeed);
      this.facingAngle = Math.atan2(ny, nx);
      this.player.setFlipX(nx < -0.1);
      this.walkPhase += delta * 0.018;
      this.player.setScale(1.25, 1.25 + Math.sin(this.walkPhase) * 0.08);
    } else {
      this.player.setVelocity(0, 0);
      this.player.setScale(1.25, 1.25);
    }
  }

  private handlePlayerActions(time: number): void {
    // Attacco automatico sempre attivo: colpisce il nemico più vicino entro il range esatto dell'arma
    if (time >= this.nextAttackAt) {
      const target = this.findNearestTargetInRange(
        this.stats.attackRangePx,
        this.stats.weaponKind === 'arco'
      );
      if (target) {
        const ang = Phaser.Math.Angle.Between(
          this.player.x,
          this.player.y,
          target.sprite.x,
          target.sprite.y
        );
        this.tryAttack(time, ang);
      }
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.Q) || this.vInput.skillPressed) {
      this.vInput.skillPressed = false;
      this.tryRacialSkill(time);
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.E) || this.vInput.potionPressed) {
      this.vInput.potionPressed = false;
      this.tryUsePotion();
    }
  }

  private updateRespawns(time: number): void {
    const zone = ZONES[this.zoneIdx];

    // Respawn campi mob
    for (const camp of this.camps) {
      if (camp.respawnAt > 0 && time >= camp.respawnAt) {
        camp.respawnAt = 0;
        const cx = camp.def.tx * TILE_SIZE + 16;
        const cy = camp.def.ty * TILE_SIZE + 16;
        // Evita spawn proprio in faccia se il player è sopra il centro, altrimenti spawna con effetto
        const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, cx, cy);
        if (dist < 64) {
          camp.respawnAt = time + 3000;
          continue;
        }
        const ring = this.add.circle(cx, cy, 12, 0x38bdf8, 0.25).setDepth(5);
        this.tweens.add({ targets: ring, radius: 44, alpha: 0, duration: 350, onComplete: () => ring.destroy() });
        this.spawnCampMobs(zone, camp.def);
      }
    }

    // Respawn Boss
    if (this.bossRespawnAt > 0) {
      const rem = Math.ceil((this.bossRespawnAt - time) / 1000);
      if (rem > 0) {
        this.bossAltarText?.setText(`👑 ${zone.bossName}\nRespawn: ${rem}s`);
      } else {
        this.bossRespawnAt = 0;
        this.bossAltarText?.setText('');
        this.spawnZoneBoss(zone);
        this.spawnFloatingText(
          this.layout.bossSpawn.tx * TILE_SIZE + 16,
          this.layout.bossSpawn.ty * TILE_SIZE - 10,
          `${zone.bossName} È TORNATO!`,
          '#F43F5E',
          13
        );
      }
    } else {
      this.bossAltarText?.setText('');
    }

    // Respawn Super Re dei Demoni (Stanza Segreta)
    if (this.secretRoomOpen && this.layout.secretRoom) {
      if (this.superBossRespawnAt > 0) {
        const rem = Math.ceil((this.superBossRespawnAt - time) / 1000);
        if (rem > 0) {
          this.superBossAltarText?.setText(`🔥 SUPER RE DEI DEMONI\nRespawn: ${rem}s`);
        } else {
          this.superBossRespawnAt = 0;
          this.superBossAltarText?.setText('');
          this.spawnSuperDemonBoss(zone);
          this.spawnFloatingText(
            this.layout.secretRoom.bossSpawn.tx * TILE_SIZE + 16,
            this.layout.secretRoom.bossSpawn.ty * TILE_SIZE - 12,
            '🔥 SUPER RE DEI DEMONI È TORNATO!',
            '#06B6D4',
            13
          );
        }
      } else {
        this.superBossAltarText?.setText('');
      }
    }

    // Respawn Mini-Boss laterale EDO (solo per utente 'edo')
    if (this.layout.lateralMiniBoss && this.isEdoUser()) {
      if (this.edoBossRespawnAt > 0) {
        const rem = Math.ceil((this.edoBossRespawnAt - time) / 1000);
        if (rem > 0) {
          this.edoBossAltarText?.setText(`🕶️ EDO\nRespawn: ${rem}s`);
        } else {
          this.edoBossRespawnAt = 0;
          this.edoBossAltarText?.setText('');
          this.spawnEdoMiniBoss(zone);
          this.spawnFloatingText(
            this.layout.lateralMiniBoss.tx * TILE_SIZE + 16,
            this.layout.lateralMiniBoss.ty * TILE_SIZE - 12,
            '🕶️ EDO È TORNATO!',
            '#FDE047',
            13
          );
        }
      } else {
        this.edoBossAltarText?.setText('');
      }
    }

    // Respawn forzieri
    for (const c of this.chests) {
      if (c.opened && c.respawnAt > 0 && time >= c.respawnAt) {
        c.opened = false;
        c.respawnAt = 0;
        c.sprite.setTexture('chest-closed');
      }
    }
  }

  private updateWorldInteractions(time: number): void {
    // Altare di cura
    if (this.shrineSprite && time >= this.shrineNextUseAt && this.hp < this.stats.maxHp) {
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, this.shrineSprite.x, this.shrineSprite.y);
      if (d < 36) {
        this.shrineNextUseAt = time + 12000;
        this.hp = this.stats.maxHp;
        sfx.heal();
        this.spawnFloatingText(this.shrineSprite.x, this.shrineSprite.y - 24, 'HP AL 100%!', '#4ADE80', 13);
      }
    }

    // Cartello storia della zona (interazione camminandoci vicino, con isteresi per non riaprirsi in loop)
    if (this.signpostSprite) {
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, this.signpostSprite.x, this.signpostSprite.y);
      if (d < 32 && !this.signpostNearLock && time >= this.signpostCooldownUntil) {
        this.signpostNearLock = true;
        this.signpostCooldownUntil = time + 1200;
        this.player.setVelocity(0, 0);
        this.cb.onSignpostRead(this.zoneIdx);
        return;
      } else if (d > 52) {
        this.signpostNearLock = false;
      }
    }

    // Forzieri
    for (const c of this.chests) {
      if (c.opened) continue;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, c.sprite.x, c.sprite.y);
      if (d < 36) {
        c.opened = true;
        c.respawnAt = time + CHEST_RESPAWN_MS;
        c.sprite.setTexture('chest-open');
        const char = this.cb.getCharacter();
        const gold = Math.round((24 + this.zoneIdx * 22) * (1 + char.prestige * 0.14));
        this.cb.onKillReward(0, gold, false);
        this.spawnFloatingText(c.sprite.x, c.sprite.y - 24, `+${formatNum(gold)}💰`, '#FACC15', 12);
        if (Math.random() < 0.45) {
          const item = generateRacialDrop({
            race: char.race,
            zoneIndex: this.zoneIdx,
            charLevel: Math.max(char.level, ZONES[this.zoneIdx].baseEnemyLevel),
            prestige: char.prestige,
            isBoss: false,
          });
          this.spawnLootDrop(c.sprite.x, c.sprite.y - 16, item);
        } else {
          sfx.loot(false);
        }
      }
    }

    // Portali tra regioni
    if (time < this.portalCooldownUntil) return;

    if (this.prevPortalSprite) {
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, this.prevPortalSprite.x, this.prevPortalSprite.y);
      if (d < 30) {
        this.portalCooldownUntil = time + 2000;
        this.cb.onPortalTravel(this.zoneIdx - 1);
        return;
      }
    }

    if (this.nextPortalSprite) {
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, this.nextPortalSprite.x, this.nextPortalSprite.y);
      if (d < 30) {
        if (this.isNextPortalUnlocked(this.cb.getCharacter())) {
          this.portalCooldownUntil = time + 2000;
          this.cb.onPortalTravel(this.zoneIdx + 1);
        } else {
          this.portalCooldownUntil = time + 1800;
          this.spawnFloatingText(this.player.x, this.player.y - 26, 'Sconfiggi prima il Boss!', '#FDA4AF', 11);
        }
      }
    }
  }

  private getAimAngle(): number {
    let nearest: EnemyEntity | null = null;
    let bestDist = 250;
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, e.sprite.x, e.sprite.y);
      if (d < bestDist) {
        bestDist = d;
        nearest = e;
      }
    }
    if (nearest) {
      return Phaser.Math.Angle.Between(this.player.x, this.player.y, nearest.sprite.x, nearest.sprite.y);
    }
    return this.facingAngle;
  }

  private rollPlayerDamage(mult = 1): { dmg: number; crit: boolean } {
    const crit = Math.random() * 100 < this.stats.critPct;
    const elemBoost = 1 + this.stats.elementalDmgPct / 100;
    const raw = this.stats.atk * mult * elemBoost * (0.9 + Math.random() * 0.2) * (crit ? 1.75 : 1);
    return { dmg: Math.max(1, Math.round(raw)), crit };
  }

  private tryAttack(time: number, forcedAngle?: number): void {
    if (time < this.nextAttackAt) return;
    this.nextAttackAt = time + this.stats.attackCooldownMs;

    const angle = forcedAngle !== undefined ? forcedAngle : this.getAimAngle();
    this.facingAngle = angle;
    this.player.setFlipX(Math.cos(angle) < -0.1);
    const weapon = this.stats.weaponKind;
    const char = this.cb.getCharacter();
    const wColor = char.equipment.arma ? RARITIES[char.equipment.arma.rarity].colorInt : 0xfacc15;

    if (weapon === 'arco') {
      sfx.bow();
      const { dmg, crit } = this.rollPlayerDamage(0.92);
      this.spawnHeroProjectile(angle, 440, dmg, crit, false, wColor);
      return;
    }

    if (weapon === 'falce') {
      sfx.scythe();
      const arc = this.add.arc(this.player.x, this.player.y, 68, Phaser.Math.RadToDeg(angle) - 120, Phaser.Math.RadToDeg(angle) + 120, false, wColor, 0.32);
      arc.setStrokeStyle(3, wColor, 0.9);
      arc.setDepth(13);
      this.tweens.add({ targets: arc, alpha: 0, scale: 1.15, duration: 170, onComplete: () => arc.destroy() });

      for (const e of [...this.enemies]) {
        if (e.hp <= 0) continue;
        const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, e.sprite.x, e.sprite.y);
        if (d <= 82) {
          const { dmg, crit } = this.rollPlayerDamage(1.22);
          const dealt = this.damageEnemy(e, dmg, crit);
          const leech = Math.max(1, Math.round(dealt * 0.04));
          this.hp = Math.min(this.stats.maxHp, this.hp + leech);
        }
      }
      return;
    }

    // Spada: combo 3 colpi
    this.swordComboStep = (this.swordComboStep + 1) % 3;
    const heavy = this.swordComboStep === 0;
    sfx.slash();
    const sx = this.player.x + Math.cos(angle) * (heavy ? 36 : 30);
    const sy = this.player.y + Math.sin(angle) * (heavy ? 36 : 30);
    const slash = this.add.arc(
      sx,
      sy,
      heavy ? 46 : 34,
      Phaser.Math.RadToDeg(angle) - (heavy ? 85 : 65),
      Phaser.Math.RadToDeg(angle) + (heavy ? 85 : 65),
      false,
      heavy ? 0xfacc15 : wColor,
      0.38
    );
    slash.setStrokeStyle(3, 0xffffff, 0.9);
    slash.setDepth(13);
    this.tweens.add({ targets: slash, alpha: 0, scale: 1.2, duration: 140, onComplete: () => slash.destroy() });

    for (const e of [...this.enemies]) {
      if (e.hp <= 0) continue;
      const d = Phaser.Math.Distance.Between(sx, sy, e.sprite.x, e.sprite.y);
      if (d <= (heavy ? 62 : 52)) {
        const { dmg, crit } = this.rollPlayerDamage(heavy ? 1.4 : 1.05);
        this.damageEnemy(e, dmg, crit || heavy);
      }
    }
  }

  private spawnHeroProjectile(
    angle: number,
    speed: number,
    dmg: number,
    crit: boolean,
    pierce: boolean,
    tint: number
  ): void {
    const p = this.heroProjectiles.create(
      this.player.x + Math.cos(angle) * 16,
      this.player.y + Math.sin(angle) * 16,
      'proj-hero'
    ) as Phaser.Physics.Arcade.Sprite;
    p.setScale(1.4);
    p.setTint(tint);
    p.setRotation(angle);
    p.setDepth(12);
    p.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    p.setData('dmg', dmg);
    p.setData('crit', crit);
    p.setData('pierce', pierce);
    this.time.delayedCall(1200, () => {
      if (p.active) p.destroy();
    });
  }

  private tryDash(time: number): void {
    if (time < this.nextDashAt) return;
    this.nextDashAt = time + this.stats.dashCooldownMs;
    this.dashUntil = time + 185;
    this.invulnUntil = Math.max(this.invulnUntil, time + 300);
    const speed = this.stats.moveSpeed * 2.55;
    this.dashVx = Math.cos(this.facingAngle) * speed;
    this.dashVy = Math.sin(this.facingAngle) * speed;
    sfx.dash();

    const ghost = this.add.sprite(this.player.x, this.player.y, this.player.texture.key).setScale(1.25).setAlpha(0.55).setTint(0x38bdf8);
    this.tweens.add({ targets: ghost, alpha: 0, duration: 220, onComplete: () => ghost.destroy() });
  }

  private tryRacialSkill(time: number): void {
    if (time < this.nextSkillAt) return;
    this.nextSkillAt = time + this.stats.skillCooldownMs;
    sfx.skill();

    const char = this.cb.getCharacter();
    const race = char.race;
    const pMult = this.stats.skillPowerMult;
    const color = RACES[race].primaryColor;

    this.spawnFloatingText(this.player.x, this.player.y - 30, RACES[race].skillName.toUpperCase(), RACES[race].accentHex, 11);

    if (race === 'umano') {
      const heal = Math.round(this.stats.maxHp * 0.32);
      this.hp = Math.min(this.stats.maxHp, this.hp + heal);
      this.spawnFloatingText(this.player.x, this.player.y - 16, `+${formatNum(heal)} HP`, '#4ADE80', 12);
      this.radialWave(135, 1.85 * pMult, color);
    } else if (race === 'nano') {
      this.stoneShieldUntil = time + 4000;
      this.cameras.main.shake(160, 0.008);
      this.radialWave(150, 2.35 * pMult, color);
    } else if (race === 'elfo') {
      const baseAngle = this.getAimAngle();
      for (let i = -3; i <= 3; i++) {
        const a = baseAngle + i * 0.14;
        const { dmg } = this.rollPlayerDamage(1.35 * pMult);
        this.spawnHeroProjectile(a, 470, Math.round(dmg * 1.25), true, true, 0x4ade80);
      }
    } else if (race === 'robot') {
      this.radialWave(185, 2.1 * pMult, 0x06b6d4, (e) => {
        e.slowUntil = time + 3600;
      });
    } else if (race === 'dragonoide') {
      this.cameras.main.shake(150, 0.008);
      this.radialWave(170, 2.65 * pMult, 0xef4444, (e) => {
        e.burnUntil = time + 4000;
        e.burnTickAt = time + 500;
        e.burnDps = Math.max(5, Math.round(this.stats.atk * 0.48 * pMult));
      });
    }
  }

  private radialWave(radius: number, dmgMult: number, color: number, onHit?: (e: EnemyEntity) => void): void {
    const ring = this.add.circle(this.player.x, this.player.y, 18, color, 0.28).setDepth(13);
    ring.setStrokeStyle(3, color, 0.95);
    this.tweens.add({ targets: ring, radius, alpha: 0, duration: 280, onComplete: () => ring.destroy() });

    for (const e of [...this.enemies]) {
      if (e.hp <= 0) continue;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, e.sprite.x, e.sprite.y);
      if (d <= radius + 18) {
        const { dmg, crit } = this.rollPlayerDamage(dmgMult);
        this.damageEnemy(e, dmg, crit);
        if (onHit) onHit(e);
      }
    }
  }

  private tryUsePotion(): void {
    if (this.hp >= this.stats.maxHp) return;
    if (!this.cb.onPotionUsed()) return;
    const heal = Math.round(this.stats.maxHp * 0.48);
    this.hp = Math.min(this.stats.maxHp, this.hp + heal);
    sfx.heal();
    this.spawnFloatingText(this.player.x, this.player.y - 24, `+${formatNum(heal)} HP`, '#4ADE80', 13);
  }

  private updateEnemies(time: number, playerInSanctuary: boolean): void {
    for (const e of [...this.enemies]) {
      if (e.hp <= 0) continue;

      if (time < e.burnUntil && time >= e.burnTickAt) {
        e.burnTickAt = time + 500;
        this.damageEnemy(e, e.burnDps, false, '#FB923C');
        if (e.hp <= 0) continue;
      }

      // Rigenerazione continua 1% HP al secondo per TUTTI i Boss (escluso EDO 1HP)!
      if ((e.kind === 'boss' || e.kind === 'superboss') && e.hp > 0 && e.hp < e.maxHp && time >= e.nextRegenAt) {
        e.nextRegenAt = time + 1000;
        const regen = Math.max(1, Math.round(e.maxHp * 0.01));
        e.hp = Math.min(e.maxHp, e.hp + regen);
        this.spawnFloatingText(e.sprite.x, e.sprite.y - 36, `+${formatNum(regen)}`, '#4ADE80', 10);
      }

      const distToPlayer = Phaser.Math.Distance.Between(e.sprite.x, e.sprite.y, this.player.x, this.player.y);
      const distToHome = Phaser.Math.Distance.Between(e.sprite.x, e.sprite.y, e.homeX, e.homeY);
      const isBossLike = e.kind === 'boss' || e.kind === 'superboss' || e.kind === 'miniboss_edo';
      const aggroRadius = e.kind === 'superboss' || e.kind === 'miniboss_edo' ? 320 : e.kind === 'boss' ? 300 : 230;
      const leashRadius = e.kind === 'miniboss_edo' ? 250 : e.kind === 'superboss' ? 350 : e.kind === 'boss' ? 340 : 310;

      // Ritorna al campo se player è nel Santuario o troppo lontano
      if (playerInSanctuary || (distToPlayer > aggroRadius && distToHome > 24) || distToHome > leashRadius) {
        if (distToHome > 16) {
          const backAngle = Phaser.Math.Angle.Between(e.sprite.x, e.sprite.y, e.homeX, e.homeY);
          e.sprite.setVelocity(Math.cos(backAngle) * e.speed * 0.85, Math.sin(backAngle) * e.speed * 0.85);
        } else {
          e.sprite.setVelocity(0, 0);
          if (isBossLike && e.hp < e.maxHp) {
            e.hp = Math.min(e.maxHp, e.hp + Math.ceil(e.maxHp * 0.005));
          }
        }
      } else if (distToPlayer <= aggroRadius) {
        const angle = Phaser.Math.Angle.Between(e.sprite.x, e.sprite.y, this.player.x, this.player.y);
        const slowMult = time < e.slowUntil ? 0.45 : 1;

        if (time < e.dashUntil) {
          e.sprite.setVelocity(e.dashVx, e.dashVy);
          if (distToPlayer < 40) this.damagePlayer(Math.round(e.atk * 1.25), e.level, time, isBossLike);
        } else if (isBossLike) {
          this.updateBossBehavior(e, time, angle, distToPlayer, slowMult);
        } else if (e.kind === 'ranged') {
          if (distToPlayer > 195) {
            e.sprite.setVelocity(Math.cos(angle) * e.speed * slowMult, Math.sin(angle) * e.speed * slowMult);
          } else if (distToPlayer < 105) {
            e.sprite.setVelocity(-Math.cos(angle) * e.speed * 0.7 * slowMult, -Math.sin(angle) * e.speed * 0.7 * slowMult);
          } else {
            e.sprite.setVelocity(0, 0);
          }
          if (time >= e.nextAttackAt) {
            e.nextAttackAt = time + 1550;
            this.fireEnemyProjectile(e.sprite.x, e.sprite.y, angle, 240, e.atk, e.level);
          }
        } else {
          e.sprite.setVelocity(Math.cos(angle) * e.speed * slowMult, Math.sin(angle) * e.speed * slowMult);
          if (distToPlayer < 32 && time >= e.nextAttackAt) {
            e.nextAttackAt = time + 900;
            this.damagePlayer(e.atk, e.level, time);
          }
        }
      } else {
        e.sprite.setVelocity(0, 0);
      }

      const offY =
        e.kind === 'superboss' || (e.kind === 'boss' && this.zoneIdx === 6)
          ? 54
          : e.kind === 'boss' || e.kind === 'miniboss_edo'
            ? 42
            : 24;
      e.hpBarBg.setPosition(e.sprite.x, e.sprite.y - offY);
      const bw = e.hpBarBg.width;
      e.hpBarFill.setPosition(e.sprite.x - bw / 2, e.sprite.y - offY);
      e.hpBarFill.width = Math.max(0, bw * (e.hp / e.maxHp));
      e.lvlText.setPosition(e.sprite.x, e.sprite.y - offY - 9);
    }
  }

  /**
   * 6 BOSS CON PATTERN COMPLETAMENTE DIVERSI!
   */
  private updateBossBehavior(
    e: EnemyEntity,
    time: number,
    angle: number,
    dist: number,
    slowMult: number
  ): void {
    const enraged = e.hp < e.maxHp * 0.5;
    if (enraged && !e.phase2) {
      e.phase2 = true;
      this.cameras.main.shake(180, 0.008);
      this.spawnFloatingText(e.sprite.x, e.sprite.y - 52, 'FASE 2!', '#F43F5E', 14);
    }

    const spd = e.speed * (enraged ? 1.22 : 1) * slowMult;
    e.sprite.setVelocity(Math.cos(angle) * spd, Math.sin(angle) * spd);
    if (dist < 42) this.damagePlayer(e.atk, e.level, time, true);

    if (time < e.nextSpecialAt) return;

    if (e.kind === 'miniboss_edo') {
      // MINI-BOSS SEGRETO LATERALE — EDO (Lv. 1B — solo utente 'edo'!)
      if (!e.phase3 && e.hp < e.maxHp * 0.35) {
        e.phase3 = true;
        e.sprite.setTint(0xfef08a);
        this.cameras.main.shake(260, 0.012);
        this.spawnFloatingText(e.sprite.x, e.sprite.y - 52, '🕶️ EDO OVERCLOCK!', '#FACC15', 14);
      }
      e.nextSpecialAt = time + (e.phase3 ? 1100 : enraged ? 1500 : 1900);
      e.spiralAngle += 0.52;

      // Glitch-teletrasporto dentro l'Alcova Ovest (tx 3..9, ty 13..19)
      if (enraged && Math.random() < 0.45) {
        const tx = Phaser.Math.Clamp(this.player.x + Phaser.Math.Between(-90, 90), 3 * TILE_SIZE, 9 * TILE_SIZE);
        const ty = Phaser.Math.Clamp(this.player.y + Phaser.Math.Between(-90, 90), 13 * TILE_SIZE, 19 * TILE_SIZE);
        e.sprite.setPosition(tx, ty);
      }

      // Croci Matrix oro & ciano
      const rays = e.phase3 ? 12 : enraged ? 8 : 6;
      for (let i = 0; i < rays; i++) {
        const a = e.spiralAngle + (i * Math.PI * 2) / rays;
        this.fireEnemyProjectile(e.sprite.x, e.sprite.y, a, 290, e.atk, e.level, i % 2 === 0 ? 0xfacc15 : 0x06b6d4);
      }
      for (let m = 0; m < (e.phase3 ? 3 : 2); m++) {
        this.telegraphedCircleBlast(
          this.player.x + Phaser.Math.Between(-75, 75),
          this.player.y + Phaser.Math.Between(-75, 75),
          46,
          0xfacc15,
          500,
          Math.round(e.atk * 1.4),
          e.level
        );
      }
      return;
    }

    if (e.kind === 'boss' && this.zoneIdx === 6) {
      // BOSS SUPREMO ZONA 7 — XENOBLOOD (Lv. 1M, Sovrano Lama Cosmico!)
      if (!e.phase3 && e.hp < e.maxHp * 0.35) {
        e.phase3 = true;
        e.sprite.setTint(0xf472b6);
        this.cameras.main.shake(300, 0.014);
        this.spawnFloatingText(e.sprite.x, e.sprite.y - 60, '🦙 FURIA XENOBLOOD!', '#EC4899', 15);
      }
      e.nextSpecialAt = time + (e.phase3 ? 1200 : enraged ? 1600 : 2050);
      e.spiralAngle += 0.44;

      // Carica supersonica Lama + ventaglio di sputi al plasma XenoBlood!
      if (Math.random() < 0.38) {
        e.dashUntil = time + 320;
        e.dashVx = Math.cos(angle) * 350;
        e.dashVy = Math.sin(angle) * 350;
      }
      const fan = e.phase3 ? 4 : enraged ? 3 : 2;
      for (let i = -fan; i <= fan; i++) {
        this.fireEnemyProjectile(e.sprite.x, e.sprite.y, angle + i * 0.14, 290, e.atk, e.level, i % 2 === 0 ? 0xf43f5e : 0x06b6d4);
      }
      // Meteore di Sangue Xeno
      for (let m = 0; m < (e.phase3 ? 4 : 2); m++) {
        this.telegraphedCircleBlast(
          this.player.x + Phaser.Math.Between(-95, 95),
          this.player.y + Phaser.Math.Between(-95, 95),
          52,
          m % 2 === 0 ? 0xec4899 : 0x06b6d4,
          520,
          Math.round(e.atk * 1.45),
          e.level
        );
      }
      return;
    }

    if (e.kind === 'superboss') {
      // SUPERBOSS SEGRETO — SUPER RE DEI DEMONI (Lv. 1000 — 3 FASI COSMICHE!)
      if (!e.phase3 && e.hp < e.maxHp * 0.35) {
        e.phase3 = true;
        e.sprite.setTint(0x67e8f9);
        this.cameras.main.shake(320, 0.014);
        this.spawnFloatingText(e.sprite.x, e.sprite.y - 62, '⚡ ECLISSI SUPREMA — FASE 3!', '#06B6D4', 15);
      }

      e.nextSpecialAt = time + (e.phase3 ? 1150 : enraged ? 1550 : 1950);
      e.spiralAngle += 0.48;

      // Teletrasporto tattico dentro la Stanza Segreta (righe 3..10)
      if (enraged && Math.random() < (e.phase3 ? 0.55 : 0.3)) {
        const tx = Phaser.Math.Clamp(this.player.x + Phaser.Math.Between(-140, 140), 11 * TILE_SIZE, 27 * TILE_SIZE);
        const ty = Phaser.Math.Clamp(this.player.y + Phaser.Math.Between(-90, 90), 3 * TILE_SIZE, 10 * TILE_SIZE);
        e.sprite.setPosition(tx, ty);
      }

      // Doppia spirale contro-rotante Xeno-Ciano + Cremisi
      const bolts = e.phase3 ? 12 : enraged ? 8 : 6;
      for (let i = 0; i < bolts; i++) {
        const a1 = e.spiralAngle + (i * Math.PI * 2) / bolts;
        this.fireEnemyProjectile(e.sprite.x, e.sprite.y, a1, 285, e.atk, e.level, i % 2 === 0 ? 0x06b6d4 : 0xf43f5e);
      }
      if (e.phase3) {
        for (let i = 0; i < 6; i++) {
          const a2 = -e.spiralAngle * 1.3 + (i * Math.PI * 2) / 6;
          this.fireEnemyProjectile(e.sprite.x, e.sprite.y, a2, 230, e.atk, e.level, 0xfacc15);
        }
      }

      // Pioggia di meteore abissali
      const meteors = e.phase3 ? 4 : enraged ? 3 : 2;
      for (let m = 0; m < meteors; m++) {
        this.telegraphedCircleBlast(
          this.player.x + Phaser.Math.Between(-95, 95),
          this.player.y + Phaser.Math.Between(-95, 95),
          52,
          m % 2 === 0 ? 0x06b6d4 : 0xf43f5e,
          520,
          Math.round(e.atk * 1.45),
          e.level
        );
      }
      return;
    }

    if (this.zoneIdx === 0) {
      // BOSS 0 — Cavaliere dell'Eclissi: Carica telegrafata + fendente a croce
      e.nextSpecialAt = time + (enraged ? 2100 : 2800);
      const tx = this.player.x;
      const ty = this.player.y;
      const line = this.add.line(0, 0, e.sprite.x, e.sprite.y, tx, ty, 0xf43f5e, 0.65).setOrigin(0, 0).setLineWidth(4).setDepth(7);
      this.time.delayedCall(450, () => {
        line.destroy();
        if (e.hp <= 0 || this.dead) return;
        const a = Phaser.Math.Angle.Between(e.sprite.x, e.sprite.y, tx, ty);
        e.dashUntil = this.time.now + 360;
        e.dashVx = Math.cos(a) * 320;
        e.dashVy = Math.sin(a) * 320;
        for (let i = 0; i < 4; i++) {
          this.fireEnemyProjectile(e.sprite.x, e.sprite.y, a + (i * Math.PI) / 2, 220, e.atk, e.level);
        }
      });
    } else if (this.zoneIdx === 1) {
      // BOSS 1 — Custode delle Radici: Radici esplosive sotto al giocatore + spirale spine
      e.nextSpecialAt = time + (enraged ? 1850 : 2500);
      for (let k = 0; k < (enraged ? 3 : 2); k++) {
        this.telegraphedCircleBlast(
          this.player.x + Phaser.Math.Between(-50, 50),
          this.player.y + Phaser.Math.Between(-50, 50),
          44,
          0x22c55e,
          560,
          Math.round(e.atk * 1.2),
          e.level
        );
      }
      e.spiralAngle += 0.45;
      for (let i = 0; i < 6; i++) {
        this.fireEnemyProjectile(e.sprite.x, e.sprite.y, e.spiralAngle + (i * Math.PI) / 3, 210, e.atk, e.level, 0x4ade80);
      }
    } else if (this.zoneIdx === 2) {
      // BOSS 2 — Golem d'Ossidiana: Onda sismica ampia + Corazza d'ossidiana temporanea
      e.nextSpecialAt = time + (enraged ? 2300 : 3000);
      e.armorUntil = time + 2500;
      this.spawnFloatingText(e.sprite.x, e.sprite.y - 46, 'SCHIANTO SISMICO!', '#F97316', 12);
      this.telegraphedCircleBlast(e.sprite.x, e.sprite.y, 128, 0xf97316, 620, Math.round(e.atk * 1.45), e.level);
    } else if (this.zoneIdx === 3) {
      // BOSS 3 — Nucleo MK-IX: Croci di plasma rotanti + raffica veloce
      e.nextSpecialAt = time + (enraged ? 1350 : 1850);
      e.spiralAngle += 0.32;
      const rays = enraged ? 8 : 4;
      for (let i = 0; i < rays; i++) {
        const a = e.spiralAngle + (i * Math.PI * 2) / rays;
        this.fireEnemyProjectile(e.sprite.x, e.sprite.y, a, 265, e.atk, e.level, 0x22d3ee);
      }
    } else if (this.zoneIdx === 4) {
      // BOSS 4 — Wyrm delle Braci: Soffio di fuoco a cono + Meteoriti di lava
      e.nextSpecialAt = time + (enraged ? 1900 : 2500);
      for (let i = -2; i <= 2; i++) {
        this.fireEnemyProjectile(e.sprite.x, e.sprite.y, angle + i * 0.16, 255, e.atk, e.level, 0xf97316);
      }
      for (let m = 0; m < (enraged ? 4 : 3); m++) {
        this.telegraphedCircleBlast(
          this.player.x + Phaser.Math.Between(-90, 90),
          this.player.y + Phaser.Math.Between(-90, 90),
          46,
          0xef4444,
          600,
          Math.round(e.atk * 1.35),
          e.level
        );
      }
    } else {
      // BOSS 5 — IL RE DEI DEMONI (3 FASI UNICHE!)
      if (!e.phase3 && e.hp < e.maxHp * 0.35) {
        e.phase3 = true;
        e.sprite.setTint(0xfca5a5);
        this.cameras.main.shake(260, 0.012);
        this.spawnFloatingText(e.sprite.x, e.sprite.y - 56, 'FASE 3 — FURIA SUPREMA!', '#F43F5E', 15);
      }

      e.nextSpecialAt = time + (e.phase3 ? 1500 : enraged ? 1950 : 2400);
      e.spiralAngle += 0.4;

      // Evoca Imp in Fase 2 se ce ne sono pochi
      const minionsAlive = this.enemies.filter((x) => x.kind !== 'boss' && x.campId === null).length;
      if (enraged && minionsAlive < 2) {
        this.spawnFloatingText(e.sprite.x, e.sprite.y - 46, 'EVOCAZIONE IMP!', '#C084FC', 12);
        this.spawnEnemy(ZONES[5], 'melee', e.sprite.x - 65, e.sprite.y + 30, Math.max(88, e.level - 6), null);
        this.spawnEnemy(ZONES[5], 'ranged', e.sprite.x + 65, e.sprite.y + 30, Math.max(88, e.level - 6), null);
      }

      // Fase 3: teletrasporto (dentro la Sala del Trono righe 15..23) + doppia spirale + pilastri abissali
      if (e.phase3 && Math.random() < 0.45) {
        const tx = Phaser.Math.Clamp(this.player.x + Phaser.Math.Between(-130, 130), 11 * TILE_SIZE, 27 * TILE_SIZE);
        const ty = Phaser.Math.Clamp(this.player.y + Phaser.Math.Between(-110, 110), 15 * TILE_SIZE, 23 * TILE_SIZE);
        e.sprite.setPosition(tx, ty);
      }

      const bolts = e.phase3 ? 10 : enraged ? 7 : 5;
      for (let i = 0; i < bolts; i++) {
        this.fireEnemyProjectile(e.sprite.x, e.sprite.y, e.spiralAngle + (i * Math.PI * 2) / bolts, 250, e.atk, e.level, 0xf43f5e);
      }
      this.telegraphedCircleBlast(this.player.x, this.player.y, 48, 0xf43f5e, 540, Math.round(e.atk * 1.4), e.level);
    }
  }

  private telegraphedCircleBlast(
    x: number,
    y: number,
    radius: number,
    color: number,
    delayMs: number,
    dmg: number,
    attackerLevel: number
  ): void {
    const warn = this.add.circle(x, y, radius, color, 0.16).setDepth(6);
    warn.setStrokeStyle(2, color, 0.9);
    this.tweens.add({
      targets: warn,
      alpha: 0.42,
      duration: delayMs,
      onComplete: () => {
        warn.destroy();
        if (this.dead) return;
        const burst = this.add.circle(x, y, radius, color, 0.55).setDepth(13);
        this.tweens.add({ targets: burst, alpha: 0, scale: 1.15, duration: 180, onComplete: () => burst.destroy() });
        const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, x, y);
        if (d <= radius) {
          this.damagePlayer(dmg, attackerLevel, this.time.now, true);
        }
      },
    });
  }

  private fireEnemyProjectile(
    x: number,
    y: number,
    angle: number,
    speed: number,
    atk: number,
    level: number,
    tint?: number,
    isBossSource = false
  ): void {
    const p = this.enemyProjectiles.create(x, y, 'proj-enemy') as Phaser.Physics.Arcade.Sprite;
    p.setScale(1.15);
    if (tint) p.setTint(tint);
    p.setDepth(12);
    p.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    p.setData('atk', atk);
    p.setData('level', level);
    p.setData('isBoss', isBossSource || level >= 1000 || Boolean(tint));
    this.time.delayedCall(2200, () => {
      if (p.active) p.destroy();
    });
  }

  private updateEnemyProjectiles(time: number): void {
    this.enemyProjectiles.children.each((obj) => {
      const p = obj as Phaser.Physics.Arcade.Sprite;
      if (!p.active) return true;
      const d = Phaser.Math.Distance.Between(p.x, p.y, this.player.x, this.player.y);
      if (d < 18) {
        const atk = (p.getData('atk') as number) || 10;
        const lvl = (p.getData('level') as number) || 1;
        const isBoss = Boolean(p.getData('isBoss'));
        p.destroy();
        this.damagePlayer(atk, lvl, time, isBoss);
      }
      return true;
    });
  }

  private damageEnemy(e: EnemyEntity, rawDmg: number, crit: boolean, overrideColor?: string): number {
    if (e.hp <= 0) return 0;

    // Penalità differenza livello: se il nemico è di livello molto più alto, subisce meno danni (con cap sensato per Lv.1000)
    const playerLvl = this.cb.getCharacter().level;
    const gap = Math.min(60, Math.max(0, e.level - (playerLvl + 3)));
    const levelMitigation = 1 / (1 + gap * 0.13);
    const armorMult = this.time.now < e.armorUntil ? 0.5 : 1;
    const dmg = Math.max(1, Math.round(rawDmg * levelMitigation * armorMult));

    e.hp = Math.max(0, e.hp - dmg);
    sfx.hit(crit);

    if (this.stats.lifestealPct > 0 && this.hp < this.stats.maxHp) {
      const leech = Math.max(1, Math.round((dmg * this.stats.lifestealPct) / 100));
      this.hp = Math.min(this.stats.maxHp, this.hp + leech);
    }

    e.sprite.setTintFill(0xffffff);
    this.time.delayedCall(65, () => {
      if (e.sprite.active) {
        if (e.phase3) e.sprite.setTint(0xfca5a5);
        else e.sprite.clearTint();
      }
    });

    const color = overrideColor || (gap >= 5 ? '#94A3B8' : crit ? '#FACC15' : '#FFFFFF');
    this.spawnFloatingText(
      e.sprite.x + Phaser.Math.Between(-10, 10),
      e.sprite.y - 20,
      crit ? `${formatNum(dmg)}!` : formatNum(dmg),
      color,
      crit ? 14 : 11
    );

    if (e.hp <= 0) {
      this.killEnemy(e);
    }
    return dmg;
  }

  private killEnemy(e: EnemyEntity): void {
    const x = e.sprite.x;
    const y = e.sprite.y;
    const isSuperBoss = e.kind === 'superboss';
    const isEdoBoss = e.kind === 'miniboss_edo';
    const isXenoBlood = e.kind === 'boss' && this.zoneIdx === 6;
    const isBoss = e.kind === 'boss' || isSuperBoss || isEdoBoss;

    for (let i = 0; i < (isSuperBoss || isXenoBlood || isEdoBoss ? 24 : isBoss ? 14 : 6); i++) {
      const dot = this.add
        .sprite(x, y, 'px-dot')
        .setTint(isEdoBoss ? 0xfacc15 : isXenoBlood ? 0xec4899 : isSuperBoss ? 0x06b6d4 : isBoss ? 0xf43f5e : 0xfacc15)
        .setDepth(14);
      const a = Math.random() * Math.PI * 2;
      const dist = Phaser.Math.Between(16, isSuperBoss || isXenoBlood || isEdoBoss ? 88 : isBoss ? 62 : 30);
      this.tweens.add({
        targets: dot,
        x: x + Math.cos(a) * dist,
        y: y + Math.sin(a) * dist,
        alpha: 0,
        duration: 280,
        onComplete: () => dot.destroy(),
      });
    }

    e.sprite.destroy();
    e.hpBarBg.destroy();
    e.hpBarFill.destroy();
    e.lvlText.destroy();
    this.enemies = this.enemies.filter((item) => item !== e);

    this.cb.onKillReward(e.xpReward, e.goldReward, isBoss);

    // Drop rate: EDO -> 4 Xeno garantiti; XenoBlood -> 4 Mitico/Xeno (60% Xeno); Super Re -> 3 Mitico/Xeno (40% Xeno)
    if (isEdoBoss) {
      const char = this.cb.getCharacter();
      for (let d = 0; d < 4; d++) {
        const item = generateRacialDrop({
          race: char.race,
          zoneIndex: 5,
          charLevel: Math.max(char.level, 100),
          prestige: char.prestige,
          isBoss: true,
          forcedRarity: 'xeno',
        });
        this.spawnLootDrop(x + (d - 1.5) * 26, y + (d % 2 === 0 ? -12 : 12), item);
      }
    } else if (isXenoBlood) {
      const char = this.cb.getCharacter();
      for (let d = 0; d < 4; d++) {
        const forcedRarity = Math.random() < 0.6 ? 'xeno' : 'mitico';
        const item = generateRacialDrop({
          race: char.race,
          zoneIndex: 5,
          charLevel: Math.max(char.level, 100),
          prestige: char.prestige,
          isBoss: true,
          forcedRarity,
        });
        this.spawnLootDrop(x + (d - 1.5) * 26, y + (d % 2 === 0 ? -12 : 12), item);
      }
    } else if (isSuperBoss) {
      const char = this.cb.getCharacter();
      for (let d = 0; d < 3; d++) {
        const forcedRarity = Math.random() < 0.4 ? 'xeno' : 'mitico';
        const item = generateRacialDrop({
          race: char.race,
          zoneIndex: 5,
          charLevel: Math.max(char.level, 100),
          prestige: char.prestige,
          isBoss: true,
          forcedRarity,
        });
        this.spawnLootDrop(x + (d - 1) * 28, y + (d === 1 ? -14 : 10), item);
      }
    } else {
      // Drop rate ribilanciato: 12% mob normali, 22% pesanti, 100% Boss (22% 2° oggetto)
      const dropChance = isBoss ? 1.0 : e.kind === 'heavy' ? 0.22 : 0.12;
      if (Math.random() <= dropChance) {
        const char = this.cb.getCharacter();
        const item = generateRacialDrop({
          race: char.race,
          zoneIndex: Math.min(5, this.zoneIdx),
          charLevel: Math.max(char.level, Math.min(100, e.level)),
          prestige: char.prestige,
          isBoss,
        });
        this.spawnLootDrop(x, y, item);

        if (isBoss && Math.random() < 0.22) {
          const extra = generateRacialDrop({
            race: char.race,
            zoneIndex: Math.min(5, this.zoneIdx),
            charLevel: Math.max(char.level, Math.min(100, e.level)),
            prestige: char.prestige,
            isBoss: true,
          });
          this.spawnLootDrop(x + 26, y + 10, extra);
        }
      }
    }

    // Se un intero campo è stato ripulito, avvia il timer di respawn del campo!
    if (e.campId) {
      const stillAlive = this.enemies.some((m) => m.campId === e.campId);
      if (!stillAlive) {
        const camp = this.camps.find((c) => c.def.id === e.campId);
        if (camp) camp.respawnAt = this.time.now + camp.def.respawnMs;
      }
    }

    if (isEdoBoss) {
      this.edoBossRespawnAt = this.time.now + 60000;
      sfx.prestige();
      this.cb.onBossDefeated(this.zoneIdx, 'miniboss_edo');
    } else if (isSuperBoss) {
      this.superBossRespawnAt = this.time.now + 60000;
      sfx.prestige();
      this.cb.onBossDefeated(this.zoneIdx, 'superboss');
      this.refreshPortalVisuals();
    } else if (isBoss) {
      this.bossRespawnAt = this.time.now + (isXenoBlood ? 60000 : BOSS_RESPAWN_MS);
      sfx.victory();
      this.cb.onBossDefeated(this.zoneIdx, 'boss');
      this.refreshPortalVisuals();
    }
  }

  private spawnLootDrop(x: number, y: number, item: ItemInstance): void {
    const r = RARITIES[item.rarity];
    const sprite = this.add.sprite(x, y, `loot-${item.rarity}`).setScale(1.3).setDepth(10);
    const label = this.add
      .text(x, y - 16, `[${r.name}] ${item.name}`, {
        fontFamily: 'Plus Jakarta Sans, sans-serif',
        fontSize: '10px',
        fontStyle: 'bold',
        color: r.colorHex,
        stroke: '#070B14',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(19);

    this.tweens.add({
      targets: sprite,
      y: y - 4,
      yoyo: true,
      repeat: -1,
      duration: 500,
      ease: 'Sine.easeInOut',
    });

    const high = item.rarity === 'leggendario' || item.rarity === 'mitico' || item.rarity === 'xeno';
    sfx.loot(high);
    this.drops.push({ sprite, label, item, spawnedAt: this.time.now });
  }

  private updateDrops(time: number): void {
    for (const d of [...this.drops]) {
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, d.sprite.x, d.sprite.y);
      if (dist < 42) {
        this.tweens.killTweensOf(d.sprite);
        d.sprite.destroy();
        d.label.destroy();
        this.drops = this.drops.filter((x) => x !== d);
        this.cb.onItemPicked(d.item);
        this.spawnFloatingText(
          this.player.x,
          this.player.y - 32,
          `+${RARITIES[d.item.rarity].name} ${d.item.kind.toUpperCase()}`,
          RARITIES[d.item.rarity].colorHex,
          11
        );
      } else if (time - d.spawnedAt > 60000) {
        this.tweens.killTweensOf(d.sprite);
        d.sprite.destroy();
        d.label.destroy();
        this.drops = this.drops.filter((x) => x !== d);
      }
    }
  }

  private damagePlayer(rawAtk: number, attackerLevel: number, time: number, isBossHit = false): void {
    if (time < this.invulnUntil || this.dead || this.isPointInSanctuary(this.player.x, this.player.y)) {
      return;
    }
    this.invulnUntil = time + 450;

    // Differenza di livello: mostri molto sopra al tuo livello picchiano duro!
    const playerLvl = this.cb.getCharacter().level;
    const gap = Math.max(0, attackerLevel - (playerLvl + 3));
    const gapAmp = Math.min(4.2, 1 + gap * 0.11);

    // Formula armatura relativa all'attacco nemico + cap massimo 72% riduzione (evita invincibilità 99.9% a P6+)
    const armorScale = Math.max(100, rawAtk * 0.75);
    const defMitigation = Math.max(0.28, armorScale / (armorScale + this.stats.def * 1.4));
    const stoneMult = time < this.stoneShieldUntil ? 0.45 : 1;

    let dmg = rawAtk * gapAmp * defMitigation * stoneMult;

    // Soglia minima di minaccia % MaxHP per Boss & Superboss così anche a Prestigio alto con equip Xeno restano letali!
    const bossPctBase =
      attackerLevel >= 1_000_000_000
        ? 0.9 // EDO Lv.1B
        : attackerLevel >= 1_000_000
          ? 0.55 // XenoBlood Lv.1M (almeno ~15% HP/colpo anche con DEF al cap!)
          : attackerLevel >= 1_000
            ? 0.3 // Super Re dei Demoni Lv.1000 (almeno ~8.5% HP/colpo)
            : isBossHit
              ? 0.14 // Boss di zona (almeno ~4% HP/colpo)
              : 0;

    if (bossPctBase > 0) {
      const bossFloor = this.stats.maxHp * bossPctBase * defMitigation * stoneMult;
      dmg = Math.max(dmg, bossFloor);
    }

    const finalDmg = Math.max(1, Math.round(dmg));

    this.hp = Math.max(0, this.hp - finalDmg);
    sfx.playerHurt();
    this.cameras.main.shake(100, 0.006);
    this.player.setTint(0xf43f5e);
    this.time.delayedCall(140, () => {
      if (this.player.active) this.player.clearTint();
    });

    this.spawnFloatingText(this.player.x, this.player.y - 24, `-${formatNum(finalDmg)}`, '#F43F5E', 13);

    if (this.hp <= 0) {
      this.dead = true;
      this.player.setVelocity(0, 0);
      this.cb.onPlayerDefeated();
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string, size = 12): void {
    // Limita testi fluttuanti simultanei per evitare picchi di allocazione texture WebGL su mobile
    if (this.activeFloatingTexts >= 16 && size <= 12) return;
    this.activeFloatingTexts += 1;
    const t = this.add
      .text(x, y, text, {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: `${size}px`,
        fontStyle: 'bold',
        color,
        stroke: '#070B14',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(26);
    this.tweens.add({
      targets: t,
      y: y - 26,
      alpha: 0,
      duration: 560,
      onComplete: () => {
        this.activeFloatingTexts = Math.max(0, this.activeFloatingTexts - 1);
        t.destroy();
      },
    });
  }

  private pushHud(time: number, force = false): void {
    if (!force && time - this.lastHudPush < 90) return;
    this.lastHudPush = time;

    const zone = ZONES[this.zoneIdx];
    const inSecretArea = this.secretRoomOpen && Boolean(this.layout.secretRoom) && this.player.y < 14 * TILE_SIZE;
    const inEdoAlcove =
      Boolean(this.layout.lateralMiniBoss) &&
      this.isEdoUser() &&
      this.player.x < 13 * TILE_SIZE &&
      this.player.y >= 11 * TILE_SIZE &&
      this.player.y <= 22 * TILE_SIZE;

    const superBoss = this.enemies.find((e) => e.kind === 'superboss') || null;
    const edoBoss = this.enemies.find((e) => e.kind === 'miniboss_edo') || null;
    const normalBoss = this.enemies.find((e) => e.kind === 'boss') || null;

    const activeBoss = inEdoAlcove ? edoBoss : inSecretArea ? superBoss : normalBoss;
    const activeBossLevel = inEdoAlcove
      ? this.layout.lateralMiniBoss!.level
      : inSecretArea && this.layout.secretRoom
        ? this.layout.secretRoom.bossLevel
        : this.layout.bossLevel;
    const activeBossLevelLabel = inEdoAlcove
      ? 'Lv.1B'
      : this.zoneIdx === 6
        ? 'Lv.1M'
        : `Lv.${formatNum(activeBossLevel)}`;
    const bossRespawnSec = inEdoAlcove
      ? this.edoBossRespawnAt > time
        ? Math.ceil((this.edoBossRespawnAt - time) / 1000)
        : 0
      : inSecretArea
        ? this.superBossRespawnAt > time
          ? Math.ceil((this.superBossRespawnAt - time) / 1000)
          : 0
        : this.bossRespawnAt > time
          ? Math.ceil((this.bossRespawnAt - time) / 1000)
          : 0;

    // Minimappa mostra solo la porzione visibile finché la stanza segreta è chiusa!
    const minY = this.layout.secretRoom && !this.secretRoomOpen ? this.layout.secretRoom.lockedCameraMinRow * TILE_SIZE : 0;
    const visH = Math.max(1, this.worldH - minY);
    const normY = (wy: number) => Math.max(0, Math.min(1, (wy - minY) / visH));

    const dots: MinimapDot[] = [];
    for (const e of this.enemies) {
      if (e.kind === 'superboss' && !this.secretRoomOpen) continue;
      dots.push({
        nx: e.sprite.x / this.worldW,
        ny: normY(e.sprite.y),
        kind: e.kind === 'boss' || e.kind === 'superboss' || e.kind === 'miniboss_edo' ? 'boss' : 'mob',
      });
    }
    for (const c of this.chests) {
      if (!c.opened) {
        dots.push({ nx: c.sprite.x / this.worldW, ny: normY(c.sprite.y), kind: 'chest' });
      }
    }
    if (this.nextPortalSprite) {
      if (!(this.zoneIdx === 5 && !this.secretRoomOpen)) {
        dots.push({ nx: this.nextPortalSprite.x / this.worldW, ny: normY(this.nextPortalSprite.y), kind: 'portal' });
      }
    }

    this.cb.onHudUpdate({
      hp: this.hp,
      maxHp: this.stats.maxHp,
      zoneIdx: this.zoneIdx,
      zoneName: inEdoAlcove ? 'Alcova di EDO' : inSecretArea ? 'Santuario Segreto' : zone.name,
      zoneLevelRange: inEdoAlcove
        ? 'Lv.1B'
        : inSecretArea
          ? 'Lv.1000'
          : this.zoneIdx === 6
            ? 'Lv.1.2k–1M'
            : `Lv.${zone.baseEnemyLevel}–${this.layout.bossLevel}`,
      bossName: activeBoss ? activeBoss.name : null,
      bossLevel: activeBossLevel,
      bossLevelLabel: activeBossLevelLabel,
      bossHp: activeBoss ? activeBoss.hp : 0,
      bossMaxHp: activeBoss ? activeBoss.maxHp : 0,
      bossRespawnSec,
      skillCdPct: Math.min(1, Math.max(0, this.nextSkillAt - time) / this.stats.skillCooldownMs),
      potions: this.cb.getCharacter().potions,
      inSanctuary: this.isPointInSanctuary(this.player.x, this.player.y),
      attacksPerSec: this.stats.attacksPerSec,
      playerNx: this.player.x / this.worldW,
      playerNy: normY(this.player.y),
      dots,
    });
  }
}
