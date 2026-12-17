// «Mesa» tab: two diagrams of the mixer that share their settings (mixer.js). One draws the cables over the
// drawing of its panel (mixer-panel.png, from Behringer's guide); the other shows what happens inside, as boxes.
import { GOOD, toggle, route } from './mixer.js';
import { $, el, must } from './ui.js';
/** @import { Control, Settings, Sound, Switch } from './mixer.js' */

/** @type {Record<Sound, string>} */
const NAMES = {
  mic1: 'micro 1',
  mic2: 'micro 2',
  guitar: 'guitarra',
  drums: 'batería',
  track: 'pista 1',
  streamIn: 'stream in',
};
const STREAM_IN_WORDS = { off: 'apagado', playing: 'SUENA', bridged: 'PUENTEADO' };

/** @type {Settings} */
let settings = { ...GOOD };
/** What each part of the diagrams redraws after a change. @type {((r: ReturnType<typeof route>) => void)[]} */
const painters = [];

/**
 * @param {string} tag @param {Record<string, string | number>} attributes @param {Element} parent
 * @param {string} [text]
 */
function svg(tag, attributes, parent, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, String(v));
  if (text !== undefined) node.textContent = text;
  parent.appendChild(node);
  return node;
}

/** @param {Element} parent @param {number} x @param {number} y @param {string[]} lines */
const texts = (parent, x, y, lines) => lines.map((l, i) => svg('text', { x, y: y + i * 32 }, parent, l));

/** @param {Element} parent @param {number} x @param {number} y @param {number} w @param {number} h */
const frame = (parent, x, y, w, h) => svg('rect', { class: 'mixer-device', x, y, width: w, height: h, rx: 16 }, parent);

/**
 * A button of a diagram: its shape is filled while the control is on.
 * @param {Element} parent @param {Control} control @param {string} name @param {'rect' | 'circle'} shape
 * @param {Record<string, number>} attributes
 */
function button(parent, control, name, shape, attributes) {
  const g = svg('g', { 'data-control': control, class: 'mixer-control', role: 'button', tabindex: 0 }, parent);
  svg('title', {}, g, name);
  svg(shape, { class: 'mixer-zone', ...attributes }, g);
  const press = () => {
    settings = toggle(settings, control);
    paint();
  };
  g.addEventListener('click', press);
  g.addEventListener('keydown', e => {
    const { key } = /** @type {KeyboardEvent} */ (e);
    if (key !== 'Enter' && key !== ' ') return;
    e.preventDefault();
    press();
  });
  painters.push(() =>
    g.setAttribute('aria-pressed', String(control === 'streamIn' ? settings.streamIn !== 'off' : settings[control])),
  );
  return g;
}

/**
 * A button with its name and, below, the word for its position.
 * @param {Element} parent @param {Control} control @param {string} name @param {number} x @param {number} y
 * @param {number} w @param {number} h @param {[off: string, on: string]} words ignored by STREAM IN, which has three
 */
function labelled(parent, control, name, x, y, w, h, words) {
  const g = button(parent, control, name, 'rect', { x, y, width: w, height: h, rx: 14 });
  const [, word] = texts(g, x + w / 2, y + h / 2 - 6, [name, '']);
  word.setAttribute('class', 'mixer-state');
  painters.push(() => {
    word.textContent =
      control === 'streamIn'
        ? STREAM_IN_WORDS[settings.streamIn]
        : words[Number(settings[/** @type {Switch} */ (control)])];
  });
}
/** @type {[string, string]} */
const SOURCE = ['apagado', 'SUENA'];
/** @type {[string, string]} */
const KNOB = ['a cero', 'subido'];

/**
 * A box that lists the sounds that reach it.
 * @param {Element} parent @param {string} id @param {string[]} title @param {number} x @param {number} y
 * @param {number} w @param {number} h @param {(r: ReturnType<typeof route>) => Sound[]} sounds
 */
function box(parent, id, title, x, y, w, h, sounds) {
  frame(parent, x, y, w, h);
  const [heading, sub] = texts(parent, x + w / 2, y + 40, title);
  heading.setAttribute('class', 'mixer-heading');
  sub.setAttribute('class', 'mixer-sub');
  const list = svg('g', { 'data-box': id }, parent);
  painters.push(r => {
    list.replaceChildren();
    const rows = sounds(r);
    for (const [i, s] of (rows.length ? rows : [null]).entries()) {
      const sig = s ? ` sig-${s}` : '';
      const baseline = y + 112 + i * 32;
      const chip = { x: x + w / 2 - 80, y: baseline - 23, width: 160, height: 30, rx: 15 };
      svg('rect', { class: `mixer-chip${sig}`, ...chip }, list);
      svg('text', { x: x + w / 2, y: baseline, class: `mixer-name${sig}` }, list, s ? NAMES[s] : 'nada');
    }
  });
}

