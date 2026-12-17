// The owner's .phb presets, in data/presets/: serve.js serves them, and their listing, at /presets/.
import { fetchOk } from './ui.js';

const DIR = '../presets/';

/** @import { Phb } from './codec.js' */

/** @type {string[]} */
export let repoFiles = []; // the last listing (also for «Comparar»)

/** The .phb of data/presets/; none if the folder does not exist. Rejects if the server cannot list them. */
export async function listRepoFiles() {
  const res = await fetch(DIR);
  if (res.status !== 404 && !res.ok) throw new Error(`${DIR}: HTTP ${res.status}`);
  // a 404: no data/presets/, as in a clone without the owner's data; otherwise the directory listing of the server
  const html = res.ok ? await res.text() : '';
  repoFiles = [...html.matchAll(/href="([^"]+\.phb)"/g)].map(m => decodeURIComponent(m[1])).sort();
  return repoFiles;
}

/** A .phb of data/presets/, as parsed JSON: phbToPreset() validates it. @param {string} file @returns {Promise<Phb>} */
export const fetchRepoPhb = async file => (await fetchOk(DIR + encodeURIComponent(file))).json();
