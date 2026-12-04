import type Phaser from 'phaser';
import { RACES } from '../data/races';
import { RARITIES } from '../data/rarities';
import type { ItemKind, RaceId, RarityId, WeaponKind } from '../types';

function hex(c: number): string {
  return '#' + c.toString(16).padStart(6, '0');
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [canvas, ctx];
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function outlinedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline = '#090D16'
): void {
  px(ctx, x - 1, y - 1, w + 2, h + 2, outline);
  px(ctx, x, y, w, h, fill);
}

/**
 * Sprite minimalista nativo 32x32 px per l'eroe con razza, elmo, scudo, gambali e arma visibili.
 */
export function buildHeroTexture(
  scene: Phaser.Scene,
  key: string,
  opts: {
    race: RaceId;
    weapon: WeaponKind;
    weaponColor: string;
    helmColor: string | null;
    shieldColor: string | null;
    legsColor: string | null;
  }
): void {
  if (scene.textures.exists(key)) {
    scene.textures.remove(key);
  }
  const [canvas, ctx] = makeCanvas(32, 32);
  const r = RACES[opts.race];
  const pri = hex(r.primaryColor);
  const sec = hex(r.secondaryColor);
  const skin = hex(r.skinColor);
  const eye = hex(r.eyeColor);
  const legs = opts.legsColor || sec;

  // Ombra minimalista
  px(ctx, 9, 27, 14, 3, 'rgba(0,0,0,0.42)');

  // Coda dragonoide
  if (opts.race === 'dragonoide') {
    outlinedRect(ctx, 4, 21, 5, 3, '#991B1B');
    px(ctx, 3, 22, 2, 2, '#F59E0B');
  }

  // Gambe / Gambali
  outlinedRect(ctx, 11, 22, 4, 6, legs);
  outlinedRect(ctx, 17, 22, 4, 6, legs);

  // Corpo minimalista
  const bodyY = opts.race === 'nano' ? 14 : 13;
  const bodyH = opts.race === 'nano' ? 8 : 9;
  outlinedRect(ctx, 10, bodyY, 12, bodyH, pri);
  px(ctx, 12, bodyY + 2, 8, bodyH - 4, sec);
  px(ctx, 14, bodyY + 3, 4, 3, '#FFFFFF');

  // Testa
  const headY = opts.race === 'nano' ? 6 : 5;
  outlinedRect(ctx, 11, headY, 10, 7, skin);

  // Tratti razziali puliti
  if (opts.race === 'elfo') {
    px(ctx, 8, headY + 2, 3, 2, skin);
    px(ctx, 21, headY + 2, 3, 2, skin);
    px(ctx, 11, headY - 1, 10, 2, '#FEF08A');
  } else if (opts.race === 'nano') {
    outlinedRect(ctx, 10, headY + 5, 12, 4, '#B45309');
    px(ctx, 12, headY + 8, 8, 2, '#92400E');
  } else if (opts.race === 'robot') {
    px(ctx, 15, headY - 3, 2, 3, '#64748B');
    px(ctx, 15, headY - 4, 2, 2, '#22D3EE');
    px(ctx, 12, headY + 2, 8, 3, '#090D16');
    px(ctx, 13, headY + 3, 6, 1, '#22D3EE');
  } else if (opts.race === 'dragonoide') {
    outlinedRect(ctx, 10, headY - 3, 2, 4, '#F59E0B');
    outlinedRect(ctx, 20, headY - 3, 2, 4, '#F59E0B');
  } else {
    px(ctx, 11, headY - 1, 10, 2, '#334155');
  }

  // Occhi
  if (opts.race !== 'robot') {
    px(ctx, 13, headY + 3, 2, 2, eye);
    px(ctx, 17, headY + 3, 2, 2, eye);
  }

  // Elmo equipaggiato
  if (opts.helmColor) {
    outlinedRect(ctx, 10, headY - 1, 12, 3, opts.helmColor);
    px(ctx, 10, headY + 1, 2, 4, opts.helmColor);
    px(ctx, 20, headY + 1, 2, 4, opts.helmColor);
    px(ctx, 15, headY - 3, 2, 2, '#FFFFFF');
  }

  // Scudo (sinistra)
  if (opts.shieldColor) {
    outlinedRect(ctx, 4, 14, 6, 9, opts.shieldColor);
    px(ctx, 6, 16, 2, 5, '#090D16');
  }

  // Arma (destra)
  if (opts.weapon === 'spada') {
    outlinedRect(ctx, 24, 6, 3, 13, opts.weaponColor);
    px(ctx, 22, 17, 7, 2, '#F59E0B');
    px(ctx, 25, 19, 2, 3, '#78350F');
  } else if (opts.weapon === 'arco') {
    outlinedRect(ctx, 24, 8, 2, 3, opts.weaponColor);
    outlinedRect(ctx, 26, 11, 2, 7, opts.weaponColor);
    outlinedRect(ctx, 24, 18, 2, 3, opts.weaponColor);
    px(ctx, 24, 11, 1, 7, '#E2E8F0');
  } else if (opts.weapon === 'falce') {
    outlinedRect(ctx, 24, 6, 2, 17, '#94A3B8');
    outlinedRect(ctx, 17, 5, 10, 3, opts.weaponColor);
    outlinedRect(ctx, 15, 8, 4, 2, opts.weaponColor);
  }

  scene.textures.addCanvas(key, canvas);
}

/**
 * Texture comuni minimaliste 32px: proiettili, forzieri, altari, portali e loot.
 */
