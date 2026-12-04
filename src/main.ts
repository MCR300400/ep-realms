import Phaser from 'phaser';
import './styles.css';
import { sfx } from './audio/retroSfx';
import { ITEM_KIND_LABELS, SLOT_LABELS, generateRacialDrop, itemPowerScore } from './data/items';
import { RACE_ORDER, RACES, isRaceUnlocked } from './data/races';
import { RARITIES, RARITY_ORDER, rollRarity } from './data/rarities';
import { ZONES } from './data/zones';
import { DungeonScene, type HudSnapshot, type VirtualInputState } from './game/DungeonScene';
import { renderItemIconDataUrl } from './gfx/pixelFactory';
import {
  MAX_LEVEL,
  MAX_PRESTIGE,
  assignSingleStat,
  autoAssignStatPoints,
  canPrestige,
  computeDerivedStats,
  enemyPrestigeMultiplier,
  grantXp,
  isPrestigeMaxEndgame,
  performPrestige,
  xpRequiredForLevel,
} from './state/progression';
import {
  BAG_UPGRADE_STEP,
  MAX_UPGRADED_INVENTORY_SIZE,
  POTION_COST,
  addItemToInventory,
  buyPotion,
  createCharacter,
  createEmptyAccount,
  equipBestFromInventory,
  equipItem,
  exportSaveCode,
  getActiveCharacter,
  getBagUpgradeCost,
  getMaxInventorySize,
  importSaveCode,
  loadAccount,
  saveAccount,
  sellItem,
  sellItemsByRarity,
  tryAutoEquipItem,
  upgradeInventoryCapacity,
} from './state/saveSystem';
import { formatNum } from './utils/formatNumber';
import type { AccountSave, CharacterSave, EquipSlot, ItemInstance, RaceId, RarityId, StatKey, StoryDialogue, WeaponKind } from './types';

type ScreenMode = 'onboarding' | 'characters' | 'world';
type DrawerTab = 'travel' | 'stats' | 'gear' | null;

const root = document.getElementById('root')!;

let account: AccountSave | null = loadAccount();
let screen: ScreenMode = account
  ? getActiveCharacter(account)
    ? 'world'
    : 'characters'
  : 'onboarding';

type InvSortKey = 'rarity' | 'power' | 'atk' | 'def' | 'hp' | 'crit' | 'speed' | 'gold';

let openDrawer: DrawerTab = null;
let selectedCreateRace: RaceId = 'umano';
let useAccountNameForNewChar = true;
let autoAssignQty = 5;
type AutoForgeSpeed = 1 | 10 | 50 | 100 | 1000 | 10000 | 1000000;
const AUTO_FORGE_SPEEDS: Array<{ value: AutoForgeSpeed; label: string }> = [
  { value: 1, label: '1×' },
  { value: 10, label: '10×' },
  { value: 50, label: '50×' },
  { value: 100, label: '100×' },
  { value: 1000, label: '1000×' },
  { value: 10000, label: '10k×' },
  { value: 1000000, label: '1M×' },
];

let forgeQty: 1 | 10 | 100 | 'max' = 1;
let forgeAnimTimer: number | null = null;
let autoForgeInterval: number | null = null;
let autoForgeSpeed: AutoForgeSpeed = 1;
let invSortBy: InvSortKey = 'rarity';
let invFilterSlot: 'all' | EquipSlot = 'all';

let phaserGame: Phaser.Game | null = null;
let dungeonScene: DungeonScene | null = null;

const vInput: VirtualInputState = {
  moveX: 0,
  moveY: 0,
  skillPressed: false,
  potionPressed: false,
};

let toastContainer: HTMLDivElement | null = null;
let overlayContainer: HTMLDivElement | null = null;
let drawerContainer: HTMLDivElement | null = null;
let resetFloatingJoystick: (() => void) | null = null;
let cleanupGlobalTouchListeners: (() => void) | null = null;

function esc(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function ensureGlobalLayers(): void {
  if (!drawerContainer) {
    drawerContainer = document.createElement('div');
    document.body.appendChild(drawerContainer);
  }
  if (!overlayContainer) {
    overlayContainer = document.createElement('div');
    document.body.appendChild(overlayContainer);
  }
  if (!toastContainer) {
    toastContainer = document.createElement('div');
    toastContainer.className = 'toast-stack';
    document.body.appendChild(toastContainer);
  }
}

function toast(msg: string, accentHex = '#06B6D4'): void {
  ensureGlobalLayers();
  const stack = toastContainer!;

  // Mantieni al massimo 2 notifiche visibili contemporaneamente per non ingombrare lo schermo
  while (stack.children.length >= 2) {
    stack.firstElementChild?.remove();
  }

  const el = document.createElement('div');
  el.className = 'toast-msg';
  el.style.setProperty('--t-col', accentHex);
  el.innerHTML = `<span class="toast-dot"></span><span class="toast-body">${esc(msg)}</span>`;
  stack.appendChild(el);

  setTimeout(() => {
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 220);
  }, 2000);
}

function syncPauseState(): void {
  const hasOverlay = Boolean(overlayContainer && overlayContainer.innerHTML.trim().length > 0);
  dungeonScene?.setPaused(openDrawer !== null || hasOverlay);
}

function closeOverlay(): void {
  if (forgeAnimTimer !== null) {
    window.clearTimeout(forgeAnimTimer);
    forgeAnimTimer = null;
  }
  if (autoForgeInterval !== null) {
    window.clearInterval(autoForgeInterval);
    autoForgeInterval = null;
  }
  if (overlayContainer) overlayContainer.innerHTML = '';
  syncPauseState();
}

function showOverlay(html: string): void {
  ensureGlobalLayers();
  resetFloatingJoystick?.();
  overlayContainer!.innerHTML = `<div class="overlay-backdrop"><div class="overlay-card">${html}</div></div>`;
  syncPauseState();
}

function showDialogueOverlay(title: string, lines: StoryDialogue[], onContinue: () => void): void {
  dungeonScene?.setPaused(true);
  showOverlay(`
    <h3 class="pixel-title" style="margin:0;font-size:0.84rem;color:#FACC15;">${esc(title)}</h3>
    ${lines
      .map(
        (d) => `
      <div class="dialogue-box">
        <div>
          <span class="dialogue-speaker">${esc(d.speaker)}</span>
          <span class="dialogue-role">${esc(d.role)}</span>
        </div>
        <p class="dialogue-text">${esc(d.text)}</p>
      </div>
    `
      )
      .join('')}
    <button class="btn btn-gold btn-block" id="dlg-continue">Esplora la Regione ⚔️</button>
  `);
  document.getElementById('dlg-continue')?.addEventListener('click', () => {
    closeOverlay();
    dungeonScene?.setPaused(false);
    onContinue();
  });
}

function closeDrawer(): void {
  openDrawer = null;
  if (drawerContainer) drawerContainer.innerHTML = '';
  syncPauseState();
  dungeonScene?.refreshPlayerStats(false);
  updateWorldStaticHud();
}

function setDrawer(tab: DrawerTab): void {
  if (!tab) {
    closeDrawer();
    return;
  }
  resetFloatingJoystick?.();
  openDrawer = tab;
  syncPauseState();
  renderDrawer();
}

function destroyPhaser(): void {
  resetFloatingJoystick?.();
  cleanupGlobalTouchListeners?.();
  cleanupGlobalTouchListeners = null;
  resetFloatingJoystick = null;
  if (phaserGame) {
    phaserGame.destroy(true);
    phaserGame = null;
    dungeonScene = null;
  }
  vInput.moveX = 0;
  vInput.moveY = 0;
  vInput.skillPressed = false;
  vInput.potionPressed = false;
}

function render(): void {
  ensureGlobalLayers();
  if (account) sfx.muted = account.muted;

  if (screen !== 'world') {
    closeDrawer();
    destroyPhaser();
  }

  if (screen === 'onboarding' || !account) {
    renderOnboarding();
  } else if (screen === 'characters') {
    renderCharacterSelect();
  } else if (screen === 'world') {
    renderWorldShell();
  }
}

/* ================= 1. ONBOARDING ================= */
function renderOnboarding(): void {
  root.innerHTML = `
    <main class="app-container">
      <section class="hero-banner">
        <img src="/apple-touch-icon.png" alt="Cinque Terre" width="76" height="76" style="border-radius:16px;image-rendering:pixelated;border:2px solid #F59E0B;" />
        <h1 class="pixel-title">CINQUE TERRE</h1>
        <p>Open World Action RPG 32px · 5 Razze · 6 Regioni · 6 Rarità fino a Mitico &amp; Xeno · Prestigio 100</p>
      </section>

      <section class="card" style="display:flex;flex-direction:column;gap:12px;">
        <h2 style="margin:0;font-size:1rem;">Crea il tuo Account</h2>
        <p style="margin:0;font-size:0.82rem;color:var(--muted);line-height:1.45;">
          Il nome account identifica i tuoi progressi globali. Per ogni eroe potrai riutilizzare questo nome o sceglierne uno nuovo.
        </p>

        <input id="acc-name-input" class="input" maxlength="20" placeholder="Nome Account (es. Edo)" />

        <div style="padding:10px;border-radius:10px;background:var(--bg);border:1px solid var(--border);font-size:0.78rem;color:var(--muted);">
          <strong style="color:#FDE68A;">Sblocco Razze:</strong><br/>
          • 1ª Partita: inizi come <strong style="color:#60A5FA;">Umano</strong><br/>
          • 1ª Vittoria sul Re dei Demoni → sblocchi <strong>Nano, Elfo, Robot</strong><br/>
          • 3ª Vittoria (1 per personaggio) → sblocchi il leggendario <strong style="color:#F87171;">Dragonoide</strong>
        </div>

        <button class="btn btn-gold btn-block" id="btn-create-account">Entra nel Mondo ⚔️</button>
        <button class="btn btn-ghost btn-sm" id="btn-open-import">Importa codice salvataggio</button>
      </section>
    </main>
  `;

  document.getElementById('btn-create-account')?.addEventListener('click', () => {
    const raw = (document.getElementById('acc-name-input') as HTMLInputElement).value.trim();
    if (!raw) {
      toast('Inserisci un nome per il tuo account', '#F43F5E');
      return;
    }
    account = createEmptyAccount(raw);
    createCharacter(account, 'umano', null);
    screen = 'world';
    render();
  });

  document.getElementById('btn-open-import')?.addEventListener('click', openImportExportModal);
}

