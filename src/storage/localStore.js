// 기기 저장소 (부수효과는 여기만, ARCHITECTURE)
// - 비동기 인터페이스 → 나중에 IndexedDB로 바꿔도 화면 코드는 그대로
// - localStorage 접근은 전부 try/catch, 실패하면 메모리에만 보관하고 status.persistent = false (교사 경고용)
import { migrate, makeBackup, readBackup } from '../engine/records.js';

const KEY = 'haessal-v3';
const BEFORE_RESTORE_KEY = `${KEY}-before-restore`;
const CORRUPT_PREFIX = `${KEY}-corrupt-`;
let memory = null;
let persistent = true;
let loadProblem = null;
let unsavedCorrupt = null;

function storage() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function preserveCorrupt(ls, raw, now) {
  let timestamp = now;
  while (ls.getItem(`${CORRUPT_PREFIX}${timestamp}`) !== null) timestamp++;
  const key = `${CORRUPT_PREFIX}${timestamp}`;
  ls.setItem(key, raw);
  const keys = Array.from({ length: ls.length }, (_, i) => ls.key(i))
    .filter((k) => k?.startsWith(CORRUPT_PREFIX))
    .sort((a, b) => Number(a.slice(CORRUPT_PREFIX.length)) - Number(b.slice(CORRUPT_PREFIX.length)));
  for (const oldest of keys.slice(0, -2)) ls.removeItem(oldest);
  return key;
}

/** 마지막 읽기 오류: null 또는 { reason, corruptKey: string | null }. */
export function lastLoadProblem() {
  return loadProblem;
}

export async function loadState(now = Date.now()) {
  const ls = storage();
  persistent = Boolean(ls);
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
  try {
    // 원본 복사에 실패했다면 새 상태로 덮어쓰기 전에 반드시 다시 보관한다.
    if (unsavedCorrupt !== null) {
      const corruptKey = preserveCorrupt(ls, unsavedCorrupt, Date.now());
      unsavedCorrupt = null;
      loadProblem = { ...loadProblem, corruptKey };
    }
    ls.setItem(KEY, JSON.stringify(state));
    return { ok: true, persistent };
  } catch {
    persistent = false; // 용량 초과·개인정보 보호 모드
    return { ok: false, persistent };
  }
}

export function storageStatus() {
  return { persistent };
}

/** 복원 직전 상태 한 칸. 용량 부족 등은 조용히 false로 알린다. */
export function saveBeforeRestore(state, now = Date.now()) {
  try {
    const ls = storage();
    if (!ls) return false;
    ls.setItem(BEFORE_RESTORE_KEY, JSON.stringify({ state, savedAt: now }));
    return true;
  } catch {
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

export function hasBeforeRestore() {
  return readBeforeRestore() !== null;
}
