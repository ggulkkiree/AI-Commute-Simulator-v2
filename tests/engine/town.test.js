import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { TOWN_PLACES, TOWN_PROPS, standPoint, isFree, clearLine, findPath, placeNear, slide } from '../../src/engine/town.js';
import { JOB_CENTER_ID, JOB_TYPES, OW_JOBS } from '../../src/data/openWorld.js';
import { AVATAR_PARTS } from '../../src/engine/avatar.js';
import { createWorkTask, workReducer } from '../../src/engine/workTasks.js';

test('3D 마을: 집·취업센터·모든 일터가 있고, 문 앞에 설 수 있음', () => {
  const ids = TOWN_PLACES.map((p) => p.id);
  for (const id of ['home', JOB_CENTER_ID, ...OW_JOBS.map((j) => j.companyId), ...Object.values(JOB_TYPES).map((j) => j.companyId)]) assert.ok(ids.includes(id), id);
  for (const p of TOWN_PLACES) {
    const s = standPoint(p);
    assert.ok(isFree(s.x, s.z), p.id);
    assert.equal(placeNear(s), p.id);
  }
});

test('3D 마을: 어느 건물에서든 다른 모든 건물까지 막히지 않고 걸어감', () => {
  for (const a of TOWN_PLACES) for (const b of TOWN_PLACES) {
    if (a === b) continue;
    let cur = standPoint(a);
    const path = findPath(cur, standPoint(b));
    assert.ok(path.length, `${a.id} → ${b.id}`);
    for (const p of path) { assert.ok(clearLine(cur, p), `${a.id} → ${b.id}`); cur = p; }
    assert.deepEqual(cur, standPoint(b));
  }
});

test('3D 마을: 건물 속을 눌러도 갈 수 있는 자리까지 감, 화살표 키는 벽을 뚫지 않음', () => {
  const home = standPoint(TOWN_PLACES[0]);
  const end = findPath(home, { x: 0, z: 0 }).at(-1);
  assert.ok(isFree(end.x, end.z));
  let p = home;
  for (let i = 0; i < 400; i += 1) p = slide(p, 0, -0.1);
  assert.ok(isFree(p.x, p.z));
  assert.ok(p.z > TOWN_PLACES[0].z + 3);
});

test('3D 모형 파일에 필요한 모형이 모두 있음 (scripts/blender/build_town.py)', () => {
  const file = new URL('../../public/town/town.glb', import.meta.url);
  assert.ok(existsSync(file));
  const buf = readFileSync(file);
  const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
  const names = new Set(json.nodes.map((n) => n.name));
  const opts = (id) => AVATAR_PARTS.find((x) => x.id === id).options.map((o) => o.id);
  const need = [
    ...TOWN_PLACES.map((p) => `b_${p.id}`), ...TOWN_PROPS.map((p) => `p_${p.kind}`), 'p_arrow', 'p_cloud',
    'c_head', 'c_body', 'c_armL', 'c_armR', 'c_legL', 'c_legR',
    ...opts('hair').map((h) => `c_hair_${h}`), ...opts('glasses').filter((g) => g !== 'none').map((g) => `c_glasses_${g}`),
  ];
  for (const n of need) assert.ok(names.has(n), n);
});

for (const companyId of ['haessal-mart', 'pogeun-laundry']) {
  test(`${companyId}(sortByType): 세 수준 모두 같은 종류 칸에 넣어 끝까지, 틀린 칸은 알려 줌`, () => {
    for (const level of ['ga', 'na', 'da']) {
      let s = createWorkTask(companyId, { level, seed: 7 });
      const first = s.items[0];
      const wrong = s.slots.find((x) => x.id !== first.expectedSlotId);
      s = workReducer(s, { type: 'place', itemId: first.id, slotId: wrong.id });
      assert.equal(s.placed[first.id], undefined);
      assert.ok(s.events.some((e) => e.code === 'WRONG_TYPE')); // 다 수준은 바로 도움이 이어짐
      for (let guard = 0; s.phase !== 'done' && guard < 50; guard += 1) {
        const it = s.items.find((x) => s.placed[x.id] === undefined);
        assert.ok(s.slots.some((x) => x.id === it.expectedSlotId));
        s = workReducer(s, { type: 'place', itemId: it.id, slotId: it.expectedSlotId });
      }
      assert.equal(s.phase, 'done', level);
    }
  });
}

test('banjjak-clean(sequence): 청소 순서대로 끝까지, 음료 재료가 섞이지 않음', () => {
  for (const level of ['ga', 'na', 'da']) {
    let s = createWorkTask('banjjak-clean', { level, seed: 3 });
    for (let guard = 0; s.phase !== 'done' && guard < 50; guard += 1) {
      assert.ok(s.items.every((x) => x.icon), '청소 그림이 있음');
      const stepId = s.target.steps[s.target.stepIndex ?? 0];
      assert.ok(s.items.some((x) => x.id === stepId), stepId);
      s = workReducer(s, { type: 'pressStep', stepId });
    }
    assert.equal(s.phase, 'done', level);
  }
});