export function ensureCommonTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists('proj-hero')) {
    const [c, ctx] = makeCanvas(14, 6);
    px(ctx, 0, 2, 10, 2, '#E2E8F0');
    px(ctx, 9, 1, 4, 4, '#FACC15');
    px(ctx, 12, 2, 2, 2, '#FFFFFF');
    scene.textures.addCanvas('proj-hero', c);
  }

  if (!scene.textures.exists('proj-enemy')) {
    const [c, ctx] = makeCanvas(12, 12);
    outlinedRect(ctx, 3, 3, 6, 6, '#F43F5E');
    px(ctx, 5, 5, 2, 2, '#FFE4E6');
    scene.textures.addCanvas('proj-enemy', c);
  }

  if (!scene.textures.exists('px-dot')) {
    const [c, ctx] = makeCanvas(4, 4);
    px(ctx, 0, 0, 4, 4, '#FFFFFF');
    scene.textures.addCanvas('px-dot', c);
  }

  if (!scene.textures.exists('chest-closed')) {
    const [c, ctx] = makeCanvas(32, 32);
    px(ctx, 6, 25, 20, 4, 'rgba(0,0,0,0.42)');
    outlinedRect(ctx, 6, 11, 20, 14, '#B45309');
    px(ctx, 6, 11, 20, 3, '#F59E0B');
    px(ctx, 6, 17, 20, 2, '#F59E0B');
    outlinedRect(ctx, 14, 15, 4, 5, '#FDE047');
    scene.textures.addCanvas('chest-closed', c);
  }

  if (!scene.textures.exists('chest-open')) {
    const [c, ctx] = makeCanvas(32, 32);
    px(ctx, 6, 25, 20, 4, 'rgba(0,0,0,0.35)');
    outlinedRect(ctx, 6, 7, 20, 6, '#78350F');
    outlinedRect(ctx, 6, 14, 20, 11, '#92400E');
    px(ctx, 9, 16, 14, 6, '#090D16');
    scene.textures.addCanvas('chest-open', c);
  }

  if (!scene.textures.exists('shrine-heal')) {
    const [c, ctx] = makeCanvas(32, 32);
    px(ctx, 7, 26, 18, 4, 'rgba(0,0,0,0.42)');
    outlinedRect(ctx, 8, 19, 16, 8, '#475569');
    outlinedRect(ctx, 11, 15, 10, 5, '#64748B');
    outlinedRect(ctx, 13, 5, 6, 11, '#22C55E');
    px(ctx, 15, 7, 2, 7, '#DCFCE7');
    scene.textures.addCanvas('shrine-heal', c);
  }

  if (!scene.textures.exists('signpost-lore')) {
    const [c, ctx] = makeCanvas(32, 32);
    px(ctx, 8, 26, 16, 4, 'rgba(0,0,0,0.42)');
    // Palo di legno
    outlinedRect(ctx, 14, 15, 4, 13, '#78350F');
    px(ctx, 15, 16, 1, 11, '#B45309');
    // Cartello con pergamena
    outlinedRect(ctx, 5, 6, 22, 12, '#92400E');
    px(ctx, 7, 8, 18, 8, '#FDE68A');
    px(ctx, 9, 10, 14, 2, '#78350F');
    px(ctx, 9, 13, 10, 2, '#92400E');
    scene.textures.addCanvas('signpost-lore', c);
  }

  if (!scene.textures.exists('portal-open')) {
    const [c, ctx] = makeCanvas(32, 32);
    outlinedRect(ctx, 5, 4, 22, 24, '#06B6D4');
    px(ctx, 8, 7, 16, 18, '#0F172A');
    px(ctx, 11, 10, 10, 12, '#38BDF8');
    px(ctx, 14, 13, 4, 6, '#FFFFFF');
    scene.textures.addCanvas('portal-open', c);
  }

  if (!scene.textures.exists('portal-locked')) {
    const [c, ctx] = makeCanvas(32, 32);
    outlinedRect(ctx, 5, 4, 22, 24, '#475569');
    px(ctx, 8, 7, 16, 18, '#0F172A');
    px(ctx, 12, 13, 8, 7, '#F43F5E');
    px(ctx, 14, 10, 4, 3, '#F43F5E');
    scene.textures.addCanvas('portal-locked', c);
  }

  for (const r of Object.values(RARITIES)) {
    const key = `loot-${r.id}`;
    if (scene.textures.exists(key)) continue;
    const [c, ctx] = makeCanvas(20, 20);
    px(ctx, 5, 16, 10, 3, 'rgba(0,0,0,0.45)');
    outlinedRect(ctx, 5, 5, 10, 10, r.colorHex);
    px(ctx, 8, 8, 4, 4, '#FFFFFF');
    scene.textures.addCanvas(key, c);
  }
}

/**
 * Genera i 5 tile minimalisti 32x32 della zona (terreno, sentiero, muro, acqua/lava/vuoto, santuario).
 */