/* ================= 2. CHARACTER SELECT & CREATION ================= */
function renderCharacterSelect(): void {
  if (!account) return;
  const victories = account.totalVictories;

  if (!isRaceUnlocked(selectedCreateRace, victories)) {
    selectedCreateRace = 'umano';
  }

  root.innerHTML = `
    <main class="app-container" style="gap:12px;">
      <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <div>
          <div style="font-size:0.72rem;color:var(--muted);text-transform:uppercase;font-weight:700;">Account</div>
          <div style="font-weight:800;font-size:1.05rem;">${esc(account.accountName)}</div>
          <div style="font-size:0.76rem;color:#FDE68A;">🏆 Vittorie Re dei Demoni: <strong class="mono">${victories}</strong></div>
        </div>
        <button class="btn btn-ghost btn-sm" id="btn-backup">💾 Backup</button>
      </div>

      ${
        account.characters.length > 0
          ? `
        <section class="card" style="display:flex;flex-direction:column;gap:8px;">
          <h2 style="margin:0;font-size:0.95rem;">I tuoi Personaggi</h2>
          ${account.characters
            .map((c) => {
              const r = RACES[c.race];
              const pa = account!.raceAbilityPoints[c.race] || 0;
              const zName = ZONES[c.currentZone ?? 0]?.name || 'Solaria';
              return `
                <div class="race-card">
                  <span class="race-dot" style="background:${r.accentHex}"></span>
                  <div class="race-info">
                    <div class="race-name">
                      ${esc(c.name)}
                      <span class="badge-prestige">P${c.prestige}</span>
                      ${pa > 0 ? `<span class="badge-mastery">PA ${pa}</span>` : ''}
                    </div>
                    <div class="race-sub">${r.name} · Liv.${c.level}/${MAX_LEVEL} · ${esc(zName)} · Sigilli ${c.clearedSeals.length}/5</div>
                  </div>
                  <button class="btn btn-primary btn-sm" data-play-char="${c.id}">Entra</button>
                </div>
              `;
            })
            .join('')}
        </section>
      `
          : ''
      }

      <section class="card" style="display:flex;flex-direction:column;gap:10px;">
        <h2 style="margin:0;font-size:0.95rem;">Crea Nuovo Personaggio</h2>

        <div class="race-grid">
          ${RACE_ORDER.map((rid) => {
            const r = RACES[rid];
            const unlocked = isRaceUnlocked(rid, victories);
            const pa = account!.raceAbilityPoints[rid] || 0;
            return `
              <button
                type="button"
                class="race-card ${selectedCreateRace === rid ? 'is-selected' : ''} ${!unlocked ? 'is-locked' : ''}"
                data-pick-race="${rid}"
                ${!unlocked ? 'disabled' : ''}
              >
                <span class="race-dot" style="background:${r.accentHex}"></span>
                <div class="race-info">
                  <div class="race-name">
                    ${r.name}
                    ${pa > 0 ? `<span class="badge-mastery">PA ${pa}</span>` : ''}
                  </div>
                  <div class="race-sub">${r.loreSummary}</div>
                </div>
                ${
                  unlocked
                    ? `<span class="unlock-pill">${selectedCreateRace === rid ? 'Scelta' : 'Sbloccata'}</span>`
                    : `<span class="lock-pill">🔒 ${victories}/${r.requiredVictories} vitt.</span>`
                }
              </button>
            `;
          }).join('')}
        </div>

        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-sm ${useAccountNameForNewChar ? 'btn-primary' : 'btn-ghost'}" style="flex:1;" id="btn-use-acc-name">
            Usa ${esc(account.accountName)}
          </button>
          <button type="button" class="btn btn-sm ${!useAccountNameForNewChar ? 'btn-primary' : 'btn-ghost'}" style="flex:1;" id="btn-use-custom-name">
            Nome nuovo
          </button>
        </div>

        ${
          !useAccountNameForNewChar
            ? `<input id="new-char-name" class="input" maxlength="20" placeholder="Nome del nuovo ${RACES[selectedCreateRace].name}" />`
            : ''
        }

        <button class="btn btn-gold btn-block" id="btn-create-char">
          Crea ${RACES[selectedCreateRace].name} &amp; Entra ⚔️
        </button>
      </section>
    </main>
  `;

  document.getElementById('btn-backup')?.addEventListener('click', openImportExportModal);

  root.querySelectorAll('[data-play-char]').forEach((btn) => {
    btn.addEventListener('click', () => {
      account!.activeCharacterId = (btn as HTMLElement).dataset.playChar!;
      saveAccount(account!);
      screen = 'world';
      render();
    });
  });

  root.querySelectorAll('[data-pick-race]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedCreateRace = (btn as HTMLElement).dataset.pickRace as RaceId;
      render();
    });
  });

  document.getElementById('btn-use-acc-name')?.addEventListener('click', () => {
    useAccountNameForNewChar = true;
    render();
  });

  document.getElementById('btn-use-custom-name')?.addEventListener('click', () => {
    useAccountNameForNewChar = false;
    render();
  });

  document.getElementById('btn-create-char')?.addEventListener('click', () => {
    const customInput = document.getElementById('new-char-name') as HTMLInputElement | null;
    const customName = useAccountNameForNewChar ? null : customInput?.value.trim() || '';
    if (!useAccountNameForNewChar && !customName) {
      toast('Inserisci un nome per il personaggio', '#F43F5E');
      return;
    }
    const created = createCharacter(account!, selectedCreateRace, customName);
    if (!created) {
      toast('Razza non ancora sbloccata!', '#F43F5E');
      return;
    }
    screen = 'world';
    render();
  });
}

