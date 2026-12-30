// Verschlüsselte Einstellungen + Dateiablage
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
export const DATA = path.resolve(process.env.DATA_DIR || './data');
const FILES = path.join(DATA, 'files');
fs.mkdirSync(FILES, { recursive: true, mode: 0o700 });

function masterKey() {
  if (process.env.MASTER_KEY) return crypto.scryptSync(process.env.MASTER_KEY, 'sprachhelfer', 32);
  const f = path.join(DATA, 'master.key');
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32), { mode: 0o600 });
  return fs.readFileSync(f);
}
const KEY = masterKey(), CFG = path.join(DATA, 'config.enc');
const DEFAULTS = {
  provider: 'anthropic', anthropicKey: '', anthropicModel: 'claude-sonnet-5-6', openaiKey: '', openaiModel: 'gpt-6.1-terra',
  stt: 'device', sttUrl: '', sttModel: 'whisper-1', tts: 'device', ttsUrl: '', ttsModel: 'piper', ttsVoice: 'de', openaiVoice: 'marin',
  silence: 3, rate: 0.95, captions: true, appName: 'Parlibo', userName: '', sender: '', place: '', dailyLimit: 200,
  mailUser: '', mailPass: '', mailFrom: '', imapHost: '', imapPort: 993, smtpHost: '', smtpPort: 465, devices: [],
};
export function seal(text) { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', KEY, iv), enc = Buffer.concat([c.update(text), c.final()]); return Buffer.concat([iv, c.getAuthTag(), enc]); }
export function open(b) { const d = crypto.createDecipheriv('aes-256-gcm', KEY, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString(); }
function load() {
  if (!fs.existsSync(CFG)) return { ...DEFAULTS };
  try { return { ...DEFAULTS, ...JSON.parse(open(fs.readFileSync(CFG))) }; }
  catch { throw new Error('config.enc lässt sich nicht entschlüsseln. Stimmt MASTER_KEY bzw. data/master.key?'); }
}
export const cfg = load();
export function saveCfg() { fs.writeFileSync(CFG + '.tmp', seal(JSON.stringify(cfg)), { mode: 0o600 }); fs.renameSync(CFG + '.tmp', CFG); }
if (cfg.brandingVersion === undefined) {
  if (cfg.appName === 'Sprachhelfer') cfg.appName = 'Parlibo';
  cfg.brandingVersion = 1;
  saveCfg();
}
export const SECRETS = ['anthropicKey', 'openaiKey', 'mailPass'];
export const mailReady = () => !!(cfg.imapHost && cfg.smtpHost && cfg.mailUser && cfg.mailPass);

// Jede Datei bekommt eine neue ID. Es wird nie überschrieben, alte Versionen bleiben.
export function putFile(name, ext, buf, spec, view) {
  const clean = String(name || 'Datei').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/^\.+/, '').trim().slice(0, 60) || 'Datei';
  const id = crypto.randomBytes(9).toString('hex');
  const meta = { id, name: `${clean}.${ext}`, ext, time: Date.now(), spec, view };
  fs.writeFileSync(path.join(FILES, id + '.bin'), buf, { mode: 0o600 });
  fs.writeFileSync(path.join(FILES, id + '.json'), JSON.stringify(meta), { mode: 0o600 });
  return meta;
}
export function getFile(id) {
  if (!/^[0-9a-f]{18}$/.test(String(id))) return null;
  const j = path.join(FILES, id + '.json');
  return fs.existsSync(j) ? { ...JSON.parse(fs.readFileSync(j)), path: path.join(FILES, id + '.bin') } : null;
}
export const listFiles = () => fs.readdirSync(FILES).filter(f => f.endsWith('.json'))
  .map(f => JSON.parse(fs.readFileSync(path.join(FILES, f)))).sort((a, b) => b.time - a.time)
  .map(({ id, name, ext, time }) => ({ id, name, ext, time }));