export function ensureZoneTiles(
  scene: Phaser.Scene,
  zoneIndex: number,
  pal: { floor: string; path: string; wall: string; wallTop: string; hazard: string; hazardHi: string; accent: string }
): void {
  const mk = (id: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
    const key = `tile-z${zoneIndex}-${id}`;
    if (scene.textures.exists(key)) return;
    const [c, ctx] = makeCanvas(32, 32);
    draw(ctx);
    scene.textures.addCanvas(key, c);
  };

  // 0: Terreno minimalista pulito
  mk(0, (ctx) => {
    px(ctx, 0, 0, 32, 32, pal.floor);
    px(ctx, 0, 31, 32, 1, 'rgba(0,0,0,0.14)');
    px(ctx, 31, 0, 1, 32, 'rgba(0,0,0,0.14)');
    px(ctx, 6, 6, 2, 2, 'rgba(255,255,255,0.05)');
    px(ctx, 22, 18, 2, 2, 'rgba(0,0,0,0.1)');
  });

  // 1: Sentiero / Ponte
  mk(1, (ctx) => {
    px(ctx, 0, 0, 32, 32, pal.path);
    px(ctx, 0, 0, 32, 2, 'rgba(255,255,255,0.08)');
    px(ctx, 0, 30, 32, 2, 'rgba(0,0,0,0.22)');
    if (zoneIndex === 3) {
      // Circuito neon Ferrum-9
      px(ctx, 15, 0, 2, 32, pal.accent);
    } else if (zoneIndex === 1) {
      // Assi di legno Sylvaris
      px(ctx, 0, 10, 32, 1, 'rgba(0,0,0,0.25)');
      px(ctx, 0, 21, 32, 1, 'rgba(0,0,0,0.25)');
    }
  });

  // 2: Muro / Ostacolo minimalista con top highlight
  mk(2, (ctx) => {
    px(ctx, 0, 0, 32, 32, pal.wall);
    px(ctx, 0, 0, 32, 10, pal.wallTop);
    px(ctx, 0, 10, 32, 2, 'rgba(0,0,0,0.35)');
    px(ctx, 0, 30, 32, 2, 'rgba(0,0,0,0.45)');
    if (zoneIndex === 1) {
      // Chioma albero minimalista
      px(ctx, 4, 4, 24, 18, '#15803D');
      px(ctx, 8, 6, 16, 10, '#22C55E');
    } else if (zoneIndex === 5) {
      px(ctx, 14, 14, 4, 8, '#F43F5E');
    }
  });

  // 3: Acqua / Lava / Vuoto
  mk(3, (ctx) => {
    px(ctx, 0, 0, 32, 32, pal.hazard);
    px(ctx, 4, 8, 10, 2, pal.hazardHi);
    px(ctx, 16, 22, 11, 2, pal.hazardHi);
  });

  // 4: Santuario sicuro
  mk(4, (ctx) => {
    px(ctx, 0, 0, 32, 32, '#1E293B');
    px(ctx, 1, 1, 30, 30, '#26354D');
    px(ctx, 14, 14, 4, 4, 'rgba(56,189,248,0.35)');
  });
}

/**
 * 18 SPRITE MOB UNICI (32x32) + 6 BOSS COMPLETAMENTE DIVERSI (48x48 e 64x64 per il Re dei Demoni)!
 */
