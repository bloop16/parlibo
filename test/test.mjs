// Ablauftest ohne echte Schlüssel: simuliert Claude und OpenAI. Aufruf: npm test
import http from 'node:http'; import { spawn, spawnSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'; import assert from 'node:assert/strict'; import JSZip from 'jszip'; import ExcelJS from 'exceljs'; import { WebSocketServer } from 'ws';
const seen = [], table = { name: 'Einkauf', columns: [{ name: 'Artikel', type: 'text' }, { name: 'Menge', type: 'number' }, { name: 'Preis', type: 'currency' }, { name: 'Gesamt', type: 'currency', sum: true, calc: { op: 'multiply', of: ['Menge', 'Preis'] } }], rows: [['Brot', 2, 3.9, null], ['=1+1', 3, '1,10', null]] };
const pdf = { name: 'Brief', format: 'both', letter: { recipient: 'Gemeinde Musterdorf\nHauptstraße 1\n6800 Musterdorf', subject: 'Parkplatz vor dem Haus' }, blocks: [{ type: 'heading', text: 'Größe & Übung' }, { type: 'paragraph', text: 'Sehr geehrte Damen und Herren, vor meinem Haus ist der Gehsteig kaputt. '.repeat(3) }, { type: 'list', items: ['Eins', 'Zwei'] }] };
const presentation = { name: 'Garten', title: 'Mein Garten', slides: [{ title: 'Pflanzen', points: ['Kräuter', 'Gemüse'], notes: 'Im Frühling setzen.' }] };
let xlsxId;
const mock = http.createServer(async (q, r) => {
  let s = ''; for await (const c of q) s += c; r.setHeader('content-type', 'application/json');
  if (q.url.includes('transcriptions')) { seen.push(s); return r.end('{"text":"Mach mir eine Tabelle"}'); }
  const b = JSON.parse(s); seen.push(b); const cl = q.url === '/v1/messages', L = (b.messages || b.input).at(-1), res = cl ? L.content?.[0]?.type === 'tool_result' && L.content[0].content : L.type === 'function_call_output' && L.output;
  if (typeof res === 'string') { try { xlsxId = JSON.parse(res).dateien?.find(f => f.name === 'Einkauf.xlsx')?.id || xlsxId; } catch {} }
  const t = res ? '' : cl ? L.content[0].text : L.content, call = /E-Mail vorbereiten/.test(t) ? ['prepare_reply', { uid: 1, text: 'Test' }] : /Tabelle/.test(t) ? ['create_table', table] : /PDF/.test(t) ? ['create_document', pdf] : /Zelle A3/.test(t) && xlsxId ? ['edit_cells', { id: xlsxId, cells: [{ cell: 'A3', value: '=1+1' }] }] : /Objektformel/.test(t) && xlsxId ? ['edit_cells', { id: xlsxId, cells: [{ cell: 'A4', value: { formula: '1+1' } }] }] : /Präsentation|PowerPoint/.test(t) ? ['create_presentation', presentation] : null, say = res ? 'Fertig: ' + res : 'Hallo.';
  r.end(JSON.stringify(cl ? { stop_reason: 'x', content: call ? [{ type: 'thinking', thinking: '', signature: 'sig' }, { type: 'tool_use', id: 't1', name: call[0], input: call[1] }] : [{ type: 'text', text: say }] }
    : { status: 'completed', output: call ? [{ type: 'reasoning', id: 'r1', encrypted_content: 'e' }, { type: 'function_call', call_id: 'c1', name: call[0], arguments: JSON.stringify(call[1]) }] : [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: say }] }] }));
}).listen(18099);
const realtime = new WebSocketServer({ server: mock });
realtime.on('connection', (ws, q) => {
  seen.push({ realtimeAuth: q.headers.authorization, url: q.url });
  ws.on('message', raw => {
    const event = JSON.parse(raw.toString()); seen.push(event);
    if (event.type === 'session.update') ws.send(JSON.stringify({ type: 'session.updated' }));
    if (event.type === 'response.create') {
      if (event.response.input[0].content[0].text === 'Fehler') return ws.send(JSON.stringify({ type: 'response.done', response: { status: 'failed' } }));
      ws.send(JSON.stringify({ type: 'response.output_audio.delta', delta: Buffer.from([1, 2, 3, 4]).toString('base64') }));
      ws.send(JSON.stringify({ type: 'response.done', response: { status: 'completed' } }));
    }
  });
});
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sh-')), U = 'http://127.0.0.1:18098', A = 'http://127.0.0.1:18097';
const env = { ...process.env, PORT: 18098, ADMIN_PORT: 18097, DATA_DIR: dir, ADMIN_PIN: 'test-pin-1', MASTER_KEY: 'test-master-key-not-for-production', PUBLIC_ORIGIN: U, ANTHROPIC_BASE_URL: 'http://127.0.0.1:18099', OPENAI_BASE_URL: 'http://127.0.0.1:18099', OPENAI_REALTIME_URL: 'ws://127.0.0.1:18099/v1/realtime' };
const seed = spawnSync(process.execPath, ['--input-type=module', '-e', "import crypto from 'node:crypto'; import { cfg, saveCfg } from './lib/store.js'; cfg.devices.push(crypto.createHash('sha256').update('old-device').digest('hex')); saveCfg();"], { env, encoding: 'utf8' }); assert.equal(seed.status, 0, seed.stderr);
const boot = () => spawn(process.execPath, ['server.js'], { stdio: 'inherit', env });
let p = boot(), ck = 'geraet=old-device; admin=legacy-cookie'; const call = async (u, b, h = {}) => { const r = await fetch((u.startsWith('/api/admin/') ? A : U) + u, b === undefined ? { headers: { cookie: ck } } : { method: 'POST', headers: { cookie: ck, ...(b instanceof Uint8Array ? {} : { 'content-type': 'application/json' }), ...h }, body: b instanceof Uint8Array ? b : JSON.stringify(b) }); for (const c of r.headers.getSetCookie()) { const kv = c.split(';')[0]; ck = [...ck.split('; ').filter(x => x && !x.startsWith(kv.split('=')[0] + '=')), kv].join('; '); } return r; };
const credentials = { username: 'admin@example.test', password: 'einfach12345' };
const waitForServer = async () => {
  const deadline = Date.now() + 10000; let error;
  while (Date.now() < deadline) {
    try { await fetch(U + '/api/state'); return; } catch (e) { error = e; await new Promise(r => setTimeout(r, 50)); }
  }
  throw new Error(`Testserver nicht erreichbar: ${error?.message || 'Zeitüberschreitung'}`);
};
const say = async (text, o = {}) => { const r = await call('/api/chat', { text, ...o }); if (r.status !== 200) return { status: r.status }; const { id } = await r.json(); for (;;) { const v = await (await call('/api/chat?id=' + id)).json(); if (!v.busy) return { status: 200, id, v, ...v.result }; await new Promise(r => setTimeout(r, 40)); } };
try {
  await waitForServer();
  assert.equal((await fetch(U + '/admin')).status, 404); assert.equal((await fetch(U + '/admin.html')).status, 404); assert.equal((await fetch(U + '/api/admin/status')).status, 404);
  assert.equal((await fetch(A + '/api/state')).status, 404); assert.equal((await fetch(A + '/admin')).status, 200);
  const indexResponse = await fetch(U + '/'), indexHtml = await indexResponse.text();
  assert.equal(indexResponse.headers.get('cache-control'), 'no-store');
  const appVersion = indexHtml.match(/app\.js\?v=([a-f0-9]{16})/); assert(appVersion, 'App-Skript trägt eine Dateiversion');
  const expectedVersion = crypto.createHash('sha256'); for (const name of ['app.js', 'style.css', 'admin.js', 'admin.css']) expectedVersion.update(fs.readFileSync(new URL('../public/' + name, import.meta.url)));
  assert.equal(appVersion[1], expectedVersion.digest('hex').slice(0, 16), 'Dateiversion hängt vom Inhalt ab');
  assert(indexHtml.includes(`style.css?v=${appVersion[1]}`), 'Stylesheet trägt dieselbe Dateiversion');
  assert.equal(await (await fetch(U + `/app.js?v=${appVersion[1]}`)).text(), fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'));
  assert.match(await (await fetch(A + '/admin')).text(), /admin\.js\?v=[a-f0-9]{16}/);
  assert.equal((await call('/api/state')).status, 200); assert.equal((await call('/api/admin/config')).status, 401); assert.equal((await call('/api/admin/login', { pin: 'x' })).status, 403);
  assert.equal((await (await call('/api/admin/status')).json()).configured, false);
  assert.equal((await call('/api/admin/login', { pin: 'test-pin-1' }, { origin: 'https://evil.test' })).status, 403);
  assert.equal((await call('/api/admin/login', { pin: 'test-pin-1' }, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await call('/api/admin/setup', credentials)).status, 401);
  assert.equal((await (await call('/api/admin/login', { pin: 'test-pin-1' })).json()).setup, true);
  const bootstrap = ck;
  assert.equal((await call('/api/admin/config')).status, 401); assert.equal((await call('/api/admin/pair', {})).status, 401);
  assert.equal((await call('/api/admin/setup', { ...credentials, password: '12345678901' })).status, 400);
  assert.equal((await call('/api/admin/setup', credentials)).status, 200);
  assert.equal((await call('/api/state')).status, 401, 'alte Gerätekopplung ist widerrufen');
  const full = ck; ck = bootstrap; assert.equal((await call('/api/admin/config')).status, 401, 'Einrichtungssitzung ist widerrufen'); ck = full;
  assert.equal((await (await call('/api/admin/status')).json()).configured, true);
  assert.equal((await call('/api/admin/login', { pin: 'test-pin-1' })).status, 403);
  assert.equal((await call('/api/admin/login', { ...credentials, password: 'falsches-passwort' })).status, 403);
  assert.equal((await call('/api/admin/logout', {})).status, 200); assert.equal((await call('/api/admin/config')).status, 401);
  assert.equal((await call('/api/admin/login', credentials)).status, 200);
  const previousSession = ck;
  assert.equal((await call('/api/admin/login', credentials)).status, 200);
  const nextCredentials = { username: 'neuer-admin', password: 'ein-neues-langes-passwort' };
  assert.equal((await call('/api/admin/account', { ...nextCredentials, currentPassword: 'falsch' })).status, 403);
  assert.equal((await call('/api/admin/account', { ...nextCredentials, currentPassword: credentials.password })).status, 200);
  const changedSession = ck; ck = previousSession; assert.equal((await call('/api/admin/config')).status, 401, 'Kontoänderung beendet andere Adminsitzungen'); ck = changedSession;
  assert.equal((await call('/api/admin/logout', {})).status, 200);
  assert.equal((await call('/api/admin/login', credentials)).status, 403, 'altes Passwort gilt nicht mehr');
  Object.assign(credentials, nextCredentials); assert.equal((await call('/api/admin/login', credentials)).status, 200);
  assert.equal((await call('/api/admin/config', { tts: 'openai' })).status, 400, 'OpenAI-Sprachausgabe benötigt einen Schlüssel');
  await call('/api/admin/config', { anthropicKey: 'sk-geheim-1234', openaiKey: 'sk-oai-5678', stt: 'openai', userName: 'Hans Muster', sender: 'Hans Muster\nGartenweg 3\n6800 Musterdorf', place: 'Musterdorf' });
  const c = await (await call('/api/admin/config')).text(); assert(!c.includes('geheim')); assert(!c.includes('adminAccount')); assert(!c.includes('loginLock')); assert(!c.includes(credentials.password)); assert(!fs.readFileSync(path.join(dir, 'config.enc')).includes('geheim'));
  await call('/api/admin/pair', {}); assert.equal((await call('/api/state')).status, 200);
  assert.equal((await call('/api/admin/diagnostics', { action: 'start' })).status, 200);
  await call('/api/diagnostic', { event: 'audio-error', text: 'vertraulicher Beispieltext' });
  let diag = await (await call('/api/admin/diagnostics')).json();
  assert(diag.until > Date.now()); assert(diag.events.some(e => e.event === 'audio-error')); assert(!JSON.stringify(diag).includes('vertraulicher'));
  assert(!fs.readFileSync(path.join(dir, 'diagnostics.enc')).includes('vertraulicher'));
  await call('/api/admin/diagnostics', { action: 'stop' }); await call('/api/admin/diagnostics', { action: 'clear' });
  await call('/api/diagnostic', { event: 'audio-error' }); diag = await (await call('/api/admin/diagnostics')).json(); assert.equal(diag.events.length, 0);
  const expiry = spawnSync(process.execPath, ['--input-type=module', '-e', "import fs from 'node:fs'; import path from 'node:path'; import {cfg,DATA} from './lib/store.js'; import {diagnostic,diagnostics} from './lib/diagnostics.js'; let now=Date.now(); Date.now=()=>now; cfg.debugUntil=now+90000000; diagnostic('audio-error'); if(diagnostics().length!==1) process.exit(1); now+=86400001; if(diagnostics().length||fs.existsSync(path.join(DATA,'diagnostics.enc'))) process.exit(2);"], { env: { ...env, DATA_DIR: path.join(dir, 'expiry') }, encoding: 'utf8' });
  assert.equal(expiry.status, 0, 'Diagnoseeinträge laufen nach 24 Stunden ab: ' + expiry.stderr);
  assert.equal((await call('/api/admin/config', { tts: 'openai', openaiVoice: 'marin' })).status, 200);
  assert.equal((await (await call('/api/state')).json()).tts, 'openai');
  assert.equal((await call('/api/tts', { text: 'Hallo', tts: 'custom' })).status, 409, 'veraltete Browsereinstellung erzeugt keine unerwartete KI-Stimme');
  const audio = await call('/api/tts', { text: 'Hallo', tts: 'openai' }); assert.equal(audio.status, 200); assert.equal(audio.headers.get('content-type'), 'audio/wav');
  const wav = Buffer.from(await audio.arrayBuffer()); assert.equal(wav.toString('ascii', 0, 4), 'RIFF'); assert.equal(wav.readUInt32LE(24), 24000); assert.deepEqual([...wav.subarray(44)], [1, 2, 3, 4]);
  assert(seen.some(x => x.realtimeAuth === 'Bearer sk-oai-5678' && x.url.includes('gpt-realtime-2.1-mini')));
  assert(seen.some(x => x.type === 'session.update' && x.session.audio.output.voice === 'marin'));
  assert(seen.some(x => x.type === 'response.create' && x.response.input[0].content[0].text === 'Hallo'));
  assert.equal((await call('/api/tts', { text: 'Fehler', tts: 'openai' })).status, 502, 'fehlgeschlagene Audioantwort wird nicht als Erfolg ausgegeben');
  assert.equal((await call('/api/confirm', { id: 'x', yes: true })).status, 403, 'E-Mail-Senden ist bei OpenAI gesperrt');
  const blockedMail = await say('E-Mail vorbereiten'); assert.match(blockedMail.say, /E-Mail-Senden ist bei OpenAI-Sprachausgabe gesperrt/); await call('/api/chat/delete', { id: blockedMail.id });
  assert.equal((await call('/api/admin/config', { tts: 'device' })).status, 200);
  for (const provider of ['anthropic', 'openai']) {
    await call('/api/admin/config', { provider });
    const t = await say('Tabelle bitte', { kind: 'table', think: true }); assert.equal(t.files[0].name, 'Einkauf.xlsx'); assert.match(t.say, /11\.1/);
    const main = seen.filter(b => b.tools).at(-1), raw = JSON.stringify(main); assert.equal((main.output_config || main.reasoning).effort, 'high'); assert(raw.includes(provider === 'openai' ? 'encrypted_content' : 'signature'), 'Denkblöcke gehen zurück');
    const d = await say('PDF bitte', { chat: t.id, think: false }); assert(d.files?.length, JSON.stringify(d)); assert.deepEqual(d.files.map(f => f.ext), ['docx', 'pdf']);
    fs.writeFileSync(path.join(dir, 'a.xlsx'), Buffer.from(await (await call('/files/' + t.files[0].id)).arrayBuffer())); fs.writeFileSync(path.join(dir, 'a.docx'), Buffer.from(await (await call('/files/' + d.files[0].id)).arrayBuffer())); fs.writeFileSync(path.join(dir, 'a.pdf'), Buffer.from(await (await call('/files/' + d.files[1].id)).arrayBuffer()));
    const pp = await say('Präsentation bitte', { chat: d.id }); const pptx = pp.files.find(f => f.ext === 'pptx'); assert(pptx, JSON.stringify(pp));
    const deck = await JSZip.loadAsync(Buffer.from(await (await call('/files/' + pptx.id)).arrayBuffer()));
    assert.match(await deck.file('ppt/slides/slide2.xml').async('string'), /Kräuter/);
    const edited = await say('Setze den Text in Zelle A3 auf =1+1', { chat: d.id }), editedFile = edited.files.at(-1);
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Buffer.from(await (await call('/files/' + editedFile.id)).arrayBuffer()));
    const literal = wb.getWorksheet('Tabelle').getCell('A3'); assert.equal(literal.value, '=1+1'); assert.equal(literal.formula, undefined);
    const count = (await (await call('/api/files')).json()).length;
    await say('Setze eine Objektformel A4', { chat: d.id });
    assert.equal((await (await call('/api/files')).json()).length, count);
  }
  // Anbieterwechsel im selben Gespräch, zweites Gespräch getrennt, Neustart
  let l = await (await call('/api/chats')).json(); assert.equal(l.length, 2); const id = l[0].id;
  await call('/api/admin/config', { provider: 'anthropic' }); const w = await say('Hallo', { chat: id }); assert(w.say, JSON.stringify(w)); assert.equal(w.v.files.length, 5);
  const transcript = await (await call('/api/chat?id=' + id + '&history=1')).json();
  assert(transcript.history.some(m => m.role === 'user' && m.text === 'Hallo'));
  assert(transcript.history.some(m => m.role === 'assistant' && m.text === 'Hallo.'));
  assert(transcript.history.every(m => Object.keys(m).sort().join(',') === 'role,text'));
  assert(!('history' in await (await call('/api/chat?id=' + id)).json()));
  const neu = await say('Hallo'); assert.equal(seen.filter(b => b.tools).at(-1).messages.length, 1, 'neues Gespräch kennt das alte nicht');
  assert.equal((await Promise.all([call('/api/chat', { text: 'a', chat: id }), call('/api/chat', { text: 'b', chat: id })])).map(r => r.status).sort().join(), '200,409');
  await new Promise(r => setTimeout(r, 400)); await new Promise(resolve => { p.once('exit', resolve); p.kill(); }); p = boot(); await waitForServer();
  l = await (await call('/api/chats')).json(); assert.equal(l.length, 3); assert(l.every(c => c.title && !c.busy)); assert(!fs.readFileSync(path.join(dir, 'chats', id + '.enc')).includes('Tabelle'));
  await call('/api/chat/delete', { id: neu.id }); assert.equal((await call('/api/chat?id=' + neu.id)).status, 404); assert.equal((await call('/api/admin/config')).status, 401); assert.equal((await call('/api/admin/login', credentials)).status, 200);
  assert.equal((await (await call('/api/stt', new Uint8Array(10), { 'content-type': 'audio/webm' })).json()).text, 'Mach mir eine Tabelle'); assert(seen.at(-1).includes('gpt-transcribe'));
  const up = await (await call('/api/files', new Uint8Array(fs.readFileSync(path.join(dir, 'a.pdf'))), { 'x-name': encodeURIComponent('Größe.pdf') })).json(); assert.equal(up.name, 'Größe.pdf');
  const readView = await (await call('/api/view?id=' + up.id + '&text=1')).json(); assert(readView.blocks.length, 'PDF-Text ist ohne Originalvorschau lesbar'); assert.deepEqual(readView.pages, []);
  assert.equal((await call('/api/files', new Uint8Array(1), { 'x-name': 'x.exe' })).status, 415);
  assert.equal((await call('/api/confirm', { id: 'x', yes: true })).status, 410); assert.equal((await call('/..%2fserver.js')).status, 404);
  const inv = await (await call('/api/admin/invite', { origin: 'http://x.test' })).json(), code = inv.url.split('#')[1], alt = ck; ck = ''; assert(inv.svg.includes('<svg')); assert(inv.url.startsWith(U + '/#'));
  assert.match(inv.code, /^(?:[A-Za-z]{2}-\d{2}-){2}[A-Za-z]{2}-\d{2}$/);
  assert.equal((await call('/api/pair', { code })).status, 200); assert.equal((await call('/api/state')).status, 200); assert.equal((await call('/api/pair', { code: inv.code })).status, 410); ck = alt;
  const second = await (await call('/api/admin/invite', {})).json(); ck = '';
  const wrongCase = second.code.replace(/[A-Za-z]/, c => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase());
  assert.equal((await call('/api/pair', { code: wrongCase })).status, 410);
  assert.equal((await call('/api/pair', { code: second.code.replaceAll('-', '') })).status, 200);
  assert.equal((await call('/api/pair', { code: second.url.split('#')[1] })).status, 410);
  for (let i = 0; i < 8; i++) assert.equal((await call('/api/pair', { code: wrongCase })).status, 410);
  assert.equal((await call('/api/pair', { code: wrongCase })).status, 429);
  ck = alt; const third = await (await call('/api/admin/invite', {})).json(); ck = '';
  assert.equal((await call('/api/pair', { code: third.url.split('#')[1] })).status, 200, 'QR-Code bleibt bei gesperrter manueller Eingabe benutzbar'); ck = alt;
  await call('/api/admin/config', { dailyLimit: 1 }); assert.equal((await say('Hallo')).status, 429);
  ck = ''; assert.equal((await call('/files/' + up.id)).status, 401);
  for (let i = 0; i < 5; i++) assert.equal((await call('/api/admin/login', { ...credentials, password: 'falsches-passwort' })).status, 403);
  assert.equal((await call('/api/admin/login', credentials)).status, 429);
  await new Promise(resolve => { p.once('exit', resolve); p.kill(); }); p = boot(); await waitForServer();
  assert.equal((await call('/api/admin/login', credentials)).status, 429, 'Anmeldesperre überlebt Neustart');
  await new Promise(resolve => { p.once('exit', resolve); p.kill(); });
  const reset = spawnSync(process.execPath, ['lib/reset-admin.js'], { env, encoding: 'utf8' }); assert.equal(reset.status, 0, reset.stderr);
  p = boot(); await waitForServer(); ck = alt;
  assert.equal((await call('/api/state')).status, 401, 'Wiederherstellung meldet Geräte ab');
  assert.equal((await (await call('/api/admin/status')).json()).configured, false);
  assert.equal((await call('/api/admin/login', { pin: 'test-pin-1' })).status, 200);
  assert.equal((await call('/api/admin/setup', credentials)).status, 200);
  assert.equal((await call('/api/admin/pair', {})).status, 200);
  assert.equal((await (await call('/api/chats')).json()).length, 2, 'Wiederherstellung bewahrt Gespräche');
  assert.equal((await call('/files/' + up.id)).status, 200, 'Wiederherstellung bewahrt Dateien');
  console.log('Alle Prüfungen bestanden.', dir);
} finally { p.kill(); realtime.close(); mock.close(); }
