import { readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { transform } from 'esbuild';
import { parseAst } from 'rollup/parseAst';
import { subtitleChunks, splitSentences, SUBTITLE_MAX_CHARS } from '../../src/ui/speechCore.js';
import { findVoiceKey, voiceKey, voiceParts, voiceSpeechText } from '../../src/ui/voicePack.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const here = path.join(root, 'scripts/voice');
const texts = new Map();
const counts = { sourceFiles: 0, staticOccurrences: 0, dynamicOccurrences: 0, extraOccurrences: 0, skipped: 0 };
// 들려주는 말은 문장 부호로 끝남. 부호가 없는 것은 카드·단추에 쓰인 글
const looksSpoken = (s) => typeof s === 'string' && s.length >= 4 && s.length <= 120 && /[가-힣]/.test(s) && /[.!?]$/.test(s.trim());
function add(text, source = 'dynamic') {
  if (typeof text !== 'string' || !text.trim() || !/[가-힣]/.test(text)) return;
  texts.set(text, (texts.get(text) ?? 0) + 1);
  counts[`${source}Occurrences`] += 1;
}
async function* files(dir) {
  for (const entry of (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name === 'teacher') continue;
    const name = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* files(name);
    else if (/\.jsx?$/.test(entry.name)) yield name;
  }
}
// 들려주지 않는 글: 화면 낭독용 이름, 카드·단추에 쓰인 글. (스피커로 들려주는 카드 이름은 아래에서 따로 넣음)
const NOT_SPOKEN = new Set(['aria-label', 'ariaLabel', 'aria', 'alt', 'title', 'label', 'actionLabel', 'placeholder']);
const isText = (node) => node?.type === 'Literal' || node?.type === 'TemplateLiteral';
const ANY = '\u0001'; // 자료에서 오는 값의 자리
/** 이 자리에 올 수 있는 글: 조건에 따라 고르는 정해진 글이면 그 글들, 아니면 ANY */
function choicesOf(node) {
  if (node?.type === 'Literal' && ['string', 'number'].includes(typeof node.value)) return [String(node.value)];
  if (node?.type === 'ConditionalExpression') return [...new Set([...choicesOf(node.consequent), ...choicesOf(node.alternate)])];
  if (node?.type === 'TemplateLiteral') {
    const all = node.quasis.reduce((out, q, i) => out.flatMap((head) => (i ? choicesOf(node.expressions[i - 1]) : ['']).map((mid) => head + mid + q.value.cooked)), ['']);
    return all.length <= 200 ? all : [node.quasis.map((q) => q.value.cooked).join(ANY)];
  }
  return [ANY];
}
function walk(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'Property') {
    const name = node.key?.name ?? node.key?.value;
    if (NOT_SPOKEN.has(name)) return;
    if (name === 'children') { (node.value?.type === 'ArrayExpression' ? node.value.elements : [node.value]).filter((v) => !isText(v)).forEach(walk); return; }
  }
  if (node.type === 'Literal' && looksSpoken(node.value)) add(node.value, 'static');
  if (node.type === 'TemplateLiteral') {
    // 문장마다 나눔 → 자료에서 오는 값이 없는 문장은 늘 같은 말. 조건에 따라 고르는 말("'타요'를" / "'보내요'를")은 모두 펼침
    const all = choicesOf(node);
    if (!node.expressions.length) { if (looksSpoken(all[0])) add(all[0], 'static'); }
    else new Set(all.flatMap((text) => text.split('\n')).flatMap(splitSentences)).forEach((s) => { if (!s.includes(ANY) && looksSpoken(s)) add(s, 'static'); });
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object') walk(value);
  }
}
async function attempt(label, fn) {
  try { await fn(); } catch (error) {
    counts.skipped += 1;
    console.warn(`Skipped ${label}: ${error.message}`);
  }
}

// Use the existing Vite toolchain's parser, so comments, escapes and JSX quotes
// cannot be mistaken for source strings. No new packages or source evaluation.
for await (const file of files(path.join(root, 'src'))) {
  if (/engine[\\/](customData|records|mapGraph)\.js$/.test(file)) continue; // 선생님 화면·자료 검사에서만 쓰는 말
  counts.sourceFiles += 1;
  await attempt(path.relative(root, file), async () => {
    const { code } = await transform(await readFile(file, 'utf8'), { loader: file.endsWith('.jsx') ? 'jsx' : 'js', treeShaking: false });
    walk(parseAst(code));
  });
}

