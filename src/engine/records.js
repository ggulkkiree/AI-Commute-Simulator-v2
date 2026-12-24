// 저장 데이터 스키마 (M2 검토 반영: 학생별 설정 분리, schemaVersion, 마이그레이션)
// 순수 함수만. 실제 저장은 src/storage/localStore.js
import { normalizeCustom } from './customData.js';
import { clamp } from './clamp.js';
import { defaultOpenWorld, normalizeOpenWorld } from './openWorld.js';
import { normalizeAvatar, presetAvatar } from './avatar.js';
export { clamp };
//
// v2 (M11): 학생마다 openWorld (engine/openWorld.js) — 연습 기록(records)과 완전히 분리
//
// state = {
//   schemaVersion,
//   device:   { pinHash, recoveryHash, maxVolume, studentChoice }      ← 기기 공통 (교사). studentChoice = 학생 '내가 고르기' 허용
//   students: [{ id, nickname, avatar, level, routine[], sensory{}, timing, assignment{}, createdAt }]
//             assignment = 지금 할 '오늘 연습' { targetId: 'ORI'|'E1'~'E8'|'INT', level: 1~3, companyId: 'random'|회사 id, cbm, stay }
//                          끝내면 다음 연습으로 저절로 바뀜(finishRun). stay = 선생님이 '이 연습 계속'으로 둠
//   records:  [ 판 기록 ]  { studentId, at, targetId, level, support, companyId, seed, dataVersion, scoringVersion,
//               areaScores, sceneScores, total, errors, errorFree, cbm, isFullSequence, executedScenes, skippedScenes, durationSec }
//   checkpoints: { [studentId]: 이어하기 상태 }          ← 학생별
//   custom: 선생님 편집(M9) — 고친 이름(정류장·버스·회사·담당자)과 추가한 연습 레벨 (engine/customData.js normalizeCustom)
//   activeStudentId
// }

export const SCHEMA_VERSION = 2;

/** 아침 준비 활동 목록 (나의 아침 루틴에서 고름) */
export const ROUTINE_ACTIVITIES = [
  { id: 'wash', name: '세수·양치', defaultMinutes: 5 },
  { id: 'shower', name: '샤워', defaultMinutes: 15 },
  { id: 'dress', name: '옷 입기', defaultMinutes: 10 },
  { id: 'breakfast', name: '아침 먹기', defaultMinutes: 15 },
  { id: 'medicine', name: '약 먹기', defaultMinutes: 2 },
  { id: 'bag', name: '가방 챙기기', defaultMinutes: 5 },
  { id: 'hair', name: '머리 정리', defaultMinutes: 5 },
];

export const LEVELS = ['ga', 'na', 'da'];
export const TIMINGS = ['normal', 'slow', 'unlimited'];

export const DEFAULT_SENSORY = {
  reduceMotion: false,
  highContrast: false,
  textSize: 'normal',
  speechRate: 1,      // 0.7 ~ 1.0
  speechRateSet: false,
  voice: 'ai',        // ai (pre-generated F1) | device
  voiceVolume: 1,     // 0 ~ 1
  sfxVolume: 0.7,     // 0 ~ 1 (효과음 따로: 청각 과민 대응)
};

const routine = (...pairs) => pairs.map(([activityId, minutes]) => ({ activityId, minutes }));

/** 기본 학생 5명. 실명 대신 별명, 모습은 처음 모습 5가지 (학생·선생님이 꾸미기로 바꿈) */
export function defaultStudents(now = 0) {
  return [
    { id: 's01', nickname: '학생 1', avatarFrom: 'student01', level: 'na', routine: routine(['wash', 5], ['shower', 15], ['dress', 10], ['breakfast', 15], ['bag', 5]) },
    { id: 's02', nickname: '학생 2', avatarFrom: 'student02', level: 'na', routine: routine(['wash', 5], ['dress', 10], ['breakfast', 10], ['bag', 5]) },
    { id: 's03', nickname: '학생 3', avatarFrom: 'student03', level: 'ga', routine: routine(['shower', 10], ['dress', 5], ['breakfast', 10]) },
    { id: 's04', nickname: '학생 4', avatarFrom: 'student04', level: 'da', routine: routine(['wash', 10], ['dress', 15], ['breakfast', 20], ['medicine', 5], ['bag', 10]) },
    { id: 's05', nickname: '학생 5', avatarFrom: 'student05', level: 'na', routine: routine(['wash', 5], ['hair', 10], ['dress', 10], ['breakfast', 15], ['bag', 5]) },
  ].map(({ avatarFrom, ...s }) => ({ ...s, avatar: presetAvatar(avatarFrom), sensory: { ...DEFAULT_SENSORY }, timing: 'normal', assignment: { ...DEFAULT_ASSIGNMENT }, choice: 'class', openWorld: defaultOpenWorld(), createdAt: now }));
}

