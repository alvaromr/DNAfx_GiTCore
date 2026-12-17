// Test riff: a dry guitar take played in a loop through the computer's audio output. With a cable from the headphone
// output to the pedal's INPUT it sounds through the current preset (reamping). The take is the owner's data/riff.wav,
// which serve.js serves at /riff.wav; without it (a clone carries no data/), the button picks an audio file of the
// user's own and loops that one.
import { $, setTip, notice, takeFile, errorMessage } from './ui.js';

const RIFF = '../riff.wav';
const REAMP =
  'por la salida de audio del Mac. Con un cable de la salida de auriculares del Mac a INPUT de la pedalera (AUX IN no vale), lo oyes con el preset actual: mientras suena, cambia de preset (en «Presets», con las flechas) o carga uno del repo.';

/** @type {HTMLAudioElement} */
let riff;

function toggleRiff() {
  // no riff yet: the user picks one
  if (!riff.src) $('riff-file').click();
  else if (riff.paused) {
    riff.currentTime = 0;
    riff.play().catch(err => {
      notice(`No se puede reproducir el audio: ${errorMessage(err)}`, true);
      if (!riff.src.startsWith('blob:')) return; // the owner's riff stays
      URL.revokeObjectURL(riff.src);
      riff.removeAttribute('src'); // the next click picks another file
    });
  } else riff.pause();
}
export const playRiff = () => {
  if (riff.paused) toggleRiff();
};

function onRiffFile() {
  const f = takeFile($('riff-file'));
  if (!f) return; // nothing chosen
  riff.src = URL.createObjectURL(f);
  toggleRiff();
}

/** Whether serve.js has the owner's riff. A 404 is a copy without data/; any other failure is logged. */
async function riffOnServer() {
  try {
    const res = await fetch(RIFF, { method: 'HEAD' });
    if (res.ok || res.status === 404) return res.ok;
    throw new Error(`${RIFF}: HTTP ${res.status}`);
  } catch (err) {
    console.error('Could not check the test riff:', err);
    return false;
  }
}

export async function initRiff() {
  riff = Object.assign(new Audio(), { loop: true });
  /** @type {NodeListOf<HTMLButtonElement>} */
  const buttons = document.querySelectorAll('.riff-toggle'); // the same button in «Mandos» and «Presets»
  riff.addEventListener('play', () =>
    buttons.forEach(b => {
      b.textContent = '■ Parar riff';
    }),
  );
  riff.addEventListener('pause', () =>
    buttons.forEach(b => {
      b.textContent = '▶ Riff de prueba';
    }),
  );
  $('riff-file').addEventListener('change', onRiffFile);
  const found = await riffOnServer();
  if (found) riff.src = RIFF;
  const tip = found
    ? `Reproduce en bucle un riff de guitarra sin efectos (data/riff.wav, grabado con la pedalera sin efectos) ${REAMP}`
    : `No hay riff de prueba (data/riff.wav): elige un audio tuyo, mejor una toma de guitarra sin efectos, y suena en bucle ${REAMP}`;
  buttons.forEach(b => {
    b.addEventListener('click', toggleRiff);
    setTip(b, tip);
  });
}
