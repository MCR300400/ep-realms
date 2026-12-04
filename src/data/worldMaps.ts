export const TILE_SIZE = 32;
export const MAP_COLS = 38;
export const MAP_ROWS = 34;
export const WORLD_W = MAP_COLS * TILE_SIZE;
export const WORLD_H = MAP_ROWS * TILE_SIZE;

// 0 = terreno, 1 = sentiero/ponte, 2 = muro/ostacolo, 3 = acqua/lava/vuoto (invalicabile), 4 = santuario sicuro
export type TileType = 0 | 1 | 2 | 3 | 4;

export interface MobCampDef {
  id: string;
  tx: number;
  ty: number;
  levelOffset: number; // rispetto a zone.baseEnemyLevel
  mobs: Array<'melee' | 'ranged' | 'heavy'>;
  respawnMs: number;
}

export interface SecretRoomDef {
  gateTiles: Array<{ tx: number; ty: number }>;
  bossSpawn: { tx: number; ty: number };
  bossLevel: number;
  lockedCameraMinRow: number;
}

export interface LateralMiniBossDef {
  name: string;
  tx: number;
  ty: number;
  level: number;
  levelLabel: string;
  onlyForUsernameLower: string;
}

export interface ZoneMapLayout {
  zoneIndex: number;
  cols: number;
  rows: number;
  grid: TileType[][];
  playerSpawn: { tx: number; ty: number };
  prevPortal: { tx: number; ty: number } | null;
  nextPortal: { tx: number; ty: number } | null;
  bossSpawn: { tx: number; ty: number };
  bossLevel: number;
  camps: MobCampDef[];
  chests: Array<{ tx: number; ty: number }>;
  shrine: { tx: number; ty: number };
  signpost: { tx: number; ty: number };
  secretRoom?: SecretRoomDef;
  lateralMiniBoss?: LateralMiniBossDef;
}

function emptyGrid(fill: TileType = 0, cols = MAP_COLS, rows = MAP_ROWS): TileType[][] {
  const g: TileType[][] = [];
  for (let y = 0; y < rows; y++) {
    const row: TileType[] = [];
    for (let x = 0; x < cols; x++) {
      const border = x === 0 || y === 0 || x === cols - 1 || y === rows - 1;
      row.push(border ? 2 : fill);
    }
    g.push(row);
  }
  return g;
}

function fillRect(g: TileType[][], x0: number, y0: number, w: number, h: number, t: TileType): void {
  const rows = g.length;
  const cols = g[0]?.length || MAP_COLS;
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      if (y > 0 && y < rows - 1 && x > 0 && x < cols - 1) {
        g[y][x] = t;
      }
    }
  }
}