export function createDefaultState(now = 0) {
  return {
    schemaVersion: SCHEMA_VERSION,
    device: { pinHash: null, recoveryHash: null, maxVolume: 1, studentChoice: false },
    students: defaultStudents(now),
    records: [],
    checkpoints: {},
    activeStudentId: null,
    custom: normalizeCustom(null),
  };
}

/** 아침 루틴 합계(분) */
export function routineTotal(r = []) {
  return r.reduce((s, x) => s + (Number(x.minutes) || 0), 0);
}


// 연습 대상 id (data/practice.js와 같은 목록 — 저장값 검사용으로 여기에도 둠)
export const TARGET_IDS = ['ORI', 'E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8', 'INT'];
export const DEFAULT_ASSIGNMENT = { targetId: 'ORI', level: 1, companyId: 'random', cbm: false, stay: false };

export function normalizeAssignment(a) {
  const targetId = TARGET_IDS.includes(a?.targetId) ? a.targetId : DEFAULT_ASSIGNMENT.targetId;
  return {
    targetId,
    level: targetId === 'ORI' ? 1 : Math.round(clamp(a?.level, 1, targetId === 'INT' ? 3 : 9, 1)), // 4~9단계 = 선생님이 만든 연습 (M9 편집)
    companyId: typeof a?.companyId === 'string' && a.companyId ? a.companyId : 'random',
    cbm: targetId === 'INT' && Boolean(a?.cbm), // CBM 측정은 통합 단계에서만 (재구성안 5장)
    stay: Boolean(a?.stay),
  };
}

/** 저절로 이어지는 순서 (선생님 2026-12-24): 처음 배우기 → 1단계 연습 8가지 → 실전 1단계 → 2단계 … → 실전 3단계. 그다음은 오픈월드(입장 기준은 data/practice.js unlockRule) */
export const PRACTICE_PATH = [{ targetId: 'ORI', level: 1 }, ...[1, 2, 3].flatMap((level) => TARGET_IDS.slice(1).map((targetId) => ({ targetId, level })))];
const pathAt = (x) => PRACTICE_PATH.findIndex((p) => p.targetId === x?.targetId && p.level === x?.level);

/**
 * 방금 끝낸 연습(finished) 다음에 할 것: 그 뒤에서 아직 안 해 본 첫 번째 (다 했으면 실전 3단계 그대로)
 * - CBM 측정이나 선생님이 만든 단계(4~9)는 순서에 없음 → 그 전에 하던 곳에서 이어 감. 선생님이 '제외'한 판은 안 한 것으로 봄
 * @param records 그 학생의 판 기록 (방금 끝낸 것까지)
 */
export function nextPractice(records, finished) {
  const own = records.filter((r) => !r.cbm && !r.excluded && pathAt(r) >= 0);
  const done = new Set(own.map(pathAt));
  let at = finished?.cbm ? -1 : pathAt(finished);
  if (at < 0) at = pathAt(own.filter((r) => !r.chosen).at(-1));
  return PRACTICE_PATH.find((_, i) => i > at && !done.has(i)) ?? PRACTICE_PATH.at(-1);
}

// 학생별 '내가 고르기': class = 교실 공통 설정 따르기, on = 이 학생만 켜기, off = 이 학생만 끄기 (M9)
export const CHOICE_MODES = ['class', 'on', 'off'];
export function choiceAllowed(student, device) {
  if (student?.choice === 'on') return true;
  if (student?.choice === 'off') return false;
  return Boolean(device?.studentChoice);
}

