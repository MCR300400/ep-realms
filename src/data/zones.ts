import type { RaceId, StoryDialogue, ZoneDef } from '../types';
import { RACES } from './races';

export const STAGES_PER_ZONE = 4; // 0, 1, 2 = stanze normali; 3 = Arena Boss

export const ZONES: ZoneDef[] = [
  {
    index: 0,
    id: 'solaria',
    name: 'Regno di Solaria',
    subtitle: 'Zona 1 · Terra degli Umani',
    raceTheme: 'umano',
    floorColor: 0x263529,
    floorAccent: 0x314735,
    wallColor: 0x475569,
    wallHighlight: 0x64748b,
    ambientHex: '#3B82F6',
    baseEnemyLevel: 1,
    enemyNames: ['Brigante Corrotto', 'Balestriere d’Ombra', 'Alabardiere Oscuro'],
    bossName: 'Cavaliere dell’Eclissi',
    bossTitle: 'Campione Caduto di Solaria',
    sealName: 'Sigillo del Sole',
    introForRace(race: RaceId, charName: string): StoryDialogue[] {
      if (race === 'umano') {
        return [
          {
            speaker: 'Capitano Valen',
            role: 'Guardia di Solaria',
            text: `${charName}, il sigillo del Re dei Demoni si è spezzato! Le nostre mura stanno cedendo.`,
          },
          {
            speaker: 'Capitano Valen',
            role: 'Guardia di Solaria',
            text: 'Riconquista il Sigillo del Sole e attraversa tutte e 5 le Terre per aprire il Portale dell’Abisso!',
          },
        ];
      }
      return [
        {
          speaker: 'Capitano Valen',
          role: 'Guardia di Solaria',
          text: `Un ${RACES[race].name} alle porte di Solaria! Benvenuto ${charName}: anche gli Umani hanno bisogno del tuo aiuto.`,
        },
        {
          speaker: 'Capitano Valen',
          role: 'Guardia di Solaria',
          text: 'Il Cavaliere dell’Eclissi custodisce il Sigillo del Sole corrotto. Libera la cittadella!',
        },
      ];
    },
    bossDialogue: [
      {
        speaker: 'Cavaliere dell’Eclissi',
        role: 'Boss di Solaria',
        text: 'La luce di Solaria è morta. Inginocchiati davanti all’ombra del Re dei Demoni!',
      },
    ],
  },
  {
    index: 1,
    id: 'sylvaris',
    name: 'Boschi di Sylvaris',
    subtitle: 'Zona 2 · Terra degli Elfi',
    raceTheme: 'elfo',
    floorColor: 0x162b24,
    floorAccent: 0x1f3d33,
    wallColor: 0x14532d,
    wallHighlight: 0x22c55e,
    ambientHex: '#22C55E',
    baseEnemyLevel: 16,
    enemyNames: ['Spore Predatrici', 'Arciere della Nebbia', 'Treant Spezzato'],
    bossName: 'Custode delle Radici',
    bossTitle: 'Spirito Corrotto di Sylvaris',
    sealName: 'Sigillo della Luna',
    introForRace(race: RaceId, charName: string): StoryDialogue[] {
      const greeting =
        race === 'elfo'
          ? `${charName}, figlio di Sylvaris, gli alberi cantano il tuo ritorno nella nebbia oscura.`
          : `Straniero ${RACES[race].name}, ${charName}: la foresta di Sylvaris sta appassendo sotto il giogo demoniaco.`;
      return [
        { speaker: 'Saggia Lyra', role: 'Oracolo Elfico', text: greeting },
        {
          speaker: 'Saggia Lyra',
          role: 'Oracolo Elfico',
          text: 'Purifica il Custode delle Radici per ottenere il Sigillo della Luna.',
        },
      ];
    },
    bossDialogue: [
      {
        speaker: 'Custode delle Radici',
        role: 'Boss di Sylvaris',
        text: 'Le spine dell’Abisso nutrono questo bosco. Nessuno prenderà il Sigillo della Luna!',
      },
    ],
  },
  {
    index: 2,
    id: 'khaz-iron',
    name: 'Picchi di Khaz-Iron',
    subtitle: 'Zona 3 · Terra dei Nani',
    raceTheme: 'nano',
    floorColor: 0x2b2320,
    floorAccent: 0x3b2f2a,
    wallColor: 0x57534e,
    wallHighlight: 0xd97706,
    ambientHex: '#D97706',
    baseEnemyLevel: 32,
    enemyNames: ['Minatore Furente', 'Artigliere delle Rune', 'Guardia di Granito'],
    bossName: 'Golem d’Ossidiana',
    bossTitle: 'Colosso della Grande Forgia',
    sealName: 'Sigillo della Forgia',
    introForRace(race: RaceId, charName: string): StoryDialogue[] {
      const greeting =
        race === 'nano'
          ? `Per la barba degli antenati, ${charName}! La Grande Forgia di casa nostra è stata invasa!`
          : `Ehi ${charName}! Un ${RACES[race].name} coraggioso abbastanza da scendere nelle miniere di Khaz-Iron!`;
      return [
        { speaker: 'Mastro Brokk', role: 'Fabbro Capo', text: greeting },
        {
          speaker: 'Mastro Brokk',
          role: 'Fabbro Capo',
          text: 'Il nostro Golem d’Ossidiana è impazzito. Abbattilo e prendi il Sigillo della Forgia!',
        },
      ];
    },
    bossDialogue: [
      {
        speaker: 'Golem d’Ossidiana',
        role: 'Boss di Khaz-Iron',
        text: 'ROCCIA. FUOCO. DISTRUZIONE. LA FORGIA APPARTIENE ALL’ABISSO.',
      },
    ],
  },
  {
    index: 3,
    id: 'ferrum-9',
    name: 'Cittadella Ferrum-9',
    subtitle: 'Zona 4 · Terra dei Robot',
    raceTheme: 'robot',
    floorColor: 0x111c2b,
    floorAccent: 0x18293f,
    wallColor: 0x1e293b,
    wallHighlight: 0x06b6d4,
    ambientHex: '#06B6D4',
    baseEnemyLevel: 50,
    enemyNames: ['Drone Lama-04', 'Torretta Laser', 'Mecha Sentinella'],
    bossName: 'Nucleo MK-IX',
    bossTitle: 'Intelligenza Deviata di Ferrum-9',
    sealName: 'Sigillo del Circuito',
    introForRace(race: RaceId, charName: string): StoryDialogue[] {
      const greeting =
        race === 'robot'
          ? `Unità ${charName} riconosciuta: il virus demoniaco ha sovrascritto il Nucleo Centrale.`
          : `Organico ${charName} (${RACES[race].name}): i protocolli di Ferrum-9 sono compromessi dall’energia dell’Abisso.`;
      return [
        { speaker: 'A.I. Echo-7', role: 'Modulo Difesa', text: greeting },
        {
          speaker: 'A.I. Echo-7',
          role: 'Modulo Difesa',
          text: 'Disattiva il Nucleo MK-IX e recupera il Sigillo del Circuito. Probabilità di equipaggiamento Xeno aumentata.',
        },
      ];
    },
    bossDialogue: [
      {
        speaker: 'Nucleo MK-IX',
        role: 'Boss di Ferrum-9',
        text: 'ANALISI COMPLETATA: ELIMINAZIONE INTRUSO IN CORSO. SOVRACCARICO PLASMA ATTIVO.',
      },
    ],
  },
  {
    index: 4,
    id: 'ignis',
    name: 'Caldere di Ignis',
    subtitle: 'Zona 5 · Terra dei Dragonoidi',
    raceTheme: 'dragonoide',
    floorColor: 0x2c1414,
    floorAccent: 0x421c1c,
    wallColor: 0x450a0a,
    wallHighlight: 0xef4444,
    ambientHex: '#EF4444',
    baseEnemyLevel: 70,
    enemyNames: ['Zanna di Cenere', 'Mago delle Braci', 'Campione Draconico'],
    bossName: 'Wyrm delle Braci',
    bossTitle: 'Signore del Vulcano Corrotto',
    sealName: 'Sigillo della Fiamma',
    introForRace(race: RaceId, charName: string): StoryDialogue[] {
      const greeting =
        race === 'dragonoide'
          ? `${charName}, sangue del vulcano! Dimostra di essere degno del trono di Ignis.`
          : `${charName}, ${RACES[race].name}: pochi sopravvivono al calore delle Caldere di Ignis.`;
      return [
        { speaker: 'Anziano Vaelor', role: 'Custode di Ignis', text: greeting },
        {
          speaker: 'Anziano Vaelor',
          role: 'Custode di Ignis',
          text: 'Questo è il quinto e ultimo sigillo. Sconfiggi il Wyrm delle Braci per aprire il Portale dei Demoni!',
        },
      ];
    },
    bossDialogue: [
      {
        speaker: 'Wyrm delle Braci',
        role: 'Boss di Ignis',
        text: 'BRUCERAI TRA LE CENERI PRIMA ANCORA DI VEDERE IL RE DEI DEMONI!',
      },
    ],
  },
  {
    index: 5,
    id: 'abisso',
    name: 'Abisso dei Demoni',
    subtitle: 'Zona Finale · Trono del Re dei Demoni',
    raceTheme: 'demone',
    floorColor: 0x1c1026,
    floorAccent: 0x2c173d,
    wallColor: 0x3b0764,
    wallHighlight: 0xf43f5e,
    ambientHex: '#F43F5E',
    baseEnemyLevel: 90,
    enemyNames: ['Demone Laceratore', 'Stregone Abissale', 'Generale Infernale'],
    bossName: 'Il Re dei Demoni',
    bossTitle: 'Sovrano Supremo dell’Abisso',
    sealName: 'Corona dell’Abisso',
    introForRace(race: RaceId, charName: string): StoryDialogue[] {
      return [
        {
          speaker: 'Portale delle Cinque Terre',
          role: 'Soglia Finale',
          text: `I 5 Sigilli risuonano insieme! ${charName} (${RACES[race].name}), sei giunto nel cuore dell’Abisso.`,
        },
        {
          speaker: 'Voce dall’Oscurità',
          role: 'Il Re dei Demoni',
          text: 'Avanza, eroe. Sconfiggimi e il destino delle Cinque Terre sarà tuo… e nuove razze risponderanno alla tua chiamata.',
        },
      ];
    },
    bossDialogue: [
      {
        speaker: 'Il Re dei Demoni',
        role: 'Boss Finale',
        text: 'FINALMENTE! Mostra tutto il potere della tua razza: qui inizia lo scontro decisivo!',
      },
    ],
  },
  {
    index: 6,
    id: 'regno-lama',
    name: 'Regno dei Lama',
    subtitle: 'Zona Segreta · Altopiano Supremo dei Lama',
    raceTheme: 'lama',
    floorColor: 0x263826,
    floorAccent: 0x354f34,
    wallColor: 0x78350f,
    wallHighlight: 0xf59e0b,
    ambientHex: '#EC4899',
    baseEnemyLevel: 1200,
    enemyNames: ['Lama Ariete', 'Lama Sputatore', 'Lama Imperiale'],
    bossName: 'XenoBlood',
    bossTitle: 'Sovrano Lama del Sangue Xeno',
    sealName: 'Vello XenoBlood',
    introForRace(race: RaceId, charName: string): StoryDialogue[] {
      return [
        {
          speaker: 'Grande Pastore Inca',
          role: 'Custode dei Lama',
          text: `Incredibile, ${charName} (${RACES[race].name})! Oltre il vero Re dei Demoni esisteva solo una leggenda: l’Altopiano del Regno dei Lama!`,
        },
        {
          speaker: 'Grande Pastore Inca',
          role: 'Custode dei Lama',
          text: 'Qui regna il temibile XenoBlood (Lv. 1M). Attento agli sputi al plasma… e ai segreti nascosti sul lato ovest della valle!',
        },
      ];
    },
    bossDialogue: [
      {
        speaker: 'XenoBlood',
        role: 'Boss Supremo dei Lama (Lv. 1M)',
        text: 'MUUU-XENO!! NESSUN MORTALE SOPRAVVIVE AL VELLO DEL SANGUE COSMICO!',
      },
    ],
  },
];
