// Einheitliche Schnittstelle zu Claude (Messages API) und OpenAI (Responses API).
// history: { role:'user', text } | { role:'tool', results:[{id,output}] } | { role:'assistant', text, calls, raw, provider }
import { cfg } from './store.js';
const A = process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com';
export const O = process.env.OPENAI_BASE_URL || 'https://api.openai.com';

async function post(url, headers, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(290000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j?.error?.message || `HTTP ${r.status}`); e.status = r.status; throw e; }
  return j;
}
async function claude(system, history, tools, think) {
  const messages = history.map(m => {
    if (m.role === 'user') return { role: 'user', content: m.text };
    if (m.role === 'tool') return { role: 'user', content: m.results.map(r => ({ type: 'tool_result', tool_use_id: r.id, content: r.output })) };
    // raw enthält auch die Thinking-Blöcke: diese müssen unverändert zurück
    return { role: 'assistant', content: m.provider === 'anthropic' ? m.raw : [...(m.text ? [{ type: 'text', text: m.text }] : []), ...m.calls.map(c => ({ type: 'tool_use', id: c.id, name: c.name, input: c.args }))] };
  });
  // Prompt-Caching: der bisherige Verlauf wird beim nächsten Mal günstiger gelesen
  const end = messages.at(-1); if (typeof end.content === 'string') end.content = [{ type: 'text', text: end.content }];
  end.content = end.content.map((x, i, l) => i === l.length - 1 ? { ...x, cache_control: { type: 'ephemeral' } } : x);
  const j = await post(A + '/v1/messages', { 'x-api-key': cfg.anthropicKey, 'anthropic-version': '2023-06-01' }, {
    model: cfg.anthropicModel, max_tokens: 16000, system, messages, output_config: { effort: think ? 'high' : 'low' },
    ...(tools.length && { tools: tools.map(t => ({ name: t.name, description: t.description, input_schema: t.parameters })) }),
  });
  return {
    role: 'assistant', provider: 'anthropic', raw: j.content, cut: j.stop_reason === 'max_tokens',
    text: j.content.filter(b => b.type === 'text').map(b => b.text).join(' '),
    calls: j.content.filter(b => b.type === 'tool_use').map(b => ({ id: b.id, name: b.name, args: b.input })),
  };
}
async function openai(system, history, tools, think) {
  const input = history.flatMap(m => {
    if (m.role === 'user') return [{ role: 'user', content: m.text }];
    if (m.role === 'tool') return m.results.map(r => ({ type: 'function_call_output', call_id: r.id, output: r.output }));
    if (m.provider === 'openai') return m.raw;
    return [...(m.text ? [{ role: 'assistant', content: m.text }] : []), ...m.calls.map(c => ({ type: 'function_call', call_id: c.id, name: c.name, arguments: JSON.stringify(c.args) }))];
  });
  const j = await post(O + '/v1/responses', { authorization: 'Bearer ' + cfg.openaiKey }, {
    model: cfg.openaiModel, instructions: system, input, store: false, include: ['reasoning.encrypted_content'], max_output_tokens: 16000, reasoning: { effort: think ? 'high' : 'low' },
    ...(tools.length && { tools: tools.map(t => ({ type: 'function', strict: false, ...t })) }),
  });
  return {
    role: 'assistant', provider: 'openai', raw: j.output, cut: j.status === 'incomplete',
    text: j.output.filter(o => o.type === 'message').flatMap(o => o.content).filter(c => c.type === 'output_text').map(c => c.text).join(' '),
    calls: j.output.filter(o => o.type === 'function_call').map(o => { let args; try { args = JSON.parse(o.arguments); } catch { args = {}; } return { id: o.call_id, name: o.name, args }; }),
  };
}
export const llm = (...a) => (cfg.provider === 'openai' ? openai : claude)(...a);
export const llmReady = () => !!(cfg.provider === 'openai' ? cfg.openaiKey : cfg.anthropicKey);

// Audio: OpenAI oder beliebiger OpenAI-kompatibler Dienst (z. B. lokales Whisper / Piper)
export async function transcribe(buf, mime) {
  const own = cfg.stt === 'custom', f = new FormData();
  const ext = /mp4|m4a|aac/.test(mime) ? 'mp4' : /ogg/.test(mime) ? 'ogg' : /wav/.test(mime) ? 'wav' : 'webm';
  f.append('file', new Blob([buf], { type: mime }), 'a.' + ext);
  f.append('model', own ? cfg.sttModel : 'gpt-transcribe');
  if (own) f.append('language', 'de'); else f.append('languages[]', 'de');
  const r = await fetch(own ? cfg.sttUrl : O + '/v1/audio/transcriptions', { method: 'POST', body: f, headers: own ? {} : { authorization: 'Bearer ' + cfg.openaiKey }, signal: AbortSignal.timeout(90000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j?.error?.message || `Spracherkennung: HTTP ${r.status}`); e.status = r.status; throw e; }
  return (j.text || '').trim();
}
export async function speak(text) {
  const r = await fetch(cfg.ttsUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: cfg.ttsModel, voice: cfg.ttsVoice, input: text, response_format: 'mp3' }), signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`Sprachausgabe: HTTP ${r.status}`);
  return { type: r.headers.get('content-type') || 'audio/mpeg', buf: Buffer.from(await r.arrayBuffer()) };
}