/* ================= 3. OPEN WORLD SHELL ================= */
function renderWorldShell(): void {
  if (!account) return;
  const char = getActiveCharacter(account);
  if (!char) {
    screen = 'characters';
    render();
    return;
  }

  const race = RACES[char.race];
  const zoneIdx = char.currentZone ?? 0;

  root.innerHTML = `
    <div class="combat-shell">
      <div class="combat-hud">
        <div class="world-hud-top">
          <div class="world-hud-left">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <div style="font-size:0.78rem;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" id="hud-zone-label">
                ${esc(ZONES[zoneIdx].name)}
              </div>
              <span class="mono" style="font-size:0.72rem;color:#FDE68A;white-space:nowrap;" id="hud-gold-lvl">
                Lv.${char.level} P${char.prestige} · ${formatNum(char.gold)}💰
              </span>
            </div>

            <div class="hp-wrap">
              <div class="hp-fill" id="hud-hp-fill" style="width:100%;"></div>
              <div class="hp-text" id="hud-hp-text">HP —/—</div>
            </div>

            <div class="world-xp-strip">
              <div class="world-xp-fill" id="hud-xp-fill" style="width:0%;"></div>
            </div>

            <div class="world-hud-actions">
              <button type="button" class="hud-chip-btn" id="btn-drawer-travel">🗺️ Mondo</button>
              <button type="button" class="hud-chip-btn" id="btn-drawer-stats">⚡ Stat</button>
              <button type="button" class="hud-chip-btn" id="btn-drawer-gear">🛡️ Equip</button>
              <button type="button" class="hud-chip-btn" id="btn-world-mute">${account.muted ? '🔇' : '🔊'}</button>
            </div>
          </div>

          <canvas id="minimap-canvas" class="minimap-canvas" width="58" height="52" aria-label="Minimappa"></canvas>
        </div>

        <div class="boss-bar-wrap" id="hud-boss-wrap" hidden>
          <div class="boss-bar-fill" id="hud-boss-fill" style="width:100%;"></div>
          <div class="hp-text" id="hud-boss-text">BOSS</div>
        </div>
      </div>

      <div class="world-viewport" id="world-viewport">
        <div class="phaser-stage" id="phaser-mount"></div>

        <div class="floating-joystick" id="floating-joystick" aria-hidden="true">
          <div class="joystick-knob" id="joystick-knob"></div>
        </div>

        <div class="floating-actions" id="floating-actions">
          <button type="button" class="pad-btn is-skill is-floating" id="pad-skill">
            <div class="pad-cd-mask" id="cd-skill" style="transform:scaleY(0);"></div>
            <span>✨</span><span style="font-size:0.68rem;">${esc(race.skillName.split(' ')[0])}</span>
          </button>
          <button type="button" class="pad-btn is-pot is-floating" id="pad-pot">
            <span>🧪</span><span id="hud-pot-count">x${char.potions}</span>
          </button>
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-drawer-travel')?.addEventListener('click', () => setDrawer('travel'));
  document.getElementById('btn-drawer-stats')?.addEventListener('click', () => setDrawer('stats'));
  document.getElementById('btn-drawer-gear')?.addEventListener('click', () => setDrawer('gear'));
  document.getElementById('btn-world-mute')?.addEventListener('click', () => {
    account!.muted = !account!.muted;
    sfx.muted = account!.muted;
    saveAccount(account!);
    const b = document.getElementById('btn-world-mute');
    if (b) b.textContent = account!.muted ? '🔇' : '🔊';
  });

  bindTouchControls();
  mountPhaserOpenWorld(zoneIdx);
  updateWorldStaticHud();
}

function updateWorldStaticHud(): void {
  if (!account) return;
  const char = getActiveCharacter(account);
  if (!char) return;
  const xpNeed = xpRequiredForLevel(char.level, char.prestige);
  const xpPct = Math.min(100, Math.round((char.xp / Math.max(1, xpNeed)) * 100));

  const goldLvl = document.getElementById('hud-gold-lvl');
  const xpFill = document.getElementById('hud-xp-fill');
  const statsBtn = document.getElementById('btn-drawer-stats');
  const gearBtn = document.getElementById('btn-drawer-gear');
  const potText = document.getElementById('hud-pot-count');

  if (goldLvl) goldLvl.textContent = `Lv.${char.level} P${char.prestige} · ${formatNum(char.gold)}💰`;
  if (xpFill) xpFill.style.width = `${xpPct}%`;
  if (potText) potText.textContent = `x${char.potions}`;

  if (statsBtn) {
    const readyP = canPrestige(char);
    statsBtn.className = `hud-chip-btn ${readyP || char.statPoints > 0 ? 'is-gold' : ''}`;
    statsBtn.textContent = readyP
      ? `⭐ P${char.prestige + 1}!`
      : char.statPoints > 0
        ? `⚡ Stat (+${char.statPoints})`
        : '⚡ Stat';
  }
  if (gearBtn) {
    gearBtn.textContent = `🛡️ Equip (${char.inventory.length})`;
  }
}

function drawMinimap(snap: HudSnapshot): void {
  const canvas = document.getElementById('minimap-canvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#070B14';
  ctx.fillRect(0, 0, w, h);

  // Bordo zona
  ctx.strokeStyle = ZONES[snap.zoneIdx].ambientHex;
  ctx.lineWidth = 1;
  ctx.strokeRect(1, 1, w - 2, h - 2);

  for (const d of snap.dots) {
    const x = Math.round(d.nx * (w - 6)) + 3;
    const y = Math.round(d.ny * (h - 6)) + 3;
    if (d.kind === 'boss') {
      ctx.fillStyle = '#F43F5E';
      ctx.fillRect(x - 2, y - 2, 5, 5);
    } else if (d.kind === 'portal') {
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(x - 2, y - 2, 4, 4);
    } else if (d.kind === 'chest') {
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(x - 1, y - 1, 3, 3);
    } else {
      ctx.fillStyle = 'rgba(248,113,113,0.75)';
      ctx.fillRect(x - 1, y - 1, 2, 2);
    }
  }

  // Giocatore
  const px = Math.round(snap.playerNx * (w - 6)) + 3;
  const py = Math.round(snap.playerNy * (h - 6)) + 3;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(px - 2, py - 2, 4, 4);
}

function updateLiveHud(snap: HudSnapshot): void {
  const zoneLabel = document.getElementById('hud-zone-label');
  const hpFill = document.getElementById('hud-hp-fill');
  const hpText = document.getElementById('hud-hp-text');
  const cdSkill = document.getElementById('cd-skill');
  const bossWrap = document.getElementById('hud-boss-wrap');
  const bossFill = document.getElementById('hud-boss-fill');
  const bossText = document.getElementById('hud-boss-text');

  if (zoneLabel) {
    zoneLabel.textContent = `${snap.zoneName} · ${snap.zoneLevelRange} · ⚔️${snap.attacksPerSec.toFixed(1)}/s${snap.inSanctuary ? ' · 🕊️' : ''}`;
  }
  const hpPct = Math.max(0, Math.round((snap.hp / Math.max(1, snap.maxHp)) * 100));
  if (hpFill) {
    hpFill.style.width = `${hpPct}%`;
    hpFill.className = `hp-fill${hpPct <= 25 ? ' is-low' : hpPct <= 50 ? ' is-mid' : ''}`;
  }
  if (hpText) hpText.textContent = `❤️ ${formatNum(snap.hp)} / ${formatNum(snap.maxHp)}`;
  if (cdSkill) cdSkill.style.transform = `scaleY(${snap.skillCdPct.toFixed(2)})`;

  if (bossWrap && bossFill && bossText) {
    if (snap.bossName) {
      bossWrap.hidden = false;
      bossFill.style.width = `${Math.max(0, Math.round((snap.bossHp / Math.max(1, snap.bossMaxHp)) * 100))}%`;
      const lvLabel = snap.bossLevelLabel || `Lv.${formatNum(snap.bossLevel)}`;
      bossText.textContent = `👑 ${snap.bossName} (${lvLabel}) · ${formatNum(snap.bossHp)}/${formatNum(snap.bossMaxHp)}`;
    } else if (snap.bossRespawnSec > 0) {
      bossWrap.hidden = false;
      bossFill.style.width = '0%';
      bossText.textContent = `👑 Boss respawna tra ${snap.bossRespawnSec}s`;
    } else {
      bossWrap.hidden = true;
    }
  }

  drawMinimap(snap);
  updateWorldStaticHud();
}

function maybeShowZoneIntroOnce(char: CharacterSave, zoneIdx: number, delayMs: number): void {
  if (!Array.isArray(char.visitedZones)) char.visitedZones = [];
  if (char.visitedZones.includes(zoneIdx)) return;
  char.visitedZones.push(zoneIdx);
  saveAccount(account!);
  const z = ZONES[zoneIdx];
  setTimeout(() => {
    showDialogueOverlay(z.name, z.introForRace(char.race, char.name), () => {});
  }, delayMs);
}

function travelToZone(targetZoneIdx: number): void {
  if (!account) return;
  const char = getActiveCharacter(account);
  if (!char) return;
  char.currentZone = targetZoneIdx;
  saveAccount(account);
  closeDrawer();
  dungeonScene?.loadZone(targetZoneIdx);
  maybeShowZoneIntroOnce(char, targetZoneIdx, 150);
}

function mountPhaserOpenWorld(initialZoneIdx: number): void {
  destroyPhaser();
  const mount = document.getElementById('phaser-mount')!;
  dungeonScene = new DungeonScene();

  dungeonScene.configure(
    {
      getAccount: () => account!,
      getCharacter: () => getActiveCharacter(account)!,
      onHudUpdate: updateLiveHud,
      onKillReward: (xp, gold) => {
        const char = getActiveCharacter(account)!;
        char.gold += gold;
        const { levelsGained, abilityPointsGained } = grantXp(account!, char, xp);
        if (levelsGained > 0) {
          sfx.levelUp();
          toast(`⬆️ LEVEL UP! Liv. ${char.level} (+${levelsGained * 3} pt stat)`, '#FACC15');
          dungeonScene?.refreshPlayerStats(true);
        }
        if (abilityPointsGained > 0) {
          sfx.prestige();
          toast(
            `🌟 +${abilityPointsGained} Punto Abilità ${RACES[char.race].name}! (Tot: ${account!.raceAbilityPoints[char.race]})`,
            '#06B6D4'
          );
          dungeonScene?.refreshPlayerStats(false);
        }
        saveAccount(account!);
        updateWorldStaticHud();
      },
      onItemPicked: (item) => {
        const char = getActiveCharacter(account)!;
        const r = RARITIES[item.rarity];
        if (char.autoEquipBest) {
          const autoRes = tryAutoEquipItem(char, item);
          if (autoRes.equipped) {
            saveAccount(account!);
            dungeonScene?.refreshPlayerStats(false);
            toast(`⚡ Auto-Equip [${r.name}]: ${item.name}`, r.colorHex);
            updateWorldStaticHud();
            return;
          }
        }
        const res = addItemToInventory(char, item);
        saveAccount(account!);
        if (res === 'sold_full') {
          toast(`Zaino pieno: ${item.name} (+${formatNum(item.sellValue)}💰)`, r.colorHex);
        } else if (item.rarity === 'leggendario' || item.rarity === 'mitico' || item.rarity === 'xeno') {
          toast(`✨ ${r.name.toUpperCase()}: ${item.name}`, r.colorHex);
        }
        updateWorldStaticHud();
      },
      onPotionUsed: () => {
        const char = getActiveCharacter(account)!;
        if (char.potions <= 0) return false;
        char.potions -= 1;
        saveAccount(account!);
        updateWorldStaticHud();
        return true;
      },
      onBossDefeated: (zIdx, bossKind) => {
        const char = getActiveCharacter(account)!;
        const zone = ZONES[zIdx];

        if (bossKind === 'miniboss_edo') {
          const isFirstEdo = (char.edoDefeats || 0) === 0;
          char.edoDefeats = (char.edoDefeats || 0) + 1;
          saveAccount(account!);
          if (isFirstEdo) {
            showOverlay(`
              <h3 class="pixel-title" style="margin:0;font-size:0.84rem;color:#FACC15;">🕶️👑 EDO (Lv.1B) SCONFITTO!</h3>
              <p style="margin:0;font-size:0.84rem;color:#CBD5E1;line-height:1.48;">
                Assurdo!! Hai sconfitto il mini-boss segreto <strong>EDO (Lv. 1B)</strong> nell’Alcova del Regno dei Lama!
              </p>
              <div class="dialogue-box" style="border-left-color:#FACC15;">
                <strong>🏆 Easter Egg Completato · 4 drop XENO garantiti al 100% · Respawn ogni 60s</strong>
              </div>
              <button class="btn btn-gold btn-block" id="btn-edo-ok">Leggendario 🕶️</button>
            `);
            document.getElementById('btn-edo-ok')?.addEventListener('click', () => {
              closeOverlay();
            });
          } else {
            toast(`🕶️ EDO Lv.1B sconfitto (#${char.edoDefeats})! Respawna tra 60s.`, '#FACC15');
          }
          return;
        }

        if (bossKind === 'superboss') {
          const isFirstSuper = (char.superDemonKingDefeats || 0) === 0;
          char.superDemonKingDefeats = (char.superDemonKingDefeats || 0) + 1;
          saveAccount(account!);
          if (isFirstSuper) {
            showOverlay(`
              <h3 class="pixel-title" style="margin:0;font-size:0.84rem;color:#67E8F9;">⚡ SUPER RE DEI DEMONI SCONFITTO!</h3>
              <p style="margin:0;font-size:0.84rem;color:#CBD5E1;line-height:1.48;">
                Impresa leggendaria! ${esc(char.name)} ha abbattuto il <strong>Super Re dei Demoni (Lv. 1000)</strong>!
              </p>
              <div class="dialogue-box" style="border-left-color:#EC4899;">
                <strong>🦙 NUOVA ZONA SBLOCCATA: REGNO DEI LAMA!</strong><br/>
                Attraversa il Portale Nord in fondo alla Stanza Segreta (o usa la Mappa) per sfidare <strong style="color:#F472B6;">XenoBlood (Lv. 1M)</strong>!
              </div>
              <button class="btn btn-xeno btn-block" id="btn-super-ok">Continua ↑</button>
            `);
            document.getElementById('btn-super-ok')?.addEventListener('click', () => {
              closeOverlay();
            });
          } else {
            toast(`🔥 Super Re dei Demoni sconfitto (#${char.superDemonKingDefeats})! Respawna tra 60s.`, '#06B6D4');
          }
          return;
        }

        if (zIdx === 6) {
          const isFirstXb = (char.xenoBloodDefeats || 0) === 0;
          char.xenoBloodDefeats = (char.xenoBloodDefeats || 0) + 1;
          saveAccount(account!);
          if (isFirstXb) {
            showOverlay(`
              <h3 class="pixel-title" style="margin:0;font-size:0.84rem;color:#F472B6;">🦙👑 XENOBLOOD (Lv.1M) SCONFITTO!</h3>
              <p style="margin:0;font-size:0.84rem;color:#CBD5E1;line-height:1.48;">
                ${esc(char.name)} ha domato il Sovrano Supremo del <strong>Regno dei Lama</strong>!
              </p>
              <div class="dialogue-box" style="border-left-color:#EC4899;">
                <strong>🏆 Vello XenoBlood ottenuto · 4 drop Mitico/Xeno (60% Xeno!) · Respawn ogni 60s</strong>
              </div>
              <button class="btn btn-gold btn-block" id="btn-xb-ok">Continua nel Regno dei Lama 🦙</button>
            `);
            document.getElementById('btn-xb-ok')?.addEventListener('click', () => {
              closeOverlay();
            });
          } else {
            toast(`🦙 XenoBlood Lv.1M sconfitto (#${char.xenoBloodDefeats})! Respawna tra 60s.`, '#EC4899');
          }
          return;
        }

        if (zIdx < 5 && !char.clearedSeals.includes(zIdx)) {
          char.clearedSeals.push(zIdx);
          toast(`👑 ${zone.bossName} sconfitto! Ottenuto ${zone.sealName} — Portale Nord aperto!`, '#22C55E');
        } else if (zIdx < 5) {
          toast(`👑 ${zone.bossName} sconfitto! Respawna tra 45s.`, '#F59E0B');
        }
        if (zIdx < 5 && char.highestZoneUnlocked <= zIdx) {
          char.highestZoneUnlocked = zIdx + 1;
        }
        if (zIdx === 5) {
          const isFirstClearForChar = char.demonKingDefeats === 0;
          char.demonKingDefeats += 1;
          char.demonKingStreak = (char.demonKingStreak || 0) + 1;

          // TRAGUARDO NASCOSTO: 10 sconfitte consecutive del Re dei Demoni senza morire -> si apre la Stanza Segreta!
          const justUnlockedSecret = !char.secretRoomUnlocked && char.demonKingStreak >= 10;
          if (justUnlockedSecret) {
            char.secretRoomUnlocked = true;
            saveAccount(account!);
            dungeonScene?.unlockSecretChamberLive();
            dungeonScene?.setPaused(true);
            showOverlay(`
              <h3 class="pixel-title" style="margin:0;font-size:0.84rem;color:#67E8F9;">🔥 TRAGUARDO NASCOSTO SBLOCCATO!</h3>
              <p style="margin:0;font-size:0.84rem;color:#CBD5E1;line-height:1.48;">
                Hai sconfitto il Re dei Demoni <strong>10 volte di fila senza mai morire</strong>!
              </p>
              <div class="dialogue-box" style="border-left-color:#06B6D4;">
                <strong>La parete a nord dietro il Trono si è appena squarciata!</strong><br/>
                Attraversa il varco aperto per entrare nella Stanza Segreta e affrontare il <strong style="color:#67E8F9;">SUPER RE DEI DEMONI (Lv. 1000)</strong>.
              </div>
              <button class="btn btn-xeno btn-block" id="btn-secret-enter">Esplora la Stanza Segreta ↑</button>
            `);
            document.getElementById('btn-secret-enter')?.addEventListener('click', () => {
              closeOverlay();
              dungeonScene?.setPaused(false);
            });
            return;
          }

          if (isFirstClearForChar) {
            const prevV = account!.totalVictories;
            account!.totalVictories += 1;
            saveAccount(account!);
            dungeonScene?.setPaused(true);
            const unlockMsg =
              prevV === 0
                ? '🎉 PRIMA VITTORIA! Hai sbloccato Nano, Elfo e Robot sul tuo account! (3 vittorie con personaggi diversi sbloccano il Dragonoide)'
                : prevV === 2
                  ? '🔥 3ª VITTORIA! Hai sbloccato la razza leggendaria DRAGONOIDE!'
                  : `🏆 Vittorie account: ${account!.totalVictories}/3 per sbloccare il Dragonoide (conta 1 vittoria per personaggio).`;
            showOverlay(`
              <h3 class="pixel-title" style="margin:0;font-size:0.86rem;color:#FACC15;">👑 RE DEI DEMONI SCONFITTO!</h3>
              <p style="margin:0;font-size:0.86rem;color:#CBD5E1;line-height:1.5;">
                ${esc(char.name)} ha conquistato l’Abisso! Il Re dei Demoni respawnerà tra 45s per farmare XP e drop Mitico/Xeno (solo la 1ª sconfitta per personaggio conta come vittoria account).
              </p>
              <div class="dialogue-box" style="border-left-color:#22C55E;"><strong>${esc(unlockMsg)}</strong></div>
              <div style="display:flex;gap:8px;">
                <button class="btn btn-ghost" style="flex:1;" id="btn-dk-heroes">Cambia Eroe</button>
                <button class="btn btn-gold" style="flex:1;" id="btn-dk-stay">Continua nel Mondo</button>
              </div>
            `);
            document.getElementById('btn-dk-heroes')?.addEventListener('click', () => {
              closeOverlay();
              screen = 'characters';
              render();
            });
            document.getElementById('btn-dk-stay')?.addEventListener('click', () => {
              closeOverlay();
              dungeonScene?.setPaused(false);
            });
          } else {
            toast(`👑 Re dei Demoni sconfitto (#${char.demonKingDefeats})! Respawna tra 45s.`, '#F59E0B');
          }
        }
        saveAccount(account!);
      },
      onPortalTravel: (targetIdx) => {
        travelToZone(targetIdx);
      },
      onSignpostRead: (zIdx) => {
        const char = getActiveCharacter(account)!;
        const z = ZONES[zIdx];
        showDialogueOverlay(`📜 ${z.name}`, z.introForRace(char.race, char.name), () => {});
      },
      onPlayerDefeated: () => {
        const char = getActiveCharacter(account);
        if (char && !char.secretRoomUnlocked) {
          // Morire azzera la serie consecutiva segreta prima dello sblocco
          char.demonKingStreak = 0;
        }
        // Chiudi eventuali pannelli aperti così il modal di rinascita non entra mai in conflitto
        openDrawer = null;
        if (drawerContainer) drawerContainer.innerHTML = '';
        saveAccount(account!);
        dungeonScene?.setPaused(true);
        showOverlay(`
          <h3 class="pixel-title" style="margin:0;font-size:0.88rem;color:#F43F5E;">SEI CADUTO IN BATTAGLIA</h3>
          <p style="margin:0;font-size:0.86rem;color:#CBD5E1;line-height:1.5;">
            Hai conservato XP, oro ed equipaggiamento. Rinasci nel Santuario Sicuro, assegna i punti statistica o allena il livello sui campi più vicini!
          </p>
          <button class="btn btn-gold btn-block" id="btn-respawn-sanctuary">Rinasci al Santuario 🕊️</button>
        `);
        document.getElementById('btn-respawn-sanctuary')?.addEventListener('click', () => {
          closeOverlay();
          dungeonScene?.respawnAtSanctuary();
        });
      },
    },
    vInput
  );

  const width = Math.max(320, mount.clientWidth);
  const height = Math.max(260, mount.clientHeight);

  phaserGame = new Phaser.Game({
    type: Phaser.AUTO,
    parent: mount,
    width,
    height,
    pixelArt: true,
    roundPixels: true,
    backgroundColor: '#070B14',
    physics: {
      default: 'arcade',
      arcade: { gravity: { x: 0, y: 0 }, debug: false },
    },
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [dungeonScene],
  });

  dungeonScene.loadZone(initialZoneIdx);

  const char = getActiveCharacter(account)!;
  maybeShowZoneIntroOnce(char, initialZoneIdx, 250);
}

