// Device catalog of the DNAfx GiT Core (HB80): the 9 effect blocks, their models and parameters.
// Source: Resources/preset.json and effects.json of the official editor V1.0.0.

// Each block lists its models and its parameter sets; `ref[type]` picks the set of a model (set 0 if absent).
// A parameter is [name, slot, min, max, offset | options, phbOffset]:
//   value stored in the device = displayed value - offset; value in a .phb = device value - phbOffset
//   (checked against a real backup: the device stores DELAY TIME in ms and the .phb in ms - 40).
// Parameters with an options array are choices (shown as a select); the rest are faders.
/**
 * @typedef {[name: string, slot: number, min: number, max: number, offset: number, phbOffset?: number]} Fader
 * @typedef {[name: string, slot: number, min: number, max: number, options: string[]]} Choice
 * @typedef {Fader | Choice} Param
 * @typedef {{ models: string[], sets: Param[][], ref?: number[] }} Block
 * @typedef {{ on: number, type: number, v: number[] }} Module the on switch, the model and the values of a block
 */
/** @type {Record<string, Block>} */
export const CAT = {
  'FX/COMP': {
    models: ['CRY WAH', '535 WAH', 'AUTO WAH', 'TALK WAH AH', 'TALK WAH OH', 'TOUCH WAH', 'YELLOW COMP', 'BLUE COMP'],
    sets: [
      [
        ['Q', 0, 0, 100, 0],
        ['POSITION', 1, 0, 100, 0],
        ['PEAK', 2, 0, 100, 0],
        ['LEVEL', 3, 0, 100, 0],
      ],
      [
        ['RATE', 0, 0, 100, 0],
        ['RANGE', 1, 0, 100, 0],
        ['PEAK', 2, 0, 100, 0],
        ['LEVEL', 3, 0, 100, 0],
      ],
      [
        ['ATTACK', 0, 0, 100, 0],
        ['SENS', 1, 0, 100, 0],
        ['PEAK', 2, 0, 100, 0],
        ['LEVEL', 3, 0, 100, 0],
      ],
      [
        ['ATTACK', 0, 0, 100, 0],
        ['THRES', 1, 0, 100, 0],
        ['RATIO', 2, 0, 100, 0],
        ['LEVEL', 3, 0, 100, 0],
      ],
    ],
    ref: [0, 0, 1, 1, 1, 2, 3, 3],
  },
  'DS/OD': {
    models: [
      'TUBE DR',
      '808',
      'PURE BOOST',
      'FLEX BOOST',
      'DDRIVE',
      'BLACK RAT',
      'GREY FAZE',
      'MUFFY',
      'MTL ZONE',
      'MTL MASTER',
      'OBSESSIVE DIST',
      'JIMMY OD',
      'FULL DRV',
      'SHRED',
      'BEEBEE PRE',
      'BEEBEE +',
      'RIET',
      'TIGHT DS',
      'FULL DS',
      'GOLD CLON',
    ],
    sets: [
      [
        ['VOLUME', 0, 0, 100, 0],
        ['TONE', 1, 0, 100, 0],
        ['GAIN', 2, 0, 100, 0],
      ],
    ],
  },
  AMP: {
    models: [
      '65 US DX',
      '65 US TW',
      '59 US BASS',
      'US SONIC',
      'US BLUES CL',
      'US BLUES OD',
      'J800',
      'J900',
      'PLX100',
      'E650 CL',
      'E650 DS',
      'POWER BELL CL',
      'POWER BELL DS',
      'BLACKNIGHT CL',
      'BLACKNIGHT DS',
      'MARKIII CL',
      'MARKIII DS',
      'MARKV CL',
      'MARKV DS',
      'TRI REC CL',
      'TRI REC DS',
      'ROCK VRB CL',
      'ROCK VRB DS',
      'CITRUS 30',
      'CITRUS 50',
      'SLOW 100 CR',
      'SLOW 100 DS',
      'DR.ZEE 18 JR',
      'DR.ZEE RECK',
      'JET 100H CL',
      'JET 100H OD',
      'JAZZ 120',
      'UK30 CL',
      'UK30 OD',
      'HWT 103',
      'PV 5050 CL',
      'PV 5050 DS',
      'REGAL TONE CL',
      'REGAL TONE OD1',
      'REGAL TONE OD2',
      'CAROL CL',
      'CAROL OD',
      'CARDEFF',
      'EV 5050 CL',
      'EV 5050 DS',
      'HT CLUB CL',
      'HT CLUB DS',
      'HUGEN CL',
      'HUGEN OD',
      'HUGEN DS',
      'KOCHE OD',
      'KOCHE DS',
      'ACOUSTIC 1',
      'ACOUSTIC 2',
      'ACOUSTIC 3',
      'EMPTY',
      'EMPTY',
      'EMPTY',
      'EMPTY',
      'EMPTY',
      'EMPTY',
      'EMPTY',
      'EMPTY',
      'EMPTY',
      'EMPTY',
    ],
    sets: [
      [
        ['GAIN', 0, 0, 100, 0],
        ['BASS', 1, 0, 100, 0],
        ['MID', 2, 0, 100, 0],
        ['TREBLE', 3, 0, 100, 0],
        ['PRES', 4, 0, 100, 0],
        ['MST', 5, 0, 100, 0],
      ],
    ],
  },
  CAB: {
    models: [
      'US DLX 112',
      'US TWN 212',
      'US BASS 410',
      'SONIC 112',
      'BLUES 112',
      '1960 412',
      'EAGLE P412',
      'EAGLE S412',
      'MARK 112',
      'REC 412',
      'CITRUS 412',
      'CITRUS 212',
      'SLOW 412',
      'DR.ZEE 112',
      'DR.ZEE 212',
      'JAZZ 212',
      'UK 212',
      'HWT 412',
      'PV 5050 412',
      'REGAL TONE 110',
      'TWO STONES 212',
      'CARDEFF 112',
      'EV 5050 412',
      'HT 412',
      'GAS STATION 412',
      'ACOUSTIC112',
      'EMPTY',
      'EMPTY',
      'EMPTY',
      'EMPTY',
      'EMPTY',
      'EMPTY',
      'EMPTY',
      'EMPTY',
      'EMPTY',
      'EMPTY',
    ],
    sets: [
      [
        ['TUBE', 0, 0, 4, ['OFF', 'EL34', 'EL84', '6L6', '6V6']],
        ['MIC', 1, 0, 9, ['SM57', 'U47', 'U87', 'NT1', 'MD421', 'MD441', 'MXL2001', 'MXL2003', 'C3000', 'C4000B']],
        ['CENTER', 2, 0, 100, 0],
        ['DISTANCE', 3, 0, 100, 0],
      ],
    ],
  },
  'NS GATE': {
    models: ['NOISE KILLER', 'INTEL REDUCER', 'NOISE GATE'],
    sets: [
      [['THRES', 0, 0, 100, 0]],
      [['SENS', 0, 0, 100, 0]],
      [
        ['ATTACK', 0, 0, 100, 0],
        ['RELEASE', 1, 0, 100, 0],
        ['THRES', 2, 0, 100, 0],
      ],
    ],
    ref: [0, 1, 2],
  },
  EQ: {
    models: ['GUITAR EQ', 'METAL EQ', '6BANDS EQ', 'CUSTOM EQ'],
    sets: [
      [
        ['100Hz', 0, -16, 16, -16],
        ['250Hz', 1, -16, 16, -16],
        ['630Hz', 2, -16, 16, -16],
        ['1.6KHz', 3, -16, 16, -16],
        ['4KHz', 4, -16, 16, -16],
      ],
      [
        ['80Hz', 0, -16, 16, -16],
        ['240Hz', 1, -16, 16, -16],
        ['750Hz', 2, -16, 16, -16],
        ['2.2KHz', 3, -16, 16, -16],
        ['6.6KHz', 4, -16, 16, -16],
      ],
      [
        ['100Hz', 0, -16, 16, -16],
        ['200Hz', 1, -16, 16, -16],
        ['400Hz', 2, -16, 16, -16],
        ['800Hz', 3, -16, 16, -16],
        ['1.6KHz', 4, -16, 16, -16],
        ['3.2KHz', 5, -16, 16, -16],
      ],
      [
        ['GAIN1', 0, -16, 16, -16],
        ['GAIN2', 2, -16, 16, -16],
        ['GAIN3', 4, -16, 16, -16],
        ['FREQ1', 6, 60, 18000, 0],
        ['FREQ2', 7, 60, 18000, 0],
        ['FREQ3', 8, 60, 18000, 0],
      ],
    ],
    ref: [0, 1, 2, 3],
  },
  MOD: {
    models: [
      'PHASER',
      'STEP PHASER',
      'FAT PHASER',
      'FLANGER',
      'JET-FLANGER',
      'TREMOLO',
      'STUTTER',
      'VIBRATO',
      'PITCH SHIFT',
      'DETUNE',
      'ROTARY',
      'ANA-CHORUS',
      'TRI-CHORUS',
      'RING MOD',
      'Q-FILTER',
      'HIGH PASS',
      'LOW PASS',
      'SLOW GEAR',
      'LOFI',
    ],
    sets: [
      [
        ['RATE', 0, 0, 100, 0],
        ['LEVEL', 1, 0, 100, 0],
        ['DEPTH', 3, 0, 100, 0],
      ],
      [
        ['RATE', 0, 0, 100, 0],
        ['MIX', 1, 0, 100, 0],
        ['F.BACK', 2, 0, 100, 0],
      ],
      [
        ['RATE', 0, 0, 100, 0],
        ['MIX', 1, 0, 100, 0],
        ['TONE', 2, 0, 100, 0],
      ],
      [
        ['RATE', 0, 0, 100, 0],
        ['DEPTH', 3, 0, 100, 0],
        ['TONE', 2, 0, 100, 0],
      ],
      [
        ['PITCH', 5, -120, 120, -120],
        ['MIX', 1, 0, 100, 0],
        ['TONE', 2, 0, 100, 0],
      ],
      [
        ['PITCH', 4, -200, 200, -200],
        ['MIX', 1, 0, 100, 0],
        ['TONE', 2, 0, 100, 0],
      ],
      [
        ['RATE', 0, 0, 100, 0],
        ['MIX', 1, 0, 100, 0],
        ['TONE', 2, 0, 100, 0],
        ['DEPTH', 3, 0, 100, 0],
      ],
      [
        ['RATE', 0, 0, 100, 0],
        ['MIX', 1, 0, 100, 0],
        ['Q', 2, 0, 100, 0],
      ],
      [
        ['RATE', 0, 0, 100, 0],
        ['MIX', 1, 0, 100, 0],
        ['RANGE', 2, 0, 100, 0],
      ],
      [
        ['RISE', 0, 0, 100, 0],
        ['LEVEL', 1, 0, 100, 0],
      ],
      [
        ['SAMPLE', 0, 0, 100, 0],
        ['MIX', 1, 0, 100, 0],
        ['BIT', 2, 0, 100, 0],
      ],
    ],
    ref: [0, 0, 0, 1, 1, 2, 2, 3, 4, 5, 2, 6, 6, 2, 7, 8, 8, 9, 10],
  },
  DELAY: {
    models: ['DIGITAL', 'ANALOG', 'REAL', 'TAPE', 'MOD', 'REVERSE', 'PINGPONG', 'DYNAMIC', 'DUAL DELAY'],
    sets: [
      [
        ['LEVEL', 0, 0, 100, 0],
        ['F.BACK', 1, 0, 100, 0],
        ['TIME', 2, 40, 2500, 0, 40],
        ['SUB-D', 3, 0, 9, ['OFF', '1/4', '1/4T', '1/4D', '1/8', '1/8T', '1/8D', '1/16', '1/16T', '1/16D']],
      ],
      [
        ['LEVEL', 0, 0, 100, 0],
        ['F.BACK', 1, 0, 100, 0],
        ['TIME', 2, 40, 2500, 0, 40],
        ['SUB-D', 3, 0, 9, ['OFF', '1/4', '1/4T', '1/4D', '1/8', '1/8T', '1/8D', '1/16', '1/16T', '1/16D']],
        ['THRES', 6, 0, 100, 0],
      ],
      [
        ['LEVEL', 0, 0, 100, 0],
        ['F.BACK', 1, 0, 100, 0],
        ['TIME A', 2, 40, 2500, 0, 40],
        ['SUB A', 3, 0, 9, ['OFF', '1/4', '1/4T', '1/4D', '1/8', '1/8T', '1/8D', '1/16', '1/16T', '1/16D']],
        ['TIME B', 4, 40, 2500, 0, 40],
        ['SUB B', 5, 0, 9, ['OFF', '1/4', '1/4T', '1/4D', '1/8', '1/8T', '1/8D', '1/16', '1/16T', '1/16D']],
      ],
    ],
    ref: [0, 0, 0, 0, 0, 0, 0, 1, 2],
  },
  REVERB: {
    models: ['ROOM', 'HALL', 'CHURCH', 'PLATE', 'SPRING', 'MOD', 'CAVE'],
    sets: [
      [
        ['P.DELAY', 0, 0, 500, 0],
        ['LEVEL', 1, 0, 100, 0],
        ['DECAY', 2, 0, 100, 0],
        ['TONE', 3, 0, 100, 0],
      ],
    ],
  },
};

