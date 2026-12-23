import { readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { transform } from 'esbuild';
import { parseAst } from 'rollup/parseAst';
import { splitSubtitle } from '../../src/ui/speechCore.js';
import { voiceKey, voiceSpeechText } from '../../src/ui/voicePack.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const here = path.join(root, 'scripts/voice');
const texts = new Map();
const counts = { sourceFiles: 0, staticOccurrences: 0, dynamicOccurrences: 0, extraOccurrences: 0, skipped: 0 };
const looksSpoken = (s) => typeof s === 'string' && s.length >= 4 && s.length <= 120
  && /[가-힣]/.test(s) && /(?:요|다|죠|까|세요|해|봐|줘)[.!?…]*["'”’)]*$/.test(s.trim());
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
function walk(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'Literal' && looksSpoken(node.value)) add(node.value, 'static');
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) {
    const text = node.quasis.map((q) => q.value.cooked).join('');
    if (looksSpoken(text)) add(text, 'static');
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
  const { briefOf, briefStrip } = await import('../../src/data/briefing.js');
  const { missionsOf } = await import('../../src/data/missions.js');
  const { coach } = await import('../../src/data/orientationCoach.js');
  const { stepMessage } = await import('../../src/engine/coach.js');
  const { planCommute } = await import('../../src/engine/commutePlan.js');
  const { formatClock } = await import('../../src/engine/clock.js');
  const { josa } = await import('../../src/engine/korean.js');
  const { defaultStudents, routineTotal } = await import('../../src/engine/records.js');
  const { homeTripOf } = await import('../../src/engine/homeTrip.js');
  const { owDayScenes } = await import('../../src/engine/openWorld.js');
  function collectBrief(step, ctx, stage, sequence, index) {
    const b = briefOf(step, ctx);
    const missions = stage.guided ? null : missionsOf(step, ctx);
    if (missions) { b.todo = missions.map((m) => m.text); b.numbered = true; }
    [b.lead, b.how, ...b.todo].forEach((s) => add(s));
    const strip = briefStrip(sequence, index);
    const today = strip.length > 1 && index === 0 ? `오늘은 ${strip.length}가지를 연습해요. ` : '';
    const how = b.how && step.scene !== 'walk' ? ` 이렇게 해요. ${b.how}` : '';
    const ord = ['첫째', '둘째', '셋째', '넷째'];
    const todo = b.numbered ? b.todo.map((t, i) => `${ord[i] ?? ''}, ${t.replace(/\s*\(.*\)$/, '')}.`) : b.todo;
    add(`${today}지금부터 ${b.lead} ${todo.join(' ')}${how} 준비되면 '시작하기'를 눌러요.`);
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
          for (const [index, step] of sequence.entries()) {
            const stepCtx = step.params?.home && homeTrip ? { ...ctx,
              company: { ...company, ...homeTrip },
              boardStop: world.stops.find((s) => s.id === homeTrip.boardStopId),
              alightStop: world.stops.find((s) => s.id === homeTrip.alightStopId) } : ctx;
            collectBrief(step, stepCtx, stage, sequence, index);
          }
        }
        for (const steps of Object.values(coach)) for (const step of steps) {
          for (const rung of [step, ...(step.ladder ?? [])]) add(stepMessage(rung, level));
        }
        for (const suffix of ['카드에서 일어날 시각을 찾아요. 아래에서 같은 시각을 눌러요.', '몇 시에 일어나야 할까요?']) {
          add(`내일 ${josa(company.name, '은/는')} ${formatClock(plan.startTime)} 출근이에요. ${suffix}`);
        }
        add(`내일 ${formatClock(plan.startTime)} 출근이에요. 블록을 눌러 시간표 칸에 놓아요.`);
        add(`휴대폰 알람을 ${formatClock(plan.wakeUp)}에 맞춰요. 켜짐도 확인해요.`);
      }
    }
  }
});

await attempt('contact sentence choices', async () => {
  const { world } = await import('../../src/data/index.js');
  const { initContact } = await import('../../src/engine/contact.js');
  for (const company of world.companies) {
    const person = world.people.find((p) => p.id === company.contactPersonId)?.name.replace(/\s*님$/, '');
    for (const level of ['가', '나', '다']) for (const lateMinutes of [0, 5, 10, 15, 20, 30, 45]) {
      for (const reason of ['늦잠', '버스 지연', '만원 버스', '도로 공사', '잔액 부족', '정류장 이동', '전광판 고장']) {
        for (const seed of [1, 2, 3, 4]) {
          const state = initContact({ company: company.name, person, level, lateMinutes, reason, seed });
          for (const choices of Object.values(state.choices ?? {})) for (const choice of choices) add(choice.label);
          for (const choice of state.sentenceChoices ?? []) add(choice.text);
          add(`${person}, ${company.name} 담당자`);
          if (lateMinutes) add(`${lateMinutes}분쯤 늦을 것 같아요. 휴대폰으로 회사에 연락해요.`);
        }
      }
    }
  }
});

await attempt('route announcements and stop names', async () => {
  const { world } = await import('../../src/data/index.js');
  const { onboardAnnouncement, makeIndex } = await import('../../src/engine/routes.js');
  const { josa } = await import('../../src/engine/korean.js');
  const idx = makeIndex(world);
  for (const route of world.routes) {
    add(`사람이 너무 많아 못 타요. 다음 ${route.number}번 버스를 기다려요.`);
    for (const [direction, dir] of Object.entries(route.directions)) {
      for (const stopId of dir.stopIds.slice(0, -1)) {
        const announcement = onboardAnnouncement(idx, route.id, direction, stopId);
        add(announcement.speech);
        const next = world.stops.find((s) => s.id === dir.stopIds[dir.stopIds.indexOf(stopId) + 1]);
        add(`${announcement.speech} 내릴 곳인 ${josa(next.name, '이에요/예요')}. 지금 하차벨을 눌러요.`);
      }
    }
  }
  for (const stop of world.stops) {
    add(`문이 열렸어요. ${josa(stop.name, '이에요/예요')}. 뒷문에서 카드를 찍고 내릴까요?`);
    add(`${stop.name}. 하차벨을 누르지 않아서 그냥 지나가요.`);
    add(`${stop.name}. 내리는 사람이 없어서 지나가요.`);
    add(`${stop.name}에 도착했어요.`);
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

try {
  const extra = JSON.parse((await readFile(path.join(here, 'lines-extra.json'), 'utf8')).replace(/^\uFEFF/, ''));
  if (!Array.isArray(extra) || !extra.every((s) => typeof s === 'string')) throw new Error('Expected an array of strings');
  extra.forEach((s) => add(s, 'extra'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const chunks = new Map();
for (const [text, count] of texts) for (const maxChars of [44, 36, 30]) {
  for (const chunk of splitSubtitle(text, maxChars)) {
    const key = voiceKey(chunk);
    if (key) chunks.set(key, (chunks.get(key) ?? 0) + count);
  }
}
const lines = [...chunks].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
  .map(([key, count]) => ({ key, text: voiceSpeechText(key), count }));
const output = { version: 1, counts: { ...counts, uniqueTexts: texts.size, uniqueChunks: lines.length }, lines };
await writeFile(path.join(here, 'lines.json'), `${JSON.stringify(output, null, 2)}\n`);
console.log(`${lines.length} unique chunks from ${texts.size} texts (${counts.sourceFiles} source files, ${counts.skipped} skipped).`);