export function ensureZoneSprites32(scene: Phaser.Scene, zoneIndex: number): void {
  const mkMob = (kind: 'melee' | 'ranged' | 'heavy', draw: (ctx: CanvasRenderingContext2D) => void) => {
    const key = `mob-z${zoneIndex}-${kind}`;
    if (scene.textures.exists(key)) return;
    const [c, ctx] = makeCanvas(32, 32);
    px(ctx, 8, 27, 16, 3, 'rgba(0,0,0,0.42)');
    draw(ctx);
    scene.textures.addCanvas(key, c);
  };

  if (zoneIndex === 0) {
    // SOLARIA: Bandito incappucciato, Balestriere, Alabardiere corazzato
    mkMob('melee', (ctx) => {
      outlinedRect(ctx, 11, 20, 4, 7, '#1E293B');
      outlinedRect(ctx, 17, 20, 4, 7, '#1E293B');
      outlinedRect(ctx, 10, 12, 12, 9, '#7F1D1D');
      outlinedRect(ctx, 11, 5, 10, 7, '#450A0A');
      px(ctx, 13, 8, 2, 2, '#FACC15');
      px(ctx, 17, 8, 2, 2, '#FACC15');
      outlinedRect(ctx, 5, 14, 4, 8, '#CBD5E1');
      outlinedRect(ctx, 23, 14, 4, 8, '#CBD5E1');
    });
    mkMob('ranged', (ctx) => {
      outlinedRect(ctx, 11, 21, 4, 6, '#334155');
      outlinedRect(ctx, 17, 21, 4, 6, '#334155');
      outlinedRect(ctx, 10, 13, 12, 9, '#1D4ED8');
      outlinedRect(ctx, 10, 5, 12, 8, '#64748B');
      px(ctx, 12, 8, 8, 2, '#090D16');
      px(ctx, 14, 8, 4, 2, '#38BDF8');
      outlinedRect(ctx, 23, 12, 6, 3, '#92400E');
      outlinedRect(ctx, 25, 9, 2, 9, '#CBD5E1');
    });
    mkMob('heavy', (ctx) => {
      outlinedRect(ctx, 9, 21, 5, 6, '#334155');
      outlinedRect(ctx, 18, 21, 5, 6, '#334155');
      outlinedRect(ctx, 7, 11, 18, 11, '#475569');
      px(ctx, 10, 13, 12, 7, '#1E3A8A');
      outlinedRect(ctx, 10, 4, 12, 7, '#94A3B8');
      px(ctx, 15, 1, 2, 4, '#EF4444');
      px(ctx, 12, 7, 8, 2, '#F43F5E');
      outlinedRect(ctx, 26, 4, 3, 21, '#E2E8F0');
      outlinedRect(ctx, 23, 4, 6, 6, '#94A3B8');
    });
  } else if (zoneIndex === 1) {
    // SYLVARIS: Spora fungina, Arciere della nebbia, Treant nodoso
    mkMob('melee', (ctx) => {
      outlinedRect(ctx, 12, 17, 8, 10, '#E2E8F0');
      outlinedRect(ctx, 6, 7, 20, 11, '#16A34A');
      px(ctx, 9, 9, 4, 4, '#BBF7D0');
      px(ctx, 19, 11, 4, 4, '#BBF7D0');
      px(ctx, 13, 20, 2, 2, '#090D16');
      px(ctx, 17, 20, 2, 2, '#090D16');
    });
    mkMob('ranged', (ctx) => {
      outlinedRect(ctx, 11, 20, 4, 7, '#14532D');
      outlinedRect(ctx, 17, 20, 4, 7, '#14532D');
      outlinedRect(ctx, 10, 11, 12, 10, '#166534');
      outlinedRect(ctx, 10, 4, 12, 8, '#15803D');
      px(ctx, 12, 8, 8, 3, '#090D16');
      px(ctx, 13, 9, 2, 1, '#4ADE80');
      px(ctx, 17, 9, 2, 1, '#4ADE80');
      outlinedRect(ctx, 24, 8, 3, 14, '#86EFAC');
    });
    mkMob('heavy', (ctx) => {
      outlinedRect(ctx, 8, 12, 16, 15, '#78350F');
      px(ctx, 11, 15, 10, 9, '#92400E');
      outlinedRect(ctx, 5, 5, 22, 9, '#15803D');
      px(ctx, 9, 3, 14, 5, '#22C55E');
      px(ctx, 12, 16, 3, 3, '#FACC15');
      px(ctx, 17, 16, 3, 3, '#FACC15');
    });
  } else if (zoneIndex === 2) {
    // KHAZ-IRON: Minatore con piccone, Artigliere runico, Golem di granito
    mkMob('melee', (ctx) => {
      outlinedRect(ctx, 10, 21, 5, 6, '#44403C');
      outlinedRect(ctx, 17, 21, 5, 6, '#44403C');
      outlinedRect(ctx, 9, 13, 14, 9, '#9A3412');
      outlinedRect(ctx, 10, 6, 12, 7, '#D97706');
      px(ctx, 15, 7, 2, 2, '#FEF08A');
      px(ctx, 12, 10, 2, 2, '#090D16');
      px(ctx, 18, 10, 2, 2, '#090D16');
      outlinedRect(ctx, 24, 9, 2, 14, '#78350F');
      outlinedRect(ctx, 21, 7, 8, 3, '#CBD5E1');
    });
    mkMob('ranged', (ctx) => {
      outlinedRect(ctx, 10, 21, 5, 6, '#292524');
      outlinedRect(ctx, 17, 21, 5, 6, '#292524');
      outlinedRect(ctx, 9, 12, 14, 10, '#57534E');
      outlinedRect(ctx, 11, 5, 10, 7, '#F59E0B');
      px(ctx, 13, 8, 6, 2, '#090D16');
      outlinedRect(ctx, 22, 13, 8, 6, '#1E293B');
      px(ctx, 28, 14, 2, 4, '#FB923C');
    });
    mkMob('heavy', (ctx) => {
      outlinedRect(ctx, 6, 7, 20, 20, '#57534E');
      px(ctx, 9, 10, 14, 14, '#44403C');
      px(ctx, 10, 12, 4, 3, '#F97316');
      px(ctx, 18, 12, 4, 3, '#F97316');
      px(ctx, 12, 19, 8, 3, '#F97316');
    });
  } else if (zoneIndex === 3) {
    // FERRUM-9: Drone volante circolare, Torretta treppiede, Mecha bipede
    mkMob('melee', (ctx) => {
      outlinedRect(ctx, 8, 8, 16, 14, '#334155');
      px(ctx, 11, 11, 10, 8, '#0F172A');
      px(ctx, 13, 13, 6, 4, '#06B6D4');
      outlinedRect(ctx, 3, 13, 5, 4, '#38BDF8');
      outlinedRect(ctx, 24, 13, 5, 4, '#38BDF8');
    });
    mkMob('ranged', (ctx) => {
      // Treppiede + testa laser
      outlinedRect(ctx, 8, 20, 3, 7, '#475569');
      outlinedRect(ctx, 15, 20, 3, 7, '#475569');
      outlinedRect(ctx, 21, 20, 3, 7, '#475569');
      outlinedRect(ctx, 9, 8, 14, 12, '#1E293B');
      outlinedRect(ctx, 12, 11, 8, 6, '#06B6D4');
      px(ctx, 15, 13, 2, 2, '#FFFFFF');
    });
    mkMob('heavy', (ctx) => {
      outlinedRect(ctx, 8, 20, 6, 7, '#334155');
      outlinedRect(ctx, 18, 20, 6, 7, '#334155');
      outlinedRect(ctx, 5, 7, 22, 14, '#475569');
      px(ctx, 8, 10, 16, 8, '#0F172A');
      px(ctx, 10, 12, 12, 4, '#22D3EE');
      outlinedRect(ctx, 2, 9, 4, 10, '#0284C7');
      outlinedRect(ctx, 26, 9, 4, 10, '#0284C7');
    });
  } else if (zoneIndex === 4) {
    // IGNIS: Salamandra quadrupede, Cultista di fuoco, Campione Draconico alato
    mkMob('melee', (ctx) => {
      // Salamandra bassa quadrupede + coda di fiamma
      outlinedRect(ctx, 6, 15, 18, 8, '#DC2626');
      px(ctx, 9, 17, 12, 4, '#F97316');
      outlinedRect(ctx, 8, 22, 3, 5, '#991B1B');
      outlinedRect(ctx, 19, 22, 3, 5, '#991B1B');
      outlinedRect(ctx, 22, 13, 6, 6, '#EF4444');
      px(ctx, 25, 15, 2, 2, '#FEF08A');
      px(ctx, 2, 14, 4, 4, '#FACC15');
    });
    mkMob('ranged', (ctx) => {
      outlinedRect(ctx, 9, 12, 14, 15, '#7F1D1D');
      outlinedRect(ctx, 10, 4, 12, 9, '#991B1B');
      px(ctx, 13, 8, 2, 2, '#FACC15');
      px(ctx, 17, 8, 2, 2, '#FACC15');
      outlinedRect(ctx, 24, 6, 2, 18, '#78350F');
      outlinedRect(ctx, 22, 3, 6, 5, '#F97316');
    });
    mkMob('heavy', (ctx) => {
      // Ali laterali + armatura draconica
      outlinedRect(ctx, 2, 9, 6, 11, '#991B1B');
      outlinedRect(ctx, 24, 9, 6, 11, '#991B1B');
      outlinedRect(ctx, 8, 10, 16, 16, '#B91C1C');
      outlinedRect(ctx, 10, 4, 12, 7, '#DC2626');
      px(ctx, 9, 2, 2, 3, '#FACC15');
      px(ctx, 21, 2, 2, 3, '#FACC15');
      px(ctx, 13, 6, 2, 2, '#FEF08A');
      px(ctx, 17, 6, 2, 2, '#FEF08A');
    });
  } else if (zoneIndex === 5) {
    // ABISSO: Imp alato, Stregone teschio fluttuante, Demone corazzato con ascia
    mkMob('melee', (ctx) => {
      outlinedRect(ctx, 3, 11, 6, 8, '#7E22CE');
      outlinedRect(ctx, 23, 11, 6, 8, '#7E22CE');
      outlinedRect(ctx, 10, 12, 12, 12, '#BE123C');
      outlinedRect(ctx, 11, 6, 10, 7, '#E11D48');
      px(ctx, 10, 3, 2, 3, '#FACC15');
      px(ctx, 20, 3, 2, 3, '#FACC15');
      px(ctx, 13, 9, 2, 2, '#FEF08A');
      px(ctx, 17, 9, 2, 2, '#FEF08A');
    });
    mkMob('ranged', (ctx) => {
      outlinedRect(ctx, 10, 14, 12, 12, '#581C87');
      outlinedRect(ctx, 10, 4, 12, 10, '#F1F5F9');
      px(ctx, 12, 7, 3, 3, '#F43F5E');
      px(ctx, 17, 7, 3, 3, '#F43F5E');
      px(ctx, 14, 11, 4, 2, '#090D16');
      outlinedRect(ctx, 24, 8, 4, 4, '#C084FC');
    });
    mkMob('heavy', (ctx) => {
      outlinedRect(ctx, 7, 10, 18, 17, '#4C0519');
      px(ctx, 10, 13, 12, 11, '#881337');
      outlinedRect(ctx, 9, 4, 14, 8, '#9F1239');
      px(ctx, 7, 1, 3, 5, '#FACC15');
      px(ctx, 22, 1, 3, 5, '#FACC15');
      px(ctx, 12, 7, 3, 2, '#FEF08A');
      px(ctx, 17, 7, 3, 2, '#FEF08A');
      outlinedRect(ctx, 25, 5, 4, 20, '#E2E8F0');
      outlinedRect(ctx, 22, 6, 7, 7, '#F43F5E');
    });
  } else if (zoneIndex === 6) {
    // ZONA 7 — REGNO DEI LAMA: 3 Lama 32x32 unici (Ariete bianco, Sputatore poncho fucsia, Imperiale dorato)!
    mkMob('melee', (ctx) => {
      // Lama Ariete: collo lungo, orecchie da lama, corpo lanoso bianco, elmetto bronzo
      outlinedRect(ctx, 9, 15, 16, 10, '#F8FAFC');
      px(ctx, 11, 24, 3, 5, '#CBD5E1');
      px(ctx, 20, 24, 3, 5, '#CBD5E1');
      // Collo + testa da lama
      outlinedRect(ctx, 11, 5, 7, 13, '#F8FAFC');
      px(ctx, 11, 2, 2, 4, '#E2E8F0'); // orecchio sx
      px(ctx, 16, 2, 2, 4, '#E2E8F0'); // orecchio dx
      px(ctx, 9, 8, 4, 3, '#FEF3C7'); // muso
      px(ctx, 13, 7, 2, 2, '#0F172A'); // occhio
      // Sella Inca colorata
      px(ctx, 14, 16, 8, 5, '#EC4899');
      px(ctx, 16, 17, 4, 3, '#FACC15');
    });
    mkMob('ranged', (ctx) => {
      // Lama Sputatore: lana nocciola, poncho magenta-ciano, bolla di sputo al plasma!
      outlinedRect(ctx, 9, 15, 16, 10, '#D97706');
      px(ctx, 11, 24, 3, 5, '#92400E');
      px(ctx, 20, 24, 3, 5, '#92400E');
      outlinedRect(ctx, 11, 5, 7, 13, '#F59E0B');
      px(ctx, 11, 2, 2, 4, '#B45309');
      px(ctx, 16, 2, 2, 4, '#B45309');
      px(ctx, 8, 8, 4, 3, '#FEF3C7');
      px(ctx, 13, 7, 2, 2, '#06B6D4'); // occhio ciano
      // Poncho andino
      outlinedRect(ctx, 12, 15, 11, 7, '#BE185D');
      px(ctx, 14, 17, 7, 3, '#22D3EE');
      // Sfera di sputo plasma davanti al muso
      outlinedRect(ctx, 4, 7, 4, 4, '#22D3EE');
    });
    mkMob('heavy', (ctx) => {
      // Lama Imperiale: alpaca corazzato d'oro e cremisi con corna reali
      outlinedRect(ctx, 7, 13, 19, 12, '#7F1D1D');
      px(ctx, 10, 15, 13, 7, '#F59E0B');
      px(ctx, 9, 24, 4, 5, '#450A0A');
      px(ctx, 20, 24, 4, 5, '#450A0A');
      outlinedRect(ctx, 10, 4, 9, 12, '#FEF08A');
      px(ctx, 9, 1, 3, 4, '#F59E0B');
      px(ctx, 17, 1, 3, 4, '#F59E0B');
      px(ctx, 12, 7, 2, 2, '#F43F5E');
      px(ctx, 16, 7, 2, 2, '#F43F5E');
      outlinedRect(ctx, 13, 14, 9, 6, '#EC4899');
    });
  }

  // BOSS UNICI PER OGNI ZONA!
  const bossKey = `boss-z${zoneIndex}`;
  if (scene.textures.exists(bossKey)) return;

  if (zoneIndex === 6) {
    // XENOBLOOD (Lv. 1M — 64x64): Colosso Lama Cosmico cremisi & ciano Xeno con corna giganti e doppio plasma!
    const [c, ctx] = makeCanvas(64, 64);
    px(ctx, 10, 56, 44, 6, 'rgba(244,63,94,0.45)');
    // Aura XenoBlood
    px(ctx, 14, 4, 36, 3, '#06B6D4');
    // Corpo lanoso gigante da Lama Imperiale cremisi-nero
    outlinedRect(ctx, 12, 28, 40, 22, '#4C0519');
    px(ctx, 16, 31, 32, 16, '#9F1239');
    // Poncho reale Xeno-Sangue con rune ciano
    outlinedRect(ctx, 20, 30, 24, 16, '#090D16');
    px(ctx, 24, 33, 16, 10, '#F43F5E');
    px(ctx, 28, 35, 8, 6, '#06B6D4');
    // 4 zampe possenti con zoccoli Xeno
    outlinedRect(ctx, 15, 48, 7, 10, '#881337');
    px(ctx, 15, 55, 7, 3, '#06B6D4');
    outlinedRect(ctx, 42, 48, 7, 10, '#881337');
    px(ctx, 42, 55, 7, 3, '#06B6D4');
    // Collo lunghissimo da Lama + testa sovrana
    outlinedRect(ctx, 22, 10, 20, 22, '#BE123C');
    px(ctx, 25, 13, 14, 16, '#F43F5E');
    // Orecchie lunghe da Lama + Corna Xeno ciano
    outlinedRect(ctx, 18, 2, 5, 12, '#9F1239');
    outlinedRect(ctx, 41, 2, 5, 12, '#9F1239');
    outlinedRect(ctx, 11, 5, 6, 8, '#06B6D4');
    outlinedRect(ctx, 47, 5, 6, 8, '#06B6D4');
    // Occhi Xeno ardenti + muso
    px(ctx, 25, 15, 5, 4, '#06B6D4');
    px(ctx, 34, 15, 5, 4, '#06B6D4');
    px(ctx, 27, 21, 10, 4, '#FFE4E6');
    px(ctx, 30, 22, 4, 2, '#090D16');
    // Lame di sangue laterali
    outlinedRect(ctx, 4, 18, 6, 28, '#F43F5E');
    px(ctx, 6, 20, 2, 24, '#67E8F9');
    outlinedRect(ctx, 54, 18, 6, 28, '#F43F5E');
    px(ctx, 56, 20, 2, 24, '#67E8F9');
    scene.textures.addCanvas(bossKey, c);

    // MINI-BOSS SEGRETO LATERALE "EDO" (Lv. 1B — 48x48, compare solo per utente 'edo'!)
    if (!scene.textures.exists('boss-edo')) {
      const [ec, ectx] = makeCanvas(48, 48);
      px(ectx, 10, 42, 28, 5, 'rgba(250,204,21,0.45)');
      // Mantello cosmico oro & indaco
      outlinedRect(ectx, 9, 17, 30, 24, '#1E1B4B');
      px(ectx, 13, 20, 22, 18, '#312E81');
      // Petto dorato con simbolo EDO ciano
      outlinedRect(ectx, 16, 22, 16, 13, '#F59E0B');
      px(ectx, 19, 25, 10, 7, '#090D16');
      px(ectx, 21, 27, 6, 3, '#06B6D4');
      // Testa + Corona Suprema d'oro + Occhiali da sole neon!
      outlinedRect(ectx, 15, 7, 18, 12, '#FDE68A');
      outlinedRect(ectx, 14, 2, 20, 6, '#FACC15');
      px(ectx, 17, 0, 3, 3, '#06B6D4');
      px(ectx, 23, 0, 3, 4, '#FFFFFF');
      px(ectx, 29, 0, 3, 3, '#06B6D4');
      // Occhiali neon cyber
      px(ectx, 16, 11, 7, 4, '#090D16');
      px(ectx, 25, 11, 7, 4, '#090D16');
      px(ectx, 18, 12, 4, 2, '#06B6D4');
      px(ectx, 27, 12, 4, 2, '#06B6D4');
      // Doppie spade laser oro/ciano
      outlinedRect(ectx, 3, 6, 4, 32, '#FACC15');
      px(ectx, 4, 8, 2, 28, '#FEF9C3');
      outlinedRect(ectx, 41, 6, 4, 32, '#06B6D4');
      px(ectx, 42, 8, 2, 28, '#E0F2FE');
      scene.textures.addCanvas('boss-edo', ec);
    }
    return;
  }

  if (zoneIndex === 5) {
    // IL RE DEI DEMONI (64x64!) — Sovrano abissale alato con corona d'oro e falce cremisi
    const [c, ctx] = makeCanvas(64, 64);
    px(ctx, 14, 56, 36, 6, 'rgba(0,0,0,0.5)');
    // Grandi ali da demone
    outlinedRect(ctx, 3, 14, 16, 26, '#581C87');
    px(ctx, 6, 18, 10, 18, '#7E22CE');
    outlinedRect(ctx, 45, 14, 16, 26, '#581C87');
    px(ctx, 48, 18, 10, 18, '#7E22CE');
    // Mantello + Corazza reale
    outlinedRect(ctx, 18, 22, 28, 34, '#3B0764');
    outlinedRect(ctx, 21, 24, 22, 26, '#9F1239');
    px(ctx, 27, 29, 10, 14, '#090D16');
    px(ctx, 30, 32, 4, 8, '#F43F5E');
    // Testa + Corona d'oro + Corna
    outlinedRect(ctx, 22, 9, 20, 14, '#1E1B2E');
    outlinedRect(ctx, 15, 3, 6, 10, '#FACC15');
    outlinedRect(ctx, 43, 3, 6, 10, '#FACC15');
    outlinedRect(ctx, 23, 3, 18, 6, '#F59E0B');
    px(ctx, 26, 0, 3, 4, '#FDE047');
    px(ctx, 31, 0, 3, 5, '#FDE047');
    px(ctx, 36, 0, 3, 4, '#FDE047');
    // Occhi ardenti
    px(ctx, 25, 14, 5, 3, '#FEF08A');
    px(ctx, 34, 14, 5, 3, '#FEF08A');
    // Falce Abissale gigante
    outlinedRect(ctx, 52, 8, 4, 46, '#CBD5E1');
    outlinedRect(ctx, 36, 6, 22, 6, '#F43F5E');
    px(ctx, 38, 8, 16, 2, '#FFE4E6');
    scene.textures.addCanvas(bossKey, c);

    // SUPER RE DEI DEMONI (Lv. 1000 — Stanza Segreta): 64x64 sovrano cosmico ossidiana/ciano/cremisi con doppia lama Xeno
    if (!scene.textures.exists('boss-super-demon')) {
      const [sc, sctx] = makeCanvas(64, 64);
      px(sctx, 8, 56, 48, 6, 'rgba(6,182,212,0.42)');
      // Aureola Xeno dietro la testa
      px(sctx, 18, 2, 28, 3, '#06B6D4');
      px(sctx, 14, 5, 4, 10, '#06B6D4');
      px(sctx, 46, 5, 4, 10, '#06B6D4');
      // 4 ali energetiche ossidiana-ciano
      outlinedRect(sctx, 1, 10, 17, 16, '#0F172A');
      px(sctx, 4, 13, 12, 10, '#06B6D4');
      outlinedRect(sctx, 46, 10, 17, 16, '#0F172A');
      px(sctx, 48, 13, 12, 10, '#06B6D4');
      outlinedRect(sctx, 3, 28, 14, 18, '#3B0764');
      px(sctx, 6, 31, 9, 12, '#F43F5E');
      outlinedRect(sctx, 47, 28, 14, 18, '#3B0764');
      px(sctx, 49, 31, 9, 12, '#F43F5E');
      // Armatura Sovrano Cosmico
      outlinedRect(sctx, 17, 21, 30, 35, '#090D16');
      outlinedRect(sctx, 20, 23, 24, 27, '#1E1B2E');
      // Nucleo Xeno-Cremisi sul petto
      outlinedRect(sctx, 26, 28, 12, 14, '#06B6D4');
      px(sctx, 29, 31, 6, 8, '#F43F5E');
      px(sctx, 31, 33, 2, 4, '#FFFFFF');
      // Testa + 4 corna dorate + corona suprema
      outlinedRect(sctx, 21, 9, 22, 14, '#090D16');
      outlinedRect(sctx, 13, 2, 6, 10, '#FACC15');
      outlinedRect(sctx, 45, 2, 6, 10, '#FACC15');
      outlinedRect(sctx, 22, 3, 20, 6, '#F43F5E');
      px(sctx, 25, 0, 3, 4, '#06B6D4');
      px(sctx, 31, 0, 3, 5, '#FFFFFF');
      px(sctx, 36, 0, 3, 4, '#06B6D4');
      // 3 occhi ardenti
      px(sctx, 24, 14, 5, 3, '#06B6D4');
      px(sctx, 35, 14, 5, 3, '#06B6D4');
      px(sctx, 30, 11, 4, 2, '#FDE047');
      // Doppia lama gemella Xeno & Cremisi
      outlinedRect(sctx, 4, 4, 4, 48, '#06B6D4');
      px(sctx, 5, 6, 2, 42, '#E0F2FE');
      outlinedRect(sctx, 56, 4, 4, 48, '#F43F5E');
      px(sctx, 57, 6, 2, 42, '#FFE4E6');
      scene.textures.addCanvas('boss-super-demon', sc);
    }
    return;
  }

  const [c, ctx] = makeCanvas(48, 48);
  px(ctx, 10, 42, 28, 5, 'rgba(0,0,0,0.45)');

  if (zoneIndex === 0) {
    // CAVALIERE DELL'ECLISSI: mantello blu-notte, elmo cornuto, spadone d'argento
    outlinedRect(ctx, 11, 16, 26, 25, '#1E3A8A');
    outlinedRect(ctx, 14, 16, 20, 22, '#334155');
    px(ctx, 18, 20, 12, 12, '#0F172A');
    px(ctx, 22, 22, 4, 8, '#60A5FA');
    outlinedRect(ctx, 16, 6, 16, 11, '#64748B');
    px(ctx, 18, 10, 12, 3, '#38BDF8');
    outlinedRect(ctx, 12, 3, 4, 6, '#94A3B8');
    outlinedRect(ctx, 32, 3, 4, 6, '#94A3B8');
    outlinedRect(ctx, 39, 4, 5, 34, '#E2E8F0');
    outlinedRect(ctx, 36, 30, 11, 3, '#F59E0B');
  } else if (zoneIndex === 1) {
    // CUSTODE DELLE RADICI: titano arboreo con corna di rami e cuore smeraldo
    outlinedRect(ctx, 8, 4, 32, 16, '#14532D');
    px(ctx, 12, 2, 24, 12, '#16A34A');
    outlinedRect(ctx, 13, 18, 22, 23, '#78350F');
    px(ctx, 18, 23, 12, 10, '#22C55E');
    px(ctx, 21, 26, 6, 4, '#DCFCE7');
    px(ctx, 17, 13, 4, 4, '#FACC15');
    px(ctx, 27, 13, 4, 4, '#FACC15');
    outlinedRect(ctx, 4, 18, 8, 16, '#92400E');
    outlinedRect(ctx, 36, 18, 8, 16, '#92400E');
  } else if (zoneIndex === 2) {
    // GOLEM D'OSSIDIANA: colosso squadrato di pietra scura con vene di magma
    outlinedRect(ctx, 7, 8, 34, 32, '#1C1917');
    px(ctx, 10, 11, 28, 26, '#292524');
    // Vene di magma
    px(ctx, 14, 14, 6, 4, '#F97316');
    px(ctx, 28, 14, 6, 4, '#F97316');
    px(ctx, 22, 12, 4, 22, '#EA580C');
    px(ctx, 12, 24, 24, 3, '#F59E0B');
    outlinedRect(ctx, 2, 16, 7, 18, '#44403C');
    outlinedRect(ctx, 39, 16, 7, 18, '#44403C');
  } else if (zoneIndex === 3) {
    // NUCLEO MK-IX: sfera fluttuante cyber con 4 pod orbitali e nucleo ciano
    outlinedRect(ctx, 12, 10, 24, 24, '#1E293B');
    outlinedRect(ctx, 16, 14, 16, 16, '#0891B2');
    px(ctx, 20, 18, 8, 8, '#A5F3FC');
    // 4 emitter orbitali
    outlinedRect(ctx, 20, 2, 8, 6, '#06B6D4');
    outlinedRect(ctx, 20, 36, 8, 6, '#06B6D4');
    outlinedRect(ctx, 2, 18, 6, 8, '#06B6D4');
    outlinedRect(ctx, 40, 18, 6, 8, '#06B6D4');
  } else if (zoneIndex === 4) {
    // WYRM DELLE BRACI: drago alato cremisi con corna dorate e fauci ardenti
    outlinedRect(ctx, 2, 12, 13, 20, '#991B1B');
    px(ctx, 5, 16, 8, 12, '#EF4444');
    outlinedRect(ctx, 33, 12, 13, 20, '#991B1B');
    px(ctx, 35, 16, 8, 12, '#EF4444');
    outlinedRect(ctx, 14, 15, 20, 24, '#B91C1C');
    px(ctx, 19, 20, 10, 16, '#F97316');
    outlinedRect(ctx, 16, 5, 16, 12, '#DC2626');
    outlinedRect(ctx, 13, 1, 4, 6, '#FACC15');
    outlinedRect(ctx, 31, 1, 4, 6, '#FACC15');
    px(ctx, 19, 9, 3, 3, '#FEF08A');
    px(ctx, 26, 9, 3, 3, '#FEF08A');
    px(ctx, 20, 14, 8, 2, '#FDE047');
  }

  scene.textures.addCanvas(bossKey, c);
}