// Signal-chain order and number of u16 values of each block in the binary record
/** @type {[name: string, values: number][]} */
export const MODS = [
  ['FX/COMP', 4],
  ['DS/OD', 3],
  ['AMP', 6],
  ['CAB', 5],
  ['NS GATE', 3],
  ['EQ', 9],
  ['MOD', 7],
  ['DELAY', 7],
  ['REVERB', 4],
];
/**
 * @typedef {'MODULE_CTRL' | 'PARA_CTRL' | 'FUN_SWITCH' | 'VOL_SWITCH' | 'VOL_MIN' | 'VOL_MAX'} ExpKey
 * @typedef {Record<ExpKey, number>} Exp the expression pedal settings of a preset
 */
/** @type {ExpKey[]} */
export const EXP_KEYS = ['MODULE_CTRL', 'PARA_CTRL', 'FUN_SWITCH', 'VOL_SWITCH', 'VOL_MIN', 'VOL_MAX'];
export const RECORD_SIZE = 159; // id + name (14) + blocks (132) + expression pedal (12)
export const SLOTS = 200;
/** @type {Record<string, string>} */
export const PHB_ALIASES = { FEEDBACK: 'F.BACK' }; // .phb keys used by the HB100

/** @type {(mod: string, type: number) => Param[]} */
export const paramSet = (mod, type) => {
  const c = CAT[mod];
  return c.sets[c.ref ? (c.ref[type] ?? 0) : 0];
};
/** @param {Param} prm @returns {prm is Choice} */
export const isChoice = prm => Array.isArray(prm[4]);

