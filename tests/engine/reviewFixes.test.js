// 코드 전체 검사(2026-12-24)에서 나온 오류가 다시 생기지 않게
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initCard, cardReducer, cardSummary, fromCard, initAlarm, alarmReducer } from '../../src/engine/homeE1.js';
import { cbmSeries } from '../../src/engine/cbm.js';
import { initBusStop, busStopReducer, restoreBusStop } from '../../src/engine/sceneMachines/busStop.js';
import { acceptOffer, applyDayResult, createDailyQuest, defaultOpenWorld, evaluateDay, normalizeOpenWorld } from '../../src/engine/openWorld.js';
import { weekPay } from '../../src/engine/workLife.js';
import { createWorkTask, workReducer } from '../../src/engine/workTasks.js';
import { createDefaultState, makeBackup, updateStudent } from '../../src/engine/records.js';
import { MAX_BACKUP_BYTES } from '../../src/storage/backup.js';
import { rideBetween } from '../../src/engine/cityWorld.js';
import { applyWorldCustom, world } from '../../src/data/index.js';
import { speechRateOf } from '../../src/data/supportLevels.js';
import { haessalDongRelocated, relocatedMap } from '../../src/data/world/maps/haessalDongRelocated.js';

const plan = { startTime: 540, leaveHome: 480, routineMinutes: 50, wakeUp: 430, arrivalBuffer: 10 };
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('출근 계획: 늦은 시각을 골랐던 것은 뒤에 이른 시각을 골라도 남음', () => {
  for (const method of ['A', 'B', 'C']) {
    let s = initCard({ plan, routine: [], method, level: 'ga', seed: 1 });
    if (method === 'B') for (let i = 0; i < s.slotOrder.length; i += 1) s = cardReducer(s, { type: 'PLACE_BLOCK', blockId: s.slotOrder[i], slotIndex: i });
    if (method === 'C') s = cardReducer(s, { type: 'SUBMIT_READ', busNumber: s.map.busNumber, minutes: s.correctTravel });
    const send = (off) => { s = cardReducer(s, { type: 'SUBMIT', leave: s.correctLeave == null ? undefined : s.correctLeave + off, wake: s.correctWake + off }); };
    send(30); send(-60); send(0);
    assert.equal(s.done, true, method);
    assert.deepEqual(fromCard(cardSummary(s)).errors.filter((e) => e.code.startsWith('CARD_WAKE')).map((e) => [e.grade, e.code]), [['critical', 'CARD_WAKE_LATE']], method);
  }
});

test('오픈월드 알람: 끈 채로 저장한 것은 시각을 물어본 것이 아님 → 틀린 시각은 한 번 되물음', () => {
  for (const level of ['ga', 'na', 'da']) {
    let s = { ...initAlarm({ correctWake: 420, plan, level, seed: 1, ow: true }), enabled: false };
    s = alarmReducer(alarmReducer(s, { type: 'SAVE' }), { type: 'SAVE' });
    assert.equal(s.revealed, false, `${level}: 꺼짐 때문에 맞출 시각이 보이지 않음`);
    s = alarmReducer(alarmReducer(s, { type: 'TOGGLE_ENABLED' }), { type: 'SET_TIME', minutes: 480 });
    s = alarmReducer(s, { type: 'SAVE' });
    assert.equal(s.done, false, `${level}: 처음 틀린 시각은 되물음`);
    s = alarmReducer(s, { type: 'SAVE' });
    assert.deepEqual([s.done, s.acceptedWrong, s.savedAlarm], [true, true, 480], `${level}: 두 번째는 그대로 저장`);
  }
});

test('CBM: 계속 100점이면 교수법이 아니라 목표를 올리라고 함', () => {
  const series = (totals) => totals.map((total, i) => ({ at: i + 1, targetId: 'INT', cbm: true, level: 1, total }));
  assert.equal(cbmSeries(series([50, 50, 50, 100, 100, 100, 100, 100, 100]), { goal: { total: 80, byIndex: 12 } }).decision.code, 'raise_goal');
  // 목표 회차가 지나도 목표선이 100점을 넘지 않음
  const long = cbmSeries(series([50, 50, 50, ...Array(13).fill(100)]), { goal: { total: 100, byIndex: 12 } });
  assert.notEqual(long.points.length, 0);
  assert.notEqual(cbmSeries(series([50, 50, 50, 60, 70, 100, 100, 100, 100]), { goal: { total: 100, byIndex: 4 } }).decision.code, 'change_teaching');
});

test('정류장: 도움은 버스마다 첫 칸부터, 이어하기 자료가 모자라면 처음부터', () => {
  const run = { plan: { atStop: 500 }, busQueue: [{ number: '310', arrivalMinute: 501, target: false }, { number: '200', arrivalMinute: 503, target: true }] };
  let s = initBusStop(run, { askAgain: false, revealAfterErrors: null });
  for (const a of [{ type: 'arrived' }, { type: 'hint' }, { type: 'hint' }]) s = busStopReducer(s, a);
  assert.equal(s.hintRung, 2);
  s = busStopReducer(busStopReducer(s, { type: 'choose', board: false }), { type: 'departed' });
  assert.deepEqual([s.phase, s.hintRung], ['approaching', 0]);
  assert.ok(restoreBusStop(JSON.parse(JSON.stringify(s))));
  assert.equal(restoreBusStop({ ...s, events: undefined }), null);
  assert.equal(restoreBusStop({ ...s, clock: null }), null);
});

