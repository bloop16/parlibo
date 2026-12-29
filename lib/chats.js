// Gespräche: verschlüsselt auf Platte, auf allen Geräten gleich
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { DATA, seal, open } from './store.js';
const DIR = path.join(DATA, 'chats'); fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
const all = new Map();
for (const f of fs.readdirSync(DIR).filter(f => f.endsWith('.enc'))) {
  try { const c = JSON.parse(open(fs.readFileSync(path.join(DIR, f)))); if (c.busy) { c.busy = false; c.result = { error: 'Ich wurde unterbrochen. Sag einfach: weiter.' }; } all.set(c.id, c); }
  catch { console.error(`Gespräch ${f} ist nicht lesbar und wird übersprungen.`); }
}
export const getChat = id => all.get(String(id));
export function newChat(kind, think) { const c = { id: crypto.randomBytes(9).toString('hex'), kind, think: !!think, title: '', time: Date.now(), history: [], files: [], turn: 0, busy: false, result: null }; all.set(c.id, c); return c; }
export function saveChat(c) { if (!all.has(c.id)) return; const f = path.join(DIR, c.id + '.enc'); fs.writeFileSync(f + '.tmp', seal(JSON.stringify(c)), { mode: 0o600 }); fs.renameSync(f + '.tmp', f); }
export function dropChat(id) { if (all.delete(String(id))) fs.rmSync(path.join(DIR, id + '.enc'), { force: true }); }
export const dropAll = () => [...all.keys()].forEach(dropChat);
export const listChats = () => [...all.values()].filter(c => c.history.length || c.busy).sort((a, b) => b.time - a.time).map(({ id, kind, title, time, busy }) => ({ id, kind, title: title || 'Neues Gespräch', time, busy }));
