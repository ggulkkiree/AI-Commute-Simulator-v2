import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { transform } from 'esbuild';
import * as core from '../../src/ui/speechCore.js';
import * as packFunctions from '../../src/ui/voicePack.js';

// Exercise the actual provider with tiny hook/media stand-ins; no DOM dependency.
const source = (await readFile(new URL('../../src/ui/useSpeech.jsx', import.meta.url), 'utf8'))
  .replace(/^import .*;\r?$/gm, '').replace(/^export /gm, '');
const { code } = await transform(`${source}\nglobalThis.mount = SpeechProvider;`, {
  loader: 'jsx', jsxFactory: 'createElement',
  define: { 'import.meta.env.DEV': 'true', 'import.meta.env.BASE_URL': '"/commute/"' },
});

function harness({ files = {}, voices = true, search = '', fetchError = false, fetchErrors = 0, fetchPromise = null, ...settings } = {}) {
  let api;
  let timerId = 0;
  let fetches = 0;
  let storage = '[]';
  const timers = new Map();
  const effects = [];
  const played = [];
  const spoken = [];
  const state = [];
  const audio = {
    play() { played.push({ src: this.src, volume: this.volume, rate: this.playbackRate }); return Promise.resolve(); },
    pause() {},
  };
  const context = vm.createContext({
    ...core, ...packFunctions, AbortController, URLSearchParams, location: { search },
    createContext: () => ({ Provider: 'provider' }),
    useCallback: (fn) => fn,
    useMemo: (fn) => fn(),
    useRef: (current) => ({ current }),
    useState: (initial) => {
      const i = state.length;
      state.push(initial);
      return [initial, (value) => { state[i] = value; }];
    },
    useEffect: (fn) => effects.push(fn),
    createElement: (type, props) => {
      if (type === 'audio') props.ref.current = audio;
      if (type === 'provider') api = props.value;
    },
    setTimeout: (fn, ms) => { const id = ++timerId; timers.set(id, { fn, ms }); return id; },
    clearTimeout: (id) => timers.delete(id),
    fetch: async (url) => {
      fetches += 1;
      assert.equal(url, '/commute/voice/f1/manifest.json');
      if (fetchError || fetches <= fetchErrors) throw new Error('offline');
      if (fetchPromise) return fetchPromise;
      return { ok: true, json: async () => ({ files }) };
    },
    localStorage: { getItem: () => storage, setItem: (_, value) => { storage = value; } },
    window: { speechSynthesis: {
      getVoices: () => voices ? [{ lang: 'ko-KR', localService: true }] : [],
      speak: (u) => spoken.push(u), cancel() {}, addEventListener() {}, removeEventListener() {},
    } },
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    document: { addEventListener() {}, removeEventListener() {} },
  });
  vm.runInContext(code, context);
  context.mount(settings);
  const cleanups = effects.map((fn) => fn());
  return {
    api, audio, played, spoken, state,
    get fetches() { return fetches; },
    get misses() { return JSON.parse(storage); },
    async flush() {
      await new Promise(setImmediate);
      for (const [id, timer] of [...timers]) if (timer.ms === 0) { timers.delete(id); timer.fn(); }
      await new Promise(setImmediate);
    },
    async pass(ms) { // 그만큼 시간이 지남
      for (const [id, timer] of [...timers]) if (timer.ms === ms) { timers.delete(id); timer.fn(); }
      await this.flush();
    },
    close() { cleanups.forEach((fn) => fn?.()); },
  };
}

const text = '버스 앞 번호를 보고 내 버스인지 확인해요. 내릴 곳이 나오면 하차벨을 누르고 내려요.';
const chunks = core.splitSubtitle(text);
assert.equal(chunks.length, 2);
const files = { [chunks[0]]: '123456abcdef.mp3', [chunks[1]]: 'abcdef123456.ogg' };

test('F1 chunks use volume/rate, advance on end and work without a device voice', async () => {
  const h = harness({ files, voices: false, rate: 0.8, volume: 0.5, maxVolume: 0.6 });
  try {
    h.api.say(text);
    await h.flush();
    assert.deepEqual(h.played, [{ src: '/commute/voice/f1/123456abcdef.mp3', volume: 0.3, rate: 0.8 }]);
    h.audio.onended();
    assert.equal(h.played[1].src, '/commute/voice/f1/abcdef123456.ogg');
    h.audio.onended();
    assert.equal(h.state[2], false);
    assert.equal(h.spoken.length, 0);
    h.api.say(text);
    await h.flush();
    assert.equal(h.fetches, 1);
  } finally { h.close(); }
});

