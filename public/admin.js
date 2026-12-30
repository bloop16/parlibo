const $ = s => document.querySelector(s), msg = t => { $('#msg').textContent = t; }, F = $('#cfg'), KEYS = ['anthropicKey', 'openaiKey', 'mailPass'];
async function api(u, b) { const r = await fetch(u, b === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); const j = await r.json(); if (!r.ok) { const error = new Error(j.error); error.status = r.status; throw error; } return j; }
async function showLogin() {
  const { configured } = await api('/api/admin/status');
  F.hidden = true; $('#account').hidden = true; $('#logout').hidden = true; $('#setup').hidden = true; $('#login').hidden = false;
  $('#pin-fields').hidden = configured; $('#account-fields').hidden = !configured;
  $('#login').pin.required = !configured; $('#login').username.required = configured; $('#login').password.required = configured;
}
const safe = f => async e => { e?.preventDefault?.(); try { await f(e); } catch (x) { msg(x.message); if (x.status === 401) { try { await showLogin(); } catch (error) { msg(error.message); } } } };
async function load() {
  const c = await api('/api/admin/config'); $('#login').hidden = true; $('#setup').hidden = true; F.hidden = false; $('#account').hidden = false; $('#logout').hidden = false; $('#account').username.value = c.adminName;
  for (const el of F.elements) { if (!el.name) continue; if (el.type === 'checkbox') el.checked = c[el.name]; else if (KEYS.includes(el.name)) { el.value = ''; el.placeholder = c[el.name] ? `hinterlegt (${c[el.name]}), leer lassen = behalten` : 'noch nicht hinterlegt'; } else el.value = c[el.name]; }
  $('#app-link').href = c.appOrigin; $('#pair').hidden = new URL(c.appOrigin).hostname !== location.hostname;
  $('#dev').textContent = `${c.gekoppelt ? 'Dieses Gerät ist gekoppelt.' : 'Dieses Gerät ist noch nicht gekoppelt.'} Gekoppelt insgesamt: ${c.devices}. Anfragen heute: ${c.usage}.`;
  await loadDiagnostics();
}
const save = () => api('/api/admin/config', Object.fromEntries([...F.elements].filter(e => e.name).map(e => [e.name, e.type === 'checkbox' ? e.checked : e.value])));
$('#login').onsubmit = safe(async () => {
  const form = $('#login'), b = $('#pin-fields').hidden ? { username: form.username.value, password: form.password.value } : { pin: form.pin.value };
  const result = await api('/api/admin/login', b); form.reset(); msg('');
  if (result.setup) { form.hidden = true; $('#setup').hidden = false; } else await load();
});
$('#setup').onsubmit = safe(async () => {
  const form = $('#setup'); if (form.password.value !== form.confirm.value) throw new Error('Die Passwörter stimmen nicht überein.');
  await api('/api/admin/setup', { username: form.username.value, password: form.password.value }); form.reset(); await load(); msg('Konto erstellt. Bitte alle Geräte erneut koppeln.');
});
$('#account').onsubmit = safe(async () => {
  const form = $('#account'); if (form.password.value !== form.confirm.value) throw new Error('Die neuen Passwörter stimmen nicht überein.');
  await api('/api/admin/account', { username: form.username.value, password: form.password.value, currentPassword: form.currentPassword.value }); form.reset(); await load(); msg('Administratorkonto geändert.');
});
F.onsubmit = safe(async () => { await save(); await load(); msg('Gespeichert.'); });
$('#test').onclick = safe(async () => { await save(); await load(); msg('Teste …'); const r = await api('/api/admin/test', {}); msg(Object.entries(r).map(([k, v]) => `${k}: ${v}`).join('\n')); });
async function loadDiagnostics() {
  const d = await api('/api/admin/diagnostics');
  $('#diag-status').textContent = d.until > Date.now() ? `Aktiv bis ${new Date(d.until).toLocaleString('de-AT')}.` : 'Diagnose ist ausgeschaltet.';
  const labels = { listen: 'Aufnahme', think: 'Verarbeitung', speak: 'Vorlesen', idle: 'Bereit', 'audio-start': 'Audio gestartet', 'audio-end': 'Audio beendet', 'audio-error': 'Audiofehler', 'record-error': 'Aufnahmefehler', 'ai-done': 'KI fertig', 'ai-error': 'KI-Fehler', stt: 'Spracherkennung', tts: 'Sprachausgabe', chat: 'Gesprächsanfrage', view: 'Dokumentansicht' };
  $('#diag-log').textContent = d.events.map(e => `${new Date(e.time).toLocaleString('de-AT')}  ${labels[e.event] || 'Unbekannt'}${e.status ? `  HTTP ${e.status}` : ''}${e.ms !== undefined ? `  ${e.ms} ms` : ''}`).join('\n') || 'Keine Einträge.';
}
for (const action of ['start', 'stop', 'clear']) $(`#diag-${action}`).onclick = safe(async () => { await api('/api/admin/diagnostics', { action }); await loadDiagnostics(); msg(''); });
$('#diag-refresh').onclick = safe(async () => { await loadDiagnostics(); msg(''); });
$('#pair').onclick = safe(async () => { await api('/api/admin/pair', {}); await load(); msg('Gekoppelt. Dieses Gerät öffnet ab jetzt direkt Parlibo.'); });
$('#invite').onclick = safe(async () => { const r = await api('/api/admin/invite', {}); $('#qr').hidden = false; $('#qr img').src = 'data:image/svg+xml,' + encodeURIComponent(r.svg); $('#pair-code').textContent = r.code; $('#link').textContent = r.url; msg(''); });
$('#forget').onclick = safe(async () => { if (!confirm('Alle Gespräche endgültig löschen? Dateien bleiben erhalten.')) return; await api('/api/admin/forget', {}); msg('Alle Gespräche sind gelöscht.'); });
$('#unpair').onclick = safe(async () => { if (!confirm('Wirklich alle Geräte abmelden?')) return; await api('/api/admin/unpair', {}); await load(); msg('Alle Geräte sind abgemeldet.'); });
$('#logout').onclick = safe(async () => { await api('/api/admin/logout', {}); F.reset(); $('#qr').hidden = true; await showLogin(); msg('Abgemeldet.'); });
$('#transport').hidden = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
load().catch(async e => { if (e.status === 401) { try { await showLogin(); } catch (error) { msg(error.message); } } else msg(e.message); });
