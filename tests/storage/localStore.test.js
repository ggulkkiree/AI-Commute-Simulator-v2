import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultState, makeBackup } from '../../src/engine/records.js';
import { readBackupFile, MAX_BACKUP_BYTES } from '../../src/storage/backup.js';

const KEY = 'haessal-v3';
const PREFIX = `${KEY}-corrupt-`;

class Storage {
  data = new Map();
  fail = () => false;
  get length() { return this.data.size; }
  key(i) { return [...this.data.keys()][i] ?? null; }
  getItem(key) { return this.data.get(key) ?? null; }
  setItem(key, value) {
    if (this.fail(key)) throw new Error('quota');
    this.data.set(key, String(value));
  }
  removeItem(key) { this.data.delete(key); }
}

let moduleId = 0;
async function setup(t) {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const ls = new Storage();
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: ls } });
  t.after(() => old ? Object.defineProperty(globalThis, 'window', old) : delete globalThis.window);
  const store = await import(`../../src/storage/localStore.js?test=${moduleId++}`);
  return { ls, store };
}

test('oversized backups are rejected before reading or parsing; exactly 5 MB is accepted', async () => {
  let reads = 0;
  const text = async () => { reads++; return JSON.stringify(makeBackup(createDefaultState())); };
  const result = await readBackupFile({ size: MAX_BACKUP_BYTES + 1, text });
  assert.equal(result.ok, false);
  assert.match(result.reason, /5 MB/);
  assert.equal(reads, 0);
  assert.equal((await readBackupFile({ size: MAX_BACKUP_BYTES, text })).ok, true);
  assert.equal(reads, 1);
  assert.equal((await readBackupFile({ size: 1, text: async () => '{' })).ok, false);
});

test('a corrupt JSON copy is saved verbatim before default state can overwrite it', async (t) => {
  const { ls, store } = await setup(t);
  for (const raw of ['{"unfinished":', '']) {
    ls.setItem(KEY, raw);
    const result = await store.loadState(100);
    assert.ok(result.corruptKey?.startsWith(PREFIX));
    assert.equal(ls.getItem(result.corruptKey), raw);
    assert.equal(ls.getItem(KEY), raw);
    assert.equal(result.state.students.length, 5);
    assert.match(store.lastLoadProblem().reason, /원본/);
    assert.ok(result.problems.length > 0);
    assert.equal((await store.saveState(result.state)).ok, true);
    assert.equal(ls.getItem(result.corruptKey), raw);
  }
});

test('when migration throws, the original JSON is archived and defaults are returned', async (t) => {
  const { ls, store } = await setup(t);
  const raw = JSON.stringify({ schemaVersion: 0, settings: {}, students: [null] });
  ls.setItem(KEY, raw);
  const result = await store.loadState(123);
  assert.equal(ls.getItem(result.corruptKey), raw);
  assert.equal(result.state.students.length, 5);
});

test('corrupt copies retain the two newest keys without touching unrelated storage', async (t) => {
  const { ls, store } = await setup(t);
  ls.setItem('other-app', 'keep');
  ls.setItem(`${PREFIX}1`, 'oldest');
  ls.setItem(`${PREFIX}2`, 'older');
  ls.setItem(KEY, '{new');
  const result = await store.loadState(3);
  assert.equal(result.corruptKey, `${PREFIX}3`);
  assert.equal(ls.getItem(`${PREFIX}1`), null);
  assert.equal(ls.getItem(`${PREFIX}2`), 'older');
  assert.equal(ls.getItem('other-app'), 'keep');
  assert.equal([...ls.data.keys()].filter((k) => k.startsWith(PREFIX)).length, 2);
});

test('failure to archive corruption blocks overwriting the main key until a copy succeeds', async (t) => {
  const { ls, store } = await setup(t);
  const raw = '{original';
  ls.setItem(KEY, raw);
  ls.fail = (key) => key.startsWith(PREFIX);
  const result = await store.loadState(1);
  assert.equal(result.persistent, false);
  assert.equal(result.corruptKey, null);
  assert.ok(store.lastLoadProblem());
  assert.deepEqual(await store.saveState(result.state), { ok: false, persistent: false });
  assert.equal(ls.getItem(KEY), raw);
  ls.fail = () => false;
  assert.equal((await store.saveState(result.state)).ok, true);
  assert.equal(ls.getItem(store.lastLoadProblem().corruptKey), raw);
});

test('snapshot is a single overwritten slot with savedAt and can be read after reload', async (t) => {
  const { ls, store } = await setup(t);
  const state = createDefaultState();
  assert.equal(store.hasBeforeRestore(), false);
  assert.equal(store.readBeforeRestore(), null);
  assert.equal(store.saveBeforeRestore(state, 100), true);
  const changed = { ...state, students: state.students.slice(1) };
  assert.equal(store.saveBeforeRestore(changed, 200), true);
  assert.equal(store.hasBeforeRestore(), true);
  assert.equal(ls.length, 1);
  const saved = JSON.parse(ls.getItem(`${KEY}-before-restore`));
  assert.deepEqual(saved, { state: changed, savedAt: 200 });
  const reloaded = await import(`../../src/storage/localStore.js?test=${moduleId++}`);
  assert.equal(reloaded.readBeforeRestore().savedAt, 200);
  assert.equal(reloaded.readBeforeRestore().state.students.length, 4);
});

test('snapshot quota failures return false and retain the preceding snapshot; malformed copies are ignored', async (t) => {
  const { ls, store } = await setup(t);
  const state = createDefaultState();
  store.saveBeforeRestore(state, 100);
  ls.fail = () => true;
  assert.equal(store.saveBeforeRestore({ ...state, students: [] }, 200), false);
  assert.equal(store.readBeforeRestore().savedAt, 100);
  ls.fail = () => false;
  for (const raw of ['{broken', JSON.stringify({ state: [], savedAt: 1 }), JSON.stringify({ state })]) {
    ls.setItem(`${KEY}-before-restore`, raw);
    assert.equal(store.readBeforeRestore(), null);
    assert.equal(store.hasBeforeRestore(), false);
  }
});

test('save failure and unavailable localStorage return persistent=false while keeping state in memory', async (t) => {
  const { ls, store } = await setup(t);
  ls.fail = () => true;
  const state = createDefaultState();
  assert.deepEqual(await store.saveState(state), { ok: false, persistent: false });
  Object.defineProperty(globalThis, 'window', { configurable: true, get() { throw new Error('denied'); } });
  assert.equal(store.saveBeforeRestore(state), false);
  assert.equal(store.hasBeforeRestore(), false);
  const loaded = await store.loadState();
  assert.equal(loaded.persistent, false);
  assert.equal(loaded.state.students.length, state.students.length);
  assert.equal((await store.saveState(state)).ok, false);
});
