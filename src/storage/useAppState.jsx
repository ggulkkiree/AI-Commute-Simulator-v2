import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { loadState, saveState } from './localStore.js';
import { updateStudent as upd, addStudent as add } from '../engine/records.js';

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

  const value = useMemo(() => {
    const active = state?.students.find((s) => s.id === state.activeStudentId) ?? null;
    return { state, active, persistent, problems, selectStudent, updateStudent, addStudent, setDevice };
  }, [state, persistent, problems, selectStudent, updateStudent, addStudent, setDevice]);

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState는 AppStateProvider 안에서 써야 해요');
  return ctx;
}
