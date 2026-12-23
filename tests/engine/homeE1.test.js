import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initCard, cardReducer, cardSummary, makeWakeOptions,
  initAlarm, alarmReducer, alarmSummary,
  initBag, bagReducer, bagSummary, makeBagItems,
  fromCard, fromAlarm, fromBag, fmt,
} from '../../src/engine/homeE1.js';

const PLAN = {
  startTime: 570, leaveHome: 480, atStop: 490, busArrival: 500,
  routineMinutes: 47, arrivalBuffer: 10, busNumber: '200', headsign: '중앙역',
};

const ITEMS = [
  { id: 'transit-card', name: '교통카드', imageKey: 'transit' },
  { id: 'phone', name: '휴대폰', imageKey: 'phone' },
  { id: 'umbrella', name: '우산', imageKey: 'umbrella' },
  { id: 'mask', name: '마스크', imageKey: 'mask' },
  { id: 'coat', name: '겉옷', imageKey: 'coat' },
  { id: 'fan', name: '손선풍기', imageKey: 'fan' },
  { id: 'water', name: '물병', imageKey: 'water' },
  { id: 'boots', name: '장화', imageKey: 'boots', neutral: true },
  { id: 'name-tag', name: '이름표', imageKey: 'nametag' },
  { id: 'apron', name: '앞치마', imageKey: 'apron' },
  { id: 'work-gloves', name: '작업 장갑', imageKey: 'gloves' },
  { id: 'game', name: '게임기', imageKey: 'game', distractor: true },
  { id: 'snack', name: '과자', imageKey: 'snack', distractor: true },
  { id: 'pillow', name: '베개', imageKey: 'pillow', distractor: true },
  { id: 'doll', name: '인형', imageKey: 'doll', distractor: true },
];

const BAKERY = { id: 'bakery', name: '햇살 베이커리', requiredItems: ['name-tag', 'apron'], extraItems: [] };
const CAFE = { id: 'cafe', name: '별빛 카페', requiredItems: [], extraItems: [] };
const RAIN = { id: 'rain', name: '비', effects: [{ type: 'requireItem', itemIds: ['umbrella'], mode: 'all' }] };
const HOT = { id: 'hot', name: '더움', effects: [{ type: 'requireItem', itemIds: ['water', 'fan'], mode: 'any' }] };

test('1. fmt 시각 변환 확인', () => {
  assert.equal(fmt(570), '9:30');
  assert.equal(fmt(430), '7:10');
  assert.equal(fmt(0), '0:00');
  assert.equal(fmt(-5), '23:55');
});

test('2. card 방식 A: 5분 내림 계산 및 정상 통과', () => {
  let s = initCard({ plan: PLAN, method: 'A', level: 'ga', seed: 7 });
  assert.equal(s.correctWake, 430); // 480 - 47 = 433 → 430(7:10)
  s = cardReducer(s, { type: 'SELECT_WAKE', wake: 430 });
  s = cardReducer(s, { type: 'SUBMIT' });
  const sum = cardSummary(s);
  assert.equal(sum.done, true);
  assert.equal(sum.correctWakeText, '7:10');
  assert.deepEqual(fromCard(sum).errors, []);
});

test('3. makeWakeOptions: 지원 수준별 보기 개수와 시드 재현성', () => {
  const ga1 = makeWakeOptions({ correctWake: 430, leaveHome: 480, startTime: 570, routineMinutes: 47, level: 'ga', seed: 42 });
  const ga2 = makeWakeOptions({ correctWake: 430, leaveHome: 480, startTime: 570, routineMinutes: 47, level: 'ga', seed: 42 });
  const na = makeWakeOptions({ correctWake: 430, leaveHome: 480, startTime: 570, routineMinutes: 47, level: 'na', seed: 42 });
  const da = makeWakeOptions({ correctWake: 430, leaveHome: 480, startTime: 570, routineMinutes: 47, level: 'da', seed: 42 });
  assert.deepEqual(ga1, ga2);
  assert.equal(ga1.length, 4);
  assert.equal(na.length, 3);
  assert.equal(da.length, 2);
  assert.ok(da.includes(430) && da.includes(480)); // 다 수준 1순위 오답=나갈 시각
});