/** 선생님이 오늘 연습을 정함. 바뀌면 그 학생의 이어하기는 지움 (M5 계획 검토) */
export function setAssignment(state, studentId, assignment) {
  const next = normalizeAssignment(assignment);
  let changed = false;
  const students = state.students.map((s) => {
    if (s.id !== studentId) return s;
    changed = JSON.stringify({ ...s.assignment, stay: null }) !== JSON.stringify({ ...next, stay: null }); // '이 연습 계속'만 바꿨으면 하던 판은 그대로
    return { ...s, assignment: next };
  });
  const out = { ...state, students };
  return changed ? clearCheckpoint(out, studentId) : out;
}

function normalizeStudent(s, i, now) {
  const known = new Set(ROUTINE_ACTIVITIES.map((a) => a.id));
  const seenActivity = new Set();
  const nick = String(s?.nickname ?? '').trim().slice(0, 20);
  return {
    id: String(s?.id ?? `s${String(i + 1).padStart(2, '0')}`),
    nickname: nick || `학생 ${i + 1}`,
    // 커스텀 캐릭터 (2026-12-11). 예전 characterId 는 비슷한 처음 모습으로 옮기고 버림
    avatar: normalizeAvatar(s?.avatar, presetAvatar(s?.characterId, i)),
    level: LEVELS.includes(s?.level) ? s.level : 'na',
    routine: (Array.isArray(s?.routine) ? s.routine : [])
      .filter((x) => known.has(x?.activityId) && !seenActivity.has(x.activityId) && seenActivity.add(x.activityId))
      .map((x) => ({ activityId: x.activityId, minutes: Math.round(clamp(x.minutes, 1, 60, 5)) })),
    sensory: {
      reduceMotion: Boolean(s?.sensory?.reduceMotion),
      highContrast: Boolean(s?.sensory?.highContrast),
      textSize: ['normal', 'large', 'xlarge'].includes(s?.sensory?.textSize) ? s.sensory.textSize : 'normal',
      speechRate: clamp(s?.sensory?.speechRate, 0.7, 1, 1),
      speechRateSet: Boolean(s?.sensory?.speechRateSet), // 선생님이 직접 정한 속도 (아니면 지원 수준의 속도)
      voice: s?.sensory?.voice === 'device' ? 'device' : 'ai',
      voiceVolume: clamp(s?.sensory?.voiceVolume, 0, 1, 1),
      sfxVolume: clamp(s?.sensory?.sfxVolume, 0, 1, 0.7),
    },
    timing: TIMINGS.includes(s?.timing) ? s.timing : 'normal',
    assignment: normalizeAssignment(s?.assignment),
    choice: CHOICE_MODES.includes(s?.choice) ? s.choice : 'class', // 학생별 '내가 고르기' (M9)
    cbmPlan: normalizeCbmPlan(s?.cbmPlan),
    openWorld: normalizeOpenWorld(s?.openWorld), // M11 (v1 → v2: 없으면 기본값)
    createdAt: Number(s?.createdAt) || now,
  };
}

/** 선생님 CBM 계획 (M9): 목표(몇 번째 측정까지 몇 점) + 위상 변경(지원·교수 전략을 바꾼 시각) */
function normalizeCbmPlan(p) {
  const g = p?.goal;
  const goal = g && Number.isFinite(Number(g.total)) && Number.isFinite(Number(g.byIndex))
    ? { total: Math.round(clamp(g.total, 0, 100, 80)), byIndex: Math.round(clamp(g.byIndex, 4, 60, 12)) }
    : null;
  const phases = (Array.isArray(p?.phases) ? p.phases : [])
    .filter((x) => Number.isFinite(Number(x?.at)))
    .map((x) => ({ at: Number(x.at), label: String(x.label ?? '').trim().slice(0, 20) || '변경' }))
    .slice(0, 20);
  return { goal, phases };
}

const isPlainObject = (value) => value !== null && typeof value === 'object'
  && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

function validRecord(record) {
  return isPlainObject(record) && typeof record.studentId === 'string' && record.studentId.length > 0
    && typeof record.at === 'number' && Number.isFinite(record.at)
    // 예전 기록(v1)엔 areaScores가 없을 수 있음 — 없으면 살리고, 있는데 모양이 틀릴 때만 뺀다
    && (record.areaScores == null || isPlainObject(record.areaScores));
}

