// The drum kit of the drum box: plays the recording of each sound of pattern.js (src/drums/), and synthesizes the one
// that has none, the hand clap, as bursts of noise. Only the kick is processed: it is saturated.
import { VOICES } from './pattern.js';
/** @typedef {(typeof VOICES)[number]} Voice */

const LEVEL = 0.5; // leaves headroom for the sounds that fall together
const CLAPS = [0, 0.012, 0.024]; // when each hand of the clap sounds
const CLAP_HZ = 1200;

/** The curve of a soft saturation, from -1 to 1: the more drive, the more it flattens the peaks. @param {number} drive */
const saturation = drive =>
  Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(drive * (i / 512 - 1)) / Math.tanh(drive));

/**
 * @param {AudioContext} ctx
 * @param {(voice: Voice, err: unknown) => void} failed told of a recording that cannot be loaded: that sound is silent
 * @returns {Promise<(voice: Voice, t: number) => void>} with the recordings loaded: plays a sound at time t
 */
export async function createKit(ctx, failed) {
  const bus = ctx.createGain();
  bus.gain.value = LEVEL;
  bus.connect(ctx.destination);

  /** @type {Map<string, AudioBuffer>} */
  const recordings = new Map();
  await Promise.all(
    VOICES.map(async voice => {
      if (!voice.file) return;
      try {
        const res = await fetch(`drums/${voice.file}.wav`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        recordings.set(voice.name, await ctx.decodeAudioData(await res.arrayBuffer()));
      } catch (err) {
        failed(voice, err);
      }
    }),
  );

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  /** Where each recording goes: its level, through its saturation if it has one. */
  /** @type {Map<string, AudioNode>} */
  const inputs = new Map();
  for (const voice of VOICES) {
    const level = ctx.createGain();
    level.gain.value = voice.level;
    level.connect(bus);
    inputs.set(voice.name, level);
    if (voice.drive) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = saturation(voice.drive);
      shaper.connect(level);
      inputs.set(voice.name, shaper);
    }
  }

  /** @param {AudioBuffer} buffer @param {AudioNode} into @param {number} t */
  function source(buffer, into, t) {
    const node = ctx.createBufferSource();
    node.buffer = buffer;
    node.connect(into);
    node.start(t);
    return node;
  }

  /** @param {number} t */
  function clap(t) {
    for (const [i, at] of CLAPS.entries()) {
      const end = t + at + (i < CLAPS.length - 1 ? 0.02 : 0.15); // the last one rings
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(1.8, t + at);
      gain.gain.exponentialRampToValueAtTime(0.001, end);
      gain.connect(bus);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = CLAP_HZ;
      filter.connect(gain);
      source(noise, filter, t + at).stop(end);
    }
  }

  return (voice, t) => {
    if (!voice.file) return clap(t);
    const recording = recordings.get(voice.name);
    if (recording) source(recording, /** @type {AudioNode} */ (inputs.get(voice.name)), t);
  };
}
