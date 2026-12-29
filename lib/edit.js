// Vorhandene Dateien ändern, ohne die Formatierung anzutasten: nur der Text im Original-XML wird ersetzt
import fs from 'node:fs'; import JSZip from 'jszip'; import ExcelJS from 'exceljs'; import { getFile, putFile } from './store.js'; import { loadBook } from './view.js';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const dec = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');
const KIND = { docx: { p: /<w:p(?:\s[^>]*)?>(?:(?!<w:p[\s>])[\s\S])*?<\/w:p>/g, t: /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:(?:tab|br)\/>/g, wrap: s => `<w:t xml:space="preserve">${esc(s)}</w:t>` }, pptx: { p: /<a:p(?:\s[^>]*)?>[\s\S]*?<\/a:p>/g, t: /<a:t>([\s\S]*?)<\/a:t>|<a:br\/>/g, wrap: s => `<a:t>${esc(s)}</a:t>` } };
async function parts(zip, ext) {
  if (ext === 'docx') return ['word/document.xml'];
  const pres = await zip.file('ppt/presentation.xml').async('string'), rel = await zip.file('ppt/_rels/presentation.xml.rels').async('string'), map = Object.fromEntries([...rel.matchAll(/<Relationship\b[^>]*>/g)].map(m => [m[0].match(/Id="([^"]+)"/)[1], m[0].match(/Target="([^"]+)"/)[1]]));
  return [...pres.matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/g)].map(m => 'ppt/' + map[m[1]].replace(/^\/?(ppt\/)?/, ''));
}
const textOf = (p, k) => [...p.matchAll(k.t)].map(m => m[1] === undefined ? ' ' : dec(m[1])).join('');
export async function paragraphs(f) {
  const k = KIND[f.ext], z = await JSZip.loadAsync(fs.readFileSync(f.path)), out = []; let n = 0;
  for (const [i, file] of (await parts(z, f.ext)).entries()) for (const m of (await z.file(file).async('string')).matchAll(k.p)) { n++; const text = textOf(m[0], k); if (text.trim()) out.push({ nr: n, ...(f.ext === 'pptx' && { folie: i + 1 }), text }); }
  return out;
}
// Neuer Text übernimmt das Format des ersten Textstücks. Unveränderter Anfang und Schluss behalten ihr eigenes (z. B. fett).
function setText(p, k, neu) {
  const runs = [...p.matchAll(k.t)].filter(m => m[1] !== undefined).map(m => ({ i: m.index, len: m[0].length, s: dec(m[1]) })); if (!runs.length) return null;
  const old = runs.map(r => r.s).join(''); let a = 0, b = 0; while (a < old.length && a < neu.length && old[a] === neu[a]) a++; while (b < old.length - a && b < neu.length - a && old[old.length - 1 - b] === neu[neu.length - 1 - b]) b++;
  const mid = neu.slice(a, neu.length - b); let pos = 0, put = false;
  const texts = runs.map((r, x) => { const s = pos, e = pos += r.s.length; let t = r.s.slice(0, Math.max(0, Math.min(r.s.length, a - s))); if (!put && (a < e || x === runs.length - 1 || (a === e && b === old.length - a))) { t += mid; put = true; } return t + r.s.slice(Math.max(0, Math.min(r.s.length, Math.max(old.length - b, a) - s))); });
  let out = p; for (let x = runs.length - 1; x >= 0; x--) out = out.slice(0, runs[x].i) + k.wrap(texts[x]) + out.slice(runs[x].i + runs[x].len); return out;
}
export async function editText({ id, changes }) {
  const f = getFile(id); if (!f) throw new Error('Datei nicht gefunden.'); const k = KIND[f.ext]; if (!k) throw new Error('Nur Word- und PowerPoint-Dateien. Für Excel edit_cells, für PDF eine neue Datei mit create_document.');
  if (!changes?.length) throw new Error('changes fehlt.');
  const z = await JSZip.loadAsync(fs.readFileSync(f.path)), by = new Map(); for (const c of changes) { if (by.has(c.nr) && c.action !== 'insert_after') throw new Error(`Absatz ${c.nr} doppelt.`); by.set(c.nr, [...(by.get(c.nr) || []), c]); }
  let n = 0, done = 0; const bad = [];
  for (const file of await parts(z, f.ext)) {
    const x = await z.file(file).async('string');
    const y = x.replace(k.p, p => {
      let out = p; for (const c of by.get(++n) || []) {
        if (c.action === 'delete') { out = /<w:sectPr/.test(p) ? setText(p, k, '') ?? p : f.ext === 'pptx' ? setText(p, k, '') ?? p : ''; done++; continue; }
        const lines = String(c.text ?? '').split('\n').filter(Boolean), src = c.action === 'insert_after' ? p.replace(/<w:sectPr[\s\S]*?<\/w:sectPr>/, '').replace(/\sw14:(paraId|textId)="[^"]*"/g, '').replace(/<w:bookmark(Start|End)[^>]*>/g, '') : p;
        const made = lines.map(l => setText(src, k, l)); if (!lines.length || made.some(m => m === null)) { bad.push(c.nr); continue; }
        out = c.action === 'insert_after' ? out + made.join('') : made[0] + (made.length > 1 ? made.slice(1).join('') : ''); done++;
      } return out;
    });
    if (y !== x) z.file(file, y.replace(/(<w:tc>(?:(?!<w:p[\s>])[\s\S])*?)<\/w:tc>/g, (m, a) => /<w:p[\s>]/.test(a) ? m : a + '<w:p/></w:tc>')); // Word verlangt in jeder Tabellenzelle einen Absatz
  }
  if (bad.length || done !== changes.length) throw new Error(`Diese Absatznummern gibt es nicht oder sie haben keinen Text: ${bad.length ? bad.join(', ') : 'bitte mit read_file neu lesen'}.`);
  const buf = await z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }); return { files: [putFile(f.name.replace(/\.\w+$/, ''), f.ext, buf)], result: { geaendert: done, hinweis: 'Formatierung erhalten. Das Original bleibt gespeichert.' } };
}
const RISK = [[/^xl\/charts\//, 'Diagramme'], [/^xl\/pivot/, 'Pivot-Tabellen'], [/^xl\/vbaProject/, 'Makros'], [/^xl\/slicers/, 'Datenschnitte']];
export async function editCells({ id, sheet, cells = [], append_rows = [] }) {
  const f = getFile(id); if (!f) throw new Error('Datei nicht gefunden.'); if (f.ext !== 'xlsx') throw new Error('Nur Excel-Dateien (.xlsx).');
  const buf = fs.readFileSync(f.path), names = Object.keys((await JSZip.loadAsync(buf)).files), lost = RISK.filter(([r]) => names.some(n => r.test(n))).map(r => r[1]);
  if (lost.length) throw new Error(`Diese Datei enthält ${lost.join(' und ')}. Die würden beim Ändern verloren gehen, deshalb wurde nichts geändert. Sage das dem Nutzer und biete eine neue, einfache Tabelle an.`);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf); const ws = sheet ? wb.getWorksheet(sheet) : wb.worksheets[0]; if (!ws) throw new Error('Dieses Tabellenblatt gibt es nicht.');
  const conv = (v, c) => { if (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v)) return new Date(v + 'T00:00:00Z'); if (typeof v === 'string' && v.startsWith('=')) { if (/WEBSERVICE|HYPERLINK|\bDDE|\bCALL\(|\|/i.test(v)) throw new Error('Diese Formel ist nicht erlaubt.'); return { formula: v.slice(1) }; } if (typeof v === 'number' && /%/.test(c.numFmt || '') && Math.abs(v) > 1) return v / 100; return v; };
  for (const c of cells) { if (!/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(c.cell)) throw new Error(`Ungültige Zelle ${c.cell}.`); const z = ws.getCell(c.cell); z.value = conv(c.value, z); }
  if (append_rows.length) {
    let last = ws.rowCount; while (last > 1 && !ws.getRow(last).hasValues) last--; const isSum = r => { let s = false; ws.getRow(r).eachCell(c => { if (/^(SUM|SUMME|SUBTOTAL)\(/i.test(c.formula || '') || /^(gesamt|summe|total)/i.test(c.text || '')) s = true; }); return s; };
    const sum = isSum(last) ? last : 0; if (sum) last--; const tpl = ws.getRow(last), forms = {}; tpl.eachCell({ includeEmpty: true }, (c, i) => { if (c.formula) forms[i] = c.formula; });
    if (sum) ws.spliceRows(sum, 0, ...append_rows.map(() => []));
    append_rows.forEach((r, k) => { const n = last + 1 + k, row = ws.getRow(n); row.height = tpl.height; for (let i = 1; i <= Math.max(r.length, tpl.cellCount); i++) { const c = row.getCell(i); c.style = JSON.parse(JSON.stringify(tpl.getCell(i).style)); const v = r[i - 1]; if (v != null) c.value = conv(v, c); else if (forms[i]) c.value = { formula: forms[i].replace(/(\$?[A-Z]{1,3})(\d+)\b/g, (m, a, d) => +d === last ? a + n : m) }; } });
    if (sum) ws.getRow(sum + append_rows.length).eachCell(c => { if (c.formula) c.value = { formula: c.formula.replace(new RegExp(`(:\\$?[A-Z]{1,3}\\$?)${last}\\b`, 'g'), `$1${last + append_rows.length}`) }; });
  }
  // alte Ergebnisse verwerfen, Excel und die Vorschau rechnen neu
  wb.eachSheet(s => s.eachRow(r => r.eachCell(c => { if (c.value && typeof c.value === 'object' && c.value.formula) { const { result, ...v } = c.value; c.value = v; } }))); wb.calcProperties.fullCalcOnLoad = true;
  return { files: [putFile(f.name.replace(/\.\w+$/, ''), 'xlsx', Buffer.from(await wb.xlsx.writeBuffer()))], result: { hinweis: 'Formatierung erhalten. Das Original bleibt gespeichert. Neue Summen mit read_file nachlesen, bevor du sie nennst.' } };
}
export async function cellsOf(f) { const wb = await loadBook(fs.readFileSync(f.path)); return wb.worksheets.map(s => ({ blatt: s.name, zeilen: s.rowCount, spalten: s.columnCount, formeln: (() => { const o = {}; s.eachRow(r => r.eachCell(c => { if (c.formula && Object.keys(o).length < 200) o[c.address] = '=' + c.formula; })); return o; })() })); }