function validCheckpoint(cp) {
  if (!isPlainObject(cp) || !isPlainObject(cp.runSpec)
    || typeof cp.runSpec.dataVersion !== 'string' || !cp.runSpec.dataVersion
    || !Number.isInteger(cp.sceneIndex) || cp.sceneIndex < 0) return false;
  if (!isPlainObject(cp.runSpec.plan) || typeof cp.runSpec.companyId !== 'string' || !cp.runSpec.companyId) return false; // 이것이 없으면 이어서 할 화면을 그릴 수 없음
  if (cp.runSpec.busQueue != null && (!Array.isArray(cp.runSpec.busQueue) || !cp.runSpec.busQueue.every(isPlainObject))) return false;
  if (typeof cp.scene !== 'string' || !cp.scene) return false;
  if (cp.sceneState != null && !isPlainObject(cp.sceneState)) return false;
  if (cp.clock != null && !Number.isFinite(cp.clock)) return false;
  if (cp.boardClock != null && !Number.isFinite(cp.boardClock)) return false;
  if (cp.savedAt != null && !Number.isFinite(cp.savedAt)) return false;
  if (cp.practice != null) {
    const p = cp.practice;
    if (!isPlainObject(p) || !Array.isArray(p.scenes) || !Array.isArray(p.summaries)
      || p.index !== cp.sceneIndex || cp.sceneIndex >= p.scenes.length
      || !p.scenes.every((s) => isPlainObject(s) && typeof s.scene === 'string')) return false;
  }
  return true;
}

/**
 * 저장된 값을 현재 스키마로 바꾼다. 알 수 없는 값·깨진 값은 기본값으로 고친다.
 * 반환: { state, migrated: boolean, problems: string[] }
 */
export function migrate(raw, now = 0) {
  const problems = [];
  if (!isPlainObject(raw)) {
    return { state: createDefaultState(now), migrated: true, problems: raw == null ? [] : ['저장 값이 객체가 아님 → 새로 시작'] };
  }
  let data = { ...raw };
  const from = Number(data.schemaVersion) || 0;
  if (from > SCHEMA_VERSION) problems.push(`더 새로운 버전(${from})의 기록 → 아는 부분만 읽음`);
  // v0(버전 없음) → v1: settings 하나로 되어 있던 것을 학생별로 옮김 (미래 대비 예시)
  if (from < 1 && data.settings && Array.isArray(data.students)) {
    data.students = data.students.map((s) => ({ ...s, level: s.level ?? data.settings.level, sensory: s.sensory ?? data.settings.sensory }));
  }
  const students = Array.isArray(data.students) && data.students.length
    ? data.students.map((s, i) => normalizeStudent(s, i, now))
    : (problems.push('학생 목록이 없음 → 기본 학생'), defaultStudents(now));
  // id 중복 제거
  const seen = new Set();
  const uniq = students.filter((s) => (seen.has(s.id) ? (problems.push(`학생 id 중복 ${s.id}`), false) : seen.add(s.id)));
  const ids = new Set(uniq.map((s) => s.id));
  const checkpointEntries = isPlainObject(data.checkpoints) ? Object.entries(data.checkpoints) : [];
  const checkpoints = Object.fromEntries(checkpointEntries.filter(([id, cp]) => ids.has(id) && validCheckpoint(cp)));
  const badCheckpoints = checkpointEntries.length - Object.keys(checkpoints).length;
  if (badCheckpoints) problems.push(`이어하기 ${badCheckpoints}개가 망가졌거나 학생이 없어 뺐어요.`);
  if (data.checkpoints != null && !isPlainObject(data.checkpoints)) problems.push('이어하기 목록이 망가져서 뺐어요.');
  const inputRecords = Array.isArray(data.records) ? data.records : [];
  const validRecords = inputRecords.filter((r) => validRecord(r) && ids.has(r.studentId));
  const badRecords = inputRecords.length - validRecords.length;
  if (badRecords) problems.push(`기록 ${badRecords}개가 망가졌거나 학생이 없어 뺐어요.`);
  // 날짜순으로 최근 300개를 고르되, 남긴 기록의 원래 순서는 유지한다.
  const counts = new Map();
  const kept = new Set(validRecords.map((r, i) => ({ r, i })).sort((a, b) => b.r.at - a.r.at || b.i - a.i).filter(({ r }) => {
    const n = (counts.get(r.studentId) ?? 0) + 1;
    counts.set(r.studentId, n);
    return n <= MAX_RECORDS_PER_STUDENT;
  }).map(({ i }) => i));
  const records = validRecords.filter((r, i) => kept.has(i));
  if (records.length < validRecords.length) problems.push(`학생당 최근 ${MAX_RECORDS_PER_STUDENT}개만 남겨 오래된 기록 ${validRecords.length - records.length}개를 뺐어요.`);
  // 저절로 넘어가기가 생기기 전(assignment.stay 없음)에 처음 배우기를 끝낸 학생은 다음 연습부터 (2026-12-24)
  const before = new Set((Array.isArray(data.students) ? data.students : []).filter((s) => s?.assignment && s.assignment.stay === undefined).map((s) => s.id));
  const moved = uniq.map((s) => {
    const mine = before.has(s.id) && s.assignment.targetId === 'ORI' ? records.filter((r) => r.studentId === s.id && !r.excluded) : [];
    return mine.some((r) => r.targetId === 'ORI') ? { ...s, assignment: { ...s.assignment, ...nextPractice(mine, PRACTICE_PATH[0]) } } : s;
  });
  const state = {
    schemaVersion: SCHEMA_VERSION,
    device: {
      // PIN은 해시로만 저장 (engine/teacherLock.js)
      pinHash: typeof data.device?.pinHash === 'string' && data.device.pinHash ? data.device.pinHash : null,
      recoveryHash: typeof data.device?.recoveryHash === 'string' && data.device.recoveryHash ? data.device.recoveryHash : null,
      maxVolume: clamp(data.device?.maxVolume, 0, 1, 1),
      studentChoice: Boolean(data.device?.studentChoice),
    },
    students: moved,
    records,
    checkpoints,
    activeStudentId: ids.has(data.activeStudentId) ? data.activeStudentId : null,
    custom: normalizeCustom(data.custom), // 선생님 편집(M9): 고친 이름·추가한 연습
  };
  return { state, migrated: from !== SCHEMA_VERSION, problems };
}

