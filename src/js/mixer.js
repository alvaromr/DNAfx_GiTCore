// The routing of the mixer of «Mesa», a Behringer Xenyx 802S, as its quick start guide describes it: which
// sounds reach the mix, the recording and the headphones with each knob, button and cable.

/** In the order the page lists them. */
export const SOUNDS = /** @type {const} */ (['mic1', 'mic2', 'guitar', 'drums', 'track', 'streamIn']);
/** @typedef {typeof SOUNDS[number]} Sound */

/** Each input of the channel strips, with the knobs it needs to reach the mix. */
const CHANNELS = /** @type {const} */ ([
  ['mic1', ['gain1', 'level1']],
  ['mic2', ['gain2', 'level2']],
  ['guitar', ['level34']],
  ['drums', ['level56']],
]);

/**
 * What is switched on: sources that sound, knobs that are up and buttons that are pressed. STREAM IN has three
 * positions: nothing plugged in, another device playing, or bridged from STREAM OUT with a cable.
 * @typedef {'off' | 'playing' | 'bridged'} StreamIn
 * @typedef {'mic1' | 'mic2' | 'guitar' | 'drums' | 'track' | 'gain1' | 'gain2' | 'level1' | 'level2' | 'level34'
 *   | 'level56' | 'level78' | 'main' | 'phones' | 'monitor' | 'toMix'} Switch
 * @typedef {Record<Switch, boolean> & { streamIn: StreamIn }} Settings
 * @typedef {Switch | 'streamIn'} Control
 */

/** The setup that records the sources without the track, and plays everything in the headphones. */
export const GOOD = /** @type {Readonly<Settings>} */ (
  Object.freeze({
    mic1: true,
    mic2: true,
    guitar: true,
    drums: true,
    track: true,
    streamIn: 'bridged',
    gain1: true,
    gain2: true,
    level1: true,
    level2: true,
    level34: true,
    level56: true,
    level78: false,
    main: true,
    phones: true,
    monitor: true,
    toMix: false,
  })
);

/** @type {Record<StreamIn, StreamIn>} */
const NEXT_STREAM_IN = { bridged: 'off', off: 'playing', playing: 'bridged' };

/**
 * The settings after pressing a control.
 * @param {Readonly<Settings>} settings @param {Control} control @returns {Settings}
 */
export const toggle = (settings, control) =>
  control === 'streamIn'
    ? { ...settings, streamIn: NEXT_STREAM_IN[settings.streamIn] }
    : { ...settings, [control]: !settings[control] };

/** @param {readonly Sound[]} sounds */
const inOrder = sounds => SOUNDS.filter(s => sounds.includes(s));

/** @param {Readonly<Settings>} s */
export function route(s) {
  /** @type {Sound[]} */
  const track = s.track ? ['track'] : [];
  /** @type {Sound[]} */
  const external = s.streamIn === 'playing' ? ['streamIn'] : [];
  const usbAndRca = [...track, ...external];
  const channels = CHANNELS.filter(([sound, knobs]) => s[sound] && knobs.every(k => s[k])).map(([sound]) => sound);
  // LEVEL 7/8 lets in the USB audio of the computer only
  const mix = inOrder([...channels, ...(s.toMix ? usbAndRca : s.level78 ? track : [])]);
  const recorded = s.main ? mix : [];
  const stream = inOrder([...usbAndRca, ...(s.streamIn === 'bridged' ? recorded : [])]);
  return {
    track,
    external,
    mix,
    recorded,
    stream,
    headphones: s.phones ? (s.monitor ? stream : mix) : [],
    feedback: s.streamIn === 'bridged' && s.toMix,
  };
}
