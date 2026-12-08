import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { loadState, saveState } from './localStore.js';
import { applyWorldCustom } from '../data/index.js';
import { updateStudent as upd, addStudent as add, saveCheckpoint as saveCp, clearCheckpoint as clearCp, setAssignment as setAsg, addRecord as addRec, setRecordExcluded as setExcl, updateOpenWorld as updOw } from '../engine/records.js';

// 앱 전체 상태 (학생 목록·설정·기록). 바뀔 때마다 저장.
const AppStateContext = createContext(null);

export function AppStateProvider({ children }) {
  const [state, setState] = useState(null);
  const [persistent, setPersistent] = useState(true);
  const [problems, setProblems] = useState([]);
  const loaded = useRef(false);

  useEffect(() => {
    loadState().then((r) => { setState(r.state); setPersistent(r.persistent); setProblems(r.problems); loaded.current = true; });
  }, []);

  useEffect(() => {
    if (!loaded.current || !state) return;
    saveState(state).then((r) => setPersistent(r.persistent));
  }, [state]);

  const selectStudent = useCallback((id) => setState((s) => ({ ...s, activeStudentId: id })), []);
  const updateStudent = useCallback((id, patch) => setState((s) => upd(s, id, patch)), []);
  const addStudent = useCallback((nickname) => setState((s) => add(s, nickname, Date.now())), []);
  const setDevice = useCallback((patch) => setState((s) => ({ ...s, device: { ...s.device, ...patch } })), []);
  /** 백업 복원: 기기 PIN은 지금 기기 것을 유지 (백업 파일로 잠금이 풀리거나 바뀌지 않게) */
  const replaceState = useCallback((next) => setState((s) => ({ ...next, device: { ...next.device, pinHash: s.device.pinHash, recoveryHash: s.device.recoveryHash }, activeStudentId: null })), []);

  const saveCheckpoint = useCallback((studentId, cp) => setState((s) => saveCp(s, studentId, { ...cp, savedAt: Date.now() })), []);
  const clearCheckpoint = useCallback((studentId) => setState((s) => clearCp(s, studentId)), []);
  const setAssignment = useCallback((studentId, a) => setState((s) => setAsg(s, studentId, a)), []);
  const addRecord = useCallback((record) => setState((s) => addRec(s, record)), []);
  const setRecordExcluded = useCallback((studentId, at, v) => setState((s) => setExcl(s, studentId, at, v)), []);
  const updateOpenWorld = useCallback((studentId, fn) => setState((s) => updOw(s, studentId, fn)), []); // M11

  // 선생님 편집(M9): 고친 이름·추가한 연습을 world에 합침 (그리기 전에, 바뀔 때만)
  const setCustom = useCallback((custom) => setState((s) => ({ ...s, custom, checkpoints: {} })), []); // 데이터가 바뀌면 이어하기는 맞지 않으므로 지움

  const value = useMemo(() => {
    applyWorldCustom(state?.custom);
    const active = state?.students.find((s) => s.id === state.activeStudentId) ?? null;
    return { state, active, persistent, problems, selectStudent, updateStudent, addStudent, setDevice, replaceState, saveCheckpoint, clearCheckpoint, setAssignment, addRecord, setRecordExcluded, setCustom, updateOpenWorld };
  }, [state, persistent, problems, selectStudent, updateStudent, addStudent, setDevice, replaceState, saveCheckpoint, clearCheckpoint, setAssignment, addRecord, setRecordExcluded, setCustom, updateOpenWorld]);

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState는 AppStateProvider 안에서 써야 해요');
  return ctx;
}