/** Value as shown on the device screen and in the editor. @type {(m: Module, prm: Param) => string | number} */
export const displayValue = (m, [, slot, , , extra]) =>
  Array.isArray(extra) ? (extra[m.v[slot]] ?? m.v[slot]) : m.v[slot] + extra;

// External expression pedal (EXP jack, manual 6.2). PARA_CTRL indexes the FUNCTION menu list below, taken from
// firmware V1.0.0; it matches the 200 factory presets (EXP WAH = POSITION, EXP GAIN = AMP GAIN, DELAY LEVEL = 51).
// MODULE_CTRL is the block, in MODS order.
export const EXP_PARAMS = [
  'POSITION',
  'Q',
  'RATE',
  'ATTACK',
  'RANGE',
  'SENS',
  'THRES',
  'PEAK',
  'RATIO',
  'LEVEL',
  'VOLUME',
  'TONE',
  'GAIN',
  'GAIN',
  'BASS',
  'MID',
  'TREBLE',
  'PRES',
  'MST',
  'CENTER',
  'DISTANCE',
  'THRES',
  'SENS',
  'ATTACK',
  'RELEASE',
  '80HZ',
  '100HZ',
  '200HZ',
  '240HZ',
  '250HZ',
  '400HZ',
  '630HZ',
  '750HZ',
  '800HZ',
  '1.6KHZ',
  '2.2KHZ',
  '3.2KHZ',
  '4KHZ',
  '6.6KHZ',
  'RATE',
  'PITCH',
  'RISE',
  'SAMPLE',
  'MIX',
  'DEPTH',
  'LEVEL',
  'F.BACK',
  'TONE',
  'Q',
  'RANGE',
  'BIT',
  'LEVEL',
  'F.BACK',
  'TIME',
  'TIME A',
  'THRES',
  'TIME B',
  'P.DELAY',
  'LEVEL',
  'DECAY',
  'TONE',
];
export const EXP_BLOCK_START = [0, 10, 13, 19, 21, 25, 39, 51, 57, EXP_PARAMS.length]; // first parameter of each block
/** The parameters of a block that the pedal can move, as [index in EXP_PARAMS, name]. @type {(block: number) => [number, string][]} */
export const expParamsOf = block =>
  EXP_PARAMS.slice(EXP_BLOCK_START[block], EXP_BLOCK_START[block + 1]).map((n, k) => [EXP_BLOCK_START[block] + k, n]);