const iconCache = new Map<string, string>();

/**
 * Icona pixel art 16x16 per inventario & equipaggiamento (7 tipi x 5 razze x 6 rarità).
 */
export function renderItemIconDataUrl(kind: ItemKind, race: RaceId, rarity: RarityId): string {
  const cacheKey = `${kind}-${race}-${rarity}`;
  const cached = iconCache.get(cacheKey);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(16, 16);
  const rc = RARITIES[rarity].colorHex;
  const raceCol = hex(RACES[race].primaryColor);

  px(ctx, 0, 0, 16, 16, '#0B0F1A');
  px(ctx, 1, 1, 14, 14, '#151D30');

  switch (kind) {
    case 'elmo':
      px(ctx, 4, 3, 8, 3, rc);
      px(ctx, 3, 6, 10, 6, rc);
      px(ctx, 5, 8, 6, 2, '#0B0F1A');
      px(ctx, 7, 2, 2, 3, raceCol);
      break;
    case 'spada':
      px(ctx, 10, 2, 3, 3, rc);
      px(ctx, 8, 4, 3, 3, rc);
      px(ctx, 6, 6, 3, 3, rc);
      px(ctx, 4, 8, 3, 3, '#E2E8F0');
      px(ctx, 3, 9, 5, 2, raceCol);
      px(ctx, 3, 11, 2, 3, '#92400E');
      break;
    case 'scudo':
      px(ctx, 4, 3, 8, 7, rc);
      px(ctx, 5, 10, 6, 2, rc);
      px(ctx, 6, 12, 4, 2, rc);
      px(ctx, 6, 5, 4, 5, raceCol);
      px(ctx, 7, 6, 2, 3, '#FFFFFF');
      break;
    case 'arco':
      px(ctx, 5, 2, 3, 2, rc);
      px(ctx, 8, 4, 3, 2, rc);
      px(ctx, 9, 6, 2, 4, rc);
      px(ctx, 8, 10, 3, 2, rc);
      px(ctx, 5, 12, 3, 2, rc);
      px(ctx, 5, 4, 1, 8, '#E2E8F0');
      px(ctx, 4, 7, 8, 2, raceCol);
      break;
    case 'falce':
      px(ctx, 4, 3, 8, 2, rc);
      px(ctx, 3, 5, 4, 2, rc);
      px(ctx, 10, 4, 2, 10, '#94A3B8');
      px(ctx, 6, 3, 4, 1, '#FFFFFF');
      px(ctx, 10, 12, 2, 2, raceCol);
      break;
    case 'gambali':
      px(ctx, 3, 3, 4, 10, rc);
      px(ctx, 9, 3, 4, 10, rc);
      px(ctx, 3, 11, 5, 2, raceCol);
      px(ctx, 8, 11, 5, 2, raceCol);
      break;
    case 'talismano':
      px(ctx, 6, 2, 4, 2, '#E2E8F0');
      px(ctx, 5, 4, 6, 2, '#E2E8F0');
      px(ctx, 4, 6, 8, 6, rc);
      px(ctx, 5, 12, 6, 2, rc);
      px(ctx, 6, 7, 4, 4, raceCol);
      px(ctx, 7, 8, 2, 2, '#FFFFFF');
      break;
  }

  const url = canvas.toDataURL('image/png');
  iconCache.set(cacheKey, url);
  return url;
}