// Visit exported data too (including nested support levels and coach ladders).
for await (const file of files(path.join(root, 'src/data'))) {
  await attempt(path.relative(root, file), async () => {
    const seen = new WeakSet();
    function visit(value) {
      if (looksSpoken(value)) add(value);
      if (!value || typeof value !== 'object' || seen.has(value)) return;
      seen.add(value);
      Object.values(value).forEach(visit);
    }
    visit(await import(pathToFileURL(file).href));
  });
}

await attempt('briefings and coach', async () => {
  const { world } = await import('../../src/data/index.js');
  const { briefOf } = await import('../../src/data/briefing.js');
  const { missionsOf } = await import('../../src/data/missions.js');
  const { coach } = await import('../../src/data/orientationCoach.js');
  const { stepMessage } = await import('../../src/engine/coach.js');
  const { planCommute } = await import('../../src/engine/commutePlan.js');
  const { defaultStudents, routineTotal } = await import('../../src/engine/records.js');
  const { homeTripOf } = await import('../../src/engine/homeTrip.js');
  const { owDayScenes } = await import('../../src/engine/openWorld.js');
  // 장면 안내 화면이 들려주는 말: 한 문장 + 할 일 그림을 누르면 그 할 일 (왼쪽 할 일 그림표도 같은 말)
  function collectBrief(step, ctx, stage) {
    add(`지금부터 ${briefOf(step, ctx).lead}`);
    for (const placed of [false, true]) for (const onBus of [false, true]) for (const m of missionsOf(step, { ...ctx, placed, onBus }) ?? []) add(m.text);
  }
  const routines = [...new Set(defaultStudents().map((s) => routineTotal(s.routine)))];
  for (const company of world.companies) for (const time of company.startTimes) {
    const [h, m] = time.split(':').map(Number);
    for (const routineMinutes of routines) {
      const plan = planCommute(world, { companyId: company.id, startTime: h * 60 + m, routineMinutes });
      for (const level of Object.keys(world.supportLevels)) {
        const ctx = { company, plan, level,
          boardStop: world.stops.find((s) => s.id === company.boardStopId),
          alightStop: world.stops.find((s) => s.id === company.alightStopId),
          person: world.people.find((p) => p.id === company.contactPersonId) };
        const homeTrip = homeTripOf(world, company.id);
        const stages = [...world.stages, { sequence: owDayScenes({ kind: 'work' }, { alightWalk: true, homeTrip }) }];
        for (const stage of stages) {
          const sequence = stage.sequence.filter((s) => s.scene !== 'result');
          for (const step of sequence) {
            const stepCtx = step.params?.home && homeTrip ? { ...ctx,
              company: { ...company, ...homeTrip },
              boardStop: world.stops.find((s) => s.id === homeTrip.boardStopId),
              alightStop: world.stops.find((s) => s.id === homeTrip.alightStopId) } : ctx;
            collectBrief(step, stepCtx, stage);
          }
        }
        for (const steps of Object.values(coach)) for (const step of steps) {
          for (const rung of [step, ...(step.ladder ?? [])]) add(stepMessage(rung, level));
        }
      }
    }
  }
});

await attempt('contact sentence choices', async () => {
  const { world } = await import('../../src/data/index.js');
  const { initContact, REASON_PHRASES } = await import('../../src/engine/contact.js');
  for (const company of world.companies) {
    const person = world.people.find((p) => p.id === company.contactPersonId)?.name.replace(/\s*님$/, '');
    for (const level of ['가', '나', '다']) for (const lateMinutes of [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]) {
      for (const reason of Object.keys(REASON_PHRASES)) {
        for (const seed of [1, 2, 3, 4]) {
          const state = initContact({ company: company.name, person, level, lateMinutes, reason, seed });
          for (const choices of Object.values(state.choices ?? {})) for (const choice of choices) add(choice.label);
          for (const choice of state.sentenceChoices ?? []) add(choice.text);
          for (const c of state.contacts ?? []) add(`${c.name}, ${c.role}`);
        }
      }
    }
  }
});