function bindTouchControls(): void {
  const viewport = document.getElementById('world-viewport')!;
  const stick = document.getElementById('floating-joystick')!;
  const knob = document.getElementById('joystick-knob')!;
  const actionsEl = document.getElementById('floating-actions')!;

  let activePointerId: number | null = null;
  let originX = 0;
  let originY = 0;
  const maxR = 44;
  const deadzone = 4;

  const updateStick = (clientX: number, clientY: number) => {
    const rect = viewport.getBoundingClientRect();
    const curX = clientX - rect.left;
    const curY = clientY - rect.top;
    let dx = curX - originX;
    let dy = curY - originY;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    if (dist < deadzone) {
      vInput.moveX = 0;
      vInput.moveY = 0;
    } else {
      vInput.moveX = dx / maxR;
      vInput.moveY = dy / maxR;
    }
  };

  const resetStick = () => {
    activePointerId = null;
    stick.classList.remove('is-visible');
    knob.style.transform = 'translate(-50%, -50%)';
    vInput.moveX = 0;
    vInput.moveY = 0;
  };

  resetFloatingJoystick = resetStick;
  cleanupGlobalTouchListeners?.();
  const onVisChange = () => {
    if (document.hidden) resetStick();
  };
  window.addEventListener('blur', resetStick);
  document.addEventListener('visibilitychange', onVisChange);
  cleanupGlobalTouchListeners = () => {
    window.removeEventListener('blur', resetStick);
    document.removeEventListener('visibilitychange', onVisChange);
  };

  viewport.addEventListener('pointerdown', (e) => {
    // Non intercettare i tap sui pulsanti flottanti Abilità / Pozione
    if (actionsEl.contains(e.target as Node)) return;
    if (activePointerId !== null) return;
    e.preventDefault();
    const rect = viewport.getBoundingClientRect();
    originX = e.clientX - rect.left;
    originY = e.clientY - rect.top;
    activePointerId = e.pointerId;
    try {
      viewport.setPointerCapture(e.pointerId);
    } catch {
      // Alcuni browser mobile possono rifiutare pointer capture su tocchi sintetici
    }

    stick.style.left = `${originX}px`;
    stick.style.top = `${originY}px`;
    stick.classList.add('is-visible');
    knob.style.transform = 'translate(-50%, -50%)';
    vInput.moveX = 0;
    vInput.moveY = 0;
  });

  viewport.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activePointerId) return;
    e.preventDefault();
    updateStick(e.clientX, e.clientY);
  });

  viewport.addEventListener('pointerup', (e) => {
    if (e.pointerId === activePointerId) resetStick();
  });

  viewport.addEventListener('pointercancel', (e) => {
    if (e.pointerId === activePointerId) resetStick();
  });

  viewport.addEventListener('lostpointercapture', () => {
    resetStick();
  });

  document.getElementById('pad-skill')?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    vInput.skillPressed = true;
  });
  document.getElementById('pad-pot')?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    vInput.potionPressed = true;
  });
}

/* ================= 4. IN-WORLD DRAWERS (TRAVEL / STATS / GEAR) ================= */
function renderDrawer(): void {
  if (!openDrawer || !account || !drawerContainer) return;
  const char = getActiveCharacter(account);
  if (!char) return;

  const title =
    openDrawer === 'travel'
      ? '🗺️ Mappa del Mondo & Servizi'
      : openDrawer === 'stats'
        ? `⚡ Statistiche & Prestigio (P${char.prestige})`
        : `🛡️ Equipaggiamento & Forgia (${RACES[char.race].name})`;

  const existingBackdrop = document.getElementById('drawer-backdrop');
  const existingBody = document.getElementById('drawer-body');
  const sameTab = existingBackdrop?.dataset.drawerTab === openDrawer && existingBody !== null;
  const prevScroll = sameTab ? existingBody.scrollTop : 0;

  if (!sameTab) {
    drawerContainer.innerHTML = `
      <div class="drawer-backdrop" id="drawer-backdrop" data-drawer-tab="${openDrawer}">
        <div class="drawer-sheet">
          <div class="drawer-head">
            <strong id="drawer-title" style="font-size:0.94rem;">${esc(title)}</strong>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-close-drawer">Torna al Gioco</button>
          </div>
          <div class="drawer-body" id="drawer-body"></div>
        </div>
      </div>
    `;

    document.getElementById('drawer-backdrop')?.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).id === 'drawer-backdrop') closeDrawer();
    });
    document.getElementById('btn-close-drawer')?.addEventListener('click', closeDrawer);
  } else {
    const titleEl = document.getElementById('drawer-title');
    if (titleEl) titleEl.textContent = title;
  }

  const body = document.getElementById('drawer-body')!;
  if (openDrawer === 'travel') renderTravelDrawer(body, char);
  else if (openDrawer === 'stats') renderStatsDrawer(body, char);
  else renderGearDrawer(body, char);

  // Ripristina esattamente la posizione di scroll senza tornare mai all'inizio!
  if (sameTab) {
    body.scrollTop = prevScroll;
    requestAnimationFrame(() => {
      body.scrollTop = prevScroll;
    });
  }
}

function renderTravelDrawer(container: HTMLElement, char: CharacterSave): void {
  const sealColors = ['#3B82F6', '#22C55E', '#D97706', '#06B6D4', '#EF4444'];
  const curZ = char.currentZone ?? 0;

  container.innerHTML = `
    <div class="seals-bar" style="margin:0;">
      <div>
        <strong>Sigilli: ${char.clearedSeals.length}/5</strong> · 🏆 Vittorie: <strong class="mono">${account!.totalVictories}</strong>
        <div style="font-size:0.71rem;color:var(--muted);">Cammina sui portali o teletrasportati nelle regioni sbloccate</div>
      </div>
      <div class="seals-dots">
        ${sealColors
          .map((col, idx) => `<span class="seal-gem" style="${char.clearedSeals.includes(idx) ? `background:${col};border-color:#fff;` : ''}"></span>`)
          .join('')}
      </div>
    </div>

    <div style="display:flex;gap:6px;flex-wrap:wrap;">
      <button class="btn btn-green btn-sm" style="flex:1;" id="btn-buy-pot" ${char.gold < POTION_COST || char.potions >= 9 ? 'disabled' : ''}>
        🧪 Pozione (${POTION_COST}💰) · ${char.potions}/9
      </button>
      <button class="btn btn-ghost btn-sm" id="btn-dr-heroes">👥 Eroi</button>
      <button class="btn btn-ghost btn-sm" id="btn-dr-backup">💾 Backup</button>
    </div>

    <div class="zone-list">
      ${ZONES.filter((z) => z.index < 6 || (char.superDemonKingDefeats || 0) >= 1)
        .map((z) => {
          const isLama = z.index === 6;
          const isFinal = z.index === 5;
          const unlocked =
            z.index === 0
              ? true
              : isLama
                ? (char.superDemonKingDefeats || 0) >= 1
                : isFinal
                  ? char.clearedSeals.length >= 5
                  : char.clearedSeals.includes(z.index - 1);
          const isHere = curZ === z.index;
          const hasSeal = isLama
            ? (char.xenoBloodDefeats || 0) > 0
            : char.clearedSeals.includes(z.index);
        return `
          <div class="zone-card ${!unlocked ? 'is-locked' : ''}" style="border-left:4px solid ${z.ambientHex};padding:11px;">
            <div class="zone-head">
              <div>
                <div style="font-weight:800;font-size:0.9rem;">${esc(z.name)} ${hasSeal ? '✅' : ''}</div>
                <div class="zone-sub">${esc(z.subtitle)} · Boss: ${esc(z.bossName)}</div>
              </div>
              ${
                isHere
                  ? `<span class="unlock-pill">Sei qui</span>`
                  : unlocked
                    ? `<button type="button" class="btn btn-primary btn-sm" data-tp-zone="${z.index}">Teletrasporto</button>`
                    : `<span class="lock-pill">🔒 Bloccata</span>`
              }
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  document.getElementById('btn-buy-pot')?.addEventListener('click', () => {
    if (buyPotion(char)) {
      saveAccount(account!);
      sfx.heal();
      toast('Pozione acquistata!');
      renderDrawer();
    }
  });
  document.getElementById('btn-dr-heroes')?.addEventListener('click', () => {
    closeDrawer();
    screen = 'characters';
    render();
  });
  document.getElementById('btn-dr-backup')?.addEventListener('click', () => {
    closeDrawer();
    openImportExportModal();
  });

  container.querySelectorAll('[data-tp-zone]').forEach((btn) => {
    btn.addEventListener('click', () => {
      travelToZone(Number((btn as HTMLElement).dataset.tpZone));
    });
  });
}