/** 백업 파일 내용 만들기 (JSON 전체 백업, M2 검토 반영) */
export const BACKUP_APP = 'haessal-commute-v3';
export function makeBackup(state, now = 0) {
  return { app: BACKUP_APP, exportedAt: now, schemaVersion: SCHEMA_VERSION, state };
}

/** 백업 파일 읽기: 우리 앱 백업이 아니면 거절, 맞으면 현재 스키마로 고쳐서 돌려줌
 *  (기기 PIN은 복원할 때 지금 기기 값을 유지한다: useAppState.replaceState) */
export function readBackup(obj, now = 0) {
  if (!obj || typeof obj !== 'object' || obj.app !== BACKUP_APP || !obj.state) {
    return { ok: false, reason: '햇살시 출근 시뮬레이터 백업 파일이 아니에요.' };
  }
  if (!isPlainObject(obj.state) || !Array.isArray(obj.state.students) || !Array.isArray(obj.state.records)) {
    return { ok: false, reason: '백업의 학생 목록이나 기록 목록이 올바르지 않아요.' };
  }
  const { state, problems } = migrate(obj.state, now);
  return {
    ok: true,
    state,
    problems,
    summary: { students: state.students.length, records: state.records.length, exportedAt: obj.exportedAt ?? null },
  };
}

/** 백업 파일 이름: haessal-backup-2026-12-05.json */
export function backupFileName(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `haessal-backup-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.json`;
}

/** 이어하기 저장 (학생별). checkpoint = { runSpec, sceneIndex, sceneState, clock, decisions, savedAt } */
export function saveCheckpoint(state, studentId, checkpoint) {
  return { ...state, checkpoints: { ...state.checkpoints, [studentId]: checkpoint } };
}

/** 판이 끝나면 지운다 */
export function clearCheckpoint(state, studentId) {
  const { [studentId]: _gone, ...rest } = state.checkpoints;
  return { ...state, checkpoints: rest };
}

/** 이어하기 불러오기: 데이터 버전이 다르거나 모양이 깨졌으면 null(새로 시작) */
export function loadCheckpoint(state, studentId, dataVersion) {
  const cp = state.checkpoints?.[studentId];
  if (!cp || typeof cp !== 'object' || !cp.runSpec) return null;
  if (cp.runSpec.dataVersion !== dataVersion) return null;
  if (!Number.isInteger(cp.sceneIndex) || cp.sceneIndex < 0) return null;
  return cp;
}

