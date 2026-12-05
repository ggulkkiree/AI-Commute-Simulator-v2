// 기기 저장소 (부수효과는 여기만, ARCHITECTURE)
// - 비동기 인터페이스 → 나중에 IndexedDB로 바꿔도 화면 코드는 그대로
// - localStorage 접근은 전부 try/catch, 실패하면 메모리에만 보관하고 status.persistent = false (교사 경고용)
import { migrate } from '../engine/records.js';

const KEY = 'haessal-v3';
let memory = null;
let persistent = true;

function storage() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const t = '__haessal_test__';
    window.localStorage.setItem(t, '1');
    window.localStorage.removeItem(t);
    return window.localStorage;
  } catch {
    return null;
  }
}

export async function loadState(now = Date.now()) {
  const ls = storage();
  persistent = Boolean(ls);
  let raw = memory;
  if (ls) {
    try {
      const text = ls.getItem(KEY);
      raw = text ? JSON.parse(text) : null;
    } catch {
      raw = null;
    }
  }
  const result = migrate(raw, now);
  memory = result.state;
  return { ...result, persistent };
}

export async function saveState(state) {
  memory = state;
  const ls = storage();
  persistent = Boolean(ls);
  if (!ls) return { ok: false, persistent };
  try {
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