test('4. card 방식 A: 고른 뒤에 고친 것은 가 수준이 혼자 고쳐도 실수로 셈, 나 수준은 되묻기·노출', () => {
  let ga = initCard({ plan: PLAN, method: 'A', level: 'ga', seed: 1 });
  ga = cardReducer(ga, { type: 'SUBMIT', wake: 480 }); // 오답
  ga = cardReducer(ga, { type: 'SUBMIT', wake: 430 }); // 혼자 고침
  const gaScore = fromCard(cardSummary(ga));
  assert.equal(gaScore.errors[0].grade, 'critical');
  assert.equal(gaScore.errors[0].code, 'CARD_WAKE_LATE');
  assert.equal(gaScore.help.hints, 0);

  let na = initCard({ plan: PLAN, method: 'A', level: 'na', seed: 1 });
  na = cardReducer(na, { type: 'SUBMIT', wake: 480 }); // 1차 오답 → hints=1
  assert.equal(na.hints, 1);
  assert.equal(na.revealed, false);
  na = cardReducer(na, { type: 'SUBMIT', wake: 570 }); // 2차 오답 → 아직 되묻기 (도움 사다리)
  assert.equal(na.revealed, false);
  na = cardReducer(na, { type: 'SUBMIT', wake: 480 }); // 3차 오답 → revealed=true
  assert.equal(na.revealed, true);
  na = cardReducer(na, { type: 'SUBMIT', wake: 430 });
  const naScore = fromCard(cardSummary(na));
  assert.equal(naScore.errors[0].grade, 'critical');
  assert.equal(naScore.errors[0].code, 'CARD_WAKE_LATE');
  assert.equal(naScore.help.revealed, true);
});

test('5. card 방식 B: 타임라인 블록(가 4블록 유연 순서·방해 블록, 다 3블록)', () => {
  let ga = initCard({ plan: PLAN, method: 'B', level: 'ga', seed: 3 });
  ga = cardReducer(ga, { type: 'PLACE_BLOCK', blockId: 'tv', slotIndex: 0 }); // 방해 블록 오답
  assert.equal(ga.blockMisplacements, 1);
  ga = cardReducer(ga, { type: 'PLACE_BLOCK', blockId: 'prep', slotIndex: 0 });
  ga = cardReducer(ga, { type: 'PLACE_BLOCK', blockId: 'bus', slotIndex: 1 }); // walk↔bus 교환 허용
  ga = cardReducer(ga, { type: 'PLACE_BLOCK', blockId: 'walk', slotIndex: 2 });
  ga = cardReducer(ga, { type: 'PLACE_BLOCK', blockId: 'buffer', slotIndex: 3 });
  assert.equal(ga.timelineReady, true);
  ga = cardReducer(ga, { type: 'CONFIRM_TIMELINE' });
  assert.equal(cardSummary(ga).selfCorrected, true);

  let da = initCard({ plan: PLAN, method: 'B', level: 'da', seed: 3 });
  assert.equal(da.slotOrder.length, 3);
  da = cardReducer(da, { type: 'PLACE_BLOCK', blockId: 'prep', slotIndex: 0 });
  da = cardReducer(da, { type: 'PLACE_BLOCK', blockId: 'move', slotIndex: 1 });
  da = cardReducer(da, { type: 'PLACE_BLOCK', blockId: 'buffer', slotIndex: 2 });
  da = cardReducer(da, { type: 'CONFIRM_TIMELINE' });
  assert.equal(da.done, true);
});

test('6. card 방식 C: 지도 앱 정보 읽기 오답 후 수정 및 출발 시각 통과', () => {
  const mapInfo = { walkMinutes: 10, busMinutes: 30, busNumber: '200', headsign: '중앙역' };
  let s = initCard({ plan: PLAN, method: 'C', level: 'na', seed: 5, mapInfo });
  assert.equal(s.correctLeave, 520); // 570 - 10 - 40
  s = cardReducer(s, { type: 'SUBMIT_READ', busNumber: '305', minutes: 40 }); // 1차 오답
  assert.equal(s.hints, 1);
  assert.equal(s.step, 'read');
  s = cardReducer(s, { type: 'SUBMIT_READ', busNumber: '200', minutes: 40 }); // 통과 → time 단계
  assert.equal(s.step, 'time');
  s = cardReducer(s, { type: 'SELECT_LEAVE', leave: 520 });
  s = cardReducer(s, { type: 'SUBMIT' });
  const score = fromCard(cardSummary(s));
  assert.equal(s.done, true);
  assert.equal(score.errors[0].code, 'CARD_MAP_READ_FAIL');
  assert.equal(score.help.hints, 1);
});

