// Entry point: sets up every view and routes the reports of the pedal (changes made with its own controls) to them.
// The views import only the ones below them (session → lists → desk); what a view asks of one above it, app.js
// hands over when it sets the view up.
import { MODS } from './catalog.js';
import { CMD, setFrameHandler, knownDevice, forget, onUnplug } from './device.js';
import { $, slotLabel, log, notice, setStatus, initTabs, initTooltips, onTabShown } from './ui.js';
import { initEditor, renderEditor, selectPreset, applyModuleFromDevice, updateWriteButton } from './editor.js';
import {
  initPresets,
  renderDeviceList,
  renderRepoList,
  renderPlanBar,
  revealCurrent,
  renameFavorite,
  showGrid,
} from './presets.js';
import { initCompare, renderCompare } from './compare.js';
import { initMenu } from './menu.js';
import {
  initSession,
  openDevice,
  loadLastRead,
  loadFactory,
  factory,
  writeAndVerify,
  updateRestoreButton,
  storeWritten,
} from './session.js';
import { initRhythm, renderRhythm, onRhythmReport } from './rhythm.js';
import { initSequencer } from './sequencer.js';
import { initSystem, onSystemReport, SYSTEM } from './system.js';
import { initRiff } from './riff.js';
import { initConnections } from './connections.js';

setFrameHandler((cmd, payload) => {
  if (cmd === CMD.PRESET_RX && payload.length === 1) {
    log('i', `pedalera: cambio a ${slotLabel(payload[0])}`);
    selectPreset(payload[0], true);
    return true;
  }
  if (cmd === CMD.MENU_RX) return true;
  if (cmd === CMD.RHYTHM_RX && payload.length === 6) {
    onRhythmReport(payload);
    return true;
  }
  const sys = cmd - CMD.SYSTEM_RX;
  if (sys >= 0 && sys < SYSTEM.length) {
    onSystemReport(sys, payload);
    return true;
  }
  const mod = cmd - CMD.MODULE_RX;
  if (mod >= 0 && mod < MODS.length && applyModuleFromDevice(mod, payload)) {
    log('i', `pedalera: ${MODS[mod][0]} cambiado`);
    return true;
  }
  return false;
});

initTooltips();
initTabs();
onTabShown('tab-log', () => {
  $('panel-log').scrollTop = $('panel-log').scrollHeight;
});
onTabShown('tab-compare', renderCompare); // with the latest desk and presets
onTabShown('tab-grid', showGrid); // the grid is rendered only while it is shown
initSession();
initEditor({
  renderDeviceList,
  renderPlanBar,
  revealCurrent,
  renameFavorite,
  updateRestoreButton,
  storeWritten,
  renderCompare,
});
initPresets({ factory: () => factory, writeAndVerify });
initCompare();
initMenu();
initRiff();
initSystem();
initRhythm();
initSequencer();
initConnections();

if ('hid' in navigator) {
  onUnplug(device => {
    if (!forget(device)) return;
    setStatus('Desconectada', 'err');
    $('btn-read').disabled = true;
    updateWriteButton();
    renderDeviceList(); // without the pedal: no dragging and no trash
    renderRhythm();
  });
  knownDevice().then(
    d => d && openDevice(d).catch(err => notice(`No se pudo reabrir la pedalera: ${err.message}`, true)),
  );
}

renderEditor();
renderRepoList();
loadLastRead(); // without the pedal: your last read and, if it was never read here, the factory presets
loadFactory();
