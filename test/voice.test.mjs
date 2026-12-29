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
  const lead = source.slice(source.indexOf('async function playbackLead()'), source.indexOf('const fetchTts'));
  let frames;
  const context = vm.createContext({
    AC: { state: 'running', sampleRate: 48000, destination: {}, createBuffer: (channels, count) => { frames = count; return {}; }, createBufferSource: () => ({ connect() {}, disconnect() {}, start() { queueMicrotask(() => this.onended()); } }) },
  });
  vm.runInContext(`${lead}; globalThis.playbackLead = playbackLead;`, context);
  await context.playbackLead();
  assert.equal(frames, 9600);
});
