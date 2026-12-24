import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { loadState, saveState, lastLoadProblem, saveBeforeRestore, readBeforeRestore, clearBeforeRestore, hasBeforeRestore, scrubRemovedStudents } from './localStore.js';
import { applyWorldCustom } from '../data/index.js';
import { updateStudent as upd, addStudent as add, removeStudents as remove, saveCheckpoint as saveCp, clearCheckpoint as clearCp, setAssignment as setAsg, addRecord as addRec, setRecordExcluded as setExcl, updateOpenWorld as updOw } from '../engine/records.js';

// 앱 전체 상태 (학생 목록·설정·기록). 바뀔 때마다 저장.
const AppStateContext = createContext(null);

export function AppStateProvider({ children }) {
  const [state, setState] = useState(null);
  const [persistent, setPersistent] = useState(true);
  const [problems, setProblems] = useState([]);
  const [storageProblem, setStorageProblem] = useState(false);
  const [canUndoRestore, setCanUndoRestore] = useState(false);
  const [loadIssue, setLoadIssue] = useState(null); // lastLoadProblem()을 화면이 다시 그려지게 따라감
  const [corruptTick, setCorruptTick] = useState(0); // 망가진 원본 사본 목록이 바뀜
  const [dataEpoch, setDataEpoch] = useState(0); // 백업 복원·되돌리기로 데이터가 통째로 바뀐 횟수 (진행 중 장면 정리용)
  const loaded = useRef(null); // 저장소에서 읽은 그대로의 상태
  const issueRef = useRef(null);

  useEffect(() => {
    loadState().then((r) => {
      loaded.current = r.state;
      setState(r.state); setPersistent(r.persistent); setProblems(r.problems);
      if (!r.persistent || lastLoadProblem()) setStorageProblem(true);
      issueRef.current = lastLoadProblem();
      setLoadIssue(issueRef.current);
      setCanUndoRestore(hasBeforeRestore());
    });
  }, []);

  useEffect(() => {
    if (!state || state === loaded.current) return; // 읽기만 했으면 다시 쓰지 않음 (망가진 원본·더 새로운 버전의 기록을 열자마자 덮지 않게)
    saveState(state).then((r) => {
      setPersistent(r.persistent);
      if (!r.ok) setStorageProblem(true);
      const p = lastLoadProblem();
      if (p !== issueRef.current) { issueRef.current = p; setLoadIssue(p); setCorruptTick((n) => n + 1); }
    });
  }, [state]);
  /** 망가진 원본 사본을 지운 뒤 등: 저장소 쪽 상태를 다시 읽음 */
  const refreshStorageInfo = useCallback(() => { issueRef.current = lastLoadProblem(); setLoadIssue(issueRef.current); setCorruptTick((n) => n + 1); setCanUndoRestore(hasBeforeRestore()); }, []);

  const selectStudent = useCallback((id) => setState((s) => ({ ...s, activeStudentId: id })), []);
  const updateStudent = useCallback((id, patch) => setState((s) => upd(s, id, patch)), []);
  const addStudent = useCallback((nickname) => setState((s) => add(s, nickname, Date.now())), []);
  /** { state, reason } — 거절 이유가 있으면 현재 상태를 유지한다. */
  // 지운 학생은 기기에 남은 사본(복원 전 사본·망가진 원본)에서도 지움 → { ..., scrub: { beforeRestore, corruptRemoved } }
  const removeStudents = useCallback((ids) => {
    const result = remove(state, ids);
    if (result.reason) return result;
    setState((s) => remove(s, ids).state);
    const scrub = scrubRemovedStudents(state.students.filter((s) => ids.includes(s.id)));
    refreshStorageInfo();
    return { ...result, scrub };
  }, [state, refreshStorageInfo]);
  const setDevice = useCallback((patch) => setState((s) => ({ ...s, device: { ...s.device, ...patch } })), []);
  /** 백업 복원: 기기 PIN은 지금 기기 것을 유지 (백업 파일로 잠금이 풀리거나 바뀌지 않게) */
  // 반환값은 복원 전 사본 저장 성공 여부. 사본 실패도 storageProblem으로 알린다.
  const replaceState = useCallback((next) => {
    const saved = saveBeforeRestore(state);
    setCanUndoRestore(hasBeforeRestore());
    if (!saved) setStorageProblem(true);
    setState((s) => ({ ...next, device: { ...next.device, pinHash: s.device.pinHash, recoveryHash: s.device.recoveryHash }, activeStudentId: null }));
    setDataEpoch((n) => n + 1);
    return saved;
  }, [state]);
  /** 복원 직전 사본으로 되돌리기. 사본이 없거나 망가졌으면 false. */
  const undoRestore = useCallback(() => {
    const saved = readBeforeRestore();
    if (!saved) return false;
    setState((s) => ({ ...saved.state, device: { ...saved.state.device, pinHash: s.device.pinHash, recoveryHash: s.device.recoveryHash }, activeStudentId: null }));
    clearBeforeRestore(); // 한 번 되돌렸으면 끝. 며칠 뒤 다시 눌러 새 기록까지 옛것으로 덮지 않게
    setCanUndoRestore(false);
    setDataEpoch((n) => n + 1);
    return true;
  }, []);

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
    return { state, active, persistent, storageProblem, problems, canUndoRestore, loadIssue, corruptTick, dataEpoch, refreshStorageInfo, hasUndoRestore: hasBeforeRestore, undoRestore, selectStudent, updateStudent, addStudent, removeStudents, setDevice, replaceState, saveCheckpoint, clearCheckpoint, setAssignment, addRecord, setRecordExcluded, setCustom, updateOpenWorld };
  }, [state, persistent, storageProblem, problems, canUndoRestore, loadIssue, corruptTick, dataEpoch, refreshStorageInfo, undoRestore, selectStudent, updateStudent, addStudent, removeStudents, setDevice, replaceState, saveCheckpoint, clearCheckpoint, setAssignment, addRecord, setRecordExcluded, setCustom, updateOpenWorld]);

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState는 AppStateProvider 안에서 써야 해요');
  return ctx;
}
