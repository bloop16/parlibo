import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const recordSource = source.slice(source.indexOf('async function record()'), source.indexOf('function recognize()'));

function harness(getStream) {
  const events = [];
  const stream = { getTracks: () => [{ stop: () => events.push('track.stop') }] };
  class Recorder {
    static isTypeSupported() { return true; }
    constructor() { this.state = 'inactive'; this.mimeType = 'audio/webm'; }
    start() { this.state = 'recording'; events.push('record.start'); }
    stop() {
      this.state = 'inactive'; events.push('record.stop');
      this.ondataavailable({ data: new Blob(['audio']) });
      queueMicrotask(() => this.onstop());
    }
  }
  const context = vm.createContext({
    window: { isSecureContext: true },
    navigator: { mediaDevices: { getUserMedia: () => { events.push('microphone.request'); return getStream ? getStream(stream) : Promise.resolve(stream); } } },
    MediaRecorder: Recorder, Blob, setTimeout, console,
    session: type => events.push(type), meter() {}, setPhase: phase => events.push(phase),
    api: async () => { events.push('transcribe'); return { text: 'Hallo' }; },
    sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
  });
  vm.runInContext(`let stopRec = null; ${recordSource}; globalThis.record = record; globalThis.release = () => stopRec(false); globalThis.cancel = () => stopRec(true);`, context);
  return { context, events };
}

test('Aufnahme startet beim Drücken und gibt das Mikrofon vor dem Upload frei', async () => {
  const { context, events } = harness();
  const result = context.record();
  assert.deepEqual(events, ['play-and-record', 'microphone.request']);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert(events.includes('record.start'));
  const releasedAt = Date.now();
  context.release();
  assert(!events.includes('record.stop'));
  assert.equal(await result, 'Hallo');
  assert(Date.now() - releasedAt >= 180);
  assert(events.indexOf('record.stop') < events.indexOf('track.stop'));
  assert(events.indexOf('track.stop') < events.indexOf('transcribe'));
});

test('Loslassen während der Berechtigungsabfrage lädt keine Aufnahme hoch', async () => {
  let grant;
  const { context, events } = harness(stream => new Promise(resolve => { grant = () => resolve(stream); }));
  const result = context.record();
  context.release(); grant();
  await assert.rejects(result, /erneut gedrückt/);
  assert(events.includes('track.stop'));
  assert(!events.includes('record.start'));
  assert(!events.includes('transcribe'));
});

test('Abbrechen gibt das Mikrofon frei, ohne Audio zu senden', async () => {
  const { context, events } = harness();
  const result = context.record();
  await new Promise(resolve => setTimeout(resolve, 0));
  context.cancel();
  assert.equal(await result, null);
  assert(events.includes('track.stop'));
  assert(!events.includes('transcribe'));
});

test('Ohne sicheren Kontext wird das Mikrofon nicht angefordert', async () => {
  const { context, events } = harness();
  context.window.isSecureContext = false;
  await assert.rejects(context.record(), /HTTPS/);
  assert(!events.includes('microphone.request'));
});

test('Eine verspätete Freigabe einer abgebrochenen Aufnahme beendet keine neue Aufnahme', async () => {
  let grant, count = 0;
  const { context, events } = harness(stream => ++count === 1 ? new Promise(resolve => { grant = () => resolve(stream); }) : Promise.resolve(stream));
  const first = context.record(); context.cancel();
  const second = context.record();
  await new Promise(resolve => setTimeout(resolve, 0));
  grant(); assert.equal(await first, null);
  context.release(); assert.equal(await second, 'Hallo');
  assert.equal(events.filter(e => e === 'transcribe').length, 1);
});

test('Wiedergabe beginnt mit 200 Millisekunden Stille', async () => {
  const lead = source.slice(source.indexOf('async function playbackLead()'), source.indexOf('async function fetchTts'));
  let frames;
  const context = vm.createContext({
    AC: { state: 'running', sampleRate: 48000, destination: {}, createBuffer: (channels, count) => { frames = count; return {}; }, createBufferSource: () => ({ connect() {}, disconnect() {}, start() { queueMicrotask(() => this.onended()); } }) },
    within: promise => promise,
  });
  vm.runInContext(`${lead}; globalThis.playbackLead = playbackLead;`, context);
  await context.playbackLead();
  assert.equal(frames, 9600);
});

function speechHarness(fail, useAudioContext = false) {
  const speech = source.slice(source.indexOf('async function fetchTts'), source.indexOf('// ---------- Gedrückt'));
  const calls = [], errors = [], captions = [], audio = [];
  const player = { pause() {}, play() { queueMicrotask(() => this.onended()); return Promise.resolve(); } };
  const AC = useAudioContext ? { state: 'running', destination: {}, decodeAudioData: async () => ({ duration: 1 }), createBufferSource: () => ({ playbackRate: {}, connect() {}, disconnect() {}, stop() {}, start() { audio.push('start'); queueMicrotask(() => this.onended()); } }) } : null;
  const context = vm.createContext({
    fetch: async (url, opt) => {
      calls.push(JSON.parse(opt.body).text);
      return fail ? { ok: false, json: async () => ({ error: 'Dienst nicht erreichbar' }) } : { ok: true, blob: async () => new Blob(['audio']) };
    },
    document: { createElement: () => ({ setAttribute() {} }), body: { append: el => errors.push(el.textContent) } },
    $: () => null, URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} }, player,
    S: { tts: 'openai' }, rate: 1, AC, audioSource: null, run: 0, last: '', mute() {}, session() {}, setPhase() {}, caption: text => captions.push(text),
    sentences: text => text.match(/[^.]+\./g).map(s => s.trim()), playbackLead: async () => {}, diagnostic() {}, within: promise => promise, setTimeout, clearTimeout, T: { oops() {} }, console,
  });
  vm.runInContext(`${speech}; globalThis.speak = speak;`, context);
  return { context, calls, errors, captions, audio };
}
test('OpenAI-Stimme nennt sich KI-Stimme und spielt den angeforderten Text ab', async () => {
  const { context, calls, captions } = speechHarness(false);
  assert.equal(await context.speak('Hallo.'), true);
  assert.deepEqual(calls, ['Meine Stimme ist künstlich erzeugt.', 'Hallo.']);
  assert.deepEqual(captions, calls);
  assert.equal(await context.speak('Nochmals.'), true);
  assert.equal(calls.at(-1), 'Nochmals.');
});
test('OpenAI-Audio wird über den freigeschalteten Audiokontext abgespielt', async () => {
  const { context, audio } = speechHarness(false, true);
  assert.equal(await context.speak('Hallo.'), true);
  assert.deepEqual(audio, ['start', 'start']);
});
test('Fehler bei der OpenAI-Stimme werden sichtbar statt still verschluckt', async () => {
  const { context, errors } = speechHarness(true);
  assert.equal(await context.speak('Hallo.'), false);
  assert.match(errors[0], /Sprachausgabe fehlgeschlagen/);
});