function renderStatsDrawer(container: HTMLElement, char: CharacterSave): void {
  const derived = computeDerivedStats(account!, char);
  const race = RACES[char.race];
  const readyPrestige = canPrestige(char);
  const p100Endgame = isPrestigeMaxEndgame(char);
  const isEdo =
    account!.accountName.trim().toLowerCase() === 'edo' ||
    char.name.trim().toLowerCase() === 'edo';
  const statDefs: Array<{ key: StatKey; name: string; desc: string }> = [
    { key: 'vit', name: 'Vitalità (VIT)', desc: '+18 HP base e +0.12 HP/s regen' },
    { key: 'forza', name: 'Forza (FOR)', desc: '+2.8 Attacco base su armi e abilità' },
    { key: 'dif', name: 'Difesa (DIF)', desc: '+2.1 Difesa e riduzione danni' },
    { key: 'agi', name: 'Agilità (AGI)', desc: '+1.8% Vel. Attacco, +0.65% Critico e Velocità' },
  ];
  const effectiveAutoQty = autoAssignQty <= 0 ? char.statPoints : Math.min(autoAssignQty, char.statPoints);

  container.innerHTML = `
    ${
      readyPrestige
        ? `
      <div class="prestige-cta" style="margin:0;">
        <div>
          <strong>⭐ Livello 100 Raggiunto!</strong>
          <span>Ascendi a Prestigio ${char.prestige + 1}${(char.prestige + 1) % 10 === 0 ? ' (Attenzione: Nemici ×2!)' : ''}</span>
        </div>
        <button class="btn btn-gold btn-sm" id="btn-do-prestige">Prestigio ${char.prestige + 1}</button>
      </div>
    `
        : ''
    }

    <div class="stat-points-banner" style="margin:0;">
      <span>Punti Statistica disponibili</span>
      <strong class="mono" style="font-size:1.15rem;color:#FACC15;">${char.statPoints}</strong>
    </div>

    <div class="auto-assign-box" style="margin:0;">
      <div style="font-size:0.76rem;font-weight:700;color:#67E8F9;">
        ⚡ Auto-Assegnazione (${race.name}: VIT ${race.autoWeights.vit}% · FOR ${race.autoWeights.forza}% · DIF ${race.autoWeights.dif}% · AGI ${race.autoWeights.agi}%)
      </div>
      <div class="qty-pills">
        ${[1, 5, 10, 25, 0]
          .map((q) => `<button type="button" class="qty-pill ${autoAssignQty === q ? 'is-active' : ''}" data-auto-qty="${q}">${q === 0 ? 'TUTTI' : q}</button>`)
          .join('')}
      </div>
      <div class="auto-row">
        <input id="custom-auto-qty" type="number" min="1" max="${Math.max(1, char.statPoints)}" value="${autoAssignQty === 0 ? char.statPoints : autoAssignQty}" class="input" />
        <button type="button" class="btn btn-xeno btn-sm" style="flex:1;min-height:38px;" id="btn-auto-assign" ${char.statPoints <= 0 ? 'disabled' : ''}>
          Auto-Assegna (${effectiveAutoQty})
        </button>
      </div>
    </div>

    <div class="card">
      ${statDefs
        .map(
          (s) => `
        <div class="stat-row">
          <div>
            <div class="stat-name">${s.name}: <span class="mono" style="color:#60A5FA;">${char.stats[s.key]}</span></div>
            <div class="stat-desc">${s.desc}</div>
          </div>
          <div class="stat-actions">
            <button type="button" class="btn btn-ghost btn-sm" data-add-stat="${s.key}" data-amt="1" ${char.statPoints < 1 ? 'disabled' : ''}>+1</button>
            <button type="button" class="btn btn-ghost btn-sm" data-add-stat="${s.key}" data-amt="5" ${char.statPoints < 5 ? 'disabled' : ''}>+5</button>
          </div>
        </div>
      `
        )
        .join('')}

      <div class="derived-grid">
        <div class="derived-tile"><span>HP / Regen</span><strong style="color:#4ADE80;">${formatNum(derived.maxHp)} · ${formatNum(derived.hpRegenPerSec, true)}/s</strong></div>
        <div class="derived-tile"><span>Attacco / Crit</span><strong style="color:#F87171;">${formatNum(derived.atk)} · ${derived.critPct}%</strong></div>
        <div class="derived-tile"><span>Vel. Attacco / Range</span><strong style="color:#38BDF8;">${derived.attacksPerSec.toFixed(2)}/s · ${derived.attackRangePx}px</strong></div>
        <div class="derived-tile"><span>Difesa / Vel. Mov</span><strong style="color:#60A5FA;">${formatNum(derived.def)} · ${derived.moveSpeed}</strong></div>
        <div class="derived-tile"><span>Prestigio / Nemici</span><strong style="color:#F59E0B;">+${formatNum(derived.prestigeBonusPct)}% · ×${formatNum(derived.enemyTierMult)}</strong></div>
        <div class="derived-tile"><span>Arma Attiva</span><strong style="color:#FDE68A;text-transform:capitalize;">${derived.weaponKind}</strong></div>
      </div>

      <div style="margin-top:10px;padding:10px;border-radius:10px;background:var(--bg);border:1px solid var(--border);font-size:0.76rem;line-height:1.45;">
        <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
          <span>Progresso Prestigio</span>
          <strong class="mono" style="color:#F59E0B;">P${char.prestige}/${MAX_PRESTIGE}</strong>
        </div>
        <div class="xp-bar-wrap" style="height:6px;margin-bottom:6px;">
          <div class="xp-bar-fill" style="width:${char.prestige}%;background:linear-gradient(90deg,#F59E0B,#F43F5E);"></div>
        </div>
        <div style="color:#67E8F9;">
          <strong>Maestria ${race.name} (P100+):</strong> <span class="mono">${derived.raceMasteryPoints}</span> Punti Abilità
          ${p100Endgame ? ' (Endgame attivo: ogni barra XP piena = +1 PA!)' : ''}
        </div>
      </div>

      ${
        isEdo
          ? `
        <div style="margin-top:10px;padding:10px;border-radius:10px;background:linear-gradient(135deg,rgba(250,204,21,0.12),rgba(6,182,212,0.12));border:1.5px solid rgba(250,204,21,0.55);display:flex;flex-direction:column;gap:7px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <strong style="font-size:0.78rem;color:#FDE047;">🕶️ Modalità EDO · Prestigio Libero</strong>
            <span class="mono" style="font-size:0.72rem;color:#67E8F9;">P${char.prestige} / ${MAX_PRESTIGE}</span>
          </div>
          <div class="forge-qty-row">
            <button type="button" class="qty-pill" data-edo-prestige-add="1" ${char.prestige >= MAX_PRESTIGE ? 'disabled' : ''}>+1 P</button>
            <button type="button" class="qty-pill" data-edo-prestige-add="5" ${char.prestige >= MAX_PRESTIGE ? 'disabled' : ''}>+5 P</button>
            <button type="button" class="qty-pill" data-edo-prestige-add="10" ${char.prestige >= MAX_PRESTIGE ? 'disabled' : ''}>+10 P</button>
            <button type="button" class="qty-pill" data-edo-prestige-set="${MAX_PRESTIGE}" ${char.prestige >= MAX_PRESTIGE ? 'disabled' : ''}>P100</button>
          </div>
          <div class="auto-row">
            <input id="edo-custom-prestige" type="number" min="0" max="${MAX_PRESTIGE}" value="${char.prestige}" class="input" />
            <button type="button" class="btn btn-gold btn-sm" style="flex:1;min-height:38px;" id="btn-edo-set-prestige">Imposta Prestigio</button>
          </div>
        </div>
      `
          : ''
      }
    </div>
  `;

  if (isEdo) {
    const applyEdoPrestige = (targetP: number) => {
      const clamped = Math.max(0, Math.min(MAX_PRESTIGE, Math.floor(targetP)));
      if (clamped === char.prestige) return;
      const diff = clamped - char.prestige;
      char.prestige = clamped;
      if (diff > 0) {
        char.statPoints += diff * 4;
      }
      char.updatedAt = Date.now();
      saveAccount(account!);
      sfx.prestige();
      dungeonScene?.loadZone(char.currentZone ?? 0);
      syncPauseState();
      updateWorldStaticHud();
      toast(`🕶️ EDO: Prestigio impostato a P${char.prestige}!`, '#FACC15');
      renderDrawer();
    };

    container.querySelectorAll('[data-edo-prestige-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delta = Number((btn as HTMLElement).dataset.edoPrestigeAdd || 1);
        applyEdoPrestige(char.prestige + delta);
      });
    });

    container.querySelectorAll('[data-edo-prestige-set]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number((btn as HTMLElement).dataset.edoPrestigeSet || 0);
        applyEdoPrestige(val);
      });
    });

    document.getElementById('btn-edo-set-prestige')?.addEventListener('click', () => {
      const inp = document.getElementById('edo-custom-prestige') as HTMLInputElement | null;
      const val = Number(inp?.value ?? char.prestige);
      if (Number.isFinite(val)) applyEdoPrestige(val);
    });
  }

  document.getElementById('btn-do-prestige')?.addEventListener('click', () => {
    if (performPrestige(char)) {
      saveAccount(account!);
      sfx.prestige();
      closeDrawer();
      dungeonScene?.loadZone(0);
      updateWorldStaticHud();
      toast(`⭐ PRESTIGIO ${char.prestige} RAGGIUNTO! Ritorno a Solaria — batti i Boss per aprire i portali!`, '#F59E0B');
    }
  });

  container.querySelectorAll('[data-auto-qty]').forEach((btn) => {
    btn.addEventListener('click', () => {
      autoAssignQty = Number((btn as HTMLElement).dataset.autoQty);
      renderDrawer();
    });
  });

  document.getElementById('custom-auto-qty')?.addEventListener('change', (e) => {
    autoAssignQty = Math.max(1, Math.floor(Number((e.target as HTMLInputElement).value) || 1));
    renderDrawer();
  });

  document.getElementById('btn-auto-assign')?.addEventListener('click', () => {
    const qty = autoAssignQty <= 0 ? char.statPoints : autoAssignQty;
    const delta = autoAssignStatPoints(char, qty);
    const total = delta.vit + delta.forza + delta.dif + delta.agi;
    if (total > 0) {
      saveAccount(account!);
      sfx.levelUp();
      toast(`Assegnati ${total} pt: VIT+${delta.vit} FOR+${delta.forza} DIF+${delta.dif} AGI+${delta.agi}`);
      renderDrawer();
    }
  });

  container.querySelectorAll('[data-add-stat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = (btn as HTMLElement).dataset.addStat as StatKey;
      const amt = Number((btn as HTMLElement).dataset.amt || 1);
      if (assignSingleStat(char, key, amt) > 0) {
        saveAccount(account!);
        sfx.heal();
        renderDrawer();
      }
    });
  });
}

function renderItemStatsLine(item: ItemInstance): string {
  const parts: string[] = [];
  if (item.atk) parts.push(`ATK+${formatNum(item.atk)}`);
  if (item.def) parts.push(`DIF+${formatNum(item.def)}`);
  if (item.hp) parts.push(`HP+${formatNum(item.hp)}`);
  if (item.critPct) parts.push(`CRIT+${item.critPct}%`);
  if (item.speedPct) parts.push(`VEL+${item.speedPct}%`);
  return parts.join(' · ');
}