export function buildZoneMapLayout(zoneIndex: number): ZoneMapLayout {
  const g = emptyGrid(0);

  if (zoneIndex === 0) {
    // ZONA 1 — SOLARIA (Umani): Bastioni, strade lastricate a croce, fortezza a nord
    fillRect(g, 17, 4, 4, 27, 1); // Strada principale nord-sud
    fillRect(g, 4, 16, 30, 3, 1); // Strada est-ovest
    // Mura di bastione con varchi
    fillRect(g, 2, 11, 13, 2, 2);
    fillRect(g, 23, 11, 13, 2, 2);
    fillRect(g, 11, 21, 2, 7, 2);
    fillRect(g, 25, 21, 2, 7, 2);
    // Santuario sud
    fillRect(g, 16, 28, 6, 4, 4);
    // Piazza Boss Nord
    fillRect(g, 13, 3, 12, 7, 1);
    return {
      zoneIndex: 0,
      cols: MAP_COLS,
      rows: MAP_ROWS,
      grid: g,
      playerSpawn: { tx: 19, ty: 30 },
      prevPortal: null,
      nextPortal: { tx: 19, ty: 2 },
      bossSpawn: { tx: 19, ty: 6 },
      bossLevel: 16,
      camps: [
        { id: 'z0-c1', tx: 7, ty: 25, levelOffset: 1, mobs: ['melee', 'melee', 'ranged'], respawnMs: 13000 },
        { id: 'z0-c2', tx: 30, ty: 25, levelOffset: 4, mobs: ['melee', 'ranged', 'ranged'], respawnMs: 14000 },
        { id: 'z0-c3', tx: 7, ty: 15, levelOffset: 8, mobs: ['melee', 'heavy', 'ranged'], respawnMs: 15000 },
        { id: 'z0-c4', tx: 30, ty: 15, levelOffset: 11, mobs: ['heavy', 'melee', 'ranged'], respawnMs: 15000 },
        { id: 'z0-c5', tx: 19, ty: 15, levelOffset: 13, mobs: ['heavy', 'heavy', 'ranged'], respawnMs: 16000 },
      ],
      chests: [
        { tx: 4, ty: 29 },
        { tx: 33, ty: 7 },
      ],
      shrine: { tx: 17, ty: 29 },
      signpost: { tx: 21, ty: 29 },
    };
  }

  if (zoneIndex === 1) {
    // ZONA 2 — SYLVARIS (Elfi): Fiume azzurro trasversale con 3 ponti + boschetti fitti
    fillRect(g, 1, 16, 36, 3, 3); // Fiume
    // 3 Ponti di legno sul fiume
    fillRect(g, 7, 15, 3, 5, 1);
    fillRect(g, 18, 15, 3, 5, 1);
    fillRect(g, 29, 15, 3, 5, 1);
    // Boschetti laterali (ostacoli)
    fillRect(g, 12, 22, 4, 4, 2);
    fillRect(g, 23, 22, 4, 4, 2);
    fillRect(g, 12, 9, 3, 4, 2);
    fillRect(g, 24, 9, 3, 4, 2);
    // Stagno bosco nord-ovest
    fillRect(g, 3, 4, 5, 5, 3);
    // Sentieri organici
    fillRect(g, 18, 20, 3, 11, 1);
    fillRect(g, 18, 3, 3, 12, 1);
    fillRect(g, 16, 28, 6, 4, 4);
    return {
      zoneIndex: 1,
      cols: MAP_COLS,
      rows: MAP_ROWS,
      grid: g,
      playerSpawn: { tx: 19, ty: 30 },
      prevPortal: { tx: 19, ty: 32 },
      nextPortal: { tx: 19, ty: 2 },
      bossSpawn: { tx: 19, ty: 6 },
      bossLevel: 32,
      camps: [
        { id: 'z1-c1', tx: 6, ty: 26, levelOffset: 1, mobs: ['melee', 'ranged', 'ranged'], respawnMs: 14000 },
        { id: 'z1-c2', tx: 31, ty: 26, levelOffset: 4, mobs: ['melee', 'melee', 'heavy'], respawnMs: 14000 },
        { id: 'z1-c3', tx: 8, ty: 11, levelOffset: 8, mobs: ['ranged', 'ranged', 'heavy'], respawnMs: 15000 },
        { id: 'z1-c4', tx: 31, ty: 11, levelOffset: 11, mobs: ['heavy', 'heavy', 'ranged'], respawnMs: 16000 },
        { id: 'z1-c5', tx: 19, ty: 12, levelOffset: 14, mobs: ['melee', 'heavy', 'ranged'], respawnMs: 16000 },
      ],
      chests: [
        { tx: 4, ty: 21 },
        { tx: 33, ty: 5 },
      ],
      shrine: { tx: 17, ty: 29 },
      signpost: { tx: 21, ty: 29 },
    };
  }

  if (zoneIndex === 2) {
    // ZONA 3 — KHAZ-IRON (Nani): Miniere scavate nella roccia, sale collegate da corridoi e magma ai lati
    fillRect(g, 1, 1, 36, 32, 2); // Riempi di roccia
    // Scava 5 grandi sale + corridoi
    fillRect(g, 14, 25, 10, 7, 0); // Sala ingresso sud
    fillRect(g, 3, 15, 11, 9, 0); // Sala miniera ovest
    fillRect(g, 24, 15, 11, 9, 0); // Sala miniera est
    fillRect(g, 14, 14, 10, 8, 0); // Crocevia centrale
    fillRect(g, 10, 3, 18, 9, 0); // Grande Forgia Boss nord
    // Corridoi larghi (3 tile)
    fillRect(g, 17, 11, 4, 15, 1);
    fillRect(g, 13, 17, 12, 3, 1);
    // Vasche di magma decorative ai lati della Forgia
    fillRect(g, 11, 4, 2, 6, 3);
    fillRect(g, 25, 4, 2, 6, 3);
    fillRect(g, 16, 28, 6, 4, 4);
    // Varchi portali nord/sud
    fillRect(g, 18, 31, 3, 2, 1);
    fillRect(g, 18, 2, 3, 2, 1);
    return {
      zoneIndex: 2,
      cols: MAP_COLS,
      rows: MAP_ROWS,
      grid: g,
      playerSpawn: { tx: 19, ty: 30 },
      prevPortal: { tx: 19, ty: 32 },
      nextPortal: { tx: 19, ty: 2 },
      bossSpawn: { tx: 19, ty: 6 },
      bossLevel: 50,
      camps: [
        { id: 'z2-c1', tx: 8, ty: 20, levelOffset: 2, mobs: ['melee', 'melee', 'heavy'], respawnMs: 14000 },
        { id: 'z2-c2', tx: 29, ty: 20, levelOffset: 5, mobs: ['ranged', 'heavy', 'melee'], respawnMs: 14000 },
        { id: 'z2-c3', tx: 8, ty: 17, levelOffset: 9, mobs: ['heavy', 'heavy', 'ranged'], respawnMs: 15000 },
        { id: 'z2-c4', tx: 29, ty: 17, levelOffset: 13, mobs: ['heavy', 'ranged', 'ranged'], respawnMs: 16000 },
        { id: 'z2-c5', tx: 19, ty: 17, levelOffset: 16, mobs: ['heavy', 'heavy', 'melee'], respawnMs: 16000 },
      ],
      chests: [
        { tx: 4, ty: 16 },
        { tx: 33, ty: 22 },
      ],
      shrine: { tx: 17, ty: 29 },
      signpost: { tx: 21, ty: 29 },
    };
  }

  if (zoneIndex === 3) {
    // ZONA 4 — FERRUM-9 (Robot): Griglia cyber a 4 settori con canali energetici e passerelle neon
    fillRect(g, 1, 1, 36, 32, 3); // Abisso tecnologico / circuiti
    // Settori calpestabili
    fillRect(g, 14, 26, 10, 6, 0); // Dock sud
    fillRect(g, 3, 18, 10, 8, 0); // Settore A
    fillRect(g, 25, 18, 10, 8, 0); // Settore B
    fillRect(g, 3, 7, 10, 8, 0); // Settore C
    fillRect(g, 25, 7, 10, 8, 0); // Settore D
    fillRect(g, 14, 3, 10, 11, 0); // Camera del Nucleo Nord
    fillRect(g, 15, 16, 8, 7, 0); // Hub Centrale
    // Passerelle luminose di collegamento
    fillRect(g, 17, 13, 4, 14, 1);
    fillRect(g, 12, 20, 14, 3, 1);
    fillRect(g, 12, 9, 14, 3, 1);
    fillRect(g, 7, 14, 3, 5, 1);
    fillRect(g, 28, 14, 3, 5, 1);
    fillRect(g, 16, 28, 6, 4, 4);
    // Varchi portali nord/sud
    fillRect(g, 18, 31, 3, 2, 1);
    fillRect(g, 18, 2, 3, 2, 1);
    return {
      zoneIndex: 3,
      cols: MAP_COLS,
      rows: MAP_ROWS,
      grid: g,
      playerSpawn: { tx: 19, ty: 30 },
      prevPortal: { tx: 19, ty: 32 },
      nextPortal: { tx: 19, ty: 2 },
      bossSpawn: { tx: 19, ty: 7 },
      bossLevel: 70,
      camps: [
        { id: 'z3-c1', tx: 8, ty: 22, levelOffset: 2, mobs: ['melee', 'ranged', 'ranged'], respawnMs: 14000 },
        { id: 'z3-c2', tx: 30, ty: 22, levelOffset: 6, mobs: ['ranged', 'heavy', 'melee'], respawnMs: 14000 },
        { id: 'z3-c3', tx: 19, ty: 19, levelOffset: 10, mobs: ['heavy', 'ranged', 'ranged'], respawnMs: 15000 },
        { id: 'z3-c4', tx: 8, ty: 11, levelOffset: 14, mobs: ['heavy', 'heavy', 'ranged'], respawnMs: 16000 },
        { id: 'z3-c5', tx: 30, ty: 11, levelOffset: 17, mobs: ['heavy', 'heavy', 'melee'], respawnMs: 16000 },
      ],
      chests: [
        { tx: 4, ty: 8 },
        { tx: 33, ty: 24 },
      ],
      shrine: { tx: 17, ty: 29 },
      signpost: { tx: 21, ty: 29 },
    };
  }

  if (zoneIndex === 4) {
    // ZONA 5 — IGNIS (Dragonoidi): Isole di basalto su un mare di lava collegate da ponti di pietra
    fillRect(g, 1, 1, 36, 32, 3); // Lago di lava
    // Isole vulcaniche
    fillRect(g, 14, 26, 10, 6, 0); // Isola ingresso
    fillRect(g, 4, 19, 10, 7, 0); // Isola sud-ovest
    fillRect(g, 24, 19, 10, 7, 0); // Isola sud-est
    fillRect(g, 13, 12, 12, 7, 0); // Isola centrale
    fillRect(g, 11, 2, 16, 8, 0); // Caldera del Wyrm
    // Ponti di basalto stretti
    fillRect(g, 12, 23, 4, 3, 1);
    fillRect(g, 22, 23, 4, 3, 1);
    fillRect(g, 11, 17, 4, 3, 1);
    fillRect(g, 23, 17, 4, 3, 1);
    fillRect(g, 17, 9, 4, 4, 1);
    fillRect(g, 17, 18, 4, 9, 1);
    // Rocce vulcaniche decorative nella caldera
    fillRect(g, 13, 4, 2, 2, 2);
    fillRect(g, 23, 4, 2, 2, 2);
    fillRect(g, 16, 28, 6, 4, 4);
    // Varco portale sud
    fillRect(g, 18, 31, 3, 2, 1);
    return {
      zoneIndex: 4,
      cols: MAP_COLS,
      rows: MAP_ROWS,
      grid: g,
      playerSpawn: { tx: 19, ty: 30 },
      prevPortal: { tx: 19, ty: 32 },
      nextPortal: { tx: 19, ty: 2 },
      bossSpawn: { tx: 19, ty: 5 },
      bossLevel: 88,
      camps: [
        { id: 'z4-c1', tx: 8, ty: 22, levelOffset: 2, mobs: ['melee', 'melee', 'ranged'], respawnMs: 14000 },
        { id: 'z4-c2', tx: 29, ty: 22, levelOffset: 6, mobs: ['ranged', 'heavy', 'melee'], respawnMs: 14000 },
        { id: 'z4-c3', tx: 16, ty: 15, levelOffset: 10, mobs: ['heavy', 'ranged', 'melee'], respawnMs: 15000 },
        { id: 'z4-c4', tx: 22, ty: 15, levelOffset: 14, mobs: ['heavy', 'heavy', 'ranged'], respawnMs: 16000 },
      ],
      chests: [
        { tx: 5, ty: 20 },
        { tx: 32, ty: 20 },
      ],
      shrine: { tx: 17, ty: 29 },
      signpost: { tx: 21, ty: 29 },
    };
  }

  if (zoneIndex === 5) {
    // ZONA 6 — ABISSO DEI DEMONI (Finale) + STANZA SEGRETA A NORD (46 righe totali!)
    // Righe 1..11: Stanza Segreta del SUPER RE DEI DEMONI (Lv. 1000), separata da parete sigillata alle righe 12..13!
    // Righe 14..45: Abisso dei Demoni classico (spostato di +12 righe)
    const abyssRows = 46;
    const g5 = emptyGrid(3, MAP_COLS, abyssRows); // Vuoto abissale

    // --- Stanza Segreta Nord (righe 2..11) ---
    fillRect(g5, 9, 2, 20, 10, 0); // Pavimento Sala Segreta
    fillRect(g5, 17, 2, 5, 10, 1); // Navata centrale segreta
    fillRect(g5, 11, 3, 2, 2, 2); // Pilastri segreti
    fillRect(g5, 25, 3, 2, 2, 2);
    fillRect(g5, 11, 9, 2, 2, 2);
    fillRect(g5, 25, 9, 2, 2, 2);

    // Parete divisoria sigillata (righe 12..13): al centro (tx 17..21) c'è il varco che si apre fisicamente!
    fillRect(g5, 9, 12, 20, 2, 2);
    const gateTiles: Array<{ tx: number; ty: number }> = [];
    for (let ty = 12; ty <= 13; ty++) {
      for (let tx = 17; tx <= 21; tx++) {
        gateTiles.push({ tx, ty });
      }
    }

    // --- Abisso dei Demoni (shift +12 righe) ---
    fillRect(g5, 14, 38, 10, 6, 0); // Soglia dell'Abisso
    fillRect(g5, 15, 25, 8, 14, 1); // Grande Ponte delle Anime
    fillRect(g5, 4, 28, 10, 8, 0); // Ala Sinistra
    fillRect(g5, 24, 28, 10, 8, 0); // Ala Destra
    fillRect(g5, 13, 31, 12, 3, 1); // Ponti laterali
    fillRect(g5, 9, 14, 20, 11, 0); // Sala del Trono del Re dei Demoni
    // Pilastri abissali nella Sala del Trono
    fillRect(g5, 11, 16, 2, 2, 2);
    fillRect(g5, 25, 16, 2, 2, 2);
    fillRect(g5, 11, 21, 2, 2, 2);
    fillRect(g5, 25, 21, 2, 2, 2);
    fillRect(g5, 16, 40, 6, 4, 4); // Santuario sud
    fillRect(g5, 18, 43, 3, 2, 1); // Varco portale sud

    return {
      zoneIndex: 5,
      cols: MAP_COLS,
      rows: abyssRows,
      grid: g5,
      playerSpawn: { tx: 19, ty: 42 },
      prevPortal: { tx: 19, ty: 44 },
      nextPortal: { tx: 19, ty: 2 }, // Portale nella Stanza Segreta -> Regno dei Lama (dopo aver battuto il Super Re dei Demoni!)
      bossSpawn: { tx: 19, ty: 18 },
      bossLevel: 100,
      camps: [
        { id: 'z5-c1', tx: 19, ty: 34, levelOffset: 2, mobs: ['melee', 'ranged', 'heavy'], respawnMs: 14000 },
        { id: 'z5-c2', tx: 8, ty: 32, levelOffset: 5, mobs: ['heavy', 'ranged', 'ranged'], respawnMs: 15000 },
        { id: 'z5-c3', tx: 29, ty: 32, levelOffset: 7, mobs: ['heavy', 'heavy', 'melee'], respawnMs: 15000 },
        { id: 'z5-c4', tx: 19, ty: 27, levelOffset: 9, mobs: ['heavy', 'heavy', 'ranged'], respawnMs: 16000 },
      ],
      chests: [
        { tx: 5, ty: 29 },
        { tx: 32, ty: 29 },
      ],
      shrine: { tx: 17, ty: 41 },
      signpost: { tx: 21, ty: 41 },
      secretRoom: {
        gateTiles,
        bossSpawn: { tx: 19, ty: 6 },
        bossLevel: 1000,
        lockedCameraMinRow: 12,
      },
    };
  }

  // ZONA 7 — REGNO DEI LAMA (Segreta, dopo il Super Re dei Demoni): Altopiano Inca, XenoBlood Lv.1M a Nord + Mini-Boss laterale EDO Lv.1B a Ovest!
  const g6 = emptyGrid(0, MAP_COLS, MAP_ROWS);
  // Strada Inca d'oro nord-sud + traversa est-ovest verso l'alcova laterale ovest
  fillRect(g6, 17, 3, 4, 30, 1);
  fillRect(g6, 5, 15, 28, 3, 1);
  // Terrazza principale Boss XenoBlood a nord
  fillRect(g6, 11, 2, 16, 9, 1);
  fillRect(g6, 12, 4, 2, 2, 2);
  fillRect(g6, 24, 4, 2, 2, 2);
  // Alcova laterale Ovest (Mini-Boss segreto EDO Lv. 1B)
  fillRect(g6, 2, 12, 9, 9, 0);
  fillRect(g6, 4, 14, 5, 5, 1);
  // Laghetto andino sul lato est + muretti decorativi terrazzati
  fillRect(g6, 28, 11, 7, 5, 3);
  fillRect(g6, 11, 21, 3, 4, 2);
  fillRect(g6, 24, 21, 3, 4, 2);
  // Santuario sud
  fillRect(g6, 16, 28, 6, 4, 4);
  fillRect(g6, 18, 31, 3, 2, 1);

  return {
    zoneIndex: 6,
    cols: MAP_COLS,
    rows: MAP_ROWS,
    grid: g6,
    playerSpawn: { tx: 19, ty: 30 },
    prevPortal: { tx: 19, ty: 32 },
    nextPortal: null,
    bossSpawn: { tx: 19, ty: 6 },
    bossLevel: 1_000_000,
    camps: [
      { id: 'z6-c1', tx: 8, ty: 26, levelOffset: 50, mobs: ['melee', 'ranged', 'melee'], respawnMs: 14000 },
      { id: 'z6-c2', tx: 30, ty: 26, levelOffset: 150, mobs: ['ranged', 'heavy', 'melee'], respawnMs: 14000 },
      { id: 'z6-c3', tx: 19, ty: 19, levelOffset: 300, mobs: ['heavy', 'ranged', 'ranged'], respawnMs: 15000 },
      { id: 'z6-c4', tx: 30, ty: 7, levelOffset: 500, mobs: ['heavy', 'heavy', 'ranged'], respawnMs: 16000 },
    ],
    chests: [
      { tx: 4, ty: 28 },
      { tx: 33, ty: 21 },
    ],
    shrine: { tx: 17, ty: 29 },
    signpost: { tx: 21, ty: 29 },
    lateralMiniBoss: {
      name: 'EDO',
      tx: 6,
      ty: 16,
      level: 1_000_000_000,
      levelLabel: 'Lv.1B',
      onlyForUsernameLower: 'edo',
    },
  };
}
