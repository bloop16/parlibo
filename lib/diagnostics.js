import fs from 'node:fs'; import path from 'node:path'; import { DATA, cfg, seal, open } from './store.js';

const file = path.join(DATA, 'diagnostics.enc'), lifetime = 24 * 60 * 60 * 1000;
const allowed = new Set(['listen', 'think', 'speak', 'idle', 'audio-start', 'audio-end', 'audio-error', 'record-error', 'ai-done', 'ai-error', 'stt', 'tts', 'chat', 'view']);
let entries = [], loadError = false, cleanupTimer;
if (fs.existsSync(file)) {
  try { entries = JSON.parse(open(fs.readFileSync(file))); if (!Array.isArray(entries)) throw new Error('Ungültiges Format'); }
  catch (error) { loadError = true; console.error('Diagnoseprotokoll kann nicht gelesen werden:', error.message); }
}
function persist() {
  if (!entries.length) { if (fs.existsSync(file)) fs.unlinkSync(file); return; }
  fs.writeFileSync(file + '.tmp', seal(JSON.stringify(entries)), { mode: 0o600 }); fs.renameSync(file + '.tmp', file);
}
function prune() {
  if (loadError) return;
  const kept = entries.filter(e => Number.isFinite(e.time) && e.time > Date.now() - lifetime);
  if (kept.length !== entries.length) { entries = kept; persist(); }
}
function schedule() {
  clearTimeout(cleanupTimer);
  if (loadError || !entries.length) return;
  const next = Math.min(...entries.map(e => e.time)) + lifetime;
  cleanupTimer = setTimeout(() => {
    try { prune(); schedule(); }
    catch (error) { console.error('Diagnoseprotokoll konnte nicht bereinigt werden:', error.message); cleanupTimer = setTimeout(schedule, 60000); cleanupTimer.unref(); }
  }, Math.max(1, next - Date.now()));
  cleanupTimer.unref();
}
prune();
schedule();
export function diagnostic(event, status, duration) {
  if (loadError || !(cfg.debugUntil > Date.now()) || !allowed.has(event)) return;
  try {
    prune();
    const item = { time: Date.now(), event };
    if (Number.isInteger(status) && status >= 100 && status <= 599) item.status = status;
    if (Number.isFinite(duration) && duration >= 0 && duration <= 600000) item.ms = Math.round(duration);
    entries.push(item); if (entries.length > 500) entries.splice(0, entries.length - 500); persist(); schedule();
  } catch (error) { console.error('Diagnoseprotokoll konnte nicht gespeichert werden:', error.message); }
}
export function diagnostics() { if (loadError) throw new Error('Das Diagnoseprotokoll ist nicht lesbar. Bitte lösche es in der Verwaltung.'); prune(); schedule(); return entries.slice().reverse(); }
export function clearDiagnostics() { entries = []; persist(); loadError = false; schedule(); }
