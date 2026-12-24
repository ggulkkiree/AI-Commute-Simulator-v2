// 기기 저장소 (부수효과는 여기만, ARCHITECTURE)
// - 비동기 인터페이스 → 나중에 IndexedDB로 바꿔도 화면 코드는 그대로
// - localStorage 접근은 전부 try/catch, 실패하면 메모리에만 보관하고 status.persistent = false (교사 경고용)
// - 이 앱이 따로 두는 칸은 정해진 개수만: 본문 1 + 복원 전 사본 1 + 망가진 원본 사본 최대 2 (M12 결과 검토)
import { migrate, makeBackup, readBackup, removeStudents as removeFromState } from '../engine/records.js';

const KEY = 'haessal-v3';
const BEFORE_RESTORE_KEY = `${KEY}-before-restore`;
const CORRUPT_PREFIX = `${KEY}-corrupt-`;
const WRITE_TEST_KEY = '__haessal_test__';
const MAX_CORRUPT_COPIES = 2;
let memory = null;
let persistent = true;
let loadProblem = null;
let unsavedCorrupt = null; // 아직 따로 보관하지 못한 망가진 원본 (본문 칸에 그대로 있음)
let heldCorrupt = null; // 보관하지 못한 채 본문을 덮어쓴 원본: 이번 실행 동안만 메모리에 (파일로 내려받기용)

function storage() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/** 실제로 써지는지 (개인정보 보호 모드·읽기 전용·용량 가득): 시험 칸을 쓰고 바로 지움 */
function writable(ls) {
  try {
    ls.setItem(WRITE_TEST_KEY, '1');
    ls.removeItem(WRITE_TEST_KEY);
    return true;
  } catch {
    try { ls.removeItem(WRITE_TEST_KEY); } catch { /* 무시 */ }
    return false;
  }
}

function corruptKeys(ls) {
  return Array.from({ length: ls.length }, (_, i) => ls.key(i))
    .filter((k) => k?.startsWith(CORRUPT_PREFIX))
    .sort((a, b) => Number(a.slice(CORRUPT_PREFIX.length)) - Number(b.slice(CORRUPT_PREFIX.length)));
}

function preserveCorrupt(ls, raw, now) {
  let timestamp = now;
  while (ls.getItem(`${CORRUPT_PREFIX}${timestamp}`) !== null) timestamp++;
  const key = `${CORRUPT_PREFIX}${timestamp}`;
  try {
    ls.setItem(key, raw);
  } catch (err) {
    // 공간이 모자라면 예전 망가진 사본부터 지우고 한 번 더 (가장 새 원본이 더 쓸모 있음, 칸 수도 늘지 않음)
    const old = corruptKeys(ls);
    if (!old.length) throw err;
    for (const k of old) ls.removeItem(k);
    ls.setItem(key, raw);
  }
  for (const oldest of corruptKeys(ls).slice(0, -MAX_CORRUPT_COPIES)) ls.removeItem(oldest);
  return key;
}

/** 마지막 읽기 오류: null 또는 { reason, corruptKey: string | null, corruptLost?: true }. */
export function lastLoadProblem() {
  return loadProblem;
}

export async function loadState(now = Date.now()) {
  const ls = storage();
  persistent = Boolean(ls) && writable(ls); // 첫 화면부터 저장 경고가 맞게 뜨도록 미리 시험
  let raw = memory;
  let text = null;
  let result;
  loadProblem = null;
  if (ls) {
    try {
      text = ls.getItem(KEY);
      raw = text !== null ? JSON.parse(text) : null;
      result = migrate(raw, now);
    } catch {
      raw = null;
      let corruptKey = null;
      if (text !== null) {
        unsavedCorrupt = text;
        try {
          corruptKey = preserveCorrupt(ls, text, now);
          unsavedCorrupt = null;
        } catch {
          persistent = false;
        }
      } else persistent = false;
      loadProblem = {
        reason: corruptKey ? '저장 값이 망가져 원본을 따로 보관했어요. 백업으로 복원해 주세요.' : '저장 값을 읽거나 원본을 따로 보관하지 못했어요. 저장소를 확인해 주세요.',
        corruptKey,
      };
    }
  }
  result ??= migrate(raw, now);
  if (loadProblem) result.problems.push(loadProblem.reason);
  memory = result.state;
  return { ...result, persistent, corruptKey: loadProblem?.corruptKey ?? null };
}

export async function saveState(state) {
  memory = state;
  const ls = storage();
  persistent = Boolean(ls);
  if (!ls) return { ok: false, persistent };
  // 망가진 원본을 아직 보관하지 못했다면 덮어쓰기 전에 한 번 더 보관해 본다.
  // 그래도 안 되면 새 저장을 영영 막지 않는다: 원본은 이번 실행 동안 메모리에 두고(파일로 내려받기) 기록을 남긴다.
  let lostRaw = null;
  if (unsavedCorrupt !== null) {
    try {
      const corruptKey = preserveCorrupt(ls, unsavedCorrupt, Date.now());
      unsavedCorrupt = null;
      loadProblem = { ...loadProblem, corruptKey };
    } catch {
      lostRaw = unsavedCorrupt;
    }
  }
  try {
    ls.setItem(KEY, JSON.stringify(state));
    if (lostRaw !== null) {
      heldCorrupt = { raw: lostRaw, savedAt: Date.now() };
      unsavedCorrupt = null;
      loadProblem = { ...loadProblem, corruptKey: null, corruptLost: true };
    }
    return { ok: true, persistent };
  } catch {
    persistent = false; // 용량 초과·개인정보 보호 모드 (본문이 그대로라 원본도 그대로)
    return { ok: false, persistent };
  }
}

