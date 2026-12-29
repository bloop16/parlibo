import { ImapFlow } from 'imapflow'; import nodemailer from 'nodemailer'; import { simpleParser } from 'mailparser';
import { cfg } from './store.js';
const insecure = process.env.MAIL_INSECURE_TEST === '1'; // nur für den lokalen Test
async function imap(fn) {
  const c = new ImapFlow({ host: cfg.imapHost, port: +cfg.imapPort, secure: !insecure && +cfg.imapPort === 993, ...(!insecure && +cfg.imapPort !== 993 && { doSTARTTLS: true }), auth: { user: cfg.mailUser, pass: cfg.mailPass }, logger: false, socketTimeout: 30000 });
  c.on('error', () => {});
  await c.connect();
  const lock = await c.getMailboxLock('INBOX', { readOnly: true });
  try { return await fn(c); } finally { lock.release(); await c.logout().catch(() => {}); }
}
const who = a => a?.[0] ? `${a[0].name || ''} <${a[0].address || ''}>`.trim() : 'unbekannt';
export const latest = (n = 5) => imap(async c => {
  const total = c.mailbox.exists; if (!total) return [];
  const out = [];
  for await (const m of c.fetch(`${Math.max(1, total - n + 1)}:*`, { uid: true, envelope: true, flags: true }))
    out.push({ uid: m.uid, von: who(m.envelope.from), betreff: m.envelope.subject || '(ohne Betreff)', datum: m.envelope.date, ungelesen: !m.flags.has('\\Seen') });
  return out.reverse();
});
export const read = uid => imap(async c => {
  const m = await c.fetchOne(String(+uid), { source: true }, { uid: true });
  if (!m) throw new Error('Diese E-Mail gibt es nicht mehr.');
  const p = await simpleParser(m.source), from = p.from?.value?.[0] || {}, rt = p.replyTo?.value?.[0] || from;
  return { uid: +uid, name: from.name || '', from: from.address || '', replyTo: rt.address || '', subject: p.subject || '', messageId: p.messageId, references: [].concat(p.references || []),
    text: (p.text || '').slice(0, 15000), attachments: p.attachments.map(a => a.filename).filter(Boolean) };
});
export async function send(d) {
  const port = +cfg.smtpPort;
  const t = nodemailer.createTransport({ host: cfg.smtpHost, port, secure: !insecure && port === 465, requireTLS: !insecure && port !== 465, ignoreTLS: insecure, auth: { user: cfg.mailUser, pass: cfg.mailPass } });
  await t.sendMail({ from: cfg.mailFrom || cfg.mailUser, to: d.to, subject: d.subject, text: d.text, inReplyTo: d.messageId, references: [...(d.references || []), d.messageId].filter(Boolean) });
}