/**
 * The layer of one diagram that draws, along a cable, a dashed line for each sound it carries.
 * @param {Element} parent
 */
function flowLayer(parent) {
  const layer = svg('g', { class: 'mixer-flows' }, parent);
  painters.push(() => layer.replaceChildren());
  /**
   * @param {string} d @param {Sound[]} sounds @param {number} [gap] between the lines, in the diagram's units
   * @param {string} [along] the name of the stretch
   */
  return (d, sounds, gap = 14, along = '') => {
    for (const [i, s] of sounds.entries()) {
      const o = (i - (sounds.length - 1) / 2) * gap;
      const attributes = { class: `mixer-flow sig-${s}`, d, transform: `translate(${o} ${o})`, 'data-along': along };
      svg('path', attributes, layer);
    }
  };
}

/** @param {Element} parent @param {string} d */
const cable = (parent, d) => svg('path', { class: 'mixer-cable', d }, parent);

/** The cables of the mixer, over the picture of its panel. @param {HTMLElement} host */
function buildWiring(host) {
  const root = svg(
    'svg',
    { viewBox: '0 0 2150 1900', role: 'group', 'aria-label': 'Conexiones de micros, instrumentos, mesa, USB y cascos' },
    host,
  );
  const panel = svg('g', { transform: 'translate(450 200)' }, root); // in the coordinates of the picture
  const picture = { href: 'mixer-panel.png', width: 1250, height: 1300, preserveAspectRatio: 'xMidYMin slice' };
  svg('image', { class: 'mixer-drawing', ...picture }, panel);
  svg('rect', { class: 'mixer-crop', x: 1155, y: 0, width: 95, height: 1300 }, panel); // the guide's margin

  labelled(root, 'mic1', 'Micro 1', 20, 135, 200, 100, SOURCE);
  labelled(root, 'mic2', 'Micro 2', 20, 20, 200, 100, SOURCE);
  labelled(root, 'drums', 'Batería', 20, 380, 200, 110, SOURCE);
  labelled(root, 'guitar', 'Guitarra', 20, 250, 200, 110, SOURCE);
  // placed much as in the boxes diagram, in the order that keeps the cables from crossing: inputs, STREAM IN,
  // USB OUT and USB IN down the left; headphones, MAIN OUT and STREAM OUT down the right
  labelled(root, 'streamIn', 'STREAM IN', 20, 815, 320, 100, SOURCE);
  box(root, 'stream-out', ['STREAM OUT', 'llega:'], 1800, 800, 320, 270, r => r.recorded);
  box(root, 'recorded', ['USB OUT', 'llega:'], 20, 1480, 320, 270, r => r.recorded);
  labelled(root, 'track', 'USB IN', 20, 1780, 320, 90, SOURCE);
  box(root, 'headphones', ['Cascos / MONITOR', 'llega:'], 1800, 180, 320, 270, r => r.headphones);
  box(root, 'main-out', ['MAIN OUT', 'llega:'], 1800, 500, 320, 270, r => r.recorded);
  frame(root, 700, 1540, 300, 330);
  texts(root, 850, 1675, ['USB', '(detrás de', 'la mesa)']);

  /** @type {[Switch, string, number, number][]} control, name and centre on the panel */
  const knobs = [
    ['gain1', 'GAIN 1', 282, 405],
    ['level1', 'LEVEL 1', 282, 981],
    ['gain2', 'GAIN 2', 406, 405],
    ['level2', 'LEVEL 2', 405, 981],
    ['level34', 'LEVEL 3/4', 528, 981],
    ['level56', 'LEVEL 5/6', 652, 981],
    ['level78', 'LEVEL 7/8', 775, 981],
    ['phones', 'PHONES/MONITOR', 775, 722],
    ['main', 'MAIN MIX', 898, 981],
  ];
  for (const [control, name, cx, cy] of knobs) button(panel, control, name, 'circle', { cx, cy, r: 42 });
  button(panel, 'monitor', 'STREAM TO MONITOR', 'rect', { x: 745, y: 782, width: 62, height: 42, rx: 8 });
  button(panel, 'toMix', 'STREAM TO MIX', 'rect', { x: 745, y: 866, width: 62, height: 42, rx: 8 });

  /** @type {Record<string, [d: string, name: string, x: number, y: number]>} the path and where its name goes */
  const cables = {
    mic1: ['M220 185H732V413', 'XLR', 420, 170],
    mic2: ['M220 70H856V413', 'XLR', 420, 55],
    guitar: ['M220 305H400V680H935V522H978', 'jack → LINE IN 3/4', 520, 665],
    drums: ['M220 435H360V705H1058V522H1101', 'jack → LINE IN 5/6', 520, 740],
    phones: ['M1119 438V315H1800', 'PHONES / MONITOR OUT', 1500, 295],
    main: ['M1349 522V590H1800', 'MAIN OUT', 1650, 570],
    streamOut: ['M1320 769H1700V935H1800', 'STREAM OUT (RCA)', 1560, 745],
    rca: ['M340 865H440V1400H1620V834H1320', 'RCA', 800, 1385],
    bridge: ['M1320 769H1368V834H1320', 'puente', 1420, 805],
    toMixer: ['M340 1825H700', 'USB IN', 520, 1805],
    toMac: ['M700 1615H340', 'USB OUT', 520, 1595],
  };
  for (const [d, name, x, y] of Object.values(cables)) {
    cable(root, d);
    svg('text', { x, y, class: 'mixer-label' }, root, name);
  }
  const flow = flowLayer(root);
  painters.push(r => {
    for (const s of /** @type {const} */ (['mic1', 'mic2', 'guitar', 'drums']))
      if (settings[s]) flow(cables[s][0], [s]);
    flow(cables.phones[0], r.headphones);
    flow(cables.toMixer[0], r.track);
    flow(cables.rca[0], r.external);
    flow(cables.toMac[0], r.recorded);
    if (settings.streamIn === 'bridged') flow(cables.bridge[0], r.recorded, 7);
    flow(cables.main[0], r.recorded, 7);
    flow(cables.streamOut[0], r.recorded, 7);
  });
  return svg('g', { class: 'mixer-marks' }, panel);
}

