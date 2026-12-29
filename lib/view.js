// Dateien ansehen: Leseansicht (Textblöcke, frei vergrößerbar) und Originalseiten als Bild
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFile, execFileSync } from 'node:child_process'; import { promisify } from 'node:util';
import ExcelJS from 'exceljs'; import mammoth from 'mammoth'; import JSZip from 'jszip'; import { PDFParse } from 'pdf-parse'; import { DATA, getFile } from './store.js';
const exec = promisify(execFile), CACHE = path.join(DATA, 'cache'); fs.mkdirSync(CACHE, { recursive: true, mode: 0o700 });
const has = c => { try { execFileSync('which', [c], { stdio: 'ignore' }); return true; } catch { return false; } };
const OFFICE = has('soffice'), POPPLER = has('pdftoppm') && has('pdfinfo'), OLD = ['doc', 'xls', 'ppt'];
let queue = Promise.resolve(); const once = fn => { const p = queue.then(fn); queue = p.catch(() => {}); return p; }; // nie zwei Umwandlungen zugleich

// ExcelJS stolpert über manche Diagramme. Zum Lesen der Werte werden Zeichnungen dann weggelassen.
export async function loadBook(buf) {
  try { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf); return wb; } catch {
    const z = await JSZip.loadAsync(buf); for (const n of Object.keys(z.files)) { if (/^xl\/(drawings|charts)\//.test(n)) z.remove(n); else if (/^xl\/worksheets\/[^/]+\.xml$/.test(n)) z.file(n, (await z.file(n).async('string')).replace(/<(legacyD|d)rawing\b[^>]*\/>/g, '')); else if (/^xl\/worksheets\/_rels\//.test(n)) z.file(n, (await z.file(n).async('string')).replace(/<Relationship\b[^>]*(drawings|charts)\/[^>]*\/>/g, '')); }
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await z.generateAsync({ type: 'nodebuffer' })); return wb;
  }
}
// Fehlen in einer Excel-Datei die berechneten Werte, rechnet LibreOffice sie nach. Nie stillschweigend leere Zellen zeigen.
const open_ = c => c.value && typeof c.value === 'object' && (c.value.formula || c.value.sharedFormula) && c.value.result === undefined;
async function calc(f, wb) {
  let miss = false; wb.eachSheet(s => s.eachRow(r => r.eachCell(c => { if (open_(c)) miss = true; }))); if (!miss || !OFFICE) return wb;
  return once(async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lo-'));
    try { const src = path.join(dir, 'datei.xlsx'), o = path.join(dir, 'neu'); fs.copyFileSync(f.path, src); await exec('soffice', [`-env:UserInstallation=file://${dir}/profil`, '--headless', '--norestore', '--convert-to', 'xlsx', '--outdir', o, src], { timeout: 90000 }); const n = new ExcelJS.Workbook(); await n.xlsx.readFile(path.join(o, 'datei.xlsx')); return n; }
    catch { return wb; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
}
// Nur für die Vorschau: ganze Breite auf eine Seite, schmale Ränder. So werden Spalten und Diagramme nicht zerschnitten.
async function fitSheet(buf) {
  const z = await JSZip.loadAsync(buf);
  for (const n of Object.keys(z.files).filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n))) {
    let x = await z.file(n).async('string'); const fit = '<pageSetUpPr fitToPage="1"/>';
    x = x.replace(/<pageSetUpPr\b[^>]*\/>/, ''); x = /<sheetPr\b[^>]*\/>/.test(x) ? x.replace(/<sheetPr\b([^>]*)\/>/, `<sheetPr$1>${fit}</sheetPr>`) : /<\/sheetPr>/.test(x) ? x.replace('</sheetPr>', fit + '</sheetPr>') : x.replace(/(<worksheet\b[^>]*>)/, `$1<sheetPr>${fit}</sheetPr>`);
    const i = x.indexOf('</sheetData>') + 12, head = x.slice(0, i), tail = x.slice(i).replace(/<pageMargins\b[^>]*\/>|<pageSetup\b[^>]*\/>|<(row|col)Breaks\b[\s\S]*?<\/\1Breaks>/g, ''), at = tail.search(/<(headerFooter|customProperties|cellWatches|ignoredErrors|smartTags|drawing|legacyDrawing|legacyDrawingHF|picture|oleObjects|controls|webPublishItems|tableParts|extLst)\b|<\/worksheet>/);
    if (i < 12 || at < 0) continue; z.file(n, head + tail.slice(0, at) + '<pageMargins left="0.25" right="0.25" top="0.25" bottom="0.25" header="0" footer="0"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>' + tail.slice(at));
  } return z.generateAsync({ type: 'nodebuffer' });
}
export async function toPdf(f) {
  if (f.ext === 'pdf') return f.path; if (!OFFICE) return null;
  const out = path.join(CACHE, f.id + '.pdf'); if (fs.existsSync(out)) return out;
  return once(async () => {
    if (fs.existsSync(out)) return out; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lo-'));
    try {
      const src = path.join(dir, 'datei.' + f.ext), raw = fs.readFileSync(f.path); fs.writeFileSync(src, f.ext === 'xlsx' ? await fitSheet(raw).catch(() => raw) : raw);
      await exec('soffice', [`-env:UserInstallation=file://${dir}/profil`, '--headless', '--norestore', '--convert-to', 'pdf', '--outdir', dir, src], { timeout: 90000 });
      fs.copyFileSync(path.join(dir, 'datei.pdf'), out); return out;
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
}
export async function pages(f) {
  if (!POPPLER) return []; let pdf; try { pdf = await toPdf(f); } catch { return []; } if (!pdf) return [];
  try {
    const { stdout } = await exec('pdfinfo', ['-f', '1', '-l', '200', pdf], { timeout: 20000 }), n = Math.min(200, +stdout.match(/Pages:\s+(\d+)/)?.[1] || 0);
    return Array.from({ length: n }, (_, i) => { const m = stdout.match(new RegExp(`Page\\s+${i + 1} size:\\s+([\\d.]+) x ([\\d.]+)`)), r = +stdout.match(new RegExp(`Page\\s+${i + 1} rot:\\s+(\\d+)`))?.[1] || 0; const [w, h] = m ? [+m[1], +m[2]] : [595, 842]; return r % 180 ? [h, w] : [w, h]; });
  } catch { return []; }
}
export async function pageImage(f, n, big) {
  const out = path.join(CACHE, `${f.id}-${n}-${big}`); if (fs.existsSync(out + '.png')) return out + '.png';
  const pdf = await toPdf(f); if (!pdf || !POPPLER) return null;
  await exec('pdftoppm', ['-png', '-singlefile', '-f', String(n), '-l', String(n), '-scale-to', ['1900', '3400', '5200'][big] || '1900', pdf, out + '.tmp'], { timeout: 60000 }); // feste Pixelzahl, damit Riesenseiten nicht den Speicher füllen
  fs.renameSync(out + '.tmp.png', out + '.png'); return out + '.png';
}

const dec = s => s.replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&').trim();
const B = (t, text) => ({ t, text }), T = rows => ({ t: 'table', rows });
function cell(c) {
  if (open_(c)) return '(nicht berechnet)';
  let v = c.value; const nf = c.numFmt || ''; if (v && typeof v === 'object' && !(v instanceof Date)) v = v.result ?? v.text ?? v.richText?.map(t => t.text).join('') ?? v.hyperlink ?? ''; if (v && v.richText) v = v.richText.map(t => t.text).join('');
  if (v == null) return ''; if (v?.error) return String(v.error);
  if (v instanceof Date) return v.toLocaleDateString('de-AT', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' }); if (typeof v === 'boolean') return v ? 'Ja' : 'Nein';
  if (typeof v !== 'number') return String(v);
  if (nf.includes('%')) return (v * 100).toLocaleString('de-AT', { maximumFractionDigits: 2 }) + ' %';
  const money = /€|\$|EUR|CHF/.exec(nf); return money ? v.toLocaleString('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + money[0] : v.toLocaleString('de-AT', { maximumFractionDigits: 6, useGrouping: v >= 10000 });
}
async function pdfBlocks(file) {
  const p = new PDFParse({ data: new Uint8Array(fs.readFileSync(file)) }); let r; try { r = await p.getText(); } finally { await p.destroy(); }
  const out = [];
  r.pages.forEach((pg, i) => {
    const l = pg.text.split('\n').map(s => s.trim()), w = Math.max(...l.map(s => s.length), 1); if (!l.some(Boolean)) return; if (r.pages.length > 1) out.push(B('page', `Seite ${i + 1}`)); let cur = '';
    const flush = () => { if (cur) out.push(/^[•▪◦●\uf000-\uf0ff–-]\s/.test(cur) ? B('li', cur.replace(/^\S\s+/, '')) : B('p', cur)); cur = ''; };
    for (const s of l) { if (!s || /^[•▪◦●\uf000-\uf0ff–-]\s/.test(s)) flush(); if (!s) continue; cur = cur ? (/[a-zäöü]-$/.test(cur) && /^[a-zäöü]/.test(s) ? cur.slice(0, -1) + s : cur + ' ' + s) : s; if (s.length < w * 0.7) flush(); } flush();
  }); return out;
}
async function pptxBlocks(buf) {
  const z = await JSZip.loadAsync(buf), out = [], rel = async p => Object.fromEntries([...((await z.file(p)?.async('string')) || '').matchAll(/<Relationship\b[^>]*>/g)].map(m => [m[0].match(/Id="([^"]+)"/)?.[1], m[0].match(/Target="([^"]+)"/)?.[1]]));
  const pres = await z.file('ppt/presentation.xml').async('string'), rels = await rel('ppt/_rels/presentation.xml.rels'); let n = 0;
  for (const m of pres.matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/g)) {
    const file = 'ppt/' + (rels[m[1]] || '').replace(/^\/?(ppt\/)?/, ''), x = await z.file(file)?.async('string'); if (!x) continue; out.push(B('page', `Folie ${++n}`));
    for (const s of x.matchAll(/<p:sp\b[\s\S]*?<\/p:sp>|<a:tbl\b[\s\S]*?<\/a:tbl>/g)) {
      if (s[0].startsWith('<a:tbl')) { out.push(T([...s[0].matchAll(/<a:tr\b[\s\S]*?<\/a:tr>/g)].map(r => [...r[0].matchAll(/<a:tc\b[\s\S]*?<\/a:tc>/g)].map(c => [...c[0].matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map(t => dec(t[1])).join(' '))))); continue; }
      const title = /<p:ph[^>]*type="(title|ctrTitle)"/.test(s[0]);
      for (const p of s[0].matchAll(/<a:p>[\s\S]*?<\/a:p>|<a:p [\s\S]*?<\/a:p>/g)) { const t = [...p[0].matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map(t => dec(t[1])).join('').trim(); if (t) out.push(B(title ? 'h' : /<a:bu(Char|AutoNum)/.test(p[0]) ? 'li' : 'p', t)); }
    }
  } return out;
}
const csvRows = s => { const d = (s.split('\n')[0].match(/;/g) || []).length >= (s.split('\n')[0].match(/,/g) || []).length ? ';' : ','; const rows = [[]]; let c = '', q = false; for (let i = 0; i < s.length; i++) { const x = s[i]; if (q) { if (x === '"' && s[i + 1] === '"') { c += '"'; i++; } else if (x === '"') q = false; else c += x; } else if (x === '"') q = true; else if (x === d) { rows.at(-1).push(c); c = ''; } else if (x === '\n') { rows.at(-1).push(c.replace(/\r$/, '')); c = ''; rows.push([]); } else c += x; } if (c || rows.at(-1).length) rows.at(-1).push(c); return rows.filter(r => r.some(Boolean)); };
export async function blocks(f, addr) {
  if (f.view && !addr) return f.view; const buf = fs.readFileSync(f.path); let out = [];
  if (f.ext === 'xlsx') {
    let wb = await calc(f, await loadBook(buf));
    wb.eachSheet(s => { if (s.state !== 'visible') return; const rows = []; s.eachRow(r => { const v = []; for (let i = 1; i <= Math.min(s.columnCount, 60); i++) v.push(cell(r.getCell(i))); if (rows.length < 2000 && v.some(Boolean)) { if (addr) v[0] = `[Zeile ${r.number}] ${v[0]}`; rows.push(v); } }); if (!rows.length) return; const keep = rows[0].map((_, i) => addr || rows.some(r => r[i])); if (wb.worksheets.length > 1) out.push(B('h', s.name)); out.push(T(rows.map(r => r.filter((_, i) => keep[i])))); });
  } else if (f.ext === 'docx') {
    const html = (await mammoth.convertToHtml({ buffer: buf }, { convertImage: mammoth.images.imgElement(async () => ({ src: '' })) })).value;
    for (const m of html.matchAll(/<table>([\s\S]*?)<\/table>|<h\d>([\s\S]*?)<\/h\d>|<li>([\s\S]*?)(?=<\/li>|<[uo]l>)|<p>([\s\S]*?)<\/p>/g)) {
      if (m[1] !== undefined) out.push(T([...m[1].matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(r => [...r[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(c => dec(c[1].replace(/<\/p>/g, ' '))))));
      else { const t = dec((m[2] ?? m[3] ?? m[4]).replace(/<br\s*\/?>/g, '\n')); if (t) out.push(B(m[2] !== undefined ? 'h' : m[3] !== undefined ? 'li' : 'p', t)); }
    }
  } else if (f.ext === 'pptx') out = await pptxBlocks(buf);
  else if (f.ext === 'pdf') out = await pdfBlocks(f.path);
  else if (OLD.includes(f.ext)) { const p = await toPdf(f); out = p ? await pdfBlocks(p) : []; }
  else if (f.ext === 'csv') out = [T(csvRows(buf.toString('utf8').replace(/^\ufeff/, '')).slice(0, 2000))];
  else out = buf.toString('utf8').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean).map(s => /^#+ /.test(s) ? B('h', s.replace(/^#+ /, '')) : B('p', s));
  return out.slice(0, 3000);
}
export const asText = b => b.map(x => x.t === 'table' ? x.rows.map(r => r.join(' | ')).join('\n') : x.t === 'li' ? '- ' + x.text : x.text).join('\n');