test('통째 파일이 없는 조각은 문장 파일을 이어서 들려주고, 자막은 조각 그대로', async () => {
  const h = harness({ files: { '내 버스는 200번이에요.': '111111111111.mp3', '같아요?': '222222222222.mp3' } });
  try {
    h.api.say('내 버스는 200번이에요. 같아요?');
    await h.flush();
    assert.equal(h.played[0].src, '/commute/voice/f1/111111111111.mp3');
    assert.equal(h.state[1], '내 버스는 200번이에요. 같아요?');
    h.audio.onended();
    assert.equal(h.played[1].src, '/commute/voice/f1/222222222222.mp3');
    assert.equal(h.state[1], '내 버스는 200번이에요. 같아요?');
    h.audio.onended();
    assert.equal(h.state[2], false);
    assert.equal(h.spoken.length, 0);
    assert.equal(h.misses.length, 0);
  } finally { h.close(); }
});

test('audio errors fall back for that chunk; duplicate and cancelled callbacks cannot advance', async () => {
  const h = harness({ files });
  try {
    h.api.say(text);
    await h.flush();
    const staleError = h.audio.onerror;
    staleError();
    await h.flush();
    assert.equal(h.spoken[0].text, chunks[0]);
    staleError();
    await h.flush();
    assert.equal(h.spoken.length, 1);
    h.spoken[0].onend();
    assert.equal(h.played[1].src, '/commute/voice/f1/abcdef123456.ogg');
    const staleEnd = h.audio.onended;
    h.api.stop();
    staleEnd();
    staleError();
    await h.flush();
    assert.equal(h.played.length, 2);
    assert.equal(h.spoken.length, 1);
  } finally { h.close(); }
});

test('missing pack keys and failed manifest fetches fall back to current device TTS', async () => {
  for (const fetchError of [false, true]) {
    const h = harness({ fetchError });
    try {
      h.api.say('  🚌 버스가 와요. ');
      await h.flush();
      assert.equal(h.played.length, 0);
      assert.equal(h.spoken[0].text, '버스가 와요.');
      assert.deepEqual(h.misses, ['버스가 와요.']);
      h.api.say('버스가 와요.');
      await h.flush();
      assert.equal(h.misses.length, 1);
    } finally { h.close(); }
  }
});

test('device selection, mute, zero volumes and on-demand preserve their audio behavior', async () => {
  const device = harness({ files, voiceSetting: 'device' });
  try {
    device.api.say(text);
    await device.flush();
    assert.equal(device.played.length, 0);
    assert.equal(device.spoken[0].text, chunks[0]);
    assert.equal(device.misses.length, 0);
  } finally { device.close(); }
  for (const settings of [{ volume: 0 }, { maxVolume: 0 }, { search: '?mute' }, { auto: false }]) {
    const h = harness({ files, ...settings });
    try {
      h.api.say(text);
      await h.flush();
      assert.equal(h.played.length, 0);
      assert.equal(h.spoken.length, 0);
      assert.equal(h.state[1], chunks[0]);
    } finally { h.close(); }
  }
});

test('id-based recordings keep priority and can fall back to F1', async () => {
  const h = harness({ files, audioMap: { greeting: '/existing.mp3' } });
  try {
    h.api.say(text, { id: 'greeting' });
    assert.equal(h.played[0].src, '/existing.mp3');
    h.audio.onerror();
    await h.flush();
    assert.equal(h.played[1].src, '/commute/voice/f1/123456abcdef.mp3');
    assert.equal(h.spoken.length, 0);
  } finally { h.close(); }
});

test('목소리 목록을 늦게 받아도 다음 말부터는 준비된 목소리로', async () => {
  let resolveFetch;
  const h = harness({ files, fetchPromise: new Promise((resolve) => { resolveFetch = resolve; }) });
  try {
    h.api.say(chunks[0]);
    await h.pass(3000); // 3초가 지나도 못 받음 → 지금 말만 기기 목소리
    assert.equal(h.played.length, 0);
    assert.equal(h.spoken.length, 1);
    resolveFetch({ ok: true, json: async () => ({ files }) });
    await h.flush();
    h.api.say(chunks[1]);
    await h.flush();
    assert.equal(h.played[0].src, '/commute/voice/f1/abcdef123456.ogg');
    assert.equal(h.fetches, 1);
  } finally { h.close(); }
});

test('목소리 목록을 받다가 연결이 끊기면 다음 말에서 다시 받음', async () => {
  const h = harness({ files, fetchErrors: 1 });
  try {
    await h.flush(); // 처음 켤 때 한 번 실패
    h.api.say(chunks[0]);
    await h.flush();
    assert.equal(h.played[0].src, '/commute/voice/f1/123456abcdef.mp3');
    assert.equal(h.fetches, 2);
  } finally { h.close(); }
});

test('stopping while the manifest loads prevents late audio/TTS', async () => {
  let resolveFetch;
  const fetchPromise = new Promise((resolve) => { resolveFetch = resolve; });
  const h = harness({ fetchPromise });
  try {
    h.api.say(text);
    h.api.stop();
    resolveFetch({ ok: true, json: async () => ({ files }) });
    await h.flush();
    assert.equal(h.played.length, 0);
    assert.equal(h.spoken.length, 0);
  } finally { h.close(); }
});