function renderGearDrawer(container: HTMLElement, char: CharacterSave): void {
  const slots: EquipSlot[] = ['elmo', 'arma', 'scudo', 'gambali', 'talismano'];
  const maxBag = getMaxInventorySize(char);
  const bagUpgradeCost = getBagUpgradeCost(char);
  const canExpandBag = maxBag < MAX_UPGRADED_INVENTORY_SIZE;
  const forgeUnitCost = Math.round((120 + char.highestZoneUnlocked * 95) * (1 + char.prestige * 0.22));
  const maxForgeCount = Math.floor(char.gold / forgeUnitCost);
  const actualForgeCount = forgeQty === 'max' ? maxForgeCount : forgeQty;
  const forgeTotalCost = forgeUnitCost * actualForgeCount;

  const filteredInv =
    invFilterSlot === 'all'
      ? [...char.inventory]
      : char.inventory.filter((i) => i.slot === invFilterSlot);

  const sortedInv = filteredInv.sort((a, b) => {
    const ra = RARITY_ORDER.indexOf(a.rarity);
    const rb = RARITY_ORDER.indexOf(b.rarity);
    const pa = itemPowerScore(a);
    const pb = itemPowerScore(b);
    if (invSortBy === 'rarity') {
      if (rb !== ra) return rb - ra;
      return pb - pa;
    }
    if (invSortBy === 'power') return pb - pa || rb - ra;
    if (invSortBy === 'atk') return b.atk - a.atk || pb - pa;
    if (invSortBy === 'def') return b.def - a.def || pb - pa;
    if (invSortBy === 'hp') return b.hp - a.hp || pb - pa;
    if (invSortBy === 'crit') return b.critPct - a.critPct || pb - pa;
    if (invSortBy === 'speed') return b.speedPct - a.speedPct || pb - pa;
    return b.sellValue - a.sellValue || rb - ra;
  });

  container.innerHTML = `
    <div class="card" style="display:flex;flex-direction:column;gap:9px;background:linear-gradient(135deg,rgba(6,182,212,0.12),rgba(139,92,246,0.12));border-color:rgba(6,182,212,0.45);">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <div>
          <div style="font-weight:800;font-size:0.86rem;color:#67E8F9;">⚒️ Forgia Razziale (${RACES[char.race].name})</div>
          <div style="font-size:0.72rem;color:var(--muted);">Scegli quantità (${formatNum(forgeUnitCost)}💰 cad.) o usa tutto l'oro con MAX</div>
        </div>
        <span class="mono" style="font-size:0.82rem;font-weight:800;color:#FDE68A;">${formatNum(char.gold)}💰</span>
      </div>
      <div class="forge-qty-row">
        ${([1, 10, 100, 'max'] as const)
          .map((q) => {
            const label = q === 'max' ? `MAX (×${formatNum(maxForgeCount)})` : `×${q}`;
            return `
              <button type="button" class="qty-pill ${forgeQty === q ? 'is-active' : ''}" data-forge-qty="${q}">
                ${label}
              </button>
            `;
          })
          .join('')}
      </div>
      <div style="display:flex;gap:6px;">
        <button type="button" class="btn btn-xeno btn-sm" style="flex:1;" id="btn-forge-item" ${actualForgeCount <= 0 || char.gold < forgeTotalCost ? 'disabled' : ''}>
          ${
            forgeQty === 'max'
              ? actualForgeCount > 0
                ? `⚒️ Forgia MAX ×${formatNum(actualForgeCount)} (${formatNum(forgeTotalCost)}💰)`
                : `Oro insufficiente (${formatNum(forgeUnitCost)}💰)`
              : `⚒️ Forgia ×${formatNum(actualForgeCount)} (${formatNum(forgeTotalCost)}💰)`
          }
        </button>
        <button type="button" class="btn btn-gold btn-sm" id="btn-open-auto-forge">
          🤖 Auto-Forgia
        </button>
      </div>
    </div>

    <div class="card">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:8px;flex-wrap:wrap;">
        <strong style="font-size:0.86rem;">Equipaggiamento Attivo</strong>
        <div style="display:flex;align-items:center;gap:6px;">
          <button type="button" class="auto-equip-toggle ${char.autoEquipBest ? 'is-on' : ''}" id="btn-toggle-auto-equip">
            <span class="auto-equip-dot"></span>
            <span>Auto-Equip: ${char.autoEquipBest ? 'ON' : 'OFF'}</span>
          </button>
          ${char.inventory.length > 0 ? `<button type="button" class="btn btn-primary btn-sm" id="btn-equip-best">⚡ Migliori</button>` : ''}
        </div>
      </div>

      ${(() => {
        const pref = char.preferredWeapon || 'any';
        const allOwnedWeapons = [
          ...(char.equipment.arma ? [char.equipment.arma] : []),
          ...char.inventory.filter((i) => i.slot === 'arma'),
        ];
        const countKind = (k: WeaponKind) => allOwnedWeapons.filter((w) => w.kind === k).length;
        const opts: Array<{ id: WeaponKind | 'any'; label: string }> = [
          { id: 'any', label: 'Tutte' },
          { id: 'spada', label: `⚔️ Spada (${countKind('spada')})` },
          { id: 'arco', label: `🏹 Arco (${countKind('arco')})` },
          { id: 'falce', label: `🌙 Falce (${countKind('falce')})` },
        ];
        return `
          <div class="pref-weapon-bar">
            <span class="pref-weapon-label">Arma Auto-Equip:</span>
            <div class="pref-weapon-pills">
              ${opts
                .map(
                  (o) => `
                <button type="button" class="pref-weapon-pill ${pref === o.id ? 'is-active' : ''}" data-pref-weapon="${o.id}">
                  ${o.label}
                </button>
              `
                )
                .join('')}
            </div>
          </div>
        `;
      })()}
      <div class="equip-grid" style="margin:0;">
        ${slots
          .map((slot) => {
            const item = char.equipment[slot];
            if (!item) {
              return `<div class="item-card" style="opacity:0.55;border-style:dashed;"><div class="item-info"><div class="item-title">${SLOT_LABELS[slot]} — Vuoto</div></div></div>`;
            }
            const r = RARITIES[item.rarity];
            return `
              <div class="item-card" style="border-color:${r.colorHex};background:${r.bgHex};">
                <img class="item-icon" src="${renderItemIconDataUrl(item.kind, item.race, item.rarity)}" alt="" style="border-color:${r.colorHex};" />
                <div class="item-info">
                  <div class="item-title">
                    <span>${esc(item.name)}</span>
                    <span class="rarity-tag" style="background:${r.colorHex};color:#0B0F1A;">${r.name}</span>
                  </div>
                  <div class="item-stats">${ITEM_KIND_LABELS[item.kind]} · ${renderItemStatsLine(item)}</div>
                  <div class="item-bonus" style="color:${r.colorHex};">${esc(item.rarityBonus.label)}</div>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>

    <div class="card">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
          <strong style="font-size:0.88rem;">🎒 Zaino (${char.inventory.length}/${maxBag})</strong>
          ${
            canExpandBag
              ? `<button type="button" class="btn-expand-bag" id="btn-expand-bag" ${char.gold < bagUpgradeCost ? 'disabled' : ''}>
                  ➕ +${BAG_UPGRADE_STEP} Slot · ${formatNum(bagUpgradeCost)}💰
                </button>`
              : `<span class="xeno-safe-pill">MAX ${maxBag}</span>`
          }
        </div>
        <label class="inv-sort-wrap">
          <span>Ordina:</span>
          <select id="inv-sort-select" class="inv-sort-select">
            <option value="rarity" ${invSortBy === 'rarity' ? 'selected' : ''}>Rarità ↓</option>
            <option value="power" ${invSortBy === 'power' ? 'selected' : ''}>Potere ↓</option>
            <option value="atk" ${invSortBy === 'atk' ? 'selected' : ''}>Attacco ↓</option>
            <option value="def" ${invSortBy === 'def' ? 'selected' : ''}>Difesa ↓</option>
            <option value="hp" ${invSortBy === 'hp' ? 'selected' : ''}>Vita HP ↓</option>
            <option value="crit" ${invSortBy === 'crit' ? 'selected' : ''}>Critico ↓</option>
            <option value="speed" ${invSortBy === 'speed' ? 'selected' : ''}>Velocità ↓</option>
            <option value="gold" ${invSortBy === 'gold' ? 'selected' : ''}>Valore 💰 ↓</option>
          </select>
        </label>
      </div>

      <div class="inv-filter-row">
        <button type="button" class="inv-filter-chip ${invFilterSlot === 'all' ? 'is-active' : ''}" data-inv-filter="all">
          Tutti (${char.inventory.length})
        </button>
        ${slots
          .map((slot) => {
            const cnt = char.inventory.filter((i) => i.slot === slot).length;
            return `
              <button type="button" class="inv-filter-chip ${invFilterSlot === slot ? 'is-active' : ''}" data-inv-filter="${slot}">
                ${SLOT_LABELS[slot]} (${cnt})
              </button>
            `;
          })
          .join('')}
      </div>

      ${(() => {
        if (char.inventory.length === 0) return '';
        const nonXeno = char.inventory.filter((i) => i.rarity !== 'xeno');
        const totalNonXenoGold = nonXeno.reduce((acc, i) => acc + i.sellValue, 0);
        const allRarities: RarityId[] = ['comune', 'raro', 'epico', 'leggendario', 'mitico', 'xeno'];
        const pills = allRarities
          .map((rid) => {
            const matching = char.inventory.filter((i) => i.rarity === rid);
            if (matching.length === 0) return '';
            const goldSum = matching.reduce((acc, i) => acc + i.sellValue, 0);
            const r = RARITIES[rid];
            return `
              <button
                type="button"
                class="quick-sell-btn"
                data-sell-rarity="${rid}"
                style="--q-col:${r.colorHex};--q-bg:${r.bgHex};"
              >
                <span class="quick-sell-left">
                  <span class="quick-sell-dot" style="background:${r.colorHex};"></span>
                  <span>${r.name}</span>
                  <span class="quick-sell-cnt">${matching.length}</span>
                </span>
                <span class="quick-sell-gold mono">+${formatNum(goldSum)}💰</span>
              </button>
            `;
          })
          .filter(Boolean)
          .join('');
        return `
          <div class="quick-sell-panel">
            <div class="quick-sell-head">
              <span style="font-size:0.75rem;font-weight:800;color:#E2E8F0;">💰 Vendita Rapida per Rarità</span>
              <span class="xeno-safe-pill">Xeno vendibile solo dal tasto dedicato</span>
            </div>
            <div class="quick-sell-grid">${pills}</div>
            ${
              nonXeno.length > 0
                ? `<button type="button" class="btn-sell-all-hero" id="btn-sell-all-non-xeno">
                    <span>🗑️ Vendi Tutti i non-Xeno (${nonXeno.length})</span>
                    <span class="sell-gold-badge mono">+${formatNum(totalNonXenoGold)}💰</span>
                  </button>`
                : ''
            }
          </div>
        `;
      })()}

      ${
        sortedInv.length === 0
          ? `<div style="font-size:0.8rem;color:var(--muted);text-align:center;padding:14px;">Nessun oggetto ${invFilterSlot === 'all' ? 'nello zaino' : `nella categoria ${SLOT_LABELS[invFilterSlot]}`}.</div>`
          : `<div class="equip-grid" style="margin:0;">
              ${sortedInv
                .map((item) => {
                  const r = RARITIES[item.rarity];
                  const cur = char.equipment[item.slot];
                  const better = !cur || itemPowerScore(item) > itemPowerScore(cur);
                  return `
                    <div class="item-card" style="border-color:${r.colorHex};">
                      <img class="item-icon" src="${renderItemIconDataUrl(item.kind, item.race, item.rarity)}" alt="" style="border-color:${r.colorHex};" />
                      <div class="item-info">
                        <div class="item-title">
                          <span>${esc(item.name)}</span>
                          <span class="rarity-tag" style="background:${r.colorHex};color:#0B0F1A;">${r.name}</span>
                          ${better ? `<span style="color:#4ADE80;font-size:0.72rem;">▲</span>` : ''}
                        </div>
                        <div class="item-stats">${ITEM_KIND_LABELS[item.kind]} · ${renderItemStatsLine(item)}</div>
                        <div class="item-bonus" style="color:${r.colorHex};">${esc(item.rarityBonus.label)}</div>
                      </div>
                      <div class="item-btns">
                        <button type="button" class="btn-equip-item" data-equip-id="${item.id}">⚡ Usa</button>
                        <button type="button" class="btn-sell-item" data-sell-id="${item.id}">
                          <span>Vendi</span>
                          <strong class="mono">+${formatNum(item.sellValue)}💰</strong>
                        </button>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>`
      }
    </div>
  `;

  document.getElementById('btn-open-auto-forge')?.addEventListener('click', () => {
    openAutoForgeModal(char, forgeUnitCost);
  });

  document.getElementById('btn-expand-bag')?.addEventListener('click', () => {
    const res = upgradeInventoryCapacity(char);
    if (res.ok) {
      saveAccount(account!);
      sfx.heal();
      updateWorldStaticHud();
      toast(`🎒 Zaino espanso a ${res.newCap} slot! (-${formatNum(res.cost)}💰)`, '#22C55E');
      renderDrawer();
    } else {
      toast(`Oro insufficiente (servono ${formatNum(res.cost)}💰)`, '#F43F5E');
    }
  });

  document.getElementById('inv-sort-select')?.addEventListener('change', (e) => {
    invSortBy = (e.target as HTMLSelectElement).value as InvSortKey;
    renderDrawer();
  });

  container.querySelectorAll('[data-inv-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      invFilterSlot = (btn as HTMLElement).dataset.invFilter as 'all' | EquipSlot;
      renderDrawer();
    });
  });

  container.querySelectorAll('[data-forge-qty]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const raw = (btn as HTMLElement).dataset.forgeQty;
      if (raw === 'max') {
        forgeQty = 'max';
        renderDrawer();
      } else {
        const q = Number(raw);
        if (q === 1 || q === 10 || q === 100) {
          forgeQty = q;
          renderDrawer();
        }
      }
    });
  });

  document.getElementById('btn-forge-item')?.addEventListener('click', () => {
    if (actualForgeCount <= 0 || char.gold < forgeTotalCost) return;
    char.gold -= forgeTotalCost;

    // Genera tutti gli N oggetti subito
    const rolled: ItemInstance[] = [];
    for (let i = 0; i < actualForgeCount; i++) {
      rolled.push(
        generateRacialDrop({
          race: char.race,
          zoneIndex: Math.min(4, char.highestZoneUnlocked),
          charLevel: char.level,
          prestige: char.prestige,
          isBoss: false,
        })
      );
    }

    // Priorità di inserimento nello zaino: rarità più alta e potere maggiore entrano per primi!
    // Se lo zaino è pieno ma esce un oggetto più raro del peggiore nello zaino, scambia e vende il peggiore.
    const keptIds = new Set<string>();
    let autoSoldCount = 0;
    let autoSoldGold = 0;
    const byBest = [...rolled].sort((a, b) => {
      const ra = RARITY_ORDER.indexOf(a.rarity);
      const rb = RARITY_ORDER.indexOf(b.rarity);
      if (rb !== ra) return rb - ra;
      return itemPowerScore(b) - itemPowerScore(a);
    });

    for (const item of byBest) {
      if (char.inventory.length < maxBag) {
        char.inventory.unshift(item);
        keptIds.add(item.id);
      } else {
        // Cerca il peggior oggetto non-Xeno nello zaino
        let worstIdx = -1;
        let worstRank = Infinity;
        let worstScore = Infinity;
        for (let k = 0; k < char.inventory.length; k++) {
          const invIt = char.inventory[k];
          if (invIt.rarity === 'xeno') continue;
          const rk = RARITY_ORDER.indexOf(invIt.rarity);
          const sc = itemPowerScore(invIt);
          if (rk < worstRank || (rk === worstRank && sc < worstScore)) {
            worstRank = rk;
            worstScore = sc;
            worstIdx = k;
          }
        }
        const newRank = RARITY_ORDER.indexOf(item.rarity);
        const newScore = itemPowerScore(item);
        if (worstIdx !== -1 && (newRank > worstRank || (newRank === worstRank && newScore > worstScore))) {
          const [replaced] = char.inventory.splice(worstIdx, 1);
          keptIds.delete(replaced.id);
          char.gold += replaced.sellValue;
          autoSoldCount += 1;
          autoSoldGold += replaced.sellValue;
          char.inventory.unshift(item);
          keptIds.add(item.id);
        } else {
          char.gold += item.sellValue;
          autoSoldCount += 1;
          autoSoldGold += item.sellValue;
        }
      }
    }

    if (char.autoEquipBest) {
      const autoChanged = equipBestFromInventory(char);
      if (autoChanged > 0) {
        dungeonScene?.refreshPlayerStats(false);
        toast(`⚡ Auto-equipaggiati ${autoChanged} oggetti migliori!`, '#22C55E');
      }
    }

    saveAccount(account!);
    updateWorldStaticHud();
    openForgeSequenceOverlay(rolled, keptIds, forgeTotalCost, autoSoldCount, autoSoldGold);
  });

  container.querySelectorAll('[data-pref-weapon]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextPref = (btn as HTMLElement).dataset.prefWeapon as WeaponKind | 'any';
      char.preferredWeapon = nextPref;
      // Equipaggia subito la migliore arma di quella tipologia se presente nello zaino
      const switched = equipBestFromInventory(char);
      saveAccount(account!);
      if (switched > 0) {
        dungeonScene?.refreshPlayerStats(false);
        sfx.loot(false);
      }
      const label = nextPref === 'any' ? 'Tutte le armi' : ITEM_KIND_LABELS[nextPref];
      toast(
        switched > 0
          ? `🎯 Arma preferita: ${label} (equipaggiata la migliore!)`
          : `🎯 Arma preferita: ${label}`,
        '#38BDF8'
      );
      renderDrawer();
    });
  });

  document.getElementById('btn-toggle-auto-equip')?.addEventListener('click', () => {
    char.autoEquipBest = !char.autoEquipBest;
    let upgraded = 0;
    if (char.autoEquipBest) {
      upgraded = equipBestFromInventory(char);
      if (upgraded > 0) dungeonScene?.refreshPlayerStats(false);
    }
    saveAccount(account!);
    toast(
      char.autoEquipBest
        ? upgraded > 0
          ? `🤖 Auto-Equip ON · ${upgraded} migliori equipaggiati`
          : '🤖 Auto-Equip Migliori ATTIVO'
        : '🤖 Auto-Equip Migliori disattivato',
      char.autoEquipBest ? '#22C55E' : '#94A3B8'
    );
    renderDrawer();
  });

  document.getElementById('btn-equip-best')?.addEventListener('click', () => {
    const changed = equipBestFromInventory(char);
    if (changed > 0) {
      saveAccount(account!);
      dungeonScene?.refreshPlayerStats(false);
      sfx.loot(false);
      toast(`⚡ Equipaggiati ${changed} oggetti migliori!`, '#22C55E');
      renderDrawer();
    } else {
      toast('Hai già gli oggetti migliori equipaggiati!');
    }
  });

  container.querySelectorAll('[data-equip-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (equipItem(char, (btn as HTMLElement).dataset.equipId!)) {
        saveAccount(account!);
        sfx.loot(false);
        renderDrawer();
      }
    });
  });

  container.querySelectorAll('[data-sell-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const gold = sellItem(char, (btn as HTMLElement).dataset.sellId!);
      if (gold > 0) {
        saveAccount(account!);
        toast(`Venduto per +${formatNum(gold)} 💰`);
        renderDrawer();
      }
    });
  });

  document.getElementById('btn-sell-all-non-xeno')?.addEventListener('click', () => {
    const res = sellItemsByRarity(char, ['comune', 'raro', 'epico', 'leggendario', 'mitico']);
    if (res.count > 0) {
      saveAccount(account!);
      sfx.loot(false);
      toast(`🗑️ Venduti ${res.count} oggetti (Xeno protetti) per +${formatNum(res.gold)} 💰`, '#F59E0B');
      renderDrawer();
    }
  });

  container.querySelectorAll('[data-sell-rarity]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rid = (btn as HTMLElement).dataset.sellRarity as RarityId;
      const res = sellItemsByRarity(char, [rid], rid === 'xeno');
      if (res.count > 0) {
        saveAccount(account!);
        sfx.loot(false);
        toast(`Venduti ${res.count} ${RARITIES[rid].name} per +${formatNum(res.gold)} 💰`, RARITIES[rid].colorHex);
        renderDrawer();
      }
    });
  });
}