// Drum machine styles as shown on the device screen (firmware V1.0.0); the index is the style number (PUNK = 16)
export const RHYTHM_STYLES = [
  '8BEAT1',
  '8BEAT2',
  '8BEAT3',
  '8BEAT4',
  '8BEAT5',
  '16BEAT1',
  '16BEAT2',
  '16BEAT3',
  '16BEAT4',
  '16BEAT5',
  'ROCK N ROLL',
  'CLASSIC ROCK',
  'POP ROCK',
  'SLOW ROCK',
  'ROCK SHUFFLE',
  'ROCK BALLAD',
  'PUNK',
  'NEW WAVE',
  'HARD ROCK',
  'METAL',
  'CLASSIC FUNK',
  'FUNK ROCK',
  'ELECTRIC FUNK',
  'SOUL',
  'R&B',
  'JAZZ',
  'BIG BAND',
  'FUSION',
  'SWING',
  'DIXIELAND',
  'BLUES',
  'COUNTRY',
  'COUNTRY FOLK',
  'ROCKABILLY',
  'BLUEGRASS',
  'BOSSANOVA',
  'RUMBA',
  'SAMBA',
  'CHA CHA',
  'TANGO',
];
export const METRO_STYLES = [
  'METRO',
  'METRO 2/4',
  'METRO 3/4',
  'METRO 4/4',
  'METRO 5/4',
  'METRO 6/4',
  'METRO 7/4',
  'METRO 6/8',
  'METRO 7/8',
  'METRO 9/8',
];
export const BPM_MIN = 40,
  BPM_MAX = 260;