/** The inside of the mixer as boxes: the two separate paths, MEZCLA and STREAM. @param {HTMLElement} host */
function buildBoxes(host) {
  const root = svg(
    'svg',
    { viewBox: '0 -50 1600 1100', role: 'group', 'aria-label': 'Por dentro de la mesa: la mezcla y el stream' },
    host,
  );
  for (const [title, kind, x, y, w, h, titleY] of /** @type {const} */ ([
    ['ENTRADAS', 'in', 0, -48, 402, 370, -18],
    ['SALIDAS', 'out', 0, 328, 320, 437, 642],
    ['ENTRADAS', 'in', 0, 778, 320, 270, 918],
    ['DENTRO DE LA MESA', 'inside', 405, -48, 915, 1096, -18],
    ['SALIDA', 'out', 1325, -48, 275, 1096, -18],
  ])) {
    svg('rect', { class: `mixer-area ${kind}`, x, y, width: w, height: h, rx: 18 }, root);
    svg('text', { x: x + w / 2, y: titleY, class: 'mixer-title' }, root, title);
  }

  /** @type {[Switch, string, Sound, [Switch, string][], number][]} source, name, sound, knobs and top */
  const sources = [
    [
      'mic1',
      'Micro 1',
      'mic1',
      [
        ['gain1', 'GAIN 1'],
        ['level1', 'LEVEL 1'],
      ],
      20,
    ],
    [
      'mic2',
      'Micro 2',
      'mic2',
      [
        ['gain2', 'GAIN 2'],
        ['level2', 'LEVEL 2'],
      ],
      96,
    ],
    ['guitar', 'Guitarra', 'guitar', [['level34', 'LEVEL 3/4']], 172],
    ['drums', 'Batería', 'drums', [['level56', 'LEVEL 5/6']], 248],
  ];
  // a microphone's cable passes through GAIN: it is drawn in two pieces so as not to cross the button out
  /** @param {number} knobs @param {number} y */
  const lead = (knobs, y) => (knobs > 1 ? `M150 ${y}H170M270 ${y}H284` : `M150 ${y}H284`);
  // each stretch is a cable of this diagram; none crosses another
  const paths = {
    toMixUp: 'M675 600V430',
    toMixIn: 'M675 350V320',
    level78Up: 'M840 600V430',
    level78In: 'M840 350V320',
    toMain: 'M490 320V350',
    toMac: 'M420 390H270',
    toStreamOut: 'M490 430V470H345V710H280',
    bridge: 'M145 750V795',
    fromStreamIn: 'M280 835H420',
    fromMac: 'M190 985H520V870',
    fromMix: 'M900 170H1060V460',
    fromStream: 'M900 735H1060V570',
    toPhones: 'M1140 515H1200',
    toHeadphones: 'M1310 515H1340',
  };
  for (const [, , , knobs, y] of sources) {
    cable(root, lead(knobs.length, y + 34));
    cable(root, `M400 ${y + 34}H420`);
  }
  const bridge = svg('g', { 'data-cable': 'bridge' }, root);
  for (const [name, d] of Object.entries(paths)) cable(name === 'bridge' ? bridge : root, d);
  svg('text', { x: 205, y: 782 }, bridge, 'puente');

  for (const [source, name, , knobs, y] of sources) {
    labelled(root, source, name, 10, y, 140, 68, SOURCE);
    if (knobs.length > 1) labelled(root, knobs[0][0], knobs[0][1], 170, y, 100, 68, KNOB);
    const [level, label] = must(knobs.at(-1));
    labelled(root, level, label, 284, y, 116, 68, KNOB);
  }
  labelled(root, 'track', 'USB IN', 10, 940, 180, 90, SOURCE);
  labelled(root, 'streamIn', 'STREAM IN', 10, 795, 270, 80, SOURCE);
  frame(root, 10, 670, 270, 80);
  texts(root, 145, 718, ['STREAM OUT']);
  box(root, 'mix', ['MEZCLA', 'tiene:'], 420, 20, 480, 300, r => r.mix);
  box(root, 'stream', ['STREAM', 'tiene:'], 420, 600, 480, 270, r => r.stream);
  labelled(root, 'main', 'MAIN MIX', 420, 350, 140, 80, KNOB);
  labelled(root, 'toMix', 'STREAM TO MIX', 580, 350, 190, 80, ['sin pulsar', 'pulsado']);
  labelled(root, 'level78', 'LEVEL 7/8', 780, 350, 120, 80, KNOB);
  labelled(root, 'phones', 'PHONES', 1200, 475, 110, 80, KNOB);
  box(root, 'usb-out', ['USB OUT', 'llega:'], 10, 340, 260, 260, r => r.recorded);
  box(root, 'cascos', ['Cascos', 'llega:'], 1340, 380, 250, 270, r => r.headphones);

  // STREAM TO MONITOR as a lever that joins the headphones to one of the two
  const lever = button(root, 'monitor', 'STREAM TO MONITOR', 'rect', {
    x: 900,
    y: 460,
    width: 240,
    height: 110,
    rx: 12,
  });
  texts(lever, 975, 505, ['STREAM TO', 'MONITOR']); // the lever shows its position
  const arm = svg('path', { class: 'mixer-lever' }, lever);

  const flow = flowLayer(root);
  painters.push(r => {
    // a signal gets to each button on its way, and goes past it only if the button lets it through
    for (const [source, , sound, knobs, y] of sources) {
      if (!settings[source]) continue;
      const wire = y + 34;
      if (knobs.length > 1) {
        flow(`M150 ${wire}H170`, [sound], 7, `${source}-gain`);
        if (settings[knobs[0][0]]) flow(`M270 ${wire}H284`, [sound], 7, `${source}-level`);
      } else flow(`M150 ${wire}H284`, [sound], 7, `${source}-level`);
      if (r.mix.includes(sound)) flow(`M400 ${wire}H420`, [sound], 7, `${source}-mix`);
    }
    arm.setAttribute('d', `M1140 515L1060 ${settings.monitor ? 560 : 470}`);
    const bridged = settings.streamIn === 'bridged';
    bridge.setAttribute('display', bridged ? 'inline' : 'none');
    /** @param {keyof typeof paths} stretch @param {Sound[]} sounds */
    const draw = (stretch, sounds) => flow(paths[stretch], sounds, 7, stretch);
    draw('fromMac', r.track);
    const usbAndRca = [...r.track, ...r.external];
    draw('toMixUp', usbAndRca);
    if (settings.toMix) draw('toMixIn', usbAndRca);
    draw('level78Up', r.track);
    if (settings.level78) draw('level78In', r.track);
    draw('toMain', r.mix);
    draw('toMac', r.recorded);
    draw('toStreamOut', r.recorded);
    if (bridged) draw('bridge', r.recorded);
    draw('fromStreamIn', bridged ? r.recorded : r.external);
    // both sides reach the lever of STREAM TO MONITOR, and it passes one on
    draw('fromMix', r.mix);
    draw('fromStream', r.stream);
    draw('toPhones', settings.monitor ? r.stream : r.mix);
    draw('toHeadphones', r.headphones);
  });
}