/** 학생 하나 고치기 (불변) */
export function updateStudent(state, studentId, patch) {
  return {
    ...state,
    students: state.students.map((s, i) => (s.id === studentId ? normalizeStudent({ ...s, ...patch, sensory: { ...s.sensory, ...(patch.sensory ?? {}) } }, i, s.createdAt) : s)),
  };
}

/** 오픈월드 상태 고치기 (그 학생만, 결과는 normalizeOpenWorld로 고쳐 저장) */
export function updateOpenWorld(state, studentId, fn) {
  return {
    ...state,
    students: state.students.map((s) => (s.id === studentId ? { ...s, openWorld: normalizeOpenWorld(fn(s.openWorld ?? defaultOpenWorld())) } : s)),
  };
}

/** 새 학생의 이름 '학생 6': 이미 있는 이름이면 다음 번호 */
export function newNickname(students) {
  let n = students.length + 1;
  while (students.some((s) => s.nickname.trim() === `학생 ${n}`)) n += 1;
  return `학생 ${n}`;
}

/** 학생 추가 */
export function addStudent(state, nickname, now = 0) {
  let n = state.students.length + 1;
  let id = `s${String(n).padStart(2, '0')}`;
  const ids = new Set(state.students.map((s) => s.id));
  while (ids.has(id)) id = `s${String(++n).padStart(2, '0')}`;
  const s = normalizeStudent({ id, nickname, avatar: presetAvatar(null, n - 1), routine: defaultStudents()[0].routine }, n - 1, now);
  return { ...state, students: [...state.students, s] };
}

/** 학생과 그 학생의 모든 데이터를 삭제. 빈 학급은 현재 화면에서 지원하지 않는다.
 * 반환: { state, reason: string | null } (거절하면 원래 state 그대로) */
export function removeStudents(state, ids) {
  const removed = new Set(ids);
  const students = state.students.filter((s) => !removed.has(s.id));
  if (!students.length) return { state, reason: '학생은 적어도 한 명 남겨 주세요.' };
  return {
    state: {
      ...state,
      students,
      records: state.records.filter((r) => !removed.has(r.studentId)),
      checkpoints: Object.fromEntries(Object.entries(state.checkpoints).filter(([id]) => !removed.has(id))),
      activeStudentId: removed.has(state.activeStudentId) ? null : state.activeStudentId,
    },
    reason: null,
  };
}

// ── 판 기록 (M5) ──
export const MAX_RECORDS_PER_STUDENT = 300; // 오래된 것은 지움 (월별 요약으로 접기는 M9)

/** 판 기록 추가 (학생당 최근 300판만) */
export function addRecord(state, record) {
  const mine = state.records.filter((r) => r.studentId === record.studentId);
  let records = [...state.records, record];
  if (mine.length + 1 > MAX_RECORDS_PER_STUDENT) {
    const drop = new Set(mine.slice(0, mine.length + 1 - MAX_RECORDS_PER_STUDENT));
    records = records.filter((r) => !drop.has(r));
  }
  return { ...state, records };
}

/**
 * 한 판이 끝남: 기록을 남기고, 정해진 '오늘 연습'을 끝낸 것이면 다음 연습으로 바꿈 (선생님 2026-12-24 '저절로도 넣어 올리기')
 * 학생이 고른 다른 연습이나 '한 번 더'로 한 앞 연습이면 오늘 연습은 그대로
 */
export function finishRun(state, record) {
  const out = addRecord(state, record);
  const a = state.students.find((s) => s.id === record.studentId)?.assignment;
  if (!a || a.targetId !== record.targetId || a.level !== record.level || Boolean(a.cbm) !== Boolean(record.cbm)) return out;
  const next = a.stay ? null : nextPractice(out.records.filter((r) => r.studentId === record.studentId), record);
  return setAssignment(out, record.studentId, { ...a, ...next, cbm: false }); // CBM 측정은 한 판으로 끝 (같은 판을 반복하면 측정이 아님 — M5 결과 검토)
}

/** 선생님이 기록을 '제외'(시범·잘못 누른 판) 또는 되돌리기 — 지우지 않고 표시만 (해금·CBM에서 빠짐) */
export function setRecordExcluded(state, studentId, at, excluded) {
  return { ...state, records: state.records.map((r) => (r.studentId === studentId && r.at === at ? { ...r, excluded: Boolean(excluded) } : r)) };
}
