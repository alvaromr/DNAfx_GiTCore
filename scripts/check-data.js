// Checks the owner's presets and backups in data/, which git does not hold, with the dashboard's own codec: every .phb is
// valid for the HB80, has a name and a file name the official editor accepts and survives .phb → preset → .phb; every
// backup has 200 records that re-encode byte for byte and that makeBackup writes again. Usage: pnpm check:data. It is
// not part of pnpm check, which must give the same result in any clone, with or without the owner's data.
import { readFileSync, readdirSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import {
  decodeRecord,
  encodeRecord,
  hex,
  makeBackup,
  nameError,
  parseBackup,
  phbToPreset,
  presetToPhb,
} from '../src/js/codec.js';
/** @import { Backup, Phb } from '../src/js/codec.js' */

const ROOT = new URL('../', import.meta.url);
const FOLDERS = { phb: 'data/presets/', backup: 'data/backups/' };

/** The files of a folder of the repo with that extension, or null if the folder does not exist. @param {string} dir @param {string} ext */
function filesOf(dir, ext) {
  try {
    return readdirSync(new URL(dir, ROOT))
      .filter(f => f.endsWith(ext))
      .sort();
  } catch (err) {
    if (/** @type {NodeJS.ErrnoException} */ (err).code === 'ENOENT') return null;
    throw err;
  }
}

/** What is wrong with a .phb; none if it is fine. @param {string} file @param {Phb} j @returns {string[]} */
function phbProblems(file, j) {
  const { preset, warnings } = phbToPreset(j); // it throws on a model the HB80 does not have
  const problems = [...warnings];
  const nameProblem = nameError(j.fileInfo?.preset_name ?? '');
  if (nameProblem) problems.push(`nombre: ${nameProblem}`);
  if (file.includes('_')) problems.push('el editor oficial no abre ficheros con «_» en el nombre');
  if (!isDeepStrictEqual(phbToPreset(JSON.parse(presetToPhb(preset))).preset, preset))
    problems.push('cambia al volver a escribirlo como .phb');
  return problems;
}

/** What is wrong with a backup; none if it is fine. @param {Backup} j @returns {string[]} */
function backupProblems(j) {
  const records = parseBackup(j); // it throws unless there are 200 valid records
  const problems = records.flatMap((raw, id) =>
    raw && hex(encodeRecord(decodeRecord(raw), id)) !== hex(raw)
      ? [`P${String(id).padStart(3, '0')} no se vuelve a escribir byte a byte`]
      : [],
  );
  // without phb: the oldest backups predate the DELAY TIME fix of the .phb
  /** @param {Backup['presets']} list */
  const withoutPhb = list => list?.map(({ phb, ...rest }) => rest);
  const again = makeBackup(records.map((raw, id) => Object.assign(decodeRecord(raw), { raw, id })));
  if (!isDeepStrictEqual(withoutPhb(again.presets), withoutPhb(j.presets)))
    problems.push('makeBackup no lo vuelve a escribir igual');
  return problems;
}

let failed = false;
for (const [kind, dir] of Object.entries(FOLDERS)) {
  const files = filesOf(dir, kind === 'phb' ? '.phb' : '.json');
  if (!files) {
    console.log(`${dir}: no existe, nada que comprobar.`);
    continue;
  }
  for (const file of files) {
    let problems;
    try {
      const j = JSON.parse(readFileSync(new URL(dir + file, ROOT), 'utf8'));
      problems = kind === 'phb' ? phbProblems(file, j) : backupProblems(j);
    } catch (err) {
      // JSON.parse, phbToPreset and parseBackup say what makes the file unreadable
      problems = [/** @type {Error} */ (err).message];
    }
    for (const p of problems) console.error(`${dir}${file}: ${p}`);
    failed ||= problems.length > 0;
  }
  console.log(`${dir}: ${files.length} comprobados.`);
}
process.exitCode = failed ? 1 : 0;