await attempt('route announcements', async () => {
  const { world } = await import('../../src/data/index.js');
  const { onboardAnnouncement, makeIndex } = await import('../../src/engine/routes.js');
  const idx = makeIndex(world);
  for (const routeId of new Set(world.companies.map((c) => c.routeId))) {
    for (const [direction, dir] of Object.entries(world.routes.find((r) => r.id === routeId).directions)) {
      for (const stopId of dir.stopIds) add(onboardAnnouncement(idx, routeId, direction, stopId)?.speech);
    }
  }
});

await attempt('feedback combinations', async () => {
  const { feedbackFor, strengths, nextSteps } = await import('../../src/data/feedback.js');
  const outcomes = [{ total: null, targetId: 'ORI' }, { total: null }, { total: 0 },
    { total: 50 }, { total: 100, level: 1 }, { total: 100, level: 3 }, { total: 100, errorFree: true }];
  for (const outcome of outcomes) for (const good of [null, ...Object.keys(strengths)]) {
    for (const next of [null, ...Object.keys(nextSteps)]) {
      const errors = good === 'selfCorrected' ? [{ code: 'bellSelfCorrected', grade: 'allowed' }] : [];
      if (next) errors.push({ code: next, grade: 'task' });
      const feedback = feedbackFor({ areaScores: good ? { [good]: 3 } : {}, errors, ...outcome });
      [feedback.title, feedback.good, feedback.next].filter(Boolean).forEach((x) => add(/[.!?]$/.test(x) ? x : `${x}.`)); // 결과 화면은 한 문장씩 끊어 읽음
    }
  }
});

