// 돌발 사건(incidents)을 RunSpec에 반영하고 대처 보기를 판정하는 순수 엔진 (E8/M8)
// Date·Math.random 사용 금지: 모든 무작위성은 run.seed 기반 결정론적 PRNG 사용.

export const PEAK_START_MIN = 7 * 60; // 07:00
export const PEAK_END_MIN = 9 * 60;   // 09:00

export const ERROR_GRADES = Object.freeze({
  CRITICAL: 'critical',
  TASK: 'task',
  ALLOWED: 'allowed',
});

export const LOW_BALANCE_CHOICES = Object.freeze([
  { id: 'getOffCharge', label: '기사님께 말씀드리고 내려서 편의점에서 충전하고 다음 버스 타기' },
  { id: 'cash', label: '현금으로 요금 내기' },
  { id: 'sneak', label: '말하지 않고 그냥 들어가 앉기' },
]);

export const RAIN_CHOICES = Object.freeze([
  { id: 'openUmbrella', label: '우산을 펼쳐서 쓰기', requiresUmbrella: true },
  { id: 'waitUnderShelter', label: '정류장 지붕 아래에서 기다리기', requiresUmbrella: false },
  { id: 'walkInRain', label: '비 맞으며 걸어가기', requiresUmbrella: null },
  { id: 'goHome', label: '집에 돌아가기', requiresUmbrella: null },
]);

/** 잔액 부족 보기 채점 */
export function evaluateLowBalanceChoice(choice) {
  if (choice === 'getOffCharge') {
    return { ok: true, grade: null, correctChoice: 'getOffCharge' };
  }
  if (choice === 'sneak') {
    return { ok: false, grade: ERROR_GRADES.CRITICAL, correctChoice: 'getOffCharge' };
  }
  return { ok: false, grade: ERROR_GRADES.TASK, correctChoice: 'getOffCharge' };
}

/** 우산 여부에 따른 정류장 비 보기 목록(3개) */
export function getRainChoices(hasUmbrella) {
  return RAIN_CHOICES.filter(
    (c) => c.requiresUmbrella === null || c.requiresUmbrella === Boolean(hasUmbrella),
  );
}

/** 정류장 비 보기 채점 */
export function evaluateRainChoice(choice, hasUmbrella) {
  const correctChoice = hasUmbrella ? 'openUmbrella' : 'waitUnderShelter';
  if (choice === correctChoice) {
    return { ok: true, grade: null, correctChoice };
  }
  const grade =
    hasUmbrella && choice === 'waitUnderShelter' ? ERROR_GRADES.ALLOWED : ERROR_GRADES.TASK;
  return { ok: false, grade, correctChoice };
}

function hashSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return seed >>> 0;
  const str = String(seed ?? 0);
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed) {
  let a = hashSeed(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 노선·시각 기준 배차 간격(분). 7~9시는 peak, 그 외 offPeak */
export function getHeadway(world, routeId, minute) {
  const route = world?.routes?.find((r) => r.id === routeId);
  const isPeak = minute >= PEAK_START_MIN && minute < PEAK_END_MIN;
  if (isPeak) return route?.headway?.peak ?? 10;
  return route?.headway?.offPeak ?? 15;
}

function sortQueue(queue) {
  return queue
    .map((bus, idx) => ({ bus, idx }))
    .sort((a, b) => a.bus.arrivalMinute - b.bus.arrivalMinute || a.idx - b.idx)
    .map((x) => x.bus);
}

function stripIncidentFlags(bus) {
  const { crowded: _c, delayed: _d, ...rest } = bus;
  return rest;
}

function applyDelayBus(queue, minutes, rng) {
  const targetIdx = queue.findIndex((b) => b.target);
  if (targetIdx === -1 || !(minutes > 0)) return queue;

  const target = queue[targetIdx];
  const origArrival = target.arrivalMinute;
  const newArrival = origArrival + minutes;

  const beforeOthers = queue.filter((b) => !b.target && b.arrivalMinute <= origArrival);
  const templates = beforeOthers.length > 0 ? beforeOthers : queue.filter((b) => !b.target);

  const next = queue.map((b, i) =>
    i === targetIdx
      ? { ...b, arrivalMinute: newArrival, delayed: (b.delayed ?? 0) + minutes }
      : { ...b },
  );

  if (templates.length > 0) {
    const occupied = new Set(next.map((b) => b.arrivalMinute));
    const freeSlots = [];
    for (let m = origArrival + 1; m < newArrival; m += 1) {
      if (!occupied.has(m)) freeSlots.push(m);
    }
    const desired = 1 + Math.floor(rng() * 2); // seed 기반 1~2대
    const addCount = Math.min(desired, freeSlots.length);
    const pool = [...freeSlots];

    for (let i = 0; i < addCount; i += 1) {
      const slotIdx = Math.floor(rng() * pool.length);
      const slot = pool.splice(slotIdx, 1)[0];
      const tpl = templates[Math.floor(rng() * templates.length)];
      next.push({ ...stripIncidentFlags(tpl), arrivalMinute: slot, target: false });
    }
  }

  return sortQueue(next);
}

function applySkipBus(world, queue, count) {
  const idx = queue.findIndex((b) => b.target && !b.crowded);
  if (idx === -1 || !(count > 0)) return queue;

  const next = queue.map((b) => ({ ...b }));
  let prev = next[idx];
  const base = stripIncidentFlags(prev);

  for (let i = 0; i < count; i += 1) {
    prev.crowded = true;
    const hw = getHeadway(world, prev.routeId, prev.arrivalMinute);
    const replacement = { ...base, arrivalMinute: prev.arrivalMinute + hw, target: true };
    next.push(replacement);
    prev = replacement;
  }

  return sortQueue(next);
}

// 정류장 비는 '버스 한 대가 떠난 뒤' 시작된다 → 첫 버스가 회사 버스면 비가 오기 전에 타 버려 사건이 사라짐.
// 회사 버스 앞에 다른 버스가 없으면 다른 번호 버스 1대를 앞에 넣는다 (빈 시각이 없으면 회사 버스를 2분 늦춤).
function ensureBusBeforeTarget(queue, atStop, rng) {
  const targetIdx = queue.findIndex((b) => b.target);
  if (targetIdx !== 0) return queue;
  const templates = queue.filter((b) => !b.target);
  if (!templates.length) return queue;
  const next = queue.map((b) => ({ ...b }));
  const target = next[0];
  const occupied = new Set(next.map((b) => b.arrivalMinute));
  const from = Number.isFinite(atStop) ? atStop : target.arrivalMinute - 2;
  let slot = null;
  for (let m = target.arrivalMinute - 1; m >= from; m -= 1) if (!occupied.has(m)) { slot = m; break; }
  if (slot === null) {
    slot = target.arrivalMinute;
    target.arrivalMinute += 2;
  }
  const tpl = templates[Math.floor(rng() * templates.length)];
  next.push({ ...stripIncidentFlags(tpl), arrivalMinute: slot, target: false });
  return sortQueue(next);
}

function collectEffects(world, incidentIds) {
  const byId = new Map((world?.incidents ?? []).map((inc) => [inc.id, inc]));
  const effects = [];
  for (const id of incidentIds ?? []) {
    const inc = byId.get(id);
    if (inc?.effects) effects.push(...inc.effects);
  }
  return effects;
}

/**
 * world와 run을 받아 사건 효과를 반영한 새 run을 반환한다(원본 불변).
 */
export function applyIncidents(world, run) {
  const rng = createRng(run.seed);
  const effects = collectEffects(world, run.incidents);

  let busQueue = (run.busQueue ?? []).map((b) => ({ ...b }));
  let cardLowBalance = Boolean(run.cardLowBalance);
  let relocatedStop = run.relocatedStop ? { ...run.relocatedStop } : null;
  const cueDisabled = [...(run.cueDisabled ?? [])];
  let rainAtBusStop = Boolean(run.rainAtBusStop);

  const incidentFx = {
    busDelayMin: 0,
    crowded: false,
    lowBalance: cardLowBalance,
    relocated: Boolean(relocatedStop),
    rain: rainAtBusStop,
  };

  // delayBus를 skipBus보다 먼저 적용해 지연된 첫 회사 버스 뒤에 만원 대체 버스가 배치되게 한다.
  for (const fx of effects) {
    if (fx.type === 'delayBus' && fx.minutes > 0) {
      busQueue = applyDelayBus(busQueue, fx.minutes, rng);
      incidentFx.busDelayMin += fx.minutes;
    }
  }

  for (const fx of effects) {
    if (fx.type === 'skipBus' && fx.count > 0) {
      busQueue = applySkipBus(world, busQueue, fx.count);
      incidentFx.crowded = true;
    } else if (fx.type === 'cardProblem' && fx.kind === 'lowBalance') {
      cardLowBalance = true;
      incidentFx.lowBalance = true;
    } else if (fx.type === 'relocateStop') {
      relocatedStop = {
        fromStopId: fx.stopId,
        toStopId: fx.toStopId,
        notice: fx.notice,
      };
      incidentFx.relocated = true;
    } else if (fx.type === 'disableCue' && fx.cue) {
      if (!cueDisabled.includes(fx.cue)) cueDisabled.push(fx.cue);
    } else if (fx.type === 'weatherChange' && fx.to === 'rain' && (fx.at ?? 'busStop') === 'busStop') {
      rainAtBusStop = true;
      incidentFx.rain = true;
    }
  }

  if (rainAtBusStop) busQueue = ensureBusBeforeTarget(busQueue, (run.plan?.atStop ?? NaN) + (run.lateStartMin ?? 0) + (run.walkLateMin ?? 0), rng);

  const boardableTarget = [...busQueue].reverse().find((b) => b.target && !b.crowded)
    ?? busQueue.find((b) => b.target);
  const targetHeadway = boardableTarget
    ? getHeadway(world, boardableTarget.routeId, boardableTarget.arrivalMinute)
    : (run.targetHeadway ?? 10);

  return {
    ...run,
    busQueue,
    cardLowBalance,
    relocatedStop,
    cueDisabled,
    rainAtBusStop,
    targetHeadway,
    incidentFx,
  };
}
