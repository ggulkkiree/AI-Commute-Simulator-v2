# M12 결과 검토 요청 (AI 출근 시뮬레이터 v3 — 특수교육 교사용, 지적장애·자폐 성인 학습자, 교실 공용 기기, 서버 없음)

지난번 당신의 문서 검토(SECURITY.md·DESIGN.md)를 받아 M12 '보안·접근성 빈틈 메우기'를 했습니다. 아래는 바뀐 것 요약과 코드 변경(diff 일부)입니다.
부탁 (한국어, 짧고 구체적으로):
1. 고친 방식 중 현장(교실·학생)에서 문제 될 점이나 빠진 경우 (최대 5개)
2. 학생 지우기·복원 되돌리기·저장 경고 흐름에서 교사가 실수할 수 있는 곳
3. '글자 크게'(학생이 읽는 글자만 1.2배/1.4배)·키보드·동작 줄이기에서 학생 쪽 위험
4. 다음에 꼭 할 것 Top 3

## 바뀐 것
- 기록: CSV 수식 시작 문자 무력화, 백업 5MB 제한·모양 검사·망가진 기록 빼고 '고친 것' 표시, 가져오기에도 학생당 300판, 백업으로 바꾸기 전 내용 보관 + 되돌리기, 망가진 저장값을 따로 보관(haessal-v3-corrupt-*)
- 학생 지우기·졸업: 지워질 것 목록(별명·기록 N판·이어하기·오픈월드) + '먼저 백업 받기' → 별명(여러 명이면 '지우기') 입력해야 빨간 버튼이 켜짐. 마지막 학생은 못 지움
- 저장 문제 경고: 학생 고르기 화면 왼쪽 위에 작게 '⚠ 기록이 저장되지 않고 있어요 · 선생님 확인'(소리 없음, 터치 막지 않음)
- 선생님 설정: 5분 입력 없으면 저절로 닫힘(연습 중이면 잠시 쉬기 화면으로), PIN 5회 틀림 30초 대기가 새로 고침에도 유지(sessionStorage+localStorage), 길게 누르기를 Enter/Space 1.5초로도
- 접근성: 알람 ▲▼·연락 칩·일하기 물건 56px, 주황 버튼 #bf5400→#a94400 위 흰 글자(4.7:1 이상), :focus-visible 파란 테두리, 지도 누를 점 Tab·Enter, 코치 '다음' 초점 허용, 모달 초점 가두기·Esc(닫기 있는 창만)·닫으면 원래 자리, 일하기 시간 제한이 학생 설정(제한 없음=타이머 없음, 느리게=1.6배)을 따름, 기기 동작 줄이기 CSS 반영, 자막 44자 넘는 문장은 쉼표·'그리고'·-고/-서 근처에서 나눔 + keep-all, 글자 기준 1em=무대 너비/80(전엔 화면 너비 기준), 안 쓰는 효과음 슬라이더 숨김
- 선생님 결정: 학생 선택 인증은 안 넣음(선생님이 교실에서 확인), '글자 크게' 학생별 설정 추가(보통·크게·아주 크게, 선생님 화면 제외), 아주 크게에서 안내 카드는 그림을 줄이고 시작 버튼을 늘 보이게 고정
- 진행 중: 걷기 JS 이동·3D 지도의 움직임도 동작 줄이기 따르게

## diff (일부)```diff
diff --git a/src/App.jsx b/src/App.jsx
index 5cb5b88..e51d748 100644
--- a/src/App.jsx
+++ b/src/App.jsx
@@ -128,6 +128,8 @@ function DwellDemo({ timing, paused, onDone }) {
   );
 }
 
+const SETTINGS_IDLE_MS = 5 * 60 * 1000; // 선생님 설정 자동 잠금
+
 function Shell() {
   const speech = useSpeech();
   const { state, active, saveCheckpoint, clearCheckpoint, selectStudent, addRecord, setAssignment, updateOpenWorld } = useAppState();
@@ -404,13 +406,37 @@ function Shell() {
     return null;
   })();
 