/** @param {number} x @param {number} level the x of its LEVEL @param {[number, number][]} more */
const strip = (x, level, ...more) =>
  /** @type {[number, number][]} */ ([...[569, 645, 720, 887].map(y => [x, y]), [level, 981], ...more]);
/**
 * Each signal that can be followed: its sockets and knobs, as points of the panel.
 * @type {[name: string, points: [number, number][], detail: string][]}
 */
const SIGNALS = [
  ['Micro 1', strip(263, 282, [282, 213], [282, 405]), 'Entra por MIC 1. Mandos: GAIN, HIGH, MID, LOW, PAN, LEVEL.'],
  ['Micro 2', strip(387, 405, [406, 213], [406, 405]), 'Entra por MIC 2. Mandos: GAIN, HIGH, MID, LOW, PAN, LEVEL.'],
  ['Guitarra', strip(510, 528, [528, 322]), 'Entra por LINE IN 3/4. Mandos: HIGH, MID, LOW, BAL, LEVEL.'],
  ['Batería', strip(633, 652, [651, 322]), 'Entra por LINE IN 5/6. Mandos: HIGH, MID, LOW, BAL, LEVEL.'],
  [
    'USB IN',
    [
      [815, 1045],
      [775, 981],
      [776, 886],
      [776, 802],
    ],
    'Entra por el USB de detrás. Mandos: LEVEL 7/8, STREAM TO MIX, STREAM TO MONITOR.',
  ],
  [
    'STREAM IN',
    [
      [804, 634],
      [870, 634],
      [776, 886],
      [776, 802],
    ],
    'Entrada RCA (rojo y blanco): ahí llega el puente desde STREAM OUT. La mesa la suma al USB como STREAM. Mandos: STREAM TO MIX y STREAM TO MONITOR.',
  ],
  [
    'PHONES / MONITOR OUT',
    [
      [669, 238],
      [511, 238],
      [590, 238],
      [775, 722],
      [776, 802],
    ],
    'Es una sola salida (cascos y altavoces): la mezcla, o solo STREAM con STREAM TO MONITOR pulsado. Mandos: PHONES/MONITOR y STREAM TO MONITOR.',
  ],
  [
    'USB OUT',
    [
      [815, 1045],
      [898, 981],
    ],
    'Sale por el USB de detrás: la mezcla. Mando: MAIN MIX.',
  ],
  [
    'MAIN OUT',
    [
      [899, 322],
      [899, 405],
      [898, 981],
    ],
    'Sale la mezcla, para altavoces. Mando: MAIN MIX.',
  ],
  [
    'STREAM OUT',
    [
      [804, 569],
      [870, 569],
      [898, 981],
    ],
    'Sale por los RCA de arriba una copia más floja de MAIN OUT. Mando: MAIN MIX.',
  ],
];

/** The buttons that mark a signal on the panel; pressing the marked one again clears it. @param {Element} marks */
function buildSignals(marks) {
  /** @type {HTMLButtonElement | null} */
  let chosen = null;
  const buttons = SIGNALS.map(([name, points, detail]) => {
    const b = Object.assign(el('button', '', name), { type: 'button' });
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      chosen = chosen === b ? null : b;
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === chosen));
      marks.replaceChildren();
      if (chosen) for (const [cx, cy] of points) svg('circle', { class: 'mixer-mark', cx, cy, r: 48 }, marks);
      $('mixer-detail').textContent = chosen ? detail : 'Ninguna señal elegida.';
    });
    return b;
  });
  $('mixer-signals').append(...buttons);
}

function paint() {
  const r = route(settings);
  for (const painter of painters) painter(r);
  $('mixer-warning').hidden = !r.feedback;
}

export function initConnections() {
  const marks = buildWiring($('mixer-wiring'));
  buildBoxes($('mixer-boxes'));
  buildSignals(marks);
  $('mixer-reset').addEventListener('click', () => {
    settings = { ...GOOD };
    paint();
  });
  paint();
}