// 장면 속에서 이름·수가 바뀌는 말. 화면 코드(.jsx)는 여기서 부를 수 없어 같은 문장을 적고, 값은 실제 자료와 계산에서 가져옴
// 빠진 말은 소리 없는 판(?mute)이 찾아 줌 → README의 'Capture missing chunks'
await attempt('scene lines with names and numbers', async () => {
  const { world } = await import('../../src/data/index.js');
  const { AREA_PIC, briefOf } = await import('../../src/data/briefing.js');
  const { rewardPresets } = await import('../../src/data/feedback.js');
  const { orientation, environments, integration } = await import('../../src/data/practice.js');
  const { LOW_BALANCE_CHOICES, getRainChoices } = await import('../../src/engine/incidents.js');
  const { JOB_TYPES, OW_JOBS, JOB_CENTER_ID, MIN_WAGE, WAGE_YEAR, WORK_RULES, SETTLE_QUESTS, RANKS, CARD_RULES, BADGES } = await import('../../src/data/openWorld.js');
  const { josa } = await import('../../src/engine/korean.js');
  const { formatClock } = await import('../../src/engine/clock.js');
  const { planCommute } = await import('../../src/engine/commutePlan.js');
  const { initCard } = await import('../../src/engine/homeE1.js');
  const { initMorning } = await import('../../src/engine/homeE2.js');
  const { homeTripOf } = await import('../../src/engine/homeTrip.js');
  const { defaultStudents, routineTotal, ROUTINE_ACTIVITIES } = await import('../../src/engine/records.js');
  const { timeWords, hoursText } = await import('../../src/engine/openWorld.js');
  const { createOralInterview } = await import('../../src/engine/interview.js');
  const { REASON_PHRASES } = await import('../../src/engine/contact.js');
  const { createWorkTask } = await import('../../src/engine/workTasks.js');
  const { TIDY_STEPS, initClockIn, initClockOut } = await import('../../src/engine/workplace.js');
  const { DISTRICTS, CITY_PLACES, rideOptions } = await import('../../src/engine/cityWorld.js');
  const uniq = (list) => [...new Set(list)];
  const range = (from, to, step = 1) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
  const say = (...list) => list.forEach((text) => add(text));
  const stopName = (id) => world.stops.find((s) => s.id === id)?.name;
  const trips = world.companies.flatMap((c) => [c, homeTripOf(world, c.id)]).filter(Boolean); // 출근길 + 퇴근길
  const passed = uniq(trips.flatMap((t) => Object.values(world.routes.find((r) => r.id === t.routeId)?.directions ?? {}).flatMap((d) => d.stopIds)).map(stopName)); // 그 버스가 서는 모든 곳
  const boards = uniq(trips.map((t) => stopName(t.boardStopId)));
  const goals = uniq([...trips.map((t) => stopName(t.alightStopId)), ...DISTRICTS.flatMap((from) => [null, ...CITY_PLACES.map((p) => p.id)].flatMap((place) => rideOptions(from.id, place).map((o) => o.ride.stops.at(-1).name)))]); // 내릴 곳
  const moved = new Set(world.incidents.flatMap((x) => x.effects ?? []).filter((e) => e.type === 'relocateStop').map((e) => e.toStopId));
  const walkStops = world.stops.filter((s) => /^home-front/.test(s.id) || moved.has(s.id)); // 걷기 지도에서 찾아가는 정류장 (옮겨진 정류장도)
  const numbers = world.routes.map((r) => r.number);
  const people = uniq(world.companies.map((c) => world.people.find((p) => p.id === c.contactPersonId)?.name).filter(Boolean));
  const lateMinutes = range(5, 55, 5);

  // 버스 안 · 오픈월드 버스 · 내 카드
  for (const s of passed) say(`${s}에 서요.`, `${s}.`, `${s}, 지나가요.`, `${josa(s, '이에요/예요')}.`, `여기는 ${josa(s, '이에요/예요')}.`, `이번 정류장은 ${s}.`);
  for (const s of goals) say(`내릴 곳은 ${josa(s, '이에요/예요')}.`, `${s}에서 눌러요.`, `${s}에서 내려요.`, `${josa(s, '으로/로')} 가요.`, `${s}에 도착했어요.`);
  for (const s of boards) say(`${s} 정류장에서 타요.`);
  for (const h of uniq(world.companies.map((c) => stopName(homeTripOf(world, c.id)?.alightStopId)).filter(Boolean))) {
    say(`${josa(h, '이/가')} 있는 표지판을 눌러요.`, `노란 칸이 ${josa(h, '이에요/예요')}.`, `이 표지판에 ${josa(h, '이/가')} 있어요.`, `이 표지판에는 ${josa(h, '이/가')} 없어요.`);
  }
  for (const c of [...LOW_BALANCE_CHOICES, ...getRainChoices(true), ...getRainChoices(false)]) say(c.label);
  for (const n of numbers) say(`이 버스는 ${n}번이에요.`);
  for (const n of uniq(trips.map((t) => world.routes.find((r) => r.id === t.routeId)?.number))) say(`내 버스는 ${n}번이에요.`, `오늘은 ${n}번 버스가 늦게 와요.`, `다음 ${n}번 버스를 기다려요.`, `${n}번 버스를 탔어요.`, `${n}번 버스를 타요.`, `${n}번 버스가 서는 곳이에요.`);
  for (const from of DISTRICTS) for (const place of [null, ...CITY_PLACES.map((p) => p.id)]) for (const { ride } of rideOptions(from.id, place)) say(`${ride.total}분 걸렸어요.`);

  // 걷기
  say('내가 가는 방향이 맞나요?');
  for (const s of walkStops) {
    const goal = `${s.name} 정류장`;
    say(`${josa(goal, '으로/로')} 걸어가요.`, `${goal}에 도착했어요.`, `여기는 ${goal}이에요.`, `먼저 ${josa(goal, '으로/로')} 가요.`, `지도에서 ${josa(goal, '을/를')} 찾아봐요.`, `주황색 동그라미가 ${josa(goal, '이에요/예요')}.`,
      `${josa(`${goal}, ${s.toward}`, '으로/로')} 걸어가요.`, `여기는 ${goal}, ${s.toward}이에요.`, `${s.toward} 정류장은 길 건너편이에요.`, `지도에서 ${s.toward} 정류장을 찾아가요.`);
  }

  // 회사 · 담당자
  for (const c of world.companies) {
    const n = c.name;
    say(`${josa(n, '으로/로')} 걸어가요.`, `${n}에 도착했어요.`, `지도에서 ${josa(n, '을/를')} 찾아봐요.`, `주황색 동그라미가 ${josa(n, '이에요/예요')}.`, `오늘은 ${josa(n, '으로/로')} 출근해요.`, `오늘은 ${n}에 가요.`,
      `${n}에서 같이 일하자고 해요.`, `${josa(n, '이에요/예요')}.`, `이제 ${n}에서 일해요.`, `${n} 일을 그만두게 됐어요.`, `${n} 면접이에요.`, `${n} 직무 수행 평가예요.`, ...c.startTimes.map((t) => `${n}에 ${t.replace(/^0/, '')}까지 가요.`));
  }
  for (const p of people) say(`${josa(p, '이/가')} 질문해요.`, `${p}의 질문을 다시 봐요.`, `${p}에게 보내요.`, `${josa(p, '을/를')} 찾아요.`, `${josa(p, '을/를')} 골라요.`, `${josa(p, '을/를')} 눌러요.`);
  for (const m of lateMinutes) say(`${m}분쯤 늦어요.`, `${m}분을 골라요.`);
  say('한 시간 넘게 늦어요.', '왜 늦었어요?', ...Object.keys(REASON_PHRASES).map((reason) => `${reason}.`));

  // 전날 준비 · 아침 준비 · 내 카드의 시각. 일어날 시각과 준비 시간은 학생마다 달라서 5분마다 모두, 나갈 시각은 기본 학생들 것만
  for (const m of range(5 * 60, 11 * 60 + 55, 5)) say(`${formatClock(m)}에 일어나요.`, `${formatClock(m)} 시계를 찾아요.`, `알람을 ${formatClock(m)}에 맞춰요.`);
  for (const m of range(5, 120, 5)) say(`나가는 시각에서 ${m}분을 빼요.`);
  for (const student of defaultStudents()) for (const c of world.companies) for (const time of c.startTimes) {
    const [h, m] = time.split(':').map(Number);
    const plan = planCommute(world, { companyId: c.id, startTime: h * 60 + m, routineMinutes: routineTotal(student.routine) });
    for (const method of ['A', 'B', 'C']) {
      const s = initCard({ plan, routine: student.routine, method, level: 'ga', seed: 1 });
      if (s.leaveHome != null) say(`${formatClock(s.leaveHome)}에 집에서 나가요.`);
      if (s.correctTravel != null) say(`회사는 ${formatClock(plan.startTime)}, 가는 데 ${s.correctTravel}분이에요.`, `${plan.arrivalBuffer ?? 10}분 일찍 도착해요.`);
    }
    say(`${formatClock(plan.leaveHome)}에 집에서 나가요.`);
    for (const level of ['ga', 'na', 'da']) {
      const morning = initMorning({ plan, routine: student.routine, company: c, level, overslept: true });
      for (const x of [...(morning.messageChoices ?? []), ...(morning.messageOptions ?? [])]) say(x.label);
      say(morning.feedback?.text);
    }
  }
  for (const a of ROUTINE_ACTIVITIES) say(`먼저 ${josa(a.name, '을/를')} 해요.`, a.name);
  for (const m of range(5, 20, 5)) say(`늦잠을 자서 ${m}분 늦게 나왔어요.`, `늦잠을 자서 ${m}분 정도 늦을 것 같아요.`, `${m}분 늦게 일어났어요!`);
  for (const m of range(5, 40, 5)) say(`알람이 늦어서 ${m}분 늦게 나왔어요.`, `알람이 일러서 ${m}분 일찍 나왔어요.`);
  for (const it of world.items) say(it.name, `반짝이는 ${josa(it.name, '을/를')} 눌러요.`, `${josa(it.name, '이/가')} 있어요!`, `${josa(it.name, '이/가')} 없어요. 어떻게 할까요?`);
  for (const step of uniq(Object.values(TIDY_STEPS).flat().map((x) => x.label))) say(step, `${josa(step, '을/를')} 눌러요.`);
  say('정리하지 않고 그냥 집에 가기', '회사에 연락하지 않아요.');
  for (const company of world.companies) for (const level of ['ga', 'na', 'da']) for (const seed of range(1, 12)) {
    for (const s of [initClockIn({ company, items: world.items, level, seed }), initClockOut({ company, level, seed })]) for (const o of s.greetOptions) say(o.text.replace(/[()]/g, ''));
  }

  // 일하기: 빵 개수, 몇 번째
  for (const level of ['ga', 'na', 'da']) for (const seed of range(1, 60)) for (const card of createWorkTask('sunshine-bakery', { level, seed }).target.cards ?? []) say(`${josa(card.label, '은/는')} ${card.count}개 필요해요.`);
  for (const n of range(1, 6)) say(`${n}번째를 생각해 봐요.`);
  for (const look of ['색을', '번호를', '색과 번호를']) say(`책의 ${look} 봐요.`, `${look} 다시 봐요.`); // 책장: 수준마다 볼 것이 다름

  // 연습 홈 · 라운드 · 결과
  for (const t of [orientation, ...environments, integration]) {
    say(t.guided ? `오늘은 ${josa(t.name, '을/를')} 해요.` : `오늘은 ${t.name} 연습을 해요.`, `${t.name}.`);
    say('몇 단계를 할까요?');
  }
  for (const n of ['한', '두', '세', '네']) say(`${n} 번 했어요.`, `${n} 번 했어요!`);
  const reward = rewardPresets[world.rubric.reward?.kind] ?? rewardPresets.stars;
  for (const [, short] of Object.values(AREA_PIC)) for (const n of range(0, world.rubric.reward?.max ?? 3)) say(`${short}, ${reward.label} ${n}개.`);
  for (const n of range(1, 5)) say(`학생 ${n}, 반가워요!`, `안녕하세요. 학생 ${n}입니다.`);

  // 오픈월드 동네
  const districts = DISTRICTS.map((d) => d.name);
  const places = uniq([...CITY_PLACES.map((p) => world.companies.find((c) => c.id === p.id)?.name ?? p.name), ...CITY_PLACES.map((p) => p.name)]);
  for (const d of districts) say(`${josa(d, '이에요/예요')}.`, `오늘 갈 곳은 ${d}에 있어요.`);
  for (const p of places) say(`${josa(p, '이/가')} 있어요.`, `${josa(p, '으로/로')} 걸어가요.`, `오늘은 ${p}에 가요.`);
  for (const t of uniq([...OW_JOBS.map((j) => j.startTime), ...world.companies.find((c) => c.id === JOB_CENTER_ID)?.startTimes ?? []])) say(`${timeWords(t)}까지 가요.`, `날마다 ${timeWords(t)}까지 가요.`, `내일부터 ${timeWords(t)}까지 출근해요.`, `${timeWords(t)}까지 출근해요.`, `오늘은 ${timeWords(t)}까지였어요.`, `약속은 ${timeWords(t)}까지예요.`);
  for (const j of Object.values(JOB_TYPES)) {
    say(`${j.name} 일을 해요.`, `오늘 배울 일은 ${josa(j.name, '이에요/예요')}.`, `${j.name}.`, `${j.name} 기술이 늘었어요!`, `${j.name} 일을 배웠어요.`, `${j.name} 일을 직접 해서 보여 줘요.`);
  }
  for (const n of range(0, 5)) say(`별 ${n}개예요.`, `이제 별 ${n}개예요.`, `신뢰도는 하트 ${n}개예요.`);
  for (const n of range(1, 6)) say(`${n}번 더 하면 별을 받아요.`);
  for (const n of range(2, 3)) say(`제안이 ${n}개 있어요.`, `우편함에 취업 제안이 ${n}개 왔어요!`);
  for (const n of range(1, WORK_RULES.fireAt)) say(`지각이 ${n}번이에요.`, `지각 경고가 ${n}번 있어요.`, `지각이 ${n}번 있었어요.`);
  say(`${WORK_RULES.fireAt}번이면 일을 그만두게 돼요.`);
  for (const n of range(1, 40)) say(`오늘은 ${n}일째예요.`);
  for (const n of range(1, 60)) say(`${n}분 늦었어요.`);
  for (const n of range(0, BADGES.length)) say(`배지 ${n}개를 모았어요.`);
  say(`모두 ${BADGES.length}개예요.`);
  for (const b of BADGES) say(`${b.name}.`, `${b.desc}.`);
  for (const q of SETTLE_QUESTS) say(`${q.desc}.`, `${q.title}.`);
  say('새 배지를 받았어요.', '지금 할 퀘스트예요.', '마지막 주급이에요.');
  for (const label of ['시작하기', '한 번 더', '이어서 하기', '홈으로', '일할래요', '면접 보러 가요', '일 해 보러 가요']) say(`'${label}'를 눌러요.`);
  for (const r of RANKS.slice(1)) say(`${josa(r.name, '이/가')} 되었어요!`, `${josa(r.name, '이/가')} 되었어요.`);

  // 교통카드 · 시급 · 주급 (저축처럼 끝없이 바뀌는 돈은 기기 목소리)
  for (const won of range(0, 30000, 500)) say(`교통카드에 ${won}원 있어요.`);
  for (const n of range(0, 20)) say(`버스를 ${n}번 탈 수 있어요.`);
  say(`한 번에 ${CARD_RULES.fare}원이에요.`);
  for (const won of CARD_RULES.chargeUnits) say(`${won}원을 충전했어요.`);
  const base = MIN_WAGE[WAGE_YEAR];
  const wages = range(0, WORK_RULES.wageCapAboveMin, 100).filter((up) => up !== 100).map((up) => base + up);
  for (const wage of wages) say(`한 시간에 ${wage}원 받아요.`);
  for (const up of [200, 300, 500]) say(`다음 주부터 시급이 ${up}원 올라요.`, `다음 주부터 시급이 ${up}원 내려가요.`);
  for (const h of range(0, 4, 0.25)) say(`오늘 ${hoursText(h)} 일했어요.`);
  for (const h of range(15, 20, 0.25)) say(`이번 주에 ${hoursText(h)} 일했어요.`);
  for (const h of range(19, 20, 0.25)) for (const wage of wages) say(`모두 ${Math.round(h * wage)}원을 받았어요.`);
  for (const g of WORK_RULES.grades) say(`주간 평가는 ${g.name}.`);
  for (const days of range(1, WORK_RULES.payEveryDays)) for (const ok of range(0, days)) say(`${days}일 가운데 ${ok}일 제시간에 왔어요.`);

  // 면접: 회사마다 여러 번 만들어 질문·대답·도움말을 모두
  for (const job of OW_JOBS) {
    const company = world.companies.find((c) => c.id === job.companyId);
    const person = world.people.find((p) => p.id === company?.contactPersonId);
    for (const seed of range(1, 40)) for (const q of createOralInterview({ offer: { id: 'x', ...job }, company, person, nickname: '학생 1', seed }).questions) {
      say(q.prompt);
      for (const o of q.options) say(o.text, o.coach);
    }
  }
});