+  const inGameRef = useRef(inGame);
+  inGameRef.current = inGame;
+  // 선생님 설정 자동 잠금: 열어 둔 채 5분 동안 누르기·키·터치가 없으면 조용히 닫음 (학생에게 보이는 말 없음)
+  // 다시 들어가면 지금처럼 길게 누르기 → PIN을 거침
+  useEffect(() => {
+    if (!settingsOpen) return undefined;
+    let last = Date.now();
+    const touch = () => { last = Date.now(); };
+    const events = ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'wheel'];
+    for (const ev of events) document.addEventListener(ev, touch, { capture: true, passive: true });
+    const check = () => {
+      if (Date.now() - last < SETTINGS_IDLE_MS) return;
+      setSettingsOpen(false);
+      if (inGameRef.current) setPaused(true); // 장면 중이었으면 쉬기 화면으로 (시계가 혼자 흐르지 않게)
+    };
+    const t = setInterval(check, 10_000);
+    document.addEventListener('visibilitychange', check); // 숨긴 탭에서 돌아왔을 때도 바로 확인
+    return () => {
+      for (const ev of events) document.removeEventListener(ev, touch, { capture: true });
+      clearInterval(t);
+      document.removeEventListener('visibilitychange', check);
+    };
+  }, [settingsOpen]);
+
   // 백업 복원 등으로 선택된 학생이 사라지면 학생 선택으로 (빈 화면 방지)
   useEffect(() => {
     if (inGame && state && !active && !settingsOpen) { guardInput(400); setScreen('select'); }
   }, [inGame, state, active, settingsOpen]);
 
   return (
-    <Stage reduceMotion={active?.sensory.reduceMotion} highContrast={active?.sensory.highContrast}>
+    <Stage reduceMotion={active?.sensory.reduceMotion} highContrast={active?.sensory.highContrast} textSize={active?.sensory.textSize}>
       {inGame && (
         <Hud
           clock={briefClock ?? (inBus ? gameClock : plan && !['result', 'openWorld', 'owResult', 'owInterview'].includes(screen) && !(practice?.ow && screen === 'brief') ? plan.wakeUp : null)}
@@ -839,7 +865,7 @@ function Shell() {
           // 퇴근길 (OW8 리뷰): 출근 카드 대신 집 가는 정보만 — 회사 하차 정류장을 보여 주지 않음
           <>
             <p style={{ margin: 0, color: 'var(--brand-deep)', fontWeight: 800 }}>집에 가는 카드 · {active?.nickname}</p>
-            <ul style={{ listStyle: 'none', padding: 0, margin: '.6em 0 0', fontSize: '1.4em', lineHeight: 2 }}>
+            <ul className="modal__trip" style={{ listStyle: 'none', padding: 0, margin: '.6em 0 0', lineHeight: 2 }}>
               <li>🚏 <b>{stopName(run.trip.boardStopId)}</b>에서 타요</li>
               <li>🚌 <b>{run.plan?.busNumber}번</b>을 타요</li>
               <li>🏠 <b>{stopName(run.trip.alightStopId)}</b>에서 내려요</li>
@@ -847,9 +873,9 @@ function Shell() {
           </>
         ) : (<>
         <p style={{ margin: 0, color: 'var(--brand-deep)', fontWeight: 800 }}>나의 출근 카드 · {active?.nickname}</p>
-        <h2 style={{ margin: '.3em 0 .6em', fontSize: '2em' }}>{cardCompany?.name} · 출근 {plan ? formatClock(plan.startTime) : ''}</h2>
+        <h2 className="modal__title" style={{ margin: '.3em 0 .6em' }}>{cardCompany?.name} · 출근 {plan ? formatClock(plan.startTime) : ''}</h2>
         {plan && (
-          <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '1.2em', lineHeight: 1.9 }}>
+          <ul className="modal__plan" style={{ listStyle: 'none', padding: 0, margin: 0, lineHeight: 1.9 }}>
             <li>⏰ <b>{formatClock(plan.wakeUp)}</b>에 일어나요 (나의 준비 시간 {plan.routineMinutes}분)</li>
             <li>🚪 <b>{formatClock(plan.leaveHome)}</b>에 집에서 나와요</li>
             <li>🚏 우리 집 앞 정류장: <b>{stopName(cardCompany?.boardStopId)}</b></li>
diff --git a/src/engine/records.js b/src/engine/records.js
index fcc542e..208da21 100644
--- a/src/engine/records.js
+++ b/src/engine/records.js
@@ -39,6 +39,7 @@ export const TIMINGS = ['normal', 'slow', 'unlimited'];
 export const DEFAULT_SENSORY = {
   reduceMotion: false,
   highContrast: false,
+  textSize: 'normal',
   speechRate: 1,      // 0.7 ~ 1.0
   voiceVolume: 1,     // 0 ~ 1
   sfxVolume: 0.7,     // 0 ~ 1 (효과음 따로: 청각 과민 대응)
@@ -126,6 +127,7 @@ function normalizeStudent(s, i, now) {
     sensory: {
       reduceMotion: Boolean(s?.sensory?.reduceMotion),
       highContrast: Boolean(s?.sensory?.highContrast),
+      textSize: ['normal', 'large', 'xlarge'].includes(s?.sensory?.textSize) ? s.sensory.textSize : 'normal',
       speechRate: clamp(s?.sensory?.speechRate, 0.7, 1, 1),
       voiceVolume: clamp(s?.sensory?.voiceVolume, 0, 1, 1),
       sfxVolume: clamp(s?.sensory?.sfxVolume, 0, 1, 0.7),
@@ -152,13 +154,43 @@ function normalizeCbmPlan(p) {
   return { goal, phases };
 }
 
+const isPlainObject = (value) => value !== null && typeof value === 'object'
+  && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
+
+function validRecord(record) {
+  return isPlainObject(record) && typeof record.studentId === 'string' && record.studentId.length > 0
+    && typeof record.at === 'number' && Number.isFinite(record.at)
+    // 예전 기록(v1)엔 areaScores가 없을 수 있음 — 없으면 살리고, 있는데 모양이 틀릴 때만 뺀다
+    && (record.areaScores == null || isPlainObject(record.areaScores));
+}
+
+function validCheckpoint(cp) {
+  if (!isPlainObject(cp) || !isPlainObject(cp.runSpec)
+    || typeof cp.runSpec.dataVersion !== 'string' || !cp.runSpec.dataVersion
+    || !Number.isInteger(cp.sceneIndex) || cp.sceneIndex < 0) return false;
+  if (cp.runSpec.plan != null && !isPlainObject(cp.runSpec.plan)) return false;
+  if (cp.runSpec.busQueue != null && (!Array.isArray(cp.runSpec.busQueue) || !cp.runSpec.busQueue.every(isPlainObject))) return false;
+  if (cp.scene != null && (typeof cp.scene !== 'string' || !cp.scene)) return false;
+  if (cp.sceneState != null && !isPlainObject(cp.sceneState)) return false;
+  if (cp.clock != null && !Number.isFinite(cp.clock)) return false;
+  if (cp.boardClock != null && !Number.isFinite(cp.boardClock)) return false;
+  if (cp.savedAt != null && !Number.isFinite(cp.savedAt)) return false;
+  if (cp.practice != null) {
+    const p = cp.practice;
+    if (!isPlainObject(p) || !Array.isArray(p.scenes) || !Array.isArray(p.summaries)
+      || p.index !== cp.sceneIndex || cp.sceneIndex >= p.scenes.length
+      || !p.scenes.every((s) => isPlainObject(s) && typeof s.scene === 'string')) return false;
+  }
+  return true;
+}
+
 /**
  * 저장된 값을 현재 스키마로 바꾼다. 알 수 없는 값·깨진 값은 기본값으로 고친다.
  * 반환: { state, migrated: boolean, problems: string[] }
  */
 export function migrate(raw, now = 0) {
   const problems = [];
-  if (!raw || typeof raw !== 'object') {
+  if (!isPlainObject(raw)) {
     return { state: createDefaultState(now), migrated: true, problems: raw == null ? [] : ['저장 값이 객체가 아님 → 새로 시작'] };
   }
   let data = { ...raw };
@@ -175,8 +207,24 @@ export function migrate(raw, now = 0) {
   const seen = new Set();
   const uniq = students.filter((s) => (seen.has(s.id) ? (problems.push(`학생 id 중복 ${s.id}`), false) : seen.add(s.id)));
   const ids = new Set(uniq.map((s) => s.id));
-  const checkpoints = {};
-  for (const [k, v] of Object.entries(data.checkpoints ?? {})) if (ids.has(k)) checkpoints[k] = v;
+  const checkpointEntries = isPlainObject(data.checkpoints) ? Object.entries(data.checkpoints) : [];
+  const checkpoints = Object.fromEntries(checkpointEntries.filter(([id, cp]) => ids.has(id) && validCheckpoint(cp)));
+  const badCheckpoints = checkpointEntries.length - Object.keys(checkpoints).length;
+  if (badCheckpoints) problems.push(`이어하기 ${badCheckpoints}개가 망가졌거나 학생이 없어 뺐어요.`);
+  if (data.checkpoints != null && !isPlainObject(data.checkpoints)) problems.push('이어하기 목록이 망가져서 뺐어요.');
+  const inputRecords = Array.isArray(data.records) ? data.records : [];
+  const validRecords = inputRecords.filter((r) => validRecord(r) && ids.has(r.studentId));
+  const badRecords = inputRecords.length - validRecords.length;
+  if (badRecords) problems.push(`기록 ${badRecords}개가 망가졌거나 학생이 없어 뺐어요.`);
+  // 날짜순으로 최근 300개를 고르되, 남긴 기록의 원래 순서는 유지한다.
+  const counts = new Map();
+  const kept = new Set(validRecords.map((r, i) => ({ r, i })).sort((a, b) => b.r.at - a.r.at || b.i - a.i).filter(({ r }) => {
+    const n = (counts.get(r.studentId) ?? 0) + 1;
+    counts.set(r.studentId, n);
+    return n <= MAX_RECORDS_PER_STUDENT;
+  }).map(({ i }) => i));
+  const records = validRecords.filter((r, i) => kept.has(i));
+  if (records.length < validRecords.length) problems.push(`학생당 최근 ${MAX_RECORDS_PER_STUDENT}개만 남겨 오래된 기록 ${validRecords.length - records.length}개를 뺐어요.`);
   const state = {
     schemaVersion: SCHEMA_VERSION,
     device: {
@@ -187,7 +235,7 @@ export function migrate(raw, now = 0) {
       studentChoice: Boolean(data.device?.studentChoice),
     },
     students: uniq,
-    records: Array.isArray(data.records) ? data.records.filter((r) => r && typeof r === 'object' && ids.has(r.studentId)) : [],
+    records,
     checkpoints,
     activeStudentId: ids.has(data.activeStudentId) ? data.activeStudentId : null,
     custom: normalizeCustom(data.custom), // 선생님 편집(M9): 고친 이름·추가한 연습
@@ -207,6 +255,9 @@ export function readBackup(obj, now = 0) {
   if (!obj || typeof obj !== 'object' || obj.app !== BACKUP_APP || !obj.state) {
     return { ok: false, reason: '햇살시 출근 시뮬레이터 백업 파일이 아니에요.' };
   }
+  if (!isPlainObject(obj.state) || !Array.isArray(obj.state.students) || !Array.isArray(obj.state.records)) {
+    return { ok: false, reason: '백업의 학생 목록이나 기록 목록이 올바르지 않아요.' };
+  }
   const { state, problems } = migrate(obj.state, now);
   return {
     ok: true,
@@ -268,6 +319,24 @@ export function addStudent(state, nickname, now = 0) {
   return { ...state, students: [...state.students, s] };
 }
 
+/** 학생과 그 학생의 모든 데이터를 삭제. 빈 학급은 현재 화면에서 지원하지 않는다.
+ * 반환: { state, reason: string | null } (거절하면 원래 state 그대로) */
+export function removeStudents(state, ids) {
+  const removed = new Set(ids);
+  const students = state.students.filter((s) => !removed.has(s.id));
+  if (!students.length) return { state, reason: '학생은 적어도 한 명 남겨 주세요.' };
+  return {
+    state: {
+      ...state,
+      students,
+      records: state.records.filter((r) => !removed.has(r.studentId)),
+      checkpoints: Object.fromEntries(Object.entries(state.checkpoints).filter(([id]) => !removed.has(id))),
+      activeStudentId: removed.has(state.activeStudentId) ? null : state.activeStudentId,
+    },
+    reason: null,
+  };
+}
+
 // ── 판 기록 (M5) ──
 export const MAX_RECORDS_PER_STUDENT = 300; // 오래된 것은 지움 (월별 요약으로 접기는 M9)
 
@@ -286,4 +355,4 @@ export const recordsOf = (state, studentId) => state.records.filter((r) => r.stu
 /** 선생님이 기록을 '제외'(시범·잘못 누른 판) 또는 되돌리기 — 지우지 않고 표시만 (해금·CBM에서 빠짐) */
 export function setRecordExcluded(state, studentId, at, excluded) {
   return { ...state, records: state.records.map((r) => (r.studentId === studentId && r.at === at ? { ...r, excluded: Boolean(excluded) } : r)) };
-}
\ No newline at end of file
+}
diff --git a/src/storage/localStore.js b/src/storage/localStore.js
index cab209b..fea6626 100644
--- a/src/storage/localStore.js
+++ b/src/storage/localStore.js
@@ -1,39 +1,76 @@
 // 기기 저장소 (부수효과는 여기만, ARCHITECTURE)
 // - 비동기 인터페이스 → 나중에 IndexedDB로 바꿔도 화면 코드는 그대로
 // - localStorage 접근은 전부 try/catch, 실패하면 메모리에만 보관하고 status.persistent = false (교사 경고용)
-import { migrate } from '../engine/records.js';
+import { migrate, makeBackup, readBackup } from '../engine/records.js';
 
 const KEY = 'haessal-v3';
+const BEFORE_RESTORE_KEY = `${KEY}-before-restore`;
+const CORRUPT_PREFIX = `${KEY}-corrupt-`;
 let memory = null;
 let persistent = true;
+let loadProblem = null;
+let unsavedCorrupt = null;
 
 function storage() {
   try {
     if (typeof window === 'undefined' || !window.localStorage) return null;
-    const t = '__haessal_test__';
-    window.localStorage.setItem(t, '1');
-    window.localStorage.removeItem(t);
     return window.localStorage;
   } catch {
     return null;
   }
 }
 
+function preserveCorrupt(ls, raw, now) {
+  let timestamp = now;
+  while (ls.getItem(`${CORRUPT_PREFIX}${timestamp}`) !== null) timestamp++;
+  const key = `${CORRUPT_PREFIX}${timestamp}`;
+  ls.setItem(key, raw);
+  const keys = Array.from({ length: ls.length }, (_, i) => ls.key(i))
+    .filter((k) => k?.startsWith(CORRUPT_PREFIX))
+    .sort((a, b) => Number(a.slice(CORRUPT_PREFIX.length)) - Number(b.slice(CORRUPT_PREFIX.length)));
+  for (const oldest of keys.slice(0, -2)) ls.removeItem(oldest);
+  return key;
+}
+
+/** 마지막 읽기 오류: null 또는 { reason, corruptKey: string | null }. */
+export function lastLoadProblem() {
+  return loadProblem;
+}
+
 export async function loadState(now = Date.now()) {
   const ls = storage();
   persistent = Boolean(ls);
   let raw = memory;
+  let text = null;
+  let result;
+  loadProblem = null;
   if (ls) {
     try {
-      const text = ls.getItem(KEY);
-      raw = text ? JSON.parse(text) : null;
+      text = ls.getItem(KEY);
+      raw = text !== null ? JSON.parse(text) : null;
+      result = migrate(raw, now);
     } catch {
       raw = null;
+      let corruptKey = null;
+      if (text !== null) {
+        unsavedCorrupt = text;
+        try {
+          corruptKey = preserveCorrupt(ls, text, now);
+          unsavedCorrupt = null;
+        } catch {
+          persistent = false;
+        }
+      } else persistent = false;
+      loadProblem = {
+        reason: corruptKey ? '저장 값이 망가져 원본을 따로 보관했어요. 백업으로 복원해 주세요.' : '저장 값을 읽거나 원본을 따로 보관하지 못했어요. 저장소를 확인해 주세요.',
+        corruptKey,
+      };
     }
   }
-  const result = migrate(raw, now);
+  result ??= migrate(raw, now);
+  if (loadProblem) result.problems.push(loadProblem.reason);
   memory = result.state;
-  return { ...result, persistent };
+  return { ...result, persistent, corruptKey: loadProblem?.corruptKey ?? null };
 }
 
 export async function saveState(state) {
@@ -42,6 +79,12 @@ export async function saveState(state) {
   persistent = Boolean(ls);
   if (!ls) return { ok: false, persistent };
   try {
+    // 원본 복사에 실패했다면 새 상태로 덮어쓰기 전에 반드시 다시 보관한다.
+    if (unsavedCorrupt !== null) {
+      const corruptKey = preserveCorrupt(ls, unsavedCorrupt, Date.now());
+      unsavedCorrupt = null;
+      loadProblem = { ...loadProblem, corruptKey };
+    }
     ls.setItem(KEY, JSON.stringify(state));
     return { ok: true, persistent };
   } catch {
@@ -53,3 +96,31 @@ export async function saveState(state) {
 export function storageStatus() {
   return { persistent };
 }
+
+/** 복원 직전 상태 한 칸. 용량 부족 등은 조용히 false로 알린다. */
+export function saveBeforeRestore(state, now = Date.now()) {
+  try {
+    const ls = storage();
+    if (!ls) return false;
+    ls.setItem(BEFORE_RESTORE_KEY, JSON.stringify({ state, savedAt: now }));
+    return true;
+  } catch {
+    return false;
+  }
+}
+
+/** { state, savedAt } 또는 null. 손상된 되돌리기 사본은 사용하지 않는다. */
+export function readBeforeRestore() {
+  try {
+    const saved = JSON.parse(storage()?.getItem(BEFORE_RESTORE_KEY) ?? 'null');
+    if (!saved || !Number.isFinite(saved.savedAt)) return null;
+    const result = readBackup(makeBackup(saved.state));
+    return result.ok ? { state: result.state, savedAt: saved.savedAt } : null;
+  } catch {
+    return null;
+  }
+}
+
+export function hasBeforeRestore() {
+  return readBeforeRestore() !== null;
+}
diff --git a/src/teacher/TeacherGate.jsx b/src/teacher/TeacherGate.jsx
index ea7238c..c6e1a98 100644
--- a/src/teacher/TeacherGate.jsx
+++ b/src/teacher/TeacherGate.jsx
@@ -1,7 +1,7 @@
 import { useEffect, useState } from 'react';
 import BigButton from '../ui/BigButton.jsx';
 import { useAppState } from '../storage/useAppState.jsx';
-import { setPin, hasPin, checkPin, checkRecovery, isWeakPin, registerAttempt, lockedFor, PIN_LENGTH } from '../engine/teacherLock.js';
+import { setPin, hasPin, checkPin, checkRecovery, isWeakPin, registerAttempt, lockedFor, PIN_LENGTH, loadLock, saveLock, browserLockStorages } from '../engine/teacherLock.js';
 import './teacherGate.css';
 
 // 교사 잠금 화면 (M2 검토 반영, M2 결과 검토로 보강)
@@ -10,8 +10,11 @@ import './teacherGate.css';
 // - 비밀번호를 잊으면: 복구 번호 → 새 비밀번호. 성공하면 틀린 횟수 초기화
 // - 학생이 실수로 들어왔을 때 바로 나갈 수 있게 '돌아가기'를 키패드와 떨어진 곳에
 // - 숫자 버튼은 연타 방지를 짧게(80ms)
-let lockState = { fails: 0, until: 0 }; // 화면을 닫았다 열어도 유지 (새로고침하면 초기화: 보안 장치가 아니라 장난 방지)
-export function resetTeacherLockForTests() { lockState = { fails: 0, until: 0 }; }
+// 틀린 횟수·쉬는 시간: 화면을 닫았다 열어도, 새로고침해도 유지 (sessionStorage+localStorage 'haessal-v3-pinlock')
+// 보안 장치가 아니라 장난 방지. 저장소를 지우면 풀림
+let lockState = loadLock(browserLockStorages(), Date.now());
+const setLock = (next) => { lockState = next; saveLock(browserLockStorages(), next); };
+export function resetTeacherLockForTests() { setLock({ fails: 0, until: 0 }); }
 
 const spaced = (code) => `${code.slice(0, 3)} ${code.slice(3)}`;
 
@@ -22,6 +25,9 @@ export default function TeacherGate({ onUnlock, onCancel }) {
   const [digits, setDigits] = useState('');
   const [first, setFirst] = useState(null);
   const [message, setMessage] = useState(() => {
+    // 다른 탭에서 잠긴 경우도 반영 (더 엄한 쪽)
+    const stored = loadLock(browserLockStorages(), Date.now());
+    lockState = { fails: Math.max(lockState.fails, stored.fails), until: Math.max(lockState.until, stored.until) };
     const wait = lockedFor(lockState, Date.now());
     return wait ? `여러 번 틀려서 잠시 잠겼어요. ${Math.ceil(wait / 1000)}초 뒤에 다시 해 주세요.` : '';
   });
@@ -51,7 +57,7 @@ export default function TeacherGate({ onUnlock, onCancel }) {
     if (mode === 'enter' || mode === 'recover') {
       if (tooMany(now)) return;
       const ok = mode === 'enter' ? checkPin(device, value) : checkRecovery(device, value);
-      lockState = registerAttempt(lockState, ok, now);
+      setLock(registerAttempt(lockState, ok, now));
       if (ok && mode === 'enter') { onUnlock(); return; }
       if (ok) { setMode('create'); setFirst(null); setMessage('새 비밀번호를 만들어 주세요.'); return; }
       if (!tooMany(now)) setMessage(mode === 'enter' ? '비밀번호가 맞지 않아요.' : '복구 번호가 맞지 않아요.');
@@ -66,7 +72,7 @@ export default function TeacherGate({ onUnlock, onCancel }) {
     if (value !== first) { setFirst(null); setMessage('두 번 누른 번호가 달라요. 처음부터 다시 만들어요.'); return; }
     const { device: next, recoveryCode } = setPin(device, value);
     setDevice(next);
-    lockState = { fails: 0, until: 0 };
+    setLock({ fails: 0, until: 0 });
     setRecovery(recoveryCode);
     setMode('shown');
   };
diff --git a/src/ui/speechCore.js b/src/ui/speechCore.js
index 4e3ac95..b4d7f4f 100644
--- a/src/ui/speechCore.js
+++ b/src/ui/speechCore.js
@@ -3,7 +3,40 @@
 /** iOS 오디오 잠금 해제용 아주 짧은 무음 wav (data URI) */
 export const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
 
-/** 문장 부호와 닫는 따옴표를 함께 유지 */
+// 긴 한 문장을 나눌 자리 (DESIGN.md 9장: 44자보다 긴 한 문장이 자막 두 줄을 넘어 잘리던 빈틈)
+// - 띄어쓰기 자리에서만 나눔(단어 가운데는 절대 자르지 않음)
+// - 자연스러운 자리를 먼저: 쉼표 뒤, '그리고·그래서·그런데·하지만' 앞, '-고 '·'-서 '로 끝나는 말 뒤
+//   단, 너무 한쪽으로 치우치면 가운데에 가까운 띄어쓰기를 씀
+// - 두 조각이 모두 maxChars 이하가 되는 자리를 우선. 그래도 긴 조각은 다시 나눔. 띄어쓰기가 없으면 그대로 둠
+const CONJ = /^(그리고|그래서|그런데|하지만|그러면)(?=[\s,]|$)/;
+const BREAK_WEIGHT = 0.12; // 자연스러운 자리 1단계가 가운데에서 벗어나도 되는 만큼(전체 길이 비율)
+
+function breakTier(left, right) {
+  if (/[,，]$/.test(left)) return 3;
+  if (CONJ.test(right)) return 3;
+  const lastWord = left.slice(left.lastIndexOf(' ') + 1);
+  if (lastWord.length >= 2 && /[고서]$/.test(lastWord)) return 2;
+  return 0;
+}
+
+function splitLong(sentence, maxChars) {
+  if (sentence.length <= maxChars) return [sentence];
+  const total = sentence.length;
+  let best = null;
+  for (let i = 0; i < total; i += 1) {
+    if (sentence[i] !== ' ') continue;
+    const left = sentence.slice(0, i).trim();
+    const right = sentence.slice(i + 1).trim();
+    if (!left || !right) continue;
+    const fits = left.length <= maxChars && right.length <= maxChars;
+    const score = Math.abs(left.length - right.length) / total - breakTier(left, right) * BREAK_WEIGHT;
+    if (!best || (fits && !best.fits) || (fits === best.fits && score < best.score)) best = { left, right, fits, score };
+  }
+  if (!best) return [sentence]; // 띄어쓰기 없는 아주 긴 낱말: 자르지 않음
+  return [...splitLong(best.left, maxChars), ...splitLong(best.right, maxChars)];
+}
+
+/** 문장 부호와 닫는 따옴표를 함께 유지. 짧은 문장은 maxChars까지 묶고, 긴 한 문장은 의미 단위로 나눔 */
 export function splitSubtitle(text, maxChars = 44) {
   const source = String(text ?? '').trim();
   const sentences = [];
@@ -17,10 +50,19 @@ export function splitSubtitle(text, maxChars = 44) {
   sentences.push(source.slice(start).trim());
 
   const chunks = [];
-  for (const sentence of sentences.filter(Boolean)) {
+  let lastWasSplit = false; // 나눈 문장의 조각에는 앞뒤 문장을 붙이지 않음 (한 문장이 어디서 끝나는지 헷갈리지 않게)
+  for (const raw of sentences.filter(Boolean)) {
+    const sentence = raw.replace(/\s+/g, ' ');
+    const pieces = splitLong(sentence, maxChars);
+    if (pieces.length > 1) {
+      chunks.push(...pieces);
+      lastWasSplit = true;
+      continue;
+    }
     const last = chunks.length - 1;
-    if (last >= 0 && chunks[last].length + 1 + sentence.length <= maxChars) chunks[last] += ` ${sentence}`;
+    if (last >= 0 && !lastWasSplit && chunks[last].length + 1 + sentence.length <= maxChars) chunks[last] += ` ${sentence}`;
     else chunks.push(sentence);
+    lastWasSplit = false;
   }
   return chunks;
 }

```