const offer = { id: 'o', companyId: 'blue-library', jobType: 'library', tier: 'mid', wage: 10800, startTime: '09:00', receivedDay: 5, transfer: true };
const worker = (over = {}) => normalizeOpenWorld({
  ...defaultOpenWorld(), day: 8, savings: 1000, offers: [offer],
  job: { companyId: 'sunshine-bakery', jobType: 'packing', rank: 2, wage: 10500, startTime: '09:00', hiredDay: 1, days: 8, week: [6, 7, 8].map((day) => ({ day, onTime: true, lateMin: 0, workedHours: 4, workAcc: 90 })) },
  ...over,
});

test('회사를 옮겨도 그 주에 일한 날의 돈은 받음', () => {
  const ow = worker();
  const next = acceptOffer(ow, 'o');
  assert.equal(next.job.companyId, 'blue-library');
  assert.equal(next.savings, 1000 + weekPay(ow.job.week, ow.job.wage).pay);
  assert.ok(next.savings > 100000);
});

test('일을 그만두게 되면 남은 이직 제안은 보통 취업 제안이 됨', () => {
  const ow = worker({ strikes: 2 });
  const quest = createDailyQuest({ studentId: 's01', ow, companies: world.companies });
  const r = applyDayResult(ow, quest, evaluateDay({ quest, arrival: 9 * 60 + 20, work: { wrongPlacements: 0, completedRounds: 2, rounds: 2 } }));
  assert.ok(r.fired);
  assert.equal(r.ow.job, null);
  assert.deepEqual(r.ow.offers.map((x) => [x.id, x.transfer]), [['o', false]]);
});

test('다 수준이 일하기에서 틀리면 마지막 일은 reveal → 화면은 그때도 안내를 말함', () => {
  let s = createWorkTask('green-logistics', { level: 'da', seed: 1 });
  const it = s.items[0];
  s = workReducer(s, { type: 'place', itemId: it.id, slotId: it.expectedSlotId === 'normal' ? 'check' : 'normal' });
  assert.equal(s.events.at(-1).type, 'reveal');
  assert.match(read('src/scenes/work/WorkplaceScenes.jsx'), /\['error', 'reveal'\]\.includes\(last\?\.type\)/);
});

test('이 앱이 만든 백업은 저장소가 가득 차 있어도 다시 열 수 있음', () => {
  const s = createDefaultState(0);
  const full = 5_000_000; // 저장소 한도 (글자 수)
  s.records = [{ studentId: 's01', at: 1, note: '가'.repeat(full - JSON.stringify(s).length) }];
  assert.ok(Buffer.byteLength(JSON.stringify(makeBackup(s))) <= MAX_BACKUP_BYTES);
  assert.doesNotMatch(read('src/storage/backup.js'), /makeBackup\([^)]*\)[^;]*null, 2/);
});

test('선생님이 고친 버스 번호·정류장 이름은 마을 버스에도 나옴', () => {
  assert.equal(rideBetween('haessal-dong', 'bakery-street').number, '200');
  applyWorldCustom({ routes: { r200: { number: '777' } }, stops: { 'bakery-front-a': { name: '빵집 앞' } } });
  try {
    const ride = rideBetween('haessal-dong', 'bakery-street');
    assert.deepEqual([ride.routeId, ride.number, ride.stops.at(-1).name], ['r200', '777', '빵집 앞']);
  } finally { applyWorldCustom(null); }
  assert.equal(rideBetween('haessal-dong', 'bakery-street').number, '200');
});

test('음성 속도: 정하지 않았으면 지원 수준, 정했으면 1.00도 그대로', () => {
  let s = createDefaultState(0);
  const da = () => s.students.find((x) => x.id === 's04');
  assert.equal(speechRateOf(da()), 0.85);
  s = updateStudent(s, 's04', { sensory: { speechRate: 1, speechRateSet: true } });
  assert.equal(speechRateOf(da()), 1);
  assert.equal(speechRateOf({ level: 'da', sensory: { speechRate: 0.75 } }), 0.75, '예전에 정해 둔 값도 그대로');
  assert.equal(speechRateOf(null), 1);
});

test('옮겨진 정류장: 원래 정류장도 지도에 있고, 임시 정류장 이름을 바꾸면 안내문도 바뀜', () => {
  const { places, nodes } = haessalDongRelocated;
  assert.equal(nodes.find((n) => n.id === places.closedStops['home-front-a']).notice.includes('햇살동주민센터'), true);
  assert.equal(relocatedMap('햇살동주민센터'), haessalDongRelocated);
  const map = relocatedMap('우리구청');
  assert.match(map.nodes.find((n) => n.notice).notice, /우리구청 앞/);
  assert.ok(map.buildings.some((b) => b.name === '우리구청') && !map.buildings.some((b) => b.name === '햇살동주민센터'));
});