test('7. alarm: 정확 일치 및 -5분 허용 통과', () => {
  let s1 = initAlarm({ correctWake: 430, level: 'ga', seed: 10 });
  s1 = alarmReducer(s1, { type: 'SET_ENABLED', enabled: true });
  s1 = alarmReducer(s1, { type: 'SET_TIME', minutes: 430 });
  s1 = alarmReducer(s1, { type: 'SAVE' });
  assert.equal(s1.done, true);
  assert.deepEqual(fromAlarm(alarmSummary(s1)).errors, []);

  let s2 = initAlarm({ correctWake: 430, level: 'ga', seed: 10 });
  s2 = alarmReducer(s2, { type: 'SET_ENABLED', enabled: true });
  s2 = alarmReducer(s2, { type: 'SET_TIME', minutes: 425 }); // -5분 허용
  s2 = alarmReducer(s2, { type: 'SAVE' });
  const score = fromAlarm(alarmSummary(s2));
  assert.equal(s2.done, true);
  assert.equal(score.errors[0].grade, 'allowed');
  assert.equal(score.errors[0].code, 'ALARM_EARLY_5M');
});

test('8. alarm: 11→12시 전환 시 오전/오후 유지 및 꺼짐·오전오후·지각 오답 판정', () => {
  let s = initAlarm({ correctWake: 680, level: 'na', seed: 2 }); // 오전 11:20 (오후 출근)
  s = alarmReducer(s, { type: 'SET_TIME', minutes: 680 }); // 오전 11:20
  const pmBefore = s.isPM;
  s = alarmReducer(s, { type: 'INC_HOUR' }); // 11 → 12
  assert.equal(s.hour12, 12);
  assert.equal(s.isPM, pmBefore); // 자동 전환 금지

  s = alarmReducer(s, { type: 'SET_ENABLED', enabled: false });
  s = alarmReducer(s, { type: 'SAVE' }); // 꺼짐 오류
  s = alarmReducer(s, { type: 'SET_ENABLED', enabled: true });
  s = alarmReducer(s, { type: 'SET_TIME', minutes: 680 + 720 }); // 오후 11:20
  s = alarmReducer(s, { type: 'SAVE' }); // 오전/오후 오류
  s = alarmReducer(s, { type: 'TOGGLE_AMPM' });
  s = alarmReducer(s, { type: 'SAVE' }); // 정답
  const score = fromAlarm(alarmSummary(s));
  const codes = score.errors.map((e) => e.code);
  assert.ok(codes.includes('ALARM_SAVED_OFF'));
  assert.ok(codes.includes('ALARM_WRONG_AMPM'));
  assert.equal(score.help.revealed, false); // 나 수준: 두 번 틀려도 아직 되묻기 (도움 사다리, 정답 강조는 세 번째)
  assert.ok(score.help.hints >= 2);
});

test('9. alarm: 시드 재현성 및 다 수준 되묻기', () => {
  const a1 = initAlarm({ correctWake: 430, level: 'da', seed: 99 });
  const a2 = initAlarm({ correctWake: 430, level: 'da', seed: 99 });
  assert.deepEqual(a1, a2);
  let s = alarmReducer(a1, { type: 'SET_ENABLED', enabled: true });
  s = alarmReducer(s, { type: 'SET_TIME', minutes: 500 });
  s = alarmReducer(s, { type: 'SAVE' });
  assert.equal(s.hints, 1);
  assert.equal(s.wrongLateCount, 1);
});

test('10. bag: 비 예보 정상 + 장화(중립) 허용 통과', () => {
  let s = initBag({ items: ITEMS, company: BAKERY, weather: RAIN, level: 'ga', seed: 4 });
  for (const id of ['transit-card', 'phone', 'name-tag', 'apron', 'umbrella', 'boots']) {
    s = bagReducer(s, { type: 'PACK', itemId: id });
  }
  s = bagReducer(s, { type: 'SUBMIT' });
  const score = fromBag(bagSummary(s));
  assert.equal(s.done, true);
  assert.equal(score.errors[0].grade, 'allowed');
  assert.equal(score.errors[0].code, 'BAG_NEUTRAL_BOOTS');
});

