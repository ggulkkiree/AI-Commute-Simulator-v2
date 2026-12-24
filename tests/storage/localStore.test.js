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

test('oversized backups are rejected before reading or parsing; exactly the limit is accepted', async () => {
  let reads = 0;
  const text = async () => { reads++; return JSON.stringify(makeBackup(createDefaultState())); };
  const result = await readBackupFile({ size: MAX_BACKUP_BYTES + 1, text });
  assert.equal(result.ok, false);
  assert.match(result.reason, /20 MB/);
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

test('unwritable storage is detected on load (write test), before any save is attempted', async (t) => {
  const { ls, store } = await setup(t);
  ls.fail = () => true; // 읽기는 되지만 쓰기는 안 됨 (개인정보 보호 모드·용량 가득)
  const result = await store.loadState(1);
  assert.equal(result.persistent, false);
  assert.equal(store.storageStatus().persistent, false);
  assert.equal(ls.getItem('__haessal_test__'), null);
  ls.fail = () => false;
  const ok = await (await setup(t)).store.loadState(1);
  assert.equal(ok.persistent, true);
});

test('when the corrupt copy cannot be archived, one retry at save; then the new state is saved and the raw kept in memory', async (t) => {
  const { ls, store } = await setup(t);
  const raw = '{original';
  ls.setItem(KEY, raw);
  ls.fail = (key) => key.startsWith(PREFIX);
  const result = await store.loadState(1);
  assert.equal(result.persistent, false);
  assert.equal(result.corruptKey, null);
  assert.ok(store.lastLoadProblem());
  // 저장을 영영 막지 않음: 다시 보관해 보고 안 되면 새 상태를 저장
  assert.equal((await store.saveState(result.state)).ok, true);
  assert.notEqual(ls.getItem(KEY), raw);
  assert.equal(store.lastLoadProblem().corruptLost, true);
  assert.equal(store.lastLoadProblem().corruptKey, null);
  const copies = store.listCorruptCopies();
  assert.equal(copies.length, 1);
  assert.equal(copies[0].inMemory, true);
  assert.equal(store.readCorruptCopy(copies[0].key), raw);
  assert.equal([...ls.data.keys()].filter((k) => k.startsWith(PREFIX)).length, 0);
});

test('if the main write also fails, the raw stays protected and is archived once space frees up', async (t) => {
  const { ls, store } = await setup(t);
  const raw = '{original';
  ls.setItem(KEY, raw);
  ls.fail = () => true;
  const result = await store.loadState(1);
  assert.deepEqual(await store.saveState(result.state), { ok: false, persistent: false });
  assert.equal(ls.getItem(KEY), raw);
  ls.fail = () => false;
  assert.equal((await store.saveState(result.state)).ok, true);
  assert.equal(ls.getItem(store.lastLoadProblem().corruptKey), raw);
  assert.equal(store.lastLoadProblem().corruptLost, undefined);
});

test('archiving a new corrupt copy drops older corrupt copies first when space is short', async (t) => {
  const { ls, store } = await setup(t);
  ls.setItem(`${PREFIX}1`, 'old-a');
  ls.setItem(`${PREFIX}2`, 'old-b');
  ls.setItem(KEY, '{newest');
  // 예전 사본이 남아 있으면 새 사본을 쓸 공간이 없음
  ls.fail = (key) => key.startsWith(PREFIX) && [...ls.data.keys()].some((k) => k.startsWith(PREFIX));
  const result = await store.loadState(5);
  assert.equal(result.corruptKey, `${PREFIX}5`);
  assert.equal(ls.getItem(`${PREFIX}5`), '{newest');
  assert.deepEqual([...ls.data.keys()].filter((k) => k.startsWith(PREFIX)), [`${PREFIX}5`]);
});

test('corrupt copies can be listed, read verbatim and removed (including the in-memory one)', async (t) => {
  const { ls, store } = await setup(t);
  ls.setItem(KEY, '{bad');
  const result = await store.loadState(10);
  assert.equal(store.listCorruptCopies().length, 1);
  assert.equal(store.listCorruptCopies()[0].savedAt, 10);
  assert.equal(store.readCorruptCopy(result.corruptKey), '{bad');
  assert.equal(store.readCorruptCopy('other-key'), null);
  assert.equal(store.removeCorruptCopies(), 1);
  assert.equal(store.listCorruptCopies().length, 0);
  assert.equal(store.lastLoadProblem().corruptKey, null);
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

test('snapshot quota failures return false and remove the older snapshot (no stale undo); malformed copies are ignored', async (t) => {
  const { ls, store } = await setup(t);
  const state = createDefaultState();
  store.saveBeforeRestore(state, 100);
  ls.fail = () => true;
  assert.equal(store.saveBeforeRestore({ ...state, students: [] }, 200), false);
  assert.equal(store.readBeforeRestore(), null);
  assert.equal(store.hasBeforeRestore(), false);
  assert.equal(ls.getItem(`${KEY}-before-restore`), null);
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

test('removing students scrubs them (by id or nickname) and their records from the before-restore copy and deletes corrupt copies', async (t) => {
  const { ls, store } = await setup(t);
  const base = createDefaultState();
  const copy = {
    ...base,
    students: base.students.map((s) => (s.id === 's03' ? { ...s, id: 'other-device-id' } : s)),
    records: [{ studentId: 's01', at: 1 }, { studentId: 'other-device-id', at: 2 }, { studentId: 's02', at: 3 }],
  };
  store.saveBeforeRestore(copy, 50);
  ls.setItem(`${PREFIX}7`, '{graduate data');
  const graduates = base.students.filter((s) => ['s01', 's03'].includes(s.id)); // s03은 사본에서 id가 달라도 같은 별명
  const r = store.scrubRemovedStudents(graduates);
  assert.deepEqual(r, { beforeRestore: 'scrubbed', corruptRemoved: 1 });
  const saved = JSON.parse(ls.getItem(`${KEY}-before-restore`));
  assert.equal(saved.savedAt, 50);
  assert.deepEqual(saved.state.students.map((s) => s.id), ['s02', 's04', 's05']);
  assert.deepEqual(saved.state.records, [{ studentId: 's02', at: 3 }]);
  assert.equal(ls.getItem(`${PREFIX}7`), null);
  assert.equal(store.readBeforeRestore().state.students.length, 3);
});

test('scrub removes the whole before-restore copy when no student would remain or it cannot be rewritten; no-op when absent', async (t) => {
  const { ls, store } = await setup(t);
  const base = createDefaultState();
  assert.deepEqual(store.scrubRemovedStudents(base.students.slice(0, 1)), { beforeRestore: 'none', corruptRemoved: 0 });
  store.saveBeforeRestore({ ...base, students: base.students.slice(0, 1) }, 10);
  assert.equal(store.scrubRemovedStudents(base.students.slice(0, 1)).beforeRestore, 'removed');
  assert.equal(ls.getItem(`${KEY}-before-restore`), null);
  store.saveBeforeRestore(base, 20);
  ls.fail = (key) => key === `${KEY}-before-restore`;
  assert.equal(store.scrubRemovedStudents(base.students.slice(0, 1)).beforeRestore, 'removed');
  assert.equal(ls.getItem(`${KEY}-before-restore`), null);
  ls.fail = () => false;
  store.saveBeforeRestore(base, 30);
  assert.equal(store.scrubRemovedStudents([{ id: 'nobody', nickname: '없는 학생' }]).beforeRestore, 'none');
  assert.equal(store.readBeforeRestore().savedAt, 30);
  ls.setItem(`${KEY}-before-restore`, '{broken');
  assert.equal(store.scrubRemovedStudents(base.students.slice(0, 1)).beforeRestore, 'removed');
  assert.equal(ls.getItem(`${KEY}-before-restore`), null);
});