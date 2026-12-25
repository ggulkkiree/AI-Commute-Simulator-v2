// 거리의 실제 크기 (선생님 2026-12-25: '버스가 차선을 밟고 다니거나 차선보다 더 넓어')
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUS, CARS, EDGE, FRONT, LANE, LINE, roadOf, STOP, ZEBRA, zebraBars } from '../../src/engine/realSize.js';

/** 모형 파일(glb)에서 그 부품들의 실제 크기 [너비, 길이] */
function sizeOf(file, names, wide, long) {
  const b = readFileSync(new URL(`../../public/models/${file}`, import.meta.url)); const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')); const min = [9, 9, 9]; const max = [-9, -9, -9];
  for (const n of j.nodes.filter((x) => names.includes(x.name))) for (const p of j.meshes[n.mesh].primitives) { const a = j.accessors[p.attributes.POSITION]; for (let k = 0; k < 3; k += 1) { const t = n.translation?.[k] ?? 0; min[k] = Math.min(min[k], a.min[k] + t); max[k] = Math.max(max[k], a.max[k] + t); } }
  return [max[wide] - min[wide], max[long] - min[long]];
}

test('숫자는 블렌더 모형의 실제 크기와 같다', () => {
  const [mirrors, length] = sizeOf('bus.glb', ['body'], 0, 2);
  assert.ok(Math.abs(mirrors - BUS.mirrors) < .02 && Math.abs(length - BUS.length) < .15, `버스 ${mirrors.toFixed(2)} × ${length.toFixed(2)}`);
  for (const [kind, size] of Object.entries(CARS)) { const [w, l] = sizeOf('cars.glb', [kind], 2, 0); assert.ok(Math.abs(l - size.length) < .02 && w >= size.width && w - size.width < .32, `${kind} ${w.toFixed(2)} × ${l.toFixed(2)}`); } // 모형의 너비에는 거울이 들어 있음
});

test('버스와 모든 차는 제 차로 안에 들어가고 양옆이 남는다 (거울까지)', () => {
  for (const lanes of [2, 4]) {
    const r = roadOf(lanes); const marks = [...r.edges, ...r.dashes, ...r.center];
    assert.equal(r.lanes.length, lanes); assert.equal(r.lanes.filter((l) => l.dir > 0).length, lanes / 2);
    for (const l of r.lanes) {
      const room = Math.min(...marks.map((m) => Math.abs(m - l.at) - LINE / 2));
      assert.ok(room - BUS.width / 2 >= .15, `${lanes}차로: 버스 옆이 ${(room - BUS.width / 2).toFixed(2)}m`); assert.ok(room - BUS.mirrors / 2 >= 0, `${lanes}차로: 버스 거울이 차선을 넘음`);
      for (const c of Object.values(CARS)) assert.ok(room - c.width / 2 >= .4);
      assert.ok(Math.abs(l.at) + LANE / 2 <= r.half - EDGE + 1e-9, '차로가 길 밖으로 나감');
    }
  }
  assert.ok(LANE >= 3 && LANE <= 3.5);
});

test('정류장에 선 버스: 연석을 넘지 않고, 옆 차로도 밟지 않는다', () => {
  assert.ok(STOP.gap - (BUS.mirrors - BUS.width) / 2 > 0, '거울이 인도 위로 나옴');
  assert.ok(STOP.gap + BUS.width < EDGE + LANE - .3, '옆 차로를 밟음'); assert.ok(STOP.gap <= .5, '연석에서 너무 멂');
});

test('횡단보도의 흰 줄은 길 안에 고르게 놓인다', () => {
  for (const w of [roadOf(2).width, roadOf(4).width]) { const bars = zebraBars(w); assert.ok(bars[0] >= .3 && Math.abs(bars[0] - (w - bars.at(-1) - ZEBRA.bar)) < 1e-9 && bars.length >= Math.floor(w) - 1, `${w}m ${bars}`); }
});

test('건물은 문이 사람 키보다 큰 실제 크기', () => { for (const [n, w] of Object.entries(FRONT)) assert.ok(w >= 6 && w <= 20, n); });
