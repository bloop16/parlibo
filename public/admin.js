const $ = s => document.querySelector(s), msg = t => { $('#msg').textContent = t; }, F = $('#cfg'), KEYS = ['anthropicKey', 'openaiKey', 'mailPass'];
async function api(u, b) { const r = await fetch(u, b === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; }
const safe = f => async e => { e?.preventDefault?.(); try { await f(e); } catch (x) { msg(x.message); if (x.message === 'Bitte anmelden.') { F.hidden = true; $('#login').hidden = false; } } };
async function load() {
  const c = await api('/api/admin/config'); $('#login').hidden = true; F.hidden = false;
  for (const el of F.elements) { if (!el.name) continue; if (el.type === 'checkbox') el.checked = c[el.name]; else if (KEYS.includes(el.name)) { el.value = ''; el.placeholder = c[el.name] ? `hinterlegt (${c[el.name]}), leer lassen = behalten` : 'noch nicht hinterlegt'; } else el.value = c[el.name]; }
  $('#dev').textContent = `${c.gekoppelt ? 'Dieses Gerät ist gekoppelt.' : 'Dieses Gerät ist noch nicht gekoppelt.'} Gekoppelt insgesamt: ${c.devices}. Anfragen heute: ${c.usage}.`;
}
const save = () => api('/api/admin/config', Object.fromEntries([...F.elements].filter(e => e.name).map(e => [e.name, e.type === 'checkbox' ? e.checked : e.value])));
$('#login').onsubmit = safe(async () => { await api('/api/admin/login', { pin: $('#login').pin.value }); $('#login').reset(); msg(''); await load(); });
F.onsubmit = safe(async () => { await save(); await load(); msg('Gespeichert.'); });
$('#test').onclick = safe(async () => { await save(); await load(); msg('Teste …'); const r = await api('/api/admin/test', {}); msg(Object.entries(r).map(([k, v]) => `${k}: ${v}`).join('\n')); });
$('#pair').onclick = safe(async () => { await api('/api/admin/pair', {}); await load(); msg('Gekoppelt. Dieses Gerät öffnet ab jetzt direkt den Sprachhelfer.'); });
$('#invite').onclick = safe(async () => { const r = await api('/api/admin/invite', { origin: location.origin }); $('#qr').hidden = false; $('#qr img').src = 'data:image/svg+xml,' + encodeURIComponent(r.svg); $('#link').textContent = r.url; msg(''); });
$('#forget').onclick = safe(async () => { if (!confirm('Alle Gespräche endgültig löschen? Dateien bleiben erhalten.')) return; await api('/api/admin/forget', {}); msg('Alle Gespräche sind gelöscht.'); });
$('#unpair').onclick = safe(async () => { if (!confirm('Wirklich alle Geräte abmelden?')) return; await api('/api/admin/unpair', {}); await load(); msg('Alle Geräte sind abgemeldet.'); });
load().catch(() => {});