/* ================= AUTO-FORGIA CONTINUA ================= */
function openAutoForgeModal(char: CharacterSave, forgeUnitCost: number): void {
  if (!Array.isArray(char.autoForgeSellRarities)) {
    char.autoForgeSellRarities = ['comune', 'raro'];
  }
  const sellableRarities: RarityId[] = ['comune', 'raro', 'epico', 'leggendario', 'mitico'];

  let running = false;
  let stopReason: string | null = null;
  let totalForged = 0;
  let keptCount = 0;
  let equippedCount = 0;
  let autoSoldCount = 0;
  let autoSoldGold = 0;
  let lastItem: ItemInstance | null = null;
  let lastOutcome: 'kept' | 'equipped' | 'sold' | null = null;
  const counts: Record<RarityId, number> = {
    comune: 0,
    raro: 0,
    epico: 0,
    leggendario: 0,
    mitico: 0,
    xeno: 0,
  };

  const stopLoop = (reason: string) => {
    running = false;
    stopReason = reason;
    if (autoForgeInterval !== null) {
      window.clearInterval(autoForgeInterval);
      autoForgeInterval = null;
    }
    saveAccount(account!);
    updateWorldStaticHud();
    renderAutoForgeUI();
  };

  const stepAutoForge = () => {
    if (!running) return;
    const maxBag = getMaxInventorySize(char);
    const autoSellSet = new Set<RarityId>((char.autoForgeSellRarities || []).filter((r) => r !== 'xeno'));
    const zoneIndex = Math.min(4, char.highestZoneUnlocked);
    const rawLevel = Math.max(1, char.level + zoneIndex * 2);
    const itemLevel = char.prestige * 115 + rawLevel;

    // Pre-calcola sellValue esatto per il fast-path (identico a generateRacialDrop, zero allocazioni!)
    const sellValByRarity: Record<RarityId, number> = {
      comune: Math.max(8, Math.round((10 + itemLevel * 2.4) * RARITIES.comune.sellMult)),
      raro: Math.max(8, Math.round((10 + itemLevel * 2.4) * RARITIES.raro.sellMult)),
      epico: Math.max(8, Math.round((10 + itemLevel * 2.4) * RARITIES.epico.sellMult)),
      leggendario: Math.max(8, Math.round((10 + itemLevel * 2.4) * RARITIES.leggendario.sellMult)),
      mitico: Math.max(8, Math.round((10 + itemLevel * 2.4) * RARITIES.mitico.sellMult)),
      xeno: Math.max(8, Math.round((10 + itemLevel * 2.4) * RARITIES.xeno.sellMult)),
    };

    let bestRankInTick = -1;
    let bestSoldRarityInTick: RarityId | null = null;
    let tickBestHigh = false;
    let tickDidEquip = false;
    let stopMsg: string | null = null;

    // Budget CPU di 26ms per tick così anche 10k× e 1M× restano fluidissimi a 60fps senza mai bloccare lo schermo!
    const deadline = performance.now() + 26;

    for (let step = 0; step < autoForgeSpeed; step++) {
      if (step > 0 && (step & 1023) === 0 && performance.now() >= deadline) {
        break;
      }
      if (char.inventory.length >= maxBag) {
        stopMsg = `🎒 Fermata: Zaino pieno (${char.inventory.length}/${maxBag})`;
        break;
      }
      if (char.gold < forgeUnitCost) {
        stopMsg = `💰 Fermata: Oro esaurito (servono ${forgeUnitCost}💰)`;
        break;
      }

      char.gold -= forgeUnitCost;
      const rolledRarity = rollRarity(zoneIndex, char.prestige, false);
      totalForged += 1;
      counts[rolledRarity] += 1;

      const rRank = RARITY_ORDER.indexOf(rolledRarity);
      const isHigh = rolledRarity === 'leggendario' || rolledRarity === 'mitico' || rolledRarity === 'xeno';
      if (isHigh) tickBestHigh = true;

      // Fast-path per oggetti auto-venduti (evita di creare milioni di oggetti inutili a 10k× / 1M×)
      if (rolledRarity !== 'xeno' && autoSellSet.has(rolledRarity)) {
        const sv = sellValByRarity[rolledRarity];
        char.gold += sv;
        autoSoldCount += 1;
        autoSoldGold += sv;
        if (rRank > bestRankInTick) {
          bestRankInTick = rRank;
          bestSoldRarityInTick = rolledRarity;
        }
      } else {
        const item = generateRacialDrop({
          race: char.race,
          zoneIndex,
          charLevel: char.level,
          prestige: char.prestige,
          isBoss: false,
          forcedRarity: rolledRarity,
        });

        let outcome: 'kept' | 'equipped' = 'kept';
        let didEquip = false;
        if (char.autoEquipBest) {
          const res = tryAutoEquipItem(char, item);
          if (res.equipped) {
            didEquip = true;
            tickDidEquip = true;
            equippedCount += 1;
            outcome = 'equipped';
            const swapped = char.inventory[0];
            if (swapped && swapped.rarity !== 'xeno' && autoSellSet.has(swapped.rarity)) {
              char.inventory.shift();
              char.gold += swapped.sellValue;
              autoSoldCount += 1;
              autoSoldGold += swapped.sellValue;
            }
          }
        }
        if (!didEquip) {
          char.inventory.unshift(item);
          keptCount += 1;
        }

        if (rRank >= bestRankInTick) {
          bestRankInTick = rRank;
          bestSoldRarityInTick = null;
          lastItem = item;
          lastOutcome = outcome;
        }
      }

      if (char.inventory.length >= maxBag) {
        stopMsg = `🎒 Fermata: Zaino pieno (${char.inventory.length}/${maxBag})`;
        break;
      }
      if (char.gold < forgeUnitCost) {
        stopMsg = `💰 Fermata: Oro esaurito`;
        break;
      }
    }

    // Se in questo tick tutti gli oggetti sono stati auto-venduti, mostra un'anteprima dell'ultimo migliore venduto
    if (bestSoldRarityInTick) {
      lastItem = generateRacialDrop({
        race: char.race,
        zoneIndex,
        charLevel: char.level,
        prestige: char.prestige,
        isBoss: false,
        forcedRarity: bestSoldRarityInTick,
      });
      lastOutcome = 'sold';
    }

    if (tickDidEquip) dungeonScene?.refreshPlayerStats(false);
    if (tickBestHigh || totalForged % 3 === 0 || autoForgeSpeed > 1) {
      sfx.loot(tickBestHigh);
    }

    saveAccount(account!);
    updateWorldStaticHud();

    if (stopMsg) {
      stopLoop(stopMsg);
      return;
    }

    renderAutoForgeUI();
  };

  const startLoop = () => {
    const maxBag = getMaxInventorySize(char);
    if (char.inventory.length >= maxBag) {
      toast(`Zaino pieno (${char.inventory.length}/${maxBag})! Vendi o espandi lo zaino.`, '#F43F5E');
      return;
    }
    if (char.gold < forgeUnitCost) {
      toast(`Oro insufficiente (servono ${forgeUnitCost}💰)`, '#F43F5E');
      return;
    }
    running = true;
    stopReason = null;
    if (autoForgeInterval !== null) window.clearInterval(autoForgeInterval);
    stepAutoForge();
    if (running) {
      autoForgeInterval = window.setInterval(stepAutoForge, 110);
    }
  };

  const renderAutoForgeUI = () => {
    const maxBag = getMaxInventorySize(char);
    const bagFull = char.inventory.length >= maxBag;
    const bagUpgradeCost = getBagUpgradeCost(char);
    const canExpand = maxBag < MAX_UPGRADED_INVENTORY_SIZE;
    const selectedSell = new Set<RarityId>(char.autoForgeSellRarities || []);

    const summaryPills = [...RARITY_ORDER]
      .reverse()
      .filter((rid) => counts[rid] > 0)
      .map((rid) => {
        const r = RARITIES[rid];
        return `<span class="forge-recap-pill" style="border-color:${r.colorHex};color:${r.colorHex};background:${r.bgHex};">${r.name}: ${formatNum(counts[rid])}</span>`;
      })
      .join('');

    const lastCardHtml = lastItem
      ? (() => {
          const r = RARITIES[lastItem.rarity];
          const badge =
            lastOutcome === 'equipped'
              ? `<span style="color:#38BDF8;">⚡ Auto-Equip!</span>`
              : lastOutcome === 'sold'
                ? `<span style="color:#FDE68A;">💰 Auto-Venduto (+${formatNum(lastItem.sellValue)}💰)</span>`
                : `<span style="color:#4ADE80;">🎒 Tenuto nello zaino</span>`;
          return `
            <div class="item-card" style="border-color:${r.colorHex};background:${r.bgHex};padding:9px;">
              <img class="item-icon" style="width:40px;height:40px;border-color:${r.colorHex};" src="${renderItemIconDataUrl(lastItem.kind, lastItem.race, lastItem.rarity)}" alt="" />
              <div class="item-info">
                <div class="item-title" style="font-size:0.82rem;">
                  <span>${esc(lastItem.name)}</span>
                  <span class="rarity-tag" style="background:${r.colorHex};color:#0B0F1A;">${r.name}</span>
                </div>
                <div class="item-stats" style="font-size:0.7rem;">${ITEM_KIND_LABELS[lastItem.kind]} · ${renderItemStatsLine(lastItem)}</div>
                <div class="mono" style="font-size:0.7rem;font-weight:800;margin-top:2px;">${badge}</div>
              </div>
            </div>
          `;
        })()
      : '';

    showOverlay(`
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <h3 class="pixel-title" style="margin:0;font-size:0.82rem;color:#FACC15;">🤖 AUTO-FORGIA</h3>
        <span class="mono" style="font-size:0.75rem;color:#FDE68A;font-weight:800;">${formatNum(char.gold)}💰 · 🎒 ${char.inventory.length}/${maxBag}</span>
      </div>

      <div style="display:flex;flex-direction:column;gap:5px;">
        <span style="font-size:0.74rem;font-weight:800;color:#CBD5E1;">⚡ Velocità Auto-Forgia:</span>
        <div class="autoforge-speed-grid">
          ${AUTO_FORGE_SPEEDS.map(
            (spd) => `
            <button type="button" class="qty-pill ${autoForgeSpeed === spd.value ? 'is-active' : ''}" data-af-speed="${spd.value}">
              ${spd.label}
            </button>
          `
          ).join('')}
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:6px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
          <span style="font-size:0.74rem;font-weight:800;color:#CBD5E1;">Vendi in automatico durante la forgiatura:</span>
          <span class="xeno-safe-pill">🛡️ Xeno salvo</span>
        </div>
        <div class="autoforge-rarity-grid">
          ${sellableRarities
            .map((rid) => {
              const r = RARITIES[rid];
              const on = selectedSell.has(rid);
              return `
                <button
                  type="button"
                  class="autoforge-rarity-chip ${on ? 'is-selected' : ''}"
                  data-af-sell="${rid}"
                  style="--af-col:${r.colorHex};--af-bg:${r.bgHex};"
                >
                  <span>${on ? '✓' : '+'} ${r.name}</span>
                </button>
              `;
            })
            .join('')}
        </div>
      </div>

      ${lastCardHtml}

      ${
        totalForged > 0
          ? `
        <div class="autoforge-stats-row">
          <div><span>Forgiati</span><strong class="mono">${formatNum(totalForged)}</strong></div>
          <div><span>Tenuti</span><strong class="mono" style="color:#4ADE80;">${formatNum(keptCount + equippedCount)}</strong></div>
          <div><span>Venduti</span><strong class="mono" style="color:#FDE68A;">${formatNum(autoSoldCount)} (+${formatNum(autoSoldGold)}💰)</strong></div>
        </div>
        ${summaryPills ? `<div class="forge-recap-pills">${summaryPills}</div>` : ''}
      `
          : `<div style="font-size:0.75rem;color:var(--muted);line-height:1.4;">
              Costo: <strong class="mono" style="color:#FDE68A;">${formatNum(forgeUnitCost)}💰</strong> per oggetto. Si ferma automaticamente quando finisci l'oro, quando lo zaino raggiunge <strong>${maxBag}</strong> oggetti, o quando premi <strong>STOP</strong>.
            </div>`
      }

      ${
        stopReason
          ? `<div style="font-size:0.76rem;font-weight:800;color:#FDE68A;background:rgba(245,158,11,0.14);border:1px solid rgba(245,158,11,0.4);padding:7px 10px;border-radius:8px;text-align:center;">
              ${esc(stopReason)}
            </div>`
          : ''
      }

      ${
        !running && bagFull && canExpand
          ? `<button type="button" class="btn btn-green btn-sm btn-block" id="btn-af-expand-bag" ${char.gold < bagUpgradeCost ? 'disabled' : ''}>
              ➕ Espandi Zaino +${BAG_UPGRADE_STEP} Slot (${formatNum(bagUpgradeCost)}💰)
            </button>`
          : ''
      }

      <div style="display:flex;gap:8px;">
        ${
          running
            ? `<button type="button" class="btn btn-danger btn-block" id="btn-af-stop">⏹️ STOP Auto-Forgia</button>`
            : `
              <button type="button" class="btn btn-ghost" style="flex:1;" id="btn-af-close">Chiudi</button>
              <button type="button" class="btn btn-gold" style="flex:1.4;" id="btn-af-start" ${char.gold < forgeUnitCost || bagFull ? 'disabled' : ''}>
                ${totalForged > 0 ? '▶️ Riprendi' : '▶️ Avvia Auto-Forgia'}
              </button>
            `
        }
      </div>
    `);

    document.querySelectorAll('[data-af-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = Number((btn as HTMLElement).dataset.afSpeed) as AutoForgeSpeed;
        if (AUTO_FORGE_SPEEDS.some((x) => x.value === s)) {
          autoForgeSpeed = s;
          renderAutoForgeUI();
        }
      });
    });

    document.querySelectorAll('[data-af-sell]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rid = (btn as HTMLElement).dataset.afSell as RarityId;
        const set = new Set<RarityId>(char.autoForgeSellRarities || []);
        if (set.has(rid)) set.delete(rid);
        else set.add(rid);
        char.autoForgeSellRarities = Array.from(set);
        saveAccount(account!);
        renderAutoForgeUI();
      });
    });

    document.getElementById('btn-af-start')?.addEventListener('click', startLoop);
    document.getElementById('btn-af-stop')?.addEventListener('click', () => {
      stopLoop('⏹️ Fermata dall’utente');
    });
    document.getElementById('btn-af-expand-bag')?.addEventListener('click', () => {
      const res = upgradeInventoryCapacity(char);
      if (res.ok) {
        saveAccount(account!);
        sfx.heal();
        stopReason = null;
        toast(`🎒 Zaino espanso a ${res.newCap} slot!`, '#22C55E');
        renderAutoForgeUI();
      }
    });
    document.getElementById('btn-af-close')?.addEventListener('click', () => {
      closeOverlay();
      renderDrawer();
    });
  };

  renderAutoForgeUI();
}

