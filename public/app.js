const $ = s => document.querySelector(s), app = $('#app');
let S = {}, screen = '', phase = 'idle', last = '', files = [], page = 0, confirmData = null, run = 0, thinkTimer, countdown;
let chat = null, deep = false, polling = 0; // chat = { id, kind, title }
let rate = 1, AC, player = new Audio(), audioSource;
const icon = n => `<svg viewBox="0 0 48 48" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const btn = (act, ic, label, cls = '', extra = '') => `<button data-act="${act}" class="${cls}" ${extra}>${icon(ic)}<span>${label}</span></button>`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
function within(promise, ms, message) { let timer; return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); })]).finally(() => clearTimeout(timer)); }

async function api(url, opt = {}) {
  let r; try { r = await fetch(url, opt); } catch { throw new Error('Keine Verbindung. Bitte prüfe das Internet.'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error || 'Das hat nicht geklappt.'); e.status = r.status; throw e; } return j;
}
const post = (u, b = {}) => api(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
function diagnostic(event) { post('/api/diagnostic', { event }).catch(e => console.warn('Diagnose:', e.message)); }

// ---------- Töne: jeder Zustand ist auch ohne Bildschirm erkennbar ----------
function tone(list) { if (!AC) return; let t = AC.currentTime; for (const [f, d] of list) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.22, t + .02); g.gain.linearRampToValueAtTime(0, t + d); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d); t += d; } }
const T = { listen: () => tone([[520, .12], [780, .16]]), heard: () => tone([[780, .1], [520, .14]]), tick: () => tone([[300, .08]]), done: () => tone([[520, .1], [660, .1], [880, .2]]), oops: () => tone([[300, .2], [220, .3]]) };
// iPhone: 'playback' spielt auch bei Stummschalter, sperrt aber das Mikrofon. Vor jeder Aufnahme umschalten.
const session = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch {} };
function unlock() {
  $('#audio-error')?.remove();
  AC ||= new (window.AudioContext || window.webkitAudioContext)(); if (AC.state !== 'running') AC.resume().catch(() => {});
  if (!unlock.done) { unlock.done = true; if ('speechSynthesis' in window) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } player.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA='; player.play().catch(() => {}); }
}

// ---------- Vorlesen, Satz für Satz ----------
const sentences = t => t.split(/(?<=[.!?])\s+|\n+/).reduce((a, s) => { s = s.trim(); if (!s) return a; const p = a.at(-1); if (p && (p.length < 12 || /(\d|\b(z|B|Dr|Nr|ca|bzw|Hr|Fr|St|Mag|Ing))\.$/.test(p))) a[a.length - 1] = p + ' ' + s; else a.push(s); return a; }, []).flatMap(s => s.length > 220 ? s.match(/.{1,200}(?:\s|$)/g) || [s] : [s]);
function voice() { const v = speechSynthesis.getVoices().filter(v => v.lang.replace('_', '-').startsWith('de')); return v.find(x => /natural|premium|enhanced|siri/i.test(x.name)) || v.find(x => x.lang.replace('_', '-') === 'de-AT') || v[0]; }
const mute = () => { if ('speechSynthesis' in window) speechSynthesis.cancel(); if (audioSource) { audioSource.stop(); audioSource = null; } player.pause(); player.onended?.(); };
function sayDevice(t) { return new Promise(r => { if (!('speechSynthesis' in window)) return setTimeout(r, t.length * 60); const u = new SpeechSynthesisUtterance(t), v = voice(); u.lang = 'de-DE'; if (v) u.voice = v; u.rate = rate; const guard = setTimeout(r, 4000 + t.length * 170 / rate); u.onend = u.onerror = () => { clearTimeout(guard); r(); }; speechSynthesis.speak(u); }); }
async function playbackLead() {
  if (!AC) return;
  if (AC.state !== 'running') await within(AC.resume(), 3000, 'Audio konnte nicht aktiviert werden.');
  const source = AC.createBufferSource(); source.buffer = AC.createBuffer(1, Math.ceil(AC.sampleRate * .2), AC.sampleRate); source.connect(AC.destination);
  try { await within(new Promise(resolve => { source.onended = resolve; source.start(); }), 3000, 'Audio-Vorlauf wurde unterbrochen.'); }
  finally { source.disconnect(); }
}
async function fetchTts(t) {
  try {
    const r = await fetch('/api/tts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: t, tts: S.tts }) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); const error = new Error(j.error || 'Die Sprachausgabe ist nicht erreichbar.'); error.status = r.status; throw error; }
    return { blob: await r.blob() };
  } catch (error) { return { error }; }
}
function speechError(error) {
  diagnostic('audio-error'); console.error('Sprachausgabe:', error); T.oops(); setPhase('idle');
  $('#audio-error')?.remove(); const el = document.createElement('div'); el.id = 'audio-error'; el.setAttribute('role', 'alert');
  el.textContent = error.status === 409 ? error.message : 'Sprachausgabe fehlgeschlagen. Bitte die Betreuungsperson fragen.'; document.body.append(el);
}
async function playBlob(blob, me) {
  if (AC && typeof AC.decodeAudioData === 'function') {
    if (AC.state !== 'running') await within(AC.resume(), 3000, 'Audio konnte nicht aktiviert werden.');
    const buffer = await AC.decodeAudioData(await blob.arrayBuffer());
    if (me !== run) return;
    const source = AC.createBufferSource(); audioSource = source; source.buffer = buffer; source.playbackRate.value = rate; source.connect(AC.destination); let started = false, timer;
    try {
      await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('Audio-Wiedergabe wurde unterbrochen.')), Math.max(15000, buffer.duration * 1000 / rate + 10000));
        source.onended = () => { clearTimeout(timer); if (audioSource === source) audioSource = null; resolve(); }; source.start(); started = true;
      });
    } finally { clearTimeout(timer); if (audioSource === source) { audioSource = null; if (started) source.stop(); } source.disconnect(); }
    return;
  }
  const url = URL.createObjectURL(blob); player.src = url; player.playbackRate = rate;
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Audio-Wiedergabe wurde unterbrochen.')), 120000);
      player.onended = () => { clearTimeout(timer); resolve(); }; player.onerror = () => { clearTimeout(timer); reject(new Error('Audio konnte nicht abgespielt werden.')); }; player.play().catch(e => { clearTimeout(timer); reject(e); });
    });
  } finally { URL.revokeObjectURL(url); }
}
async function speak(text, { keep = true } = {}) {
  const me = ++run; mute(); if (keep) last = text;
  const disclosure = S.tts === 'openai' && !S.voiceDisclosure; if (disclosure) text = 'Meine Stimme ist künstlich erzeugt. ' + text;
  session('playback'); if (AC && AC.state !== 'running') AC.resume().catch(() => {}); setPhase('speak'); const list = sentences(text); let next = S.tts !== 'device' && list.length ? fetchTts(list[0]) : null;
  try { await playbackLead(); } catch (e) { console.error('Audio-Vorlauf:', e); }
  for (let i = 0; i < list.length; i++) {
    if (me !== run) return false; caption(list[i]);
    if (S.tts !== 'device') {
      const { blob, error } = await next; next = i + 1 < list.length ? fetchTts(list[i + 1]) : null; if (me !== run) return false;
      if (error) { speechError(error); return false; }
      diagnostic('audio-start');
      try { await playBlob(blob, me); } catch (e) { if (me === run) speechError(e); return false; }
      diagnostic('audio-end');
      if (disclosure && i === 0) S.voiceDisclosure = true;
    } else await sayDevice(list[i]);
  }
  if (me !== run) return false; setPhase('idle'); return true;
}

// ---------- Gedrückt halten zum Sprechen ----------
let stopRec = null;
async function record() {
  let released = false, cancelled = false, finish;
  const stopped = new Promise(resolve => { finish = resolve; });
  const stop = cancel => { if (cancel) { cancelled = true; finish(); } else if (!released) { released = true; setTimeout(finish, 200); } };
  const clearStop = () => { if (stopRec === stop) stopRec = null; };
  stopRec = stop;
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) { clearStop(); throw new Error('Das Mikrofon braucht HTTPS. Bitte öffne die sichere Adresse.'); }
  session('play-and-record'); let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch { clearStop(); throw new Error('Ich darf das Mikrofon nicht benutzen. Bitte erlaube es in den Einstellungen.'); }
  try {
    if (cancelled) return null;
    if (released) throw new Error('Bitte halte Sprechen erneut gedrückt, nachdem das Mikrofon erlaubt ist.');
    const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg'].find(m => MediaRecorder.isTypeSupported(m)) || '', rec = new MediaRecorder(stream, mime ? { mimeType: mime } : {});
    const parts = []; let error;
    rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    rec.onerror = e => { error = e.error || new Error('Die Aufnahme wurde unterbrochen.'); finish(); };
    rec.start(500);
    await stopped;
    if (rec.state !== 'inactive') await new Promise(resolve => { rec.onstop = resolve; rec.stop(); });
    if (error) throw error;
    if (cancelled) return null;
    const type = rec.mimeType.split(';')[0] || 'audio/webm', audio = new Blob(parts, { type });
    stream.getTracks().forEach(t => t.stop()); clearStop();
    if (!audio.size) return '';
    setPhase('think');
    const up = () => api('/api/stt', { method: 'POST', headers: { 'content-type': type }, body: audio });
    return (await up().catch(async e => { if (e.status && e.status < 500) throw e; await sleep(1500); return up(); })).text;
  } finally { clearStop(); stream.getTracks().forEach(t => t.stop()); meter(0); }
}
function recognize() {
  if (!window.isSecureContext) return Promise.reject(new Error('Das Mikrofon braucht HTTPS. Bitte öffne die sichere Adresse.'));
  const R = window.SpeechRecognition || window.webkitSpeechRecognition; if (!R) return Promise.reject(new Error('Dieser Browser versteht keine Sprache. Bitte die Betreuungsperson fragen.'));
  session('play-and-record');
  return new Promise((res, rej) => {
    const r = new R(); r.lang = 'de-DE'; r.continuous = true; r.interimResults = true; let text = '', timer, over = false, released = false;
    const clearStop = () => { if (stopRec === stop) stopRec = null; };
    const fin = v => { if (over) return; over = true; clearTimeout(timer); clearStop(); meter(0); res(v); };
    const stop = c => { if (c) { try { r.abort(); } finally { fin(null); } } else if (!released) { released = true; timer = setTimeout(() => { try { r.stop(); } catch { fin(text.trim()); } }, 200); } };
    stopRec = stop;
    r.onresult = e => { text = [...e.results].map(x => x[0].transcript).join(' '); };
    r.onerror = e => { if (over || e.error === 'aborted') return; over = true; clearTimeout(timer); clearStop(); rej(new Error(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Ich darf das Mikrofon nicht benutzen. Bitte erlaube es in den Einstellungen.' : 'Die Spracherkennung wurde unterbrochen. Bitte versuche es erneut.')); };
    r.onend = () => { if (released) fin(text.trim()); else if (!over) { over = true; clearStop(); rej(new Error('Die Spracherkennung wurde unterbrochen. Bitte versuche es erneut.')); } };
    try { r.start(); } catch (e) { clearStop(); rej(e); }
  });
}
async function listen() {
  const me = ++run; mute(); unlock(); if (stopRec) stopRec(true); caption(''); setPhase('listen'); if (confirmData) caption('Sag Ja oder Nein.'); T.listen();
  let text; try { text = await (S.stt === 'device' ? recognize() : record()); } catch (e) { diagnostic('record-error'); return me === run && fail(e); }
  if (me !== run || text === null) return; if (!text) { setPhase('idle'); return speak('Ich habe nichts gehört. Halte Sprechen gedrückt und versuche es noch einmal.', { keep: false }); }
  T.heard(); try { await handle(text); } catch (e) { if (me === run) fail(e); }
}

// ---------- Kurze Befehle wirken sofort, ohne KI ----------
const norm = t => t.toLowerCase().replace(/[.,!?]/g, '').replace(/\s+/g, ' ').replace(/^(bitte|okay|ok) | bitte$/g, '').trim();
async function handle(text) {
  const c = norm(text);
  if (confirmData) {
    if (/^(ja|jawohl|passt|ja (senden|abschicken|passt|schick sie ab|sende sie)|senden|abschicken|schick sie ab)$/.test(c)) return approve();
    if (/^(nein|nein nicht senden|nicht senden|stopp?|abbrechen|halt)$/.test(c)) return reject();
    const id = confirmData.id; confirmData = null; await post('/api/confirm', { id, yes: false }).catch(() => {}); work(); return ask(text);
  }
  if (/^(stopp?|halt|ruhe|pause)$/.test(c)) return setPhase('idle');
  if (/^(noch ?mal|wiederholen|noch einmal|wie bitte)$/.test(c)) return speak(last || 'Es gibt noch nichts zum Wiederholen.');
  if (/^(sprich )?langsamer$/.test(c)) return setRate(-.15, 'Ich spreche jetzt langsamer.');
  if (/^(sprich )?schneller$/.test(c)) return setRate(.15, 'Ich spreche jetzt schneller.');
  if (/^(zurück|startseite|zum anfang|ich bin fertig)$/.test(c)) return home();
  if (/^((meine |alle |zeig mir (meine |alle )?)?gespräche|verlauf)( zeigen)?$/.test(c)) return showChats();
  if (/^(neues gespräch|neu anfangen|neues thema)$/.test(c)) { open(null, 'free'); return speak('Neues Gespräch. Worum geht es?'); }
  if (/^((denk|denke) (gründlich|genau|länger|gut)( nach)?|gründlich( nachdenken)?)$/.test(c)) return setDeep(true);
  if (/^((antworte )?schnell|nicht mehr gründlich|(denk|denke) schnell)$/.test(c)) return setDeep(false);
  if (/^((dieses |das )?gespräch löschen|lösch(e)? (dieses|das) gespräch)$/.test(c)) return askDelete();
  if (/^((meine |zeig mir (meine )?)?dateien|laden)( zeigen)?$/.test(c)) return showFiles();
  if (/^(datei )?öffnen$|^(öffne|zeig mir) (die|das) (datei|tabelle|pdf|dokument|brief|präsentation)$/.test(c) && files.length) { cur = files.at(-1); return viewer(cur); }
  if (screen !== 'work') work(); return ask(text);
}
function setRate(d, t) { rate = Math.min(1.6, Math.max(.5, rate + d)); try { localStorage.rate = rate; } catch {} return speak(t, { keep: false }); }
async function ask(text) {
  if (S.ctx) { text += `\n[App: Es geht um die Datei "${S.ctx.name}", id ${S.ctx.id}]`; S.ctx = null; }
  const me = ++run; setPhase('think'); caption(''); let v;
  try { v = await post('/api/chat', { chat: chat?.id, kind: chat?.kind || 'free', think: deep, text }); } catch (e) { return me === run && fail(e); }
  if (me !== run) return; chat = { id: v.id, kind: v.kind, title: v.title }; return wait(v.id);
}
// Ergebnis abfragen. Übersteht Bildschirmsperre und kurze Funklöcher.
async function wait(id) {
  const me = ++run, mine = ++polling, t0 = Date.now(); setPhase('think'); let v, n = 0, lost = 0; clearInterval(thinkTimer);
  thinkTimer = setInterval(() => { if (me !== run) return clearInterval(thinkTimer); n++; if (n === 4) sayDevice(deep ? 'Ich denke gründlich nach. Das dauert etwas.' : 'Ich arbeite daran.'); else if (n % 15 === 0) sayDevice('Ich bin noch dran.'); else T.tick(); }, 2000);
  for (;;) {
    await sleep(Date.now() - t0 < 10000 ? 600 : 1500); if (me !== run || mine !== polling) return;
    try { v = await api('/api/chat?id=' + id); lost = 0; } catch (e) { if (e.status || ++lost > 20) { clearInterval(thinkTimer); return me === run && fail(e); } continue; }
    if (me !== run) return; if (!v.busy) break;
  }
  clearInterval(thinkTimer); if ('speechSynthesis' in window) speechSynthesis.cancel(); const r = v.result || {}; files = v.files; if (r.error) return fail(new Error(r.error));
  if ((r.files || []).length) { T.done(); drawRow(); } if (r.confirm) return confirmMail(r.confirm);
  if (!r.say) return fail(new Error('Es kam keine Antwort. Bitte versuche es noch einmal.'));
  setTimeout(() => api('/api/chat?id=' + id).then(x => { if (chat?.id === id && x.title) { chat.title = x.title; drawTitle(); } }).catch(() => {}), 4000);
  await speak(r.say);
}
function fail(e) { T.oops(); if (e.status === 401) return notPaired(); if (screen !== 'work') work(); return speak(e.message); }

// ---------- E-Mail-Freigabe: vorlesen, bestätigen, 8 Sekunden zum Anhalten ----------
async function confirmMail(c) {
  confirmData = c; screen = 'ask'; app.className = 'ask confirm';
  app.innerHTML = `<div class="say">An <b>${esc(c.differs ? c.to : c.name || c.to)}</b><br><span class="cap"></span></div>${btn('approve', 'yes', 'Senden', 'green')}${btn('reject', 'no', 'Nein', 'rose')}${btn('main', 'mic', 'Sprechen', 'yellow', 'id="main"')}`;
  await speak(`Antwort an ${c.name || c.to}. ${c.differs ? `Achtung, die Antwort geht an eine andere Adresse als der Absender, nämlich ${c.to}. ` : ''}${c.text}\n Soll ich das so senden?`);
}
async function approve() {
  const c = confirmData; if (!c) return; run++; mute(); stopRec?.(true); confirmData = null; app.className = 'work solo'; screen = 'work'; phase = 'idle';
  app.innerHTML = btn('halt', 'stop', 'Halt', 'big rose', 'id="main"'); sayDevice('Ich sende gleich. Zum Anhalten tippen.');
  let n = 8; const me = run; countdown = { id: c.id };
  while (n-- > 0) { await sleep(1000); if (n < 4) T.tick(); if (!countdown || me !== run) return; }
  countdown = null; setPhase('think');
  try { await post('/api/confirm', { id: c.id, yes: true }); T.done(); work(); speak('Die E-Mail ist gesendet.'); } catch (e) { work(); fail(e); }
}
async function reject() { const id = confirmData?.id || countdown?.id; confirmData = countdown = null; run++; mute(); stopRec?.(true); if (id) post('/api/confirm', { id, yes: false }).catch(() => {}); work(); await speak('Gut, ich sende nichts. Was soll ich ändern?'); }

// ---------- Bildschirme ----------
const PH = { idle: ['mic', 'Sprechen', 'yellow'], listen: ['mic', 'Ich höre', 'green'], think: ['wait', 'Ich denke nach', 'blue'], speak: ['sound', 'Stopp', ''] };
function setPhase(p) {
  phase = p; diagnostic(p); if (p !== 'think') clearInterval(thinkTimer); if ((screen !== 'work' && !(screen === 'ask' && confirmData)) || countdown) return; const b = $('#main'); if (!b) return; let [ic, l, c] = PH[p]; if (p === 'think' && deep) [ic, l] = ['brain', 'Ich denke nach'];
  b.className = 'big ' + c; b.innerHTML = `<i class="meter"></i>${icon(ic)}<span>${l}</span>${S.captions ? '<span class="cap"></span>' : ''}`; b.setAttribute('aria-label', { idle: 'Sprechen: gedrückt halten', listen: 'Ich höre zu. Zum Senden loslassen', think: 'Bitte warten', speak: 'Vorlesen stoppen' }[p]);
}
const caption = t => { const c = $('.cap'); if (c) c.textContent = t; };
const meter = v => { const m = $('.meter'); if (m) m.style.transform = `scaleY(${v})`; };
const rowHtml = () => btn('home', 'back', 'Zurück') + btn('again', 'again', 'Nochmal') + btn('deep', deep ? 'on' : 'off', 'Gründlich', deep ? 'orange' : '', `role="switch" aria-checked="${deep}"`) + (files.length ? btn('lastfile', 'file', 'Datei', 'green') : btn('load', 'load', 'Laden'));
function drawRow() { if (screen !== 'work' || countdown) return; document.querySelectorAll('#app>button:not(#main)').forEach(b => b.remove()); app.insertAdjacentHTML('beforeend', rowHtml()); }
const drawTitle = () => { const t = $('.title'); if (t) t.textContent = chat?.title || NAMES[chat?.kind] || 'Neues Gespräch'; };
function work() { screen = 'work'; app.className = 'work'; app.innerHTML = '<div class="title"></div><button id="main" data-act="main"></button>' + rowHtml(); drawTitle(); setPhase('idle'); }
const NAMES = { doc: 'Neues Dokument', pdf: 'Neues PDF', table: 'Neue Tabelle', slides: 'Neue Präsentation', idea: 'Neue Gedanken', mail: 'E-Mail', free: 'Neues Gespräch' };
const KIND = { doc: ['doc', 'blue'], pdf: ['pdf', 'rose'], table: ['table', 'green'], slides: ['slides', 'orange'], idea: ['idea', 'orange'], mail: ['mail', ''], free: ['chat', 'yellow'] };
function open(id, kind) { chat = id ? { id, kind } : { id: null, kind }; files = []; last = ''; S.ctx = null; if (!id) deep = kind === 'idea'; work(); }
async function setDeep(v) {
  deep = v; if (chat?.id) post('/api/chat/think', { id: chat.id, think: v }).catch(() => {}); drawRow(); if (phase === 'think') return;
  stopRec?.(true); await speak(v ? 'Ab jetzt denke ich gründlich nach. Das dauert länger.' : 'Ab jetzt antworte ich schnell.', { keep: false });
}
function home() {
  reading = 0; run++; mute(); stopRec?.(true); if (countdown || confirmData) { const id = (countdown || confirmData).id; countdown = confirmData = null; post('/api/confirm', { id, yes: false }).catch(() => {}); }
  phase = 'idle'; clearInterval(thinkTimer); chat = null; files = []; S.ctx = null; screen = 'home'; app.className = 'home' + (S.mail ? ' five' : '');
  app.innerHTML = btn('talk', 'mic', 'Neues Gespräch', 'big yellow') + btn('chats', 'chat', 'Gespräche', 'blue') + btn('documents', 'file', 'Dokumente', 'green') + btn('t:idea', 'idea', 'Gedanken', 'orange') + (S.mail ? btn('t:mail', 'mail', 'E-Mail', 'rose') : '');
}
function documents() {
  run++; mute(); stopRec?.(true); screen = 'documents'; app.className = 'menu';
  app.innerHTML = btn('doccreate', 'doc', 'Erstellen', 'blue') + btn('docread', 'sound', 'Vorlesen', 'green') + btn('docedit', 'mic', 'Bearbeiten', 'yellow') + btn('allfiles', 'file', 'Dateien') + btn('docload', 'load', 'Laden') + btn('home', 'back', 'Zurück');
}
function docCreate() {
  screen = 'doccreate'; app.className = 'menu';
  app.innerHTML = btn('t:doc', 'doc', 'Dokument', 'blue') + btn('t:pdf', 'pdf', 'PDF', 'rose') + btn('t:table', 'table', 'Tabelle', 'green') + btn('t:slides', 'slides', 'Präsentation', 'orange') + btn('documents', 'back', 'Zurück');
}
// Listen: immer drei große Zeilen, kein Scrollen
const day = t => { const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return d <= 0 ? 'heute' : d === 1 ? 'gestern' : d < 7 ? new Date(t).toLocaleDateString('de-AT', { weekday: 'long' }) : new Date(t).toLocaleDateString('de-AT', { day: 'numeric', month: 'long' }); };
async function showChats(p = 0) {
  run++; mute(); stopRec?.(true); page = p; try { S.chats = await api('/api/chats'); } catch (e) { return fail(e); }
  if (!S.chats.length) { open(null, 'free'); return speak('Es gibt noch keine Gespräche. Halte Sprechen gedrückt, dann fangen wir an.', { keep: false }); }
  chat = null; screen = 'chats'; app.className = 'files'; const l = S.chats.slice(page * 3, page * 3 + 3);
  app.innerHTML = [0, 1, 2].map(i => l[i] ? `<button data-act="c:${l[i].id}" class="row ${KIND[l[i].kind][1]}">${icon(KIND[l[i].kind][0])}<span>${esc(l[i].title)}<small>${day(l[i].time)}</small></span></button>` : '<div class="row"></div>').join('') + btn('home', 'back', 'Zurück') + (S.chats.length > 3 ? btn('morechats', 'again', 'Weitere') : '<div></div>');
  speak(l.map(c => `${c.title}, ${day(c.time)}`).join('. ') + '.', { keep: false });
}
async function resume(id) {
  const m = S.chats?.find(c => c.id === id); open(id, m?.kind || 'free'); let v; try { v = await api('/api/chat?id=' + id); } catch (e) { return fail(e); }
  chat = { id, kind: v.kind, title: v.title }; deep = v.think; files = v.files; work(); if (v.busy) return wait(id);
  last = v.result?.say || ''; if (v.result?.confirm) return confirmMail(v.result.confirm);
  await speak(`Weiter mit: ${v.title || 'diesem Gespräch'}. Mit Nochmal hörst du meine letzte Antwort.`, { keep: false });
}
let historyChat, historyPage = 0;
async function showHistory(id) {
  run++; mute(); stopRec?.(true);
  try { historyChat = await api('/api/chat?id=' + encodeURIComponent(id) + '&history=1'); }
  catch (e) { return fail(e); }
  historyPage = 0; drawHistory();
}
function drawHistory() {
  const messages = historyChat.history, m = messages[historyPage]; screen = 'history'; app.className = 'history';
  app.innerHTML = `<div class="history-title">${esc(historyChat.title || 'Gespräch')} · ${messages.length ? historyPage + 1 : 0}/${messages.length}</div><div class="history-text" tabindex="0"><b>${m ? (m.role === 'user' ? 'Du' : 'Parlibo') : 'Noch kein Verlauf'}</b><p>${esc(m?.text || '')}</p></div>` + btn('historyprev', 'back', 'Vorherige') + btn('historynext', 'again', 'Nächste') + btn('historyresume', 'mic', 'Fortsetzen', 'yellow') + btn('chats', 'back', 'Zurück');
  const prev = $('[data-act="historyprev"]'), next = $('[data-act="historynext"]'); prev.disabled = historyPage <= 0; next.disabled = historyPage >= messages.length - 1;
}
let del = null;
async function askDelete() {
  if (!chat?.id) return speak('Dieses Gespräch ist noch leer.', { keep: false }); del = chat; screen = 'ask'; app.className = 'ask';
  app.innerHTML = `<div class="say">Gespräch <b>${esc(chat.title || '')}</b> löschen?</div>${btn('delyes', 'yes', 'Löschen', 'rose')}${btn('delno', 'no', 'Behalten', 'green')}`;
  speak('Soll ich dieses Gespräch endgültig löschen? Deine Dateien bleiben. Bitte tippe.', { keep: false });
}
const START = {
  doc: 'Dokument. Was möchtest du schreiben? Einen Brief, eine Liste oder eine Präsentation?',
  table: 'Tabelle. Was soll hinein? Für eine vorhandene Datei sag: Dateien.', pdf: 'PDF. Erzähl mir, was darin stehen soll. Für ein vorhandenes sag: Dateien.',
  slides: 'Präsentation. Was möchtest du zeigen?',
  idea: 'Erzähl einfach drauflos, auch mit Pausen. Danach denke ich gründlich mit.', mail: null };
async function start(k) { open(null, k); if (k === 'mail') return ask('Welche neuen E-Mails habe ich? Nenne mir kurz die wichtigsten.'); await speak(START[k]); }
let fileMode = 'browse';
async function showFiles(p = 0, mode = 'browse') {
  fileMode = mode;
  run++; mute(); stopRec?.(true); try { S.all = await api('/api/files'); } catch (e) { return fail(e); } if (!S.all.length) { if (screen !== 'documents') { if (screen === 'home') open(null, 'free'); else work(); } return speak('Es gibt noch keine Dateien. Unter Laden kannst du eine Datei auswählen.', { keep: false }); } page = p; drawFiles();
}
const look = e => /ppt/.test(e) ? ['slides', 'orange', 'Präsentation'] : /xls|csv/.test(e) ? ['table', 'green', 'Tabelle'] : e === 'pdf' ? ['pdf', 'rose', 'PDF'] : ['doc', 'blue', 'Dokument'];
function drawFiles() {
  screen = 'files'; app.className = 'files'; const l = S.all.slice(page * 3, page * 3 + 3), more = S.all.length > 3;
  app.innerHTML = [0, 1, 2].map(i => l[i] ? btn('f:' + l[i].id, look(l[i].ext)[0], esc(l[i].name.replace(/\.\w+$/, '')), 'row ' + look(l[i].ext)[1]) : '<div class="row"></div>').join('') + btn(chat ? 'towork' : 'documents', 'back', 'Zurück') + (more ? btn('more', 'again', 'Weitere') : '<div></div>');
  speak(l.map(f => look(f.ext)[2] + ' ' + f.name.replace(/\.\w+$/, '')).join('. ') + '.', { keep: false });
}
let cur, blob = null;
// Teilen öffnet das Menü des Geräts: drucken, mailen, WhatsApp. Die Datei wird vorab geladen, sonst blockiert der Browser.
const canShare = (() => { try { return !!navigator.canShare?.({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] }); } catch { return false; } })();
function fileView(f) {
  cur = f; blob = null; run++; mute(); stopRec?.(true); screen = 'file'; app.className = 'file';
  app.innerHTML = `<div class="say">${esc(f.name.replace(/\.\w+$/, ''))} (${look(f.ext)[2]})</div>` + btn('view', 'eye', 'Ansehen', 'green') + btn('readit', 'sound', 'Vorlesen') + (canShare ? btn('share', 'share', 'Teilen', 'blue') : btn('open', 'load', 'Speichern', 'blue')) + btn('edit', 'mic', 'Ändern', 'yellow') + btn('allfiles', 'back', 'Alle Dateien');
  if (canShare) fetch('/files/' + f.id).then(r => r.ok ? r.blob() : null).then(b => { if (b && cur === f) blob = new File([b], f.name, { type: b.type }); }).catch(() => {});
}
function selectFile(f) {
  if (fileMode === 'read') return viewer(f, true);
  if (fileMode === 'edit') { cur = f; return acts.edit(); }
  return fileView(f);
}
// ---------- Betrachter: Original mit voller Formatierung. Zwei Finger vergrößern, ein Finger verschiebt, Doppeltipp zoomt ----------
let D = null, V = {}, reading = 0, font = innerWidth < 600 ? 28 : 38; try { font = +localStorage.schrift || font; } catch {}
async function viewer(f, read) {
  cur = f; run++; mute(); stopRec?.(true); reading = 0; screen = 'view'; app.className = 'msg'; app.innerHTML = `<div class="say">${icon('wait')}<br>Ich öffne die Datei</div>`; T.tick();
  let d; try { d = await api('/api/view?id=' + f.id + (read ? '&text=1' : '')); } catch (e) { if (screen !== 'view') return; fileView(f); T.oops(); return speak(e.message, { keep: false }); } if (screen !== 'view' || cur !== f) return;
  D = d; V = { z: 1, orig: !read && d.pages.length > 0 }; app.className = 'view'; app.innerHTML = `<div id="doc" class="doc ${V.orig ? 'orig' : 'text'}" tabindex="0"></div>` + btn('vback', 'back', 'Zurück');
  V.orig ? drawPages() : drawText();
  if (!read) return; if (d.blocks.length) return readOn(0); fileView(f); speak('Ich konnte keinen Text finden. Vielleicht besteht die Datei nur aus Bildern. Tippe auf Ansehen, dort kannst du sie vergrößern.', { keep: false });
}
// Original: Seiten als Bilder in einer gemeinsamen Fläche, deren Breite der Zoom bestimmt
function drawPages() {
  const el = $('#doc'); el.innerHTML = '<div class="sheet"></div>'; const w = el.firstChild;
  D.pages.forEach(([a, b], i) => { const m = new Image(); m.alt = `Seite ${i + 1}`; m.draggable = false; m.style.aspectRatio = `${a}/${b}`; m.dataset.n = i + 1; w.append(m); }); sharpen(); el.addEventListener('scroll', () => { clearTimeout(V.t); V.t = setTimeout(sharpen, 150); }, { passive: true });
}
// Nur sichtbare Seiten laden, je nach Zoom schärfer. Entfernte Seiten wieder freigeben, sonst geht dem iPhone der Speicher aus.
function sharpen() {
  const el = $('#doc'); if (!el || !V.orig) return; const o = el.getBoundingClientRect(), need = V.z * el.clientWidth * (window.devicePixelRatio || 1);
  for (const m of el.querySelectorAll('img')) {
    const r = m.getBoundingClientRect(), near = r.bottom > o.top - o.height && r.top < o.bottom + o.height, seen = r.bottom > o.top && r.top < o.bottom, long = need * Math.max(1, r.height / r.width), q = !near ? -1 : !seen || long < 2100 ? 0 : long < 3800 ? 1 : 2;
    if (q < 0) { if (m.dataset.q) { m.removeAttribute('src'); delete m.dataset.q; } continue; } if (+m.dataset.q >= q && m.dataset.q && !(q === 0 && +m.dataset.q > 0 && !seen)) continue;
    const src = `/pages/${D.id}/${m.dataset.n}?g=${q}`; if (m.dataset.want === src && m.dataset.q) continue; m.dataset.want = src; const n = new Image(); n.src = src; n.decode().catch(() => {}).then(() => { if (m.isConnected && m.dataset.want === src && n.naturalWidth) { m.src = src; m.dataset.q = q; } delete m.dataset.want; }); // erst austauschen, wenn geladen: kein Flackern
  }
}
function zoomTo(z, cx, cy) { // (cx, cy) bleibt unter den Fingern stehen
  const el = $('#doc'); if (!el) return; z = Math.min(8, Math.max(1, z)); const o = el.getBoundingClientRect(), x = cx - o.left, y = cy - o.top, k = z / V.z; if (k === 1) return;
  const l = (el.scrollLeft + x) * k - x, t = (el.scrollTop + y) * k - y; V.z = z; el.firstChild.style.width = z * 100 + '%'; el.scrollLeft = l; el.scrollTop = t; clearTimeout(V.t); V.t = setTimeout(sharpen, 200);
}
// Vorlesen: Text groß, die gelesene Stelle ist markiert. Zwei Finger ändern hier die Schriftgröße.
const rowText = (rows, i) => rows[i].map((v, k) => v && (i && rows[0][k] ? `${rows[0][k]}: ${v}` : v)).filter(Boolean).join(', ');
function drawText() {
  const el = $('#doc'); if (!el) return; const old = topBlock(); el.style.fontSize = font + 'px'; let n = 0;
  const item = (tag, html, say, cls = '') => { D.say.push(say); return `<${tag} data-b="${n++}" class="${cls}">${html}</${tag}>`; };
  const build = cards => { n = 0; D.say = []; return D.blocks.map((b, bi) => {
    if (b.t === 'table') { const [head, ...rest] = b.rows; if (!head) return '';
      if (cards.has(bi) && rest.length) return rest.map((r, i) => item('div', r.map((v, k) => v ? `<p><small>${esc(head[k] || '')}</small>${esc(v)}</p>` : '').join(''), rowText(b.rows, i + 1), 'card')).join('');
      return `<table data-t="${bi}"><thead>${item('tr', head.map(c => `<th>${esc(c)}</th>`).join(''), 'Spalten: ' + head.filter(Boolean).join(', '))}</thead><tbody>${rest.map((r, i) => item('tr', r.map(c => `<td class="${/^-?[\d.,]+( ?[€$%]| EUR| CHF)?$/.test(c) ? 'num' : ''}">${esc(c)}</td>`).join(''), rowText(b.rows, i + 1))).join('')}</tbody></table>`; }
    return item({ h: 'h2', page: 'h3', li: 'div', p: 'p' }[b.t], esc(b.text), b.text, b.t);
  }).join(''); };
  el.innerHTML = build(new Set()); const wide = new Set([...el.querySelectorAll('table')].filter(t => t.offsetWidth > el.clientWidth - 8).map(t => +t.dataset.t)); if (wide.size) el.innerHTML = build(wide); // zu breite Tabellen werden Karten
  const b = el.querySelector(`[data-b="${reading ? reading - 1 : old}"]`); if (b && (old || reading)) b.scrollIntoView({ block: 'start' }); mark();
}
function topBlock() { const el = $('#doc'); if (!el) return 0; const y = el.getBoundingClientRect().top; for (const b of el.querySelectorAll('[data-b]')) if (b.getBoundingClientRect().bottom > y + 12) return +b.dataset.b; return 0; }
function mark() { document.querySelectorAll('.on').forEach(e => e.classList.remove('on')); if (!reading) return; const b = $(`[data-b="${reading - 1}"]`); if (b) { b.classList.add('on'); const r = b.getBoundingClientRect(), o = $('#doc').getBoundingClientRect(); if (r.top < o.top || r.bottom > o.bottom) b.scrollIntoView({ block: r.height > o.height ? 'start' : 'center' }); } }
function stopRead() { if (!reading) return; reading = 0; readOn.t = null; run++; mute(); mark(); }
async function readOn(from) { const token = readOn.t = {}; for (let i = from; i < D.say.length; i++) { if (readOn.t !== token || screen !== 'view') return; reading = i + 1; mark(); if (!(await speak(D.say[i], { keep: false }))) break; } if (readOn.t === token) { reading = 0; mark(); } }
// ---- Gesten
let pinch = null, tap = null, lastUp = 0, upAt = null;
const two = t => ({ d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 }), inDoc = e => screen === 'view' && e.target.closest?.('#doc');
addEventListener('touchstart', e => { if (inDoc(e) && e.touches.length === 2) { e.preventDefault(); const p = two(e.touches); pinch = { ...p, z: V.z, f: font }; tap = null; } }, { passive: false });
addEventListener('touchmove', e => {
  if (!pinch || e.touches.length < 2) return; e.preventDefault(); const p = two(e.touches), k = p.d / Math.max(30, pinch.d); if (pinch.raf) return;
  pinch.raf = requestAnimationFrame(() => { if (!pinch) return; pinch.raf = 0; const el = $('#doc'); if (!el) return; if (V.orig) { zoomTo(pinch.z * k, p.x, p.y); el.scrollLeft -= p.x - (pinch.lx ?? p.x); el.scrollTop -= p.y - (pinch.ly ?? p.y); pinch.lx = p.x; pinch.ly = p.y; } else { font = Math.min(130, Math.max(18, pinch.f * k)); el.style.fontSize = font + 'px'; } });
}, { passive: false });
const endPinch = e => { if (!pinch || e.touches.length > 1) return; pinch = null; lastUp = 0; tap = null; if (V.orig) sharpen(); else { try { localStorage.schrift = Math.round(font); } catch {} drawText(); } };
addEventListener('touchend', endPinch); addEventListener('touchcancel', endPinch);
for (const g of ['gesturestart', 'gesturechange']) addEventListener(g, e => e.preventDefault()); // Safari soll nicht die ganze Seite zoomen
addEventListener('wheel', e => { if (!e.ctrlKey || !inDoc(e)) return; e.preventDefault(); const k = Math.exp(-e.deltaY / 200); if (V.orig) zoomTo(V.z * k, e.clientX, e.clientY); else { font = Math.min(130, Math.max(18, font * k)); clearTimeout(V.t); V.t = setTimeout(drawText, 60); } }, { passive: false });
addEventListener('pointerdown', e => { tap = inDoc(e) && e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now(), b: e.target.closest('[data-b]') } : null; });
addEventListener('pointerup', e => {
  const s = tap; tap = null; if (!s || pinch || Math.hypot(e.clientX - s.x, e.clientY - s.y) > 40 || performance.now() - s.t > 900) return; unlock(); const now = performance.now();
  if (V.orig) { if (now - lastUp < 600 && upAt && Math.hypot(e.clientX - upAt.x, e.clientY - upAt.y) < 90) { lastUp = 0; zoomTo(V.z > 1.2 ? 1 : 2.5, e.clientX, e.clientY); } else { lastUp = now; upAt = { x: e.clientX, y: e.clientY }; } return; }
  if (now - lastTap < 700) return; lastTap = now; if (reading) stopRead(); else if (s.b) readOn(+s.b.dataset.b); // Vorlesen: Tippen hält an, Tippen auf eine Stelle liest ab dort weiter
});
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (screen === 'view' && $('#doc')) V.orig ? sharpen() : drawText(); }, 200); });
async function notPaired(error = '') {
  screen = 'msg'; app.className = 'msg'; app.innerHTML = '<div class="say">Dieser Browser ist noch nicht eingerichtet.<br>Bitte die Betreuungsperson fragen.</div><form id="pair-form"><label for="pair-input">Kopplungscode</label><input id="pair-input" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="24" placeholder="aB-12-cD-34-eF-56"><button type="button" data-act="paircode">Verbinden</button><p id="pair-error" role="alert"></p></form>';
  $('#pair-error').textContent = error;
  $('#pair-form').onsubmit = e => { e.preventDefault(); pairCode(); };
  $('#pair-input').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); pairCode(); } };
}
async function pairCode() {
  const input = $('#pair-input'), error = $('#pair-error'), button = document.querySelector('[data-act="paircode"]');
  if (!input || button.disabled) return; button.disabled = true; error.textContent = '';
  try { await post('/api/pair', { code: input.value }); location.reload(); }
  catch (e) { error.textContent = e.message; button.disabled = false; }
}

const acts = {
  paircode: pairCode, main() { if (phase === 'listen') stopRec?.(false); else if (phase === 'speak') { run++; mute(); setPhase('idle'); } else if (phase === 'idle') listen(); },
  talk() { open(null, 'free'); }, home, documents, doccreate: docCreate, docread() { showFiles(0, 'read'); }, docedit() { showFiles(0, 'edit'); }, docload() { $('#pick').value = ''; $('#pick').click(); }, towork: work, deep() { setDeep(!deep); }, chats() { showChats(); }, morechats() { showChats((page + 1) % Math.ceil(S.chats.length / 3)); },
  historyprev() { if (historyPage > 0) { historyPage--; drawHistory(); } }, historynext() { if (historyPage < historyChat.history.length - 1) { historyPage++; drawHistory(); } }, historyresume() { resume(historyChat.id); },
  delno() { del = null; work(); speak('Gut, es bleibt.', { keep: false }); }, delyes() { const id = del?.id; del = null; home(); post('/api/chat/delete', { id }).then(() => { T.done(); sayDevice('Gelöscht.'); }).catch(fail); }, halt: reject, approve, reject,
  again() { if (phase !== 'think') { stopRec?.(true); speak(last || 'Es gibt noch nichts zum Wiederholen.'); } }, load() { run++; mute(); stopRec?.(true); setPhase('idle'); $('#pick').value = ''; $('#pick').click(); },
  lastfile() { stopRec?.(true); fileView(files.at(-1)); }, more() { page = (page + 1) % Math.ceil(S.all.length / 3); drawFiles(); }, allfiles() { showFiles(); },
  share() { if (!blob) return speak('Einen Moment noch, dann bitte noch einmal tippen.', { keep: false }); navigator.share({ files: [blob] }).catch(e => { if (e.name !== 'AbortError') speak('Teilen geht mit dieser Datei leider nicht. Tippe auf Ansehen.', { keep: false }); }); },
  open() { window.open('/files/' + cur.id, '_blank', 'noopener'); }, view() { viewer(cur); }, readit() { viewer(cur, true); },
  vback() { reading = 0; readOn.t = null; run++; mute(); fileView(cur); },
  async edit() { const f = cur; if (!chat) open(null, 'doc'); else work(); if (await speak(f.ext === 'pdf' ? 'Ein PDF kann ich nicht direkt ändern. Ich kann eine neue Fassung erstellen. Was soll sich ändern?' : 'Was soll ich ändern?')) S.ctx = f; },
};
$('#pick').onchange = async e => {
  const f = e.target.files[0], fromDocuments = screen === 'documents'; if (!f) return; if (!fromDocuments) { if (!chat) open(null, 'free'); else work(); setPhase('think'); }
  try { const m = await api('/api/files', { method: 'POST', headers: { 'x-name': encodeURIComponent(f.name) }, body: f }); if (fromDocuments) return fileView(m); files.push(m); drawRow(); S.ctx = m; await speak('Ich habe die Datei. Soll ich sie vorlesen oder etwas ändern?'); } catch (x) { fail(x); }
};

// ---------- Fehlertolerantes Tippen ----------
// Zählt, wo der Finger aufsetzt. Verrutschen ist erlaubt, Doppeltipper und zweite Finger werden ignoriert.
let down = null, lastTap = -1e4;
function fire(b) { const now = performance.now(); if (now - lastTap < 700 || b.disabled) return; lastTap = now; const a = b.dataset.act; if (a !== 'paircode') unlock(); if (a.startsWith('t:')) start(a.slice(2)); else if (a.startsWith('f:')) selectFile(S.all.find(f => f.id === a.slice(2))); else if (a.startsWith('c:')) showHistory(a.slice(2)); else acts[a]?.(); }
addEventListener('pointerdown', e => {
  if (down || !e.isPrimary || e.button !== 0) return;
  const b = e.target.closest?.('button'); if (!b) return;
  const hold = b.dataset.act === 'main' && phase === 'idle';
  if (hold && performance.now() - lastTap < 700) return;
  down = { b, id: e.pointerId, hold }; b.classList.add('down');
  if (hold) app.setPointerCapture(e.pointerId);
  if (hold) { lastTap = performance.now(); unlock(); listen(); }
});
addEventListener('pointerup', e => { if (!down || e.pointerId !== down.id) return; const { b, hold } = down; down = null; b.classList.remove('down'); if (hold) stopRec?.(false); else if (b.isConnected) fire(b); });
addEventListener('pointercancel', e => { tap = null; if (!down || e.pointerId !== down.id) return; down.b.classList.remove('down'); if (down.hold) stopRec?.(true); down = null; });
addEventListener('click', e => { const b = e.target.closest?.('button'); if (b && e.detail === 0) fire(b); }); // Screenreader und Tastatur
addEventListener('contextmenu', e => e.preventDefault());
// Externer Taster (Buzzer) sendet Leertaste oder Enter: löst immer die Hauptfunktion aus
let holdKey = null;
addEventListener('keydown', e => {
  if (e.repeat) return e.preventDefault(); if (e.key === 'Escape') { e.preventDefault(); return home(); }
  if (screen === 'view' && V.orig && (e.key === '+' || e.key === '-')) return zoomTo(V.z * (e.key === '+' ? 1.4 : 1 / 1.4), innerWidth / 2, innerHeight / 2);
  if (e.key !== ' ' && e.key !== 'Enter') return;
  const focused = document.activeElement, b = focused === document.body ? ($('#main') || $('.home .big')) : focused?.closest?.('button');
  if (b?.dataset.act === 'talk') { e.preventDefault(); acts.talk(); return; }
  if (!b || b.dataset.act !== 'main') return;
  e.preventDefault(); if (holdKey) return;
  if (phase === 'idle') { holdKey = e.key; unlock(); listen(); }
  else if (phase === 'speak') acts.main();
});
addEventListener('keyup', e => { if (holdKey && e.key === holdKey) { e.preventDefault(); holdKey = null; stopRec?.(false); } });

addEventListener('pagehide', () => stopRec?.(true));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (phase === 'listen') { run++; stopRec?.(true); setPhase('idle'); } holdKey = null; } else if (AC && AC.state !== 'running') AC.resume().catch(() => {}); });

(async () => {
  if (/^#[0-9a-f]{32}$/.test(location.hash)) { const code = location.hash.slice(1); history.replaceState(null, '', '/'); try { await post('/api/pair', { code }); } catch (e) { return notPaired(e.message); } }
  try { S = await api('/api/state'); } catch (e) { if (e.status === 401) return notPaired(); app.className = 'msg'; app.innerHTML = `<div class="say">${esc(e.message)}</div>`; return; }
  document.title = S.app || 'Parlibo'; rate = S.rate; try { rate = +localStorage.rate || S.rate; } catch {} home(); if ('speechSynthesis' in window) speechSynthesis.getVoices(); try { if (navigator.wakeLock) { const w = () => navigator.wakeLock.request('screen').catch(() => {}); w(); document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && w()); } } catch {} })();