test('11. bag: 더움(any 모드) 및 회사 준비물 없는 별빛 카페 규칙', () => {
  const pool = makeBagItems({ items: ITEMS, company: CAFE, weather: HOT, level: 'da', seed: 8 });
  assert.equal(pool.length, 8);
  assert.ok(!pool.some((x) => ['name-tag', 'apron', 'work-gloves'].includes(x.id)));

  let s = initBag({ items: ITEMS, company: CAFE, weather: HOT, level: 'da', seed: 8 });
  for (const id of ['transit-card', 'phone', 'water']) { // water 또는 fan 중 1개만 챙겨도 통과
    s = bagReducer(s, { type: 'PACK', itemId: id });
  }
  s = bagReducer(s, { type: 'SUBMIT' });
  assert.equal(s.done, true);
  assert.deepEqual(fromBag(bagSummary(s)).errors, []);
});

test('12. bag: 나 수준 필수 누락 되묻기·수정 및 다 수준 방해 물건 즉시 거절', () => {
  let na = initBag({ items: ITEMS, company: BAKERY, weather: RAIN, level: 'na', seed: 6 });
  na = bagReducer(na, { type: 'PACK', itemId: 'phone' });
  na = bagReducer(na, { type: 'SUBMIT' }); // 교통카드·회사·우산 누락
  assert.equal(na.hints, 1);
  for (const id of ['transit-card', 'name-tag', 'apron', 'umbrella']) {
    na = bagReducer(na, { type: 'PACK', itemId: id });
  }
  na = bagReducer(na, { type: 'SUBMIT' });
  const score = fromBag(bagSummary(na));
  assert.equal(na.done, true);
  assert.ok(score.errors.some((e) => e.grade === 'critical' && e.code === 'BAG_MISS_ESSENTIAL'));
  assert.equal(score.help.hints, 1);

  let da = initBag({ items: ITEMS, company: BAKERY, weather: RAIN, level: 'da', seed: 6 });
  da = bagReducer(da, { type: 'PACK', itemId: 'game' }); // 다 수준 즉시 거절
  assert.ok(!da.packed.includes('game'));
  assert.equal(da.hints, 1);
});

test('13. bag: 시드 재현성과 리듀서 불변성 확인', () => {
  const b1 = initBag({ items: ITEMS, company: BAKERY, weather: RAIN, level: 'ga', seed: 12 });
  const b2 = initBag({ items: ITEMS, company: BAKERY, weather: RAIN, level: 'ga', seed: 12 });
  assert.deepEqual(b1.pool.map((x) => x.id), b2.pool.map((x) => x.id));

  const next = bagReducer(b1, { type: 'TOGGLE_ITEM', itemId: 'phone' });
  assert.equal(b1.packed.length, 0);
  assert.deepEqual(next.packed, ['phone']);
});

test('나·다 출근 카드: 같은 시각 고르기(matchMode), 가는 계산 (선생님 확정 2026-12-09)', () => {
  for (const level of ['na', 'da']) {
    const s = initCard({ plan: PLAN, method: 'A', level, seed: 3 });
    assert.equal(s.matchMode, true);
    const wrong = s.options.find((t) => t !== s.correctWake);
    const w = cardReducer(s, { type: 'SUBMIT', wake: wrong });
    assert.match(w.feedback, /같은 시각/);
    const ok = cardReducer(w, { type: 'SUBMIT', wake: s.correctWake });
    assert.equal(ok.done, true);
    assert.equal(cardSummary(ok).matchMode, true);
  }
  assert.equal(initCard({ plan: PLAN, method: 'A', level: 'ga', seed: 3 }).matchMode, false);
});

test('내 카드의 시각 = 계획 카드·알람의 정답 시각 (5분 단위로 어긋나지 않게)', async () => {
  const { cardTimes, initCard: card } = await import('../../src/engine/homeE1.js');
  for (const [leaveHome, prep] of [[502, 30], [499, 35], [480, 47], [517, 40]]) {
    const plan = { ...PLAN, leaveHome, routineMinutes: prep, wakeUp: leaveHome - prep };
    const s = card({ plan, level: 'na', seed: 3 });
    assert.deepEqual(cardTimes(plan), { leave: s.leaveHome, wake: s.correctWake });
  }
});