/* ================= MULTI-FORGE ANIMATION & RECAP ================= */
function openForgeSequenceOverlay(
  rolled: ItemInstance[],
  keptIds: Set<string>,
  totalSpent: number,
  autoSoldCount: number,
  autoSoldGold: number
): void {
  const total = rolled.length;

  const renderRecap = () => {
    if (forgeAnimTimer !== null) {
      window.clearTimeout(forgeAnimTimer);
      forgeAnimTimer = null;
    }

    const counts: Record<RarityId, number> = {
      comune: 0,
      raro: 0,
      epico: 0,
      leggendario: 0,
      mitico: 0,
      xeno: 0,
    };
    for (const it of rolled) counts[it.rarity] += 1;

    const sortedAll = [...rolled].sort((a, b) => {
      const ra = RARITY_ORDER.indexOf(a.rarity);
      const rb = RARITY_ORDER.indexOf(b.rarity);
      if (rb !== ra) return rb - ra;
      return itemPowerScore(b) - itemPowerScore(a);
    });

    const summaryPills = [...RARITY_ORDER]
      .reverse()
      .filter((rid) => counts[rid] > 0)
      .map((rid) => {
        const r = RARITIES[rid];
        return `<span class="forge-recap-pill" style="border-color:${r.colorHex};color:${r.colorHex};background:${r.bgHex};">${r.name}: ${counts[rid]}</span>`;
      })
      .join('');

    showOverlay(`
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <h3 class="pixel-title" style="margin:0;font-size:0.84rem;color:#67E8F9;">⚒️ RECAP FORGIA (×${formatNum(total)})</h3>
        <span class="mono" style="font-size:0.74rem;color:#FDE68A;">-${formatNum(totalSpent)}💰</span>
      </div>

      <div class="forge-recap-pills">${summaryPills}</div>

      ${
        autoSoldCount > 0
          ? `<div style="font-size:0.74rem;color:#FDE68A;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.35);padding:7px 10px;border-radius:8px;">
              Zaino pieno: <strong>${formatNum(autoSoldCount)}</strong> oggetti meno rari auto-venduti per <strong>+${formatNum(autoSoldGold)}💰</strong> (migliori salvati nello zaino).
            </div>`
          : ''
      }

      <div class="forge-recap-list">
        ${sortedAll
          .slice(0, 120)
          .map((item) => {
            const r = RARITIES[item.rarity];
            const kept = keptIds.has(item.id);
            return `
              <div class="item-card" style="padding:8px;border-color:${r.colorHex};background:${r.bgHex};">
                <img class="item-icon" style="width:36px;height:36px;border-color:${r.colorHex};" src="${renderItemIconDataUrl(item.kind, item.race, item.rarity)}" alt="" />
                <div class="item-info">
                  <div class="item-title" style="font-size:0.8rem;">
                    <span>${esc(item.name)}</span>
                    <span class="rarity-tag" style="background:${r.colorHex};color:#0B0F1A;">${r.name}</span>
                  </div>
                  <div class="item-stats" style="font-size:0.7rem;">${ITEM_KIND_LABELS[item.kind]} · ${renderItemStatsLine(item)}</div>
                </div>
                <span class="mono" style="font-size:0.7rem;font-weight:800;white-space:nowrap;color:${kept ? '#4ADE80' : '#FDE68A'};">
                  ${kept ? '🎒 Zaino' : `+${formatNum(item.sellValue)}💰`}
                </span>
              </div>
            `;
          })
          .join('')}
        ${
          sortedAll.length > 120
            ? `<div style="text-align:center;font-size:0.75rem;color:var(--muted);padding:6px;">
                … e altri <strong>${sortedAll.length - 120}</strong> oggetti (già conteggiati nel riepilogo sopra).
              </div>`
            : ''
        }
      </div>

      <button type="button" class="btn btn-gold btn-block" id="btn-forge-recap-close">Chiudi e vai allo Zaino</button>
    `);

    document.getElementById('btn-forge-recap-close')?.addEventListener('click', () => {
      closeOverlay();
      renderDrawer();
    });
  };

  const renderStep = (idx: number) => {
    if (idx >= total) {
      renderRecap();
      return;
    }

    const item = rolled[idx];
    const r = RARITIES[item.rarity];
    const kept = keptIds.has(item.id);
    const isHigh = item.rarity === 'leggendario' || item.rarity === 'mitico' || item.rarity === 'xeno';
    const pct = Math.round(((idx + 1) / total) * 100);

    if (isHigh || total <= 10 || idx % 2 === 0) {
      sfx.loot(isHigh);
    }

    showOverlay(`
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <h3 class="pixel-title" style="margin:0;font-size:0.8rem;color:#67E8F9;">⚒️ FORGIATURA IN CORSO</h3>
        <span class="mono" style="font-size:0.78rem;font-weight:800;color:#FDE68A;">${idx + 1} / ${total}</span>
      </div>

      <div class="forge-progress-bar">
        <div class="forge-progress-fill" style="width:${pct}%;"></div>
      </div>

      <div class="forge-stage">
        <div
          class="forge-reveal-card"
          style="border-color:${r.colorHex};background:${r.bgHex};box-shadow:0 0 ${isHigh ? '28px' : '14px'} ${r.colorHex}55;"
        >
          <span class="rarity-tag" style="background:${r.colorHex};color:#0B0F1A;font-size:0.72rem;padding:3px 9px;">${r.name}</span>
          <img
            class="forge-reveal-icon"
            style="border-color:${r.colorHex};"
            src="${renderItemIconDataUrl(item.kind, item.race, item.rarity)}"
            alt=""
          />
          <div style="font-weight:800;font-size:0.96rem;color:#FFFFFF;">${esc(item.name)}</div>
          <div class="item-stats" style="margin:0;">${ITEM_KIND_LABELS[item.kind]} · ${renderItemStatsLine(item)}</div>
          <div class="item-bonus" style="color:${r.colorHex};margin:0;">${esc(item.rarityBonus.label)}</div>
          <div class="mono" style="font-size:0.74rem;font-weight:800;color:${kept ? '#4ADE80' : '#FDE68A'};">
            ${kept ? '🎒 Aggiunto allo zaino' : `💰 Zaino pieno · Auto-venduto (+${item.sellValue}💰)`}
          </div>
        </div>
      </div>

      <div style="display:flex;gap:8px;">
        ${
          total > 1
            ? `<button type="button" class="btn btn-gold btn-block" id="btn-forge-skip">⏭️ Salta Tutto (${total} oggetti)</button>`
            : `<button type="button" class="btn btn-gold btn-block" id="btn-forge-done-single">Ottieni Oggetto</button>`
        }
      </div>
    `);

    document.getElementById('btn-forge-skip')?.addEventListener('click', () => {
      renderRecap();
    });
    document.getElementById('btn-forge-done-single')?.addEventListener('click', () => {
      closeOverlay();
      renderDrawer();
    });

    if (total > 1) {
      const baseDelay = total > 100 ? 85 : total >= 100 ? 150 : 400;
      const delay = isHigh ? baseDelay + 220 : baseDelay;
      forgeAnimTimer = window.setTimeout(() => {
        renderStep(idx + 1);
      }, delay);
    }
  };

  renderStep(0);
}

/* ================= BACKUP EXPORT / IMPORT ================= */
function openImportExportModal(): void {
  const code = account ? exportSaveCode(account) : '';
  dungeonScene?.setPaused(true);
  showOverlay(`
    <h3 style="margin:0;font-size:1rem;">💾 Salvataggio &amp; Backup iPhone</h3>
    <p style="margin:0;font-size:0.8rem;color:var(--muted);line-height:1.45;">
      I progressi si salvano automaticamente sul telefono. Puoi anche copiare questo codice come backup.
    </p>
    ${
      account
        ? `
      <textarea id="export-code" class="input mono" style="min-height:74px;font-size:0.74rem;" readonly>${esc(code)}</textarea>
      <button class="btn btn-primary btn-sm" id="btn-copy-code">Copia codice</button>
    `
        : ''
    }
    <div style="border-top:1px solid var(--border);padding-top:10px;display:flex;flex-direction:column;gap:8px;">
      <label style="font-size:0.8rem;font-weight:700;">Importa codice</label>
      <textarea id="import-code" class="input mono" style="min-height:66px;font-size:0.74rem;" placeholder="Incolla qui..."></textarea>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-ghost" style="flex:1;" id="btn-close-bk">Chiudi</button>
        <button class="btn btn-gold" style="flex:1;" id="btn-do-import">Importa</button>
      </div>
    </div>
  `);

  document.getElementById('btn-close-bk')?.addEventListener('click', () => {
    closeOverlay();
    dungeonScene?.setPaused(false);
  });
  document.getElementById('btn-copy-code')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast('Codice copiato!', '#22C55E');
    } catch {
      toast('Seleziona e copia il codice manualmente', '#F59E0B');
    }
  });
  document.getElementById('btn-do-import')?.addEventListener('click', () => {
    const val = (document.getElementById('import-code') as HTMLTextAreaElement).value;
    const imported = importSaveCode(val);
    if (!imported) {
      toast('Codice non valido', '#F43F5E');
      return;
    }
    account = imported;
    closeOverlay();
    screen = getActiveCharacter(account) ? 'world' : 'characters';
    toast(`Account "${account.accountName}" importato!`, '#22C55E');
    render();
  });
}

render();
