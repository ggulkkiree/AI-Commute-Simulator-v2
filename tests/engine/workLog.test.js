import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_WORK_LOG, normalizeWorkLog, workEntry, workLogByCompany } from '../../src/engine/workLog.js';
import { defaultOpenWorld, normalizeOpenWorld, recordWork, applyDayResult, createDailyQuest, evaluateDay } from '../../src/engine/openWorld.js';
import { workLogToCsv } from '../../src/engine/cbm.js';
import { companies } from '../../src/data/world/companies.js';

const sm = (x = {}) => ({ wrongPlacements: 1, hintsUsed: 1, hintAsks: 2, revealed: 1, durationSec: 20, ...x });
const AT = Date.UTC(2026, 11, 22, 3, 5); // 한국 12:05

test('일 기록: 한 번 할 때마다 한 줄, 기술·신뢰도·제안은 그대로', () => {
  const ow = { ...defaultOpenWorld(), day: 4 };
  const r = recordWork(ow, { at: AT, where: 'try', companyId: 'haessal-mart', support: 'na', summary: sm(), acc: 90 });
  assert.deepEqual(r.workLog, [{ at: AT, day: 4, where: 'try', companyId: 'haessal-mart', support: 'na', acc: 90, wrong: 1, hints: 3, shown: 1, sec: 20, done: true }]);
  assert.deepEqual({ ...r, workLog: [] }, normalizeOpenWorld(ow));
});

test('일 기록: 중간에 그만두면 정확도 없이, 시간 제한이 없으면 시간 없이', () => {
  const e = workEntry({ at: AT, day: 1, where: 'try', companyId: 'x', support: 'da', summary: sm({ durationSec: 0 }), acc: 50, done: false });
  assert.deepEqual([e.acc, e.sec, e.done], [null, null, false]);
});

test('일 기록: 옛 저장값·망가진 값은 빼고, 최근 것만 남김', () => {
  assert.deepEqual(normalizeOpenWorld({ day: 2 }).workLog, []);
  assert.deepEqual(normalizeWorkLog([null, 3, { where: 'try' }, { where: 'nope', companyId: 'x' }, { where: 'toString', companyId: 'x' }]), []);
  const many = normalizeWorkLog(Array.from({ length: MAX_WORK_LOG + 5 }, (_, i) => ({ at: i, where: 'work', companyId: 'x' })));
  assert.equal(many.length, MAX_WORK_LOG);
  assert.equal(many[0].at, 5);
});

test('일 기록: 하루 정산을 해도 지워지지 않음', () => {
  const ow = recordWork({ ...defaultOpenWorld(), day: 1 }, { at: AT, where: 'center', companyId: 'haessal-mart', support: 'na', summary: sm(), acc: 90 });
  const quest = createDailyQuest({ studentId: 's', ow, companies });
  const applied = applyDayResult(ow, quest, evaluateDay({ quest, arrival: 540, work: { wrongPlacements: 0, completedRounds: 1, rounds: 1 } }));
  assert.equal(applied.ow.workLog.length, 1);
});

test('일마다 모아 보기: 처음·요즘 정확도, 도움 없이 끝낸 횟수 (구두 면접은 뺌)', () => {
  const mk = (acc, o = {}) => ({ at: 1, where: 'try', companyId: 'haessal-mart', acc, wrong: 0, hints: 0, shown: 0, done: true, ...o });
  const log = normalizeWorkLog([mk(50, { hints: 2 }), mk(70), mk(90), mk(100), mk(null, { done: false }), { at: 1, where: 'interview', companyId: 'haessal-mart', acc: 80, done: true }]);
  assert.deepEqual(workLogByCompany(log), [{ companyId: 'haessal-mart', count: 5, finished: 4, first: 50, recent: 87, alone: 3 }]);
});

test('일 기록 엑셀: 한국 시각·한글, 수식으로 읽힐 이름은 막음', () => {
  const ow = recordWork(defaultOpenWorld(), { at: AT, where: 'try', companyId: 'haessal-mart', support: 'na', summary: sm(), acc: 90 });
  const [head, row] = workLogToCsv(ow.workLog, { studentName: '=1+1', companyName: () => '햇살 마트' }).slice(1).split('\r\n');
  assert.equal(head.split(',').length, row.split(',').length);
  assert.ok(row.startsWith("2026-12-22,12:05,'=1+1,"), row);
  assert.ok(row.includes('햇살 마트,일 해 보기,90,1,3,1,20,O'), row);
});