export function storageStatus() {
  return { persistent };
}

/** 망가진 원본 사본 목록: [{ key, savedAt, size, inMemory? }] (오래된 것부터) */
export function listCorruptCopies() {
  const list = [];
  try {
    const ls = storage();
    if (ls) {
      for (const key of corruptKeys(ls)) {
        const raw = ls.getItem(key);
        if (raw !== null) list.push({ key, savedAt: Number(key.slice(CORRUPT_PREFIX.length)) || null, size: raw.length });
      }
    }
  } catch { /* 무시 */ }
  if (heldCorrupt) list.push({ key: 'memory', savedAt: heldCorrupt.savedAt, size: heldCorrupt.raw.length, inMemory: true });
  return list;
}

/** 망가진 원본 사본 하나의 글자 그대로 (없으면 null) */
export function readCorruptCopy(key) {
  if (key === 'memory') return heldCorrupt?.raw ?? null;
  if (!String(key).startsWith(CORRUPT_PREFIX)) return null;
  try { return storage()?.getItem(key) ?? null; } catch { return null; }
}

/** 망가진 원본 사본을 모두 지움 (메모리에 둔 것 포함). 지운 개수 */
export function removeCorruptCopies() {
  let n = 0;
  try {
    const ls = storage();
    if (ls) for (const key of corruptKeys(ls)) { ls.removeItem(key); n++; }
  } catch { /* 무시 */ }
  if (heldCorrupt) { heldCorrupt = null; n++; }
  if (unsavedCorrupt !== null) unsavedCorrupt = null; // 선생님이 지우기로 했으면 다시 보관하지 않음
  if (n > 0 && loadProblem) loadProblem = { ...loadProblem, corruptKey: null, corruptLost: false };
  return n;
}

/**
 * 복원 직전 상태 한 칸. 예전 사본을 먼저 지우고 새로 씀:
 * 실패해도 몇 주 전 사본이 남아 '되돌리기'로 엉뚱한 때로 돌아가지 않게 (M12 결과 검토). 실패하면 false.
 */
export function saveBeforeRestore(state, now = Date.now()) {
  const ls = storage();
  if (!ls) return false;
  try { ls.removeItem(BEFORE_RESTORE_KEY); } catch { /* 무시 */ }
  try {
    ls.setItem(BEFORE_RESTORE_KEY, JSON.stringify({ state, savedAt: now }));
    return true;
  } catch {
    try { ls.removeItem(BEFORE_RESTORE_KEY); } catch { /* 무시 */ }
    return false;
  }
}

/** { state, savedAt } 또는 null. 손상된 되돌리기 사본은 사용하지 않는다. */
export function readBeforeRestore() {
  try {
    const saved = JSON.parse(storage()?.getItem(BEFORE_RESTORE_KEY) ?? 'null');
    if (!saved || !Number.isFinite(saved.savedAt)) return null;
    const result = readBackup(makeBackup(saved.state));
    return result.ok ? { state: result.state, savedAt: saved.savedAt } : null;
  } catch {
    return null;
  }
}

export function clearBeforeRestore() {
  try { storage()?.removeItem(BEFORE_RESTORE_KEY); } catch { /* 무시 */ }
}

export function hasBeforeRestore() {
  return readBeforeRestore() !== null;
}

/**
 * 학생을 지운 뒤 기기에 남은 사본에서도 지움 (졸업생 개인정보가 남거나 '되돌리기'로 되살아나지 않게)
 * - 복원 전 사본: 같은 id 또는 같은 별명의 학생과 그 기록을 빼고 다시 저장. 남는 학생이 없거나 다시 쓰지 못하면 사본을 통째로 지움
 * - 망가진 원본 사본: 안을 믿고 고칠 수 없으므로 모두 지움
 * 반환: { beforeRestore: 'none' | 'scrubbed' | 'removed', corruptRemoved: number }
 */
export function scrubRemovedStudents(students) {
  const ids = new Set(students.map((s) => s.id));
  const names = new Set(students.map((s) => s.nickname?.trim()).filter(Boolean));
  let beforeRestore = 'none';
  const ls = storage();
  if (ls) {
    let saved = null;
    try { saved = JSON.parse(ls.getItem(BEFORE_RESTORE_KEY) ?? 'null'); } catch { saved = { broken: true }; }
    if (saved) {
      const copyStudents = Array.isArray(saved.state?.students) ? saved.state.students : null;
      const drop = copyStudents ? copyStudents.filter((s) => ids.has(s?.id) || names.has(s?.nickname?.trim())).map((s) => s.id) : null;
      if (drop && drop.length === 0) beforeRestore = 'none';
      else {
        let rewritten = false;
        if (drop) {
          try {
            const next = removeFromState({ records: [], checkpoints: {}, ...saved.state }, drop);
            if (!next.reason) {
              ls.setItem(BEFORE_RESTORE_KEY, JSON.stringify({ ...saved, state: next.state }));
              rewritten = true;
            }
          } catch { /* 아래에서 통째로 지움 */ }
        }
        if (!rewritten) { try { ls.removeItem(BEFORE_RESTORE_KEY); } catch { /* 무시 */ } }
        beforeRestore = rewritten ? 'scrubbed' : 'removed';
      }
    }
  }
  return { beforeRestore, corruptRemoved: removeCorruptCopies() };
}