try {
  const extra = JSON.parse((await readFile(path.join(here, 'lines-extra.json'), 'utf8')).replace(/^\uFEFF/, ''));
  if (!Array.isArray(extra) || !extra.every((s) => typeof s === 'string')) throw new Error('Expected an array of strings');
  extra.forEach((s) => add(s, 'extra'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

// 이미 있는 목소리로 들려줄 수 있는 조각은 그 목소리를 쓰고, 없는 것은 문장 단위로 만듦 (여러 문장이 섞인 조각을 하나하나 만들지 않음)
let pack = null;
try { pack = JSON.parse(await readFile(path.join(root, 'public/voice/f1/manifest.json'), 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const chunks = new Map();
const named = new Map(); // 마침표만 다른 말은 한 파일로: 마침표가 있는 쪽 이름을 씀
const unitKey = (text) => {
  const key = voiceKey(text);
  const bare = key.replace(/\.$/, '');
  if (!named.has(bare) || key !== bare) named.set(bare, key);
  return bare;
};
for (const [text, count] of texts) for (const size of Object.keys(SUBTITLE_MAX_CHARS)) {
  for (const chunk of subtitleChunks(text, size)) {
    for (const part of (voiceParts(pack, chunk) ?? splitSentences(chunk).map((sentence) => ({ text: sentence })))) {
      const bare = unitKey(findVoiceKey(pack, part.text) ?? part.text);
      if (bare) chunks.set(bare, (chunks.get(bare) ?? 0) + count);
    }
  }
}
const lines = [...chunks].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
  .map(([bare, count]) => { const key = findVoiceKey(pack, named.get(bare)) ?? named.get(bare); return { key, text: voiceSpeechText(key), count }; });
const missing = lines.filter((line) => !Object.hasOwn(pack?.files ?? {}, line.key)).length;
const output = { version: 1, counts: { ...counts, uniqueTexts: texts.size, uniqueChunks: lines.length }, lines };
await writeFile(path.join(here, 'lines.json'), `${JSON.stringify(output, null, 2)}\n`);
console.log(`${lines.length} voice units (${missing} still to make) from ${texts.size} texts (${counts.sourceFiles} source files, ${counts.skipped} skipped).`);
