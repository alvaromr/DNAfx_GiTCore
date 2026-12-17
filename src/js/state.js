// State shared by the views, with no framework or store. Every module reads it, but each field is changed by one
// module only, its owner (in brackets); the others ask the owner. test/architecture.test.js checks it.
import { blankPreset } from './codec.js';
/** @import { Preset, ReadPreset } from './codec.js' */

/**
 * The part of WebHID's HIDDevice that the dashboard uses (TypeScript's DOM types do not have WebHID yet).
 * @typedef {object} HIDDevice
 * @property {number} vendorId
 * @property {number} productId
 * @property {string} productName
 * @property {boolean} opened
 * @property {{ usagePage: number, usage: number, outputReports?: { reportId: number }[] }[]} collections
 * @property {() => Promise<void>} open
 * @property {(reportId: number, data: Uint8Array) => Promise<void>} sendReport
 * @property {(type: 'inputreport', listener: (e: Event & { data: DataView }) => void) => void} addEventListener
 */
/**
 * The part of navigator.hid that the dashboard uses.
 * @typedef {object} HID
 * @property {(options: { filters: { vendorId: number, productId: number }[] }) => Promise<HIDDevice[]>} requestDevice
 * @property {() => Promise<HIDDevice[]>} getDevices
 * @property {(type: 'disconnect', listener: (e: Event & { device: HIDDevice }) => void) => void} addEventListener
 */
/** @typedef {{ sw: number, mode: number, style: number, vol: number, bpm: number }} Rhythm the drum machine */

/**
 * @type {{ device: HIDDevice | null, presets: ReadPreset[], current: Preset, formatOk: boolean, factoryView: boolean,
 *   rhythm: Rhythm | null }}
 */
export const state = {
  device: null, // [device.js] open HIDDevice, or null when the pedal is not connected
  presets: [], // [session.js] the presets by slot (1–200); p.raw = the record bytes as read from the device
  current: blankPreset(), // [editor.js] preset on the editor desk; current.id is its slot
  formatOk: false, // [session.js] every preset read re-encodes to its own bytes, so writing is allowed
  factoryView: false, // [session.js] the lists show the factory presets (no pedal and nothing read in this browser)
  rhythm: null, // [rhythm.js] drum machine { sw, mode, style, vol, bpm }; null until the device reports it
};
