# 검토 요청: v3 M2 공통 화면 틀 결과 (마일스톤 끝)

지난 M2 계획 검토(상단 바 단순화, 학생별 설정 분리, 자막 고정 영역, 스포트라이트 감각 안전, 녹음 1순위 음성, 버튼 수치, 전환 가드, 교사 잠금 1.5초+PIN)를 반영해 만들었다.

## 만든 것 요약
- Stage(16:9·100dvh·em 비례·제스처 차단·세로 안내), Hud(학생 버튼 3개+구석 일시정지, 차분한 진행 막대), PauseOverlay(계속·학생 바꾸기·1.5초 길게 눌러 선생님)
- BigButton(Pointer Events·미끄러짐 허용·연타 방지 조절식·키보드), inputGuard(전환 후 400ms), useSpeech(녹음→한국어 TTS→자막만, iOS 잠금 해제, 안전 타임아웃), Subtitle(하단 13% 고정, 2줄)
- Spotlight(4개 막 방식, 2초 쿨다운 재안내, 일시정지 항상 통과), CutScene, Modal
- 학생 선택(PIN 없음), 선생님 설정(학생별 가나다·타이밍·감각·아침 루틴·백업/복원), TeacherGate(PIN 해시·복구 번호·5회 30초)
- records(스키마 v1, migrate), commutePlan(아침 루틴+실제 버스 시각표 → 출근 카드), localStore(try/catch+메모리 폴백)
- 테스트 72개 통과. 브라우저로 흐름 확인.
- 미룬 것: 장면 시계·일시정지 실제 멈춤·타이밍 여유 적용, RunSpec 스냅샷·이어하기 → M3

## 핵심 코드
### src/ui/BigButton.jsx
```js
import { useMemo, useRef, useState } from 'react';
import { createPressGate } from './inputGuard.js';
import './bigbutton.css';

// 큰 터치 버튼 (M2 계획·검토 반영)
// - size: 'main'(학생 주 행동, 기준 무대 ≈104px) | 'sub'(보조, ≈76px)
// - variant: 'primary' | 'ghost' | 'danger'(교사 화면 전용)
// - ariaLabel 필수 (없으면 개발 중 경고)
// - 연타 방지(debounceMs, 기본 700ms) + 화면 전환 직후 전역 입력 가드
// - Pointer Events + isPrimary(멀티터치·손바닥 무시) + setPointerCapture
// - 누른 채 조금 미끄러져도(slop) 눌림 인정: 버튼 밖으로 1.5em 이상 벗어날 때만 취소
// - reveal: 정답 위치 강조(가나다 '직접 안내')
export default function BigButton({
  children, onPress, ariaLabel, variant = 'primary', size = 'main', disabled = false,
  reveal = false, debounceMs = 700, className = '', icon = null, ...rest
}) {
  if (!ariaLabel && import.meta.env?.DEV) {
    // eslint-disable-next-line no-console
    console.warn('BigButton: ariaLabel이 없어요', children);
  }
  const accept = useMemo(() => createPressGate(debounceMs), [debounceMs]);
  const [pressed, setPressed] = useState(false);
  const active = useRef(null);

  const down = (e) => {
    if (disabled || e.isPrimary === false) return;
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* 일부 기기·보조기기에서 실패해도 눌림은 처리 */ }
    active.current = { id: e.pointerId };
    setPressed(true);
  };
  const up = (e) => {
    if (!active.current || active.current.id !== e.pointerId) return;
    active.current = null;
    setPressed(false);
    const r = e.currentTarget.getBoundingClientRect();
    const slop = parseFloat(getComputedStyle(e.currentTarget).fontSize) * 1.5 || 24;
    const inside = e.clientX >= r.left - slop && e.clientX <= r.right + slop && e.clientY >= r.top - slop && e.clientY <= r.bottom + slop;
    if (inside && accept()) onPress?.(e);
  };
  const cancel = () => { active.current = null; setPressed(false); };
  // 키보드·스위치 접근(보조기기): Enter/Space
  const key = (e) => {
    if (disabled) return;
    if ((e.key === 'Enter' || e.key === ' ') && accept()) { e.preventDefault(); onPress?.(e); }
  };

  const cls = [
    'big-btn', `big-btn--${variant}`, `big-btn--${size}`,
    pressed && 'big-btn--pressed', reveal && 'big-btn--reveal', className,
  ].filter(Boolean).join(' ');

  return (
    <button
      type="button"
      className={cls}
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={cancel}
      onKeyDown={key}
      onContextMenu={(e) => e.preventDefault()}
      {...rest}
    >
      {icon && <span className="big-btn__icon" aria-hidden="true">{icon}</span>}
      <span className="big-btn__label">{children}</span>
    </button>
  );
}

```

### src/ui/useSpeech.jsx
```js
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { speechTimeoutMs, cleanForSpeech, pickKoreanVoice, clampRate } from './speechCore.js';

// 음성 안내 (M2 계획·검토 반영)
// - 1순위: 녹음 파일(audioMap[id]), 2순위: Web Speech(ko-KR), 둘 다 없으면 자막만
// - 자막은 항상 표시 (lastText → Subtitle)
// - iOS: 첫 '시작' 터치의 동기 핸들러에서 unlock()을 불러 TTS와 <audio>를 둘 다 잠금 해제
// - 말하는 중 표시는 안전 타임아웃으로 반드시 꺼짐
// - 설정: rate(0.7~1.0), volume(0~1), auto(장면 진입 시 자동으로 읽을지: 가='onDemand'는 다시 듣기만)

const SpeechContext = createContext(null);

export function SpeechProvider({ children, rate = 1, volume = 1, auto = true, audioMap = {} }) {
  const [lastText, setLastText] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const lastId = useRef(null);
  const timeout = useRef(null);
  const audioEl = useRef(null);
  const voice = useRef(null);
  const unlocked = useRef(false);

  const hasTTS = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (!hasTTS) return undefined;
    const load = () => { voice.current = pickKoreanVoice(window.speechSynthesis.getVoices()); };
    load();
    window.speechSynthesis.addEventListener?.('voiceschanged', load);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', load);
  }, [hasTTS]);

  const stopAll = useCallback(() => {
    clearTimeout(timeout.current);
    if (hasTTS) window.speechSynthesis.cancel();
    if (audioEl.current) { audioEl.current.pause(); audioEl.current.currentTime = 0; }
    setSpeaking(false);
  }, [hasTTS]);

  const play = useCallback((text, id) => {
    stopAll();
    const r = clampRate(rate);
    const done = () => { clearTimeout(timeout.current); setSpeaking(false); };
    timeout.current = setTimeout(done, speechTimeoutMs(text, r));

    const src = id ? audioMap[id] : null;
    if (src && audioEl.current) {
      setSpeaking(true);
      audioEl.current.src = src;
      audioEl.current.volume = volume;
      audioEl.current.playbackRate = r;
      audioEl.current.onended = done;
      audioEl.current.play().catch(done);
      return;
    }
    // 크롬은 음성 목록을 늦게 불러오므로 한 번 더 확인. 한국어 음성이 없으면 자막만(엉뚱한 영어 발음 방지)
    if (hasTTS && !voice.current) voice.current = pickKoreanVoice(window.speechSynthesis.getVoices());
    if (hasTTS && voice.current) {
      const clean = cleanForSpeech(text);
      if (!clean) return done();
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = 'ko-KR';
      if (voice.current) u.voice = voice.current;
      u.rate = r;
      u.volume = volume;
      u.onend = done;
      u.onerror = done;
      setSpeaking(true);
      window.speechSynthesis.speak(u);
      return;
    }
    done();
  }, [audioMap, hasTTS, rate, stopAll, volume]);

  /** 안내하기: 자막은 항상 바꾸고, 음성은 auto이거나 force일 때만 */
  const say = useCallback((text, { id = null, force = false } = {}) => {
    setLastText(text);
    lastId.current = id;
    if (auto || force) play(text, id);
  }, [auto, play]);

  /** 다시 듣기 */
  const repeat = useCallback(() => {
    if (lastText) play(lastText, lastId.current);
  }, [lastText, play]);

  /** 첫 터치의 동기 핸들러 안에서 부른다 (iOS 잠금 해제) */
  const unlock = useCallback(() => {
    if (unlocked.current) return;
    unlocked.current = true;
    try {
      if (hasTTS) {
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        window.speechSynthesis.speak(u);
      }
    } catch { /* 무시 */ }
    try {
      if (audioEl.current) {
        audioEl.current.muted = true;
        const p = audioEl.current.play();
        p?.then(() => { audioEl.current.pause(); audioEl.current.muted = false; }).catch(() => { audioEl.current.muted = false; });
      }
    } catch { /* 무시 */ }
  }, [hasTTS]);

  // iOS: 다른 앱에 다녀온 뒤 TTS 큐가 멈추는 문제 → 화면이 다시 보이면 비우기
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible') stopAll(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { document.removeEventListener('visibilitychange', onVis); clearTimeout(timeout.current); };
  }, [stopAll]);

  const value = useMemo(() => ({ say, repeat, stop: stopAll, unlock, lastText, speaking }), [say, repeat, stopAll, unlock, lastText, speaking]);
  return (
    <SpeechContext.Provider value={value}>
      {children}
      {/* 공용 오디오 요소 (녹음 파일 재생 + iOS 잠금 해제) */}
      <audio ref={audioEl} preload="none" playsInline style={{ display: 'none' }} />
    </SpeechContext.Provider>
  );
}

export function useSpeech() {
  const ctx = useContext(SpeechContext);
  if (!ctx) throw new Error('useSpeech는 SpeechProvider 안에서 써야 해요');
  return ctx;
}

```

### src/ui/Spotlight.jsx
```js
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { holeRect, blockerRects, bubblePlacement } from './spotlightGeometry.js';
import './spotlight.css';

// 튜토리얼 스포트라이트 (M2 검토 반영 — M2에서는 원리 검증, 완성은 M7 튜토리얼)
// - 화면 전체를 0.6 정도로 어둡게, 지금 눌러야 할 곳만 밝게 (깜빡임 없음)
// - 대상 주변 4개 막이 터치를 막고, 대상 자리는 비워 두어 실제 버튼이 그대로 눌린다
// - 막을 누르면: 2초 쿨다운 후 onOutsidePress(부드러운 재안내)
// - 구석 일시정지 버튼은 z-index로 항상 위 → 막히지 않음 (hud.css)
// - 좌표는 무대(.stage) 기준, ResizeObserver·회전·스크롤 때 다시 계산
// target: CSS 선택자(무대 안) 또는 요소
const OUTSIDE_COOLDOWN = 2000;

export default function Spotlight({ target, message, onOutsidePress, dim = 0.6, padding = 12 }) {
  const ref = useRef(null);
  const [geo, setGeo] = useState(null);
  const lastOutside = useRef(-Infinity);
  const [nudge, setNudge] = useState(0);

  const measure = useCallback(() => {
    const host = ref.current?.closest('.stage');
    if (!host) return;
    const el = typeof target === 'string' ? host.querySelector(target) : target;
    if (!el) { setGeo(null); return; }
    const sr = host.getBoundingClientRect();
    const tr = el.getBoundingClientRect();
    const hole = holeRect(tr, sr, padding);
    setGeo({ hole, w: sr.width, h: sr.height, place: bubblePlacement(hole, sr.height) });
  }, [target, padding]);

  useLayoutEffect(() => { measure(); }, [measure]);
  useEffect(() => {
    const host = ref.current?.closest('.stage');
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (host && ro) ro.observe(host);
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    const t = setInterval(measure, 500); // 대상이 늦게 나타나거나 움직이는 경우 대비
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
      clearInterval(t);
    };
  }, [measure]);

  const outside = (e) => {
    e.preventDefault();
    const now = performance.now();
    if (now - lastOutside.current < OUTSIDE_COOLDOWN) return;
    lastOutside.current = now;
    setNudge((n) => n + 1);
    onOutsidePress?.();
  };

  return (
    <div ref={ref} className="spotlight" aria-hidden={geo ? undefined : true}>
      {geo && (
        <>
          <svg className="spotlight__veil" width={geo.w} height={geo.h} aria-hidden="true">
            <defs>
              <mask id="spotlight-mask">
                <rect x="0" y="0" width={geo.w} height={geo.h} fill="white" />
                <rect x={geo.hole.left} y={geo.hole.top} width={geo.hole.width} height={geo.hole.height} rx="18" fill="black" />
              </mask>
            </defs>
            <rect x="0" y="0" width={geo.w} height={geo.h} fill={`rgba(10,14,22,${dim})`} mask="url(#spotlight-mask)" />
            <rect
              key={nudge}
              className={`spotlight__ring ${nudge ? 'spotlight__ring--nudge' : ''}`}
              x={geo.hole.left} y={geo.hole.top} width={geo.hole.width} height={geo.hole.height} rx="18"
              fill="none" stroke="#ffd36b" strokeWidth="4"
            />
          </svg>
          {blockerRects(geo.hole, geo.w, geo.h).map((b) => (
            <div key={b.key} className="spotlight__blocker" style={{ left: b.left, top: b.top, width: b.width, height: b.height }} onPointerDown={outside} />
          ))}
          {message && (
            <div
              className={`spotlight__bubble spotlight__bubble--${geo.place}`}
              style={{
                left: Math.min(Math.max(geo.hole.left + geo.hole.width / 2, geo.w * 0.2), geo.w * 0.8),
                top: geo.place === 'below' ? geo.hole.top + geo.hole.height + 16 : geo.hole.top - 16,
              }}
              role="status"
            >
              {message}
            </div>
          )}
        </>
      )}
    </div>
  );
}

```

### src/teacher/TeacherGate.jsx
```js
import { useState } from 'react';
import BigButton from '../ui/BigButton.jsx';
import { useAppState } from '../storage/useAppState.jsx';
import { setPin, hasPin, checkPin, checkRecovery, isWeakPin, registerAttempt, lockedFor, PIN_LENGTH } from '../engine/teacherLock.js';
import './teacherGate.css';

// 교사 잠금 화면 (M2 검토 반영)
// - 처음: PIN 만들기(두 번 입력) → 6자리 복구 번호를 한 번 보여 줌
// - 다음부터: PIN 입력. 5번 틀리면 30초 쉬기
// - PIN을 잊으면: 복구 번호 → 새 PIN
// - 숫자 버튼은 연타 방지를 짧게(80ms): 1-1-2-2 같은 입력이 씹히지 않게
let lockState = { fails: 0, until: 0 }; // 화면을 닫았다 열어도 유지

export default function TeacherGate({ onUnlock, onCancel }) {
  const { state, setDevice } = useAppState();
  const device = state?.device;
  const [mode, setMode] = useState(hasPin(device) ? 'enter' : 'create');
  const [digits, setDigits] = useState('');
  const [first, setFirst] = useState(null);
  const [message, setMessage] = useState('');
  const [recovery, setRecovery] = useState(null);
  const need = mode === 'recover' ? 6 : PIN_LENGTH;

  const titles = {
    create: first ? 'PIN을 한 번 더 눌러 주세요' : '선생님 PIN 4자리를 만들어 주세요',
    enter: '선생님 PIN을 눌러 주세요',
    recover: '복구 번호 6자리를 눌러 주세요',
    shown: '복구 번호를 적어 두세요',
  };

  const finish = (value) => {
    const now = Date.now();
    if (mode === 'enter') {
      const wait = lockedFor(lockState, now);
      if (wait) { setMessage(`${Math.ceil(wait / 1000)}초 뒤에 다시 해 주세요.`); return; }
      const ok = checkPin(device, value);
      lockState = registerAttempt(lockState, ok, now);
      if (ok) { onUnlock(); return; }
      const w2 = lockedFor(lockState, now);
      setMessage(w2 ? '여러 번 틀렸어요. 30초 뒤에 다시 해 주세요.' : 'PIN이 맞지 않아요.');
      return;
    }
    if (mode === 'recover') {
      if (checkRecovery(device, value)) { setMode('create'); setFirst(null); setMessage('새 PIN을 만들어 주세요.'); }
      else setMessage('복구 번호가 맞지 않아요.');
      return;
    }
    // create
    if (!first) {
      if (isWeakPin(value)) { setMessage('0000, 1234처럼 쉬운 번호는 쓸 수 없어요.'); return; }
      setFirst(value); setMessage('');
      return;
    }
    if (value !== first) { setFirst(null); setMessage('두 번 누른 번호가 달라요. 처음부터 다시 만들어요.'); return; }
    const { device: next, recoveryCode } = setPin(device, value);
    setDevice(next);
    setRecovery(recoveryCode);
    setMode('shown');
  };

  const press = (d) => {
    const next = (digits + d).slice(0, need);
    setDigits(next);
    if (next.length === need) { setDigits(''); finish(next); }
  };

  return (
    <div className="gate" role="dialog" aria-modal="true" aria-label="선생님 잠금">
      <div className="gate__panel">
        <p className="gate__kicker">선생님 전용</p>
        <h2 className="gate__title">{titles[mode]}</h2>

        {mode === 'shown' ? (
          <>
            <p className="gate__recovery" aria-label={`복구 번호 ${recovery.split('').join(' ')}`}>{recovery}</p>
            <p className="gate__help">PIN을 잊으면 이 번호로 새 PIN을 만들 수 있어요. 이 화면을 닫으면 다시 볼 수 없어요. 학생이 보지 않는 곳에 적어 두세요.</p>
            <BigButton ariaLabel="적어 두었어요" onPress={onUnlock}>적어 두었어요</BigButton>
          </>
        ) : (
          <>
            <div className="gate__dots" aria-label={`${digits.length}자리 입력됨`}>
              {Array.from({ length: need }, (_, i) => <span key={i} className={i < digits.length ? 'is-on' : ''} />)}
            </div>
            <p className="gate__msg" role="alert">{message}</p>
            <div className="gate__pad">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <BigButton key={d} size="sub" variant="ghost" debounceMs={80} ariaLabel={`숫자 ${d}`} onPress={() => press(d)}>{d}</BigButton>
              ))}
              <BigButton size="sub" variant="ghost" debounceMs={80} ariaLabel="한 자리 지우기" onPress={() => setDigits((x) => x.slice(0, -1))}>지우기</BigButton>
              <BigButton size="sub" variant="ghost" debounceMs={80} ariaLabel="숫자 0" onPress={() => press('0')}>0</BigButton>
              <BigButton size="sub" variant="ghost" debounceMs={80} ariaLabel="취소" onPress={onCancel}>취소</BigButton>
            </div>
            {mode === 'enter' && (
              <button type="button" className="gate__forgot" onClick={() => { setMode('recover'); setDigits(''); setMessage(''); }}>
                PIN을 잊었어요
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

```

### src/engine/records.js
```js
// 저장 데이터 스키마 (M2 검토 반영: 학생별 설정 분리, schemaVersion, 마이그레이션)
// 순수 함수만. 실제 저장은 src/storage/localStore.js
//
// state = {
//   schemaVersion,
//   device:   { pinHash, recoveryHash, maxVolume }      ← 기기 공통 (교사)
//   students: [{ id, nickname, characterId, level, routine[], sensory{}, timing, createdAt }]
//   records:  [ 판 기록 (M6) ]
//   checkpoints: { [studentId]: 이어하기 상태 }          ← 학생별
//   activeStudentId
// }

export const SCHEMA_VERSION = 1;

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
  speechRate: 1,      // 0.7 ~ 1.0
  voiceVolume: 1,     // 0 ~ 1
  sfxVolume: 0.7,     // 0 ~ 1 (효과음 따로: 청각 과민 대응)
};

const routine = (...pairs) => pairs.map(([activityId, minutes]) => ({ activityId, minutes }));

/** 기본 학생 5명 (v2 캐릭터 그림 재사용). 실명 대신 별명 */
export function defaultStudents(now = 0) {
  return [
    { id: 's01', nickname: '학생 1', characterId: 'student01', level: 'na', routine: routine(['wash', 5], ['shower', 15], ['dress', 10], ['breakfast', 15], ['bag', 5]) },
    { id: 's02', nickname: '학생 2', characterId: 'student02', level: 'na', routine: routine(['wash', 5], ['dress', 10], ['breakfast', 10], ['bag', 5]) },
    { id: 's03', nickname: '학생 3', characterId: 'student03', level: 'ga', routine: routine(['shower', 10], ['dress', 5], ['breakfast', 10]) },
    { id: 's04', nickname: '학생 4', characterId: 'student04', level: 'da', routine: routine(['wash', 10], ['dress', 15], ['breakfast', 20], ['medicine', 5], ['bag', 10]) },
    { id: 's05', nickname: '학생 5', characterId: 'student05', level: 'na', routine: routine(['wash', 5], ['hair', 10], ['dress', 10], ['breakfast', 15], ['bag', 5]) },
  ].map((s) => ({ ...s, sensory: { ...DEFAULT_SENSORY }, timing: 'normal', createdAt: now }));
}

export function createDefaultState(now = 0) {
  return {
    schemaVersion: SCHEMA_VERSION,
    device: { pinHash: null, recoveryHash: null, maxVolume: 1 },
    students: defaultStudents(now),
    records: [],
    checkpoints: {},
    activeStudentId: null,
  };
}

/** 아침 루틴 합계(분) */
export function routineTotal(r = []) {
  return r.reduce((s, x) => s + (Number(x.minutes) || 0), 0);
}

const clamp = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);

function normalizeStudent(s, i, now) {
  const known = new Set(ROUTINE_ACTIVITIES.map((a) => a.id));
  return {
    id: String(s?.id ?? `s${String(i + 1).padStart(2, '0')}`),
    nickname: String(s?.nickname ?? `학생 ${i + 1}`).slice(0, 20),
    characterId: String(s?.characterId ?? 'student01'),
    level: LEVELS.includes(s?.level) ? s.level : 'na',
    routine: (Array.isArray(s?.routine) ? s.routine : [])
      .filter((x) => known.has(x?.activityId))
      .map((x) => ({ activityId: x.activityId, minutes: clamp(x.minutes, 1, 60, 5) })),
    sensory: {
      reduceMotion: Boolean(s?.sensory?.reduceMotion),
      highContrast: Boolean(s?.sensory?.highContrast),
      speechRate: clamp(s?.sensory?.speechRate, 0.7, 1, 1),
      voiceVolume: clamp(s?.sensory?.voiceVolume, 0, 1, 1),
      sfxVolume: clamp(s?.sensory?.sfxVolume, 0, 1, 0.7),
    },
    timing: TIMINGS.includes(s?.timing) ? s.timing : 'normal',
    createdAt: Number(s?.createdAt) || now,
  };
}

/**
 * 저장된 값을 현재 스키마로 바꾼다. 알 수 없는 값·깨진 값은 기본값으로 고친다.
 * 반환: { state, migrated: boolean, problems: string[] }
 */
export function migrate(raw, now = 0) {
  const problems = [];
  if (!raw || typeof raw !== 'object') {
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
  const checkpoints = {};
  for (const [k, v] of Object.entries(data.checkpoints ?? {})) if (ids.has(k)) checkpoints[k] = v;
  const state = {
    schemaVersion: SCHEMA_VERSION,
    device: {
      // PIN은 해시로만 저장 (engine/teacherLock.js)
      pinHash: typeof data.device?.pinHash === 'string' && data.device.pinHash ? data.device.pinHash : null,
      recoveryHash: typeof data.device?.recoveryHash === 'string' && data.device.recoveryHash ? data.device.recoveryHash : null,
      maxVolume: clamp(data.device?.maxVolume, 0, 1, 1),
    },
    students: uniq,
    records: Array.isArray(data.records) ? data.records : [],
    checkpoints,
    activeStudentId: ids.has(data.activeStudentId) ? data.activeStudentId : null,
  };
  return { state, migrated: from !== SCHEMA_VERSION, problems };
}

/** 백업 파일 내용 만들기 (JSON 전체 백업, M2 검토 반영) */
export const BACKUP_APP = 'haessal-commute-v3';
export function makeBackup(state, now = 0) {
  return { app: BACKUP_APP, exportedAt: now, schemaVersion: SCHEMA_VERSION, state };
}

/** 백업 파일 읽기: 우리 앱 백업이 아니면 거절, 맞으면 현재 스키마로 고쳐서 돌려줌 */
export function readBackup(obj, now = 0) {
  if (!obj || typeof obj !== 'object' || obj.app !== BACKUP_APP || !obj.state) {
    return { ok: false, reason: '햇살시 출근 시뮬레이터 백업 파일이 아니에요.' };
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

/** 학생 하나 고치기 (불변) */
export function updateStudent(state, studentId, patch) {
  return {
    ...state,
    students: state.students.map((s, i) => (s.id === studentId ? normalizeStudent({ ...s, ...patch, sensory: { ...s.sensory, ...(patch.sensory ?? {}) } }, i, s.createdAt) : s)),
  };
}

/** 학생 추가 */
export function addStudent(state, nickname, now = 0) {
  let n = state.students.length + 1;
  let id = `s${String(n).padStart(2, '0')}`;
  const ids = new Set(state.students.map((s) => s.id));
  while (ids.has(id)) id = `s${String(++n).padStart(2, '0')}`;
  const s = normalizeStudent({ id, nickname, characterId: `student0${((n - 1) % 5) + 1}`, routine: defaultStudents()[0].routine }, n - 1, now);
  return { ...state, students: [...state.students, s] };
}

```

### src/engine/commutePlan.js
```js
// 나의 아침 루틴 + 출근 시간 → 나의 출근 안내 카드 (시간 계획 방식 A, 기획서 5·6장)
// 실제 버스 시각표에 맞춘다: 회사에 (출근 시각 - 여유)까지 닿을 수 있는 가장 늦은 버스를 고르고,
// 그 버스가 정류장에 오기 조금 전에 정류장에 서 있도록 집에서 나오는 시각을 정한다.
import { arrivalsAtStop, rideMinutes, makeIndex } from './routes.js';

export const PLAN_DEFAULTS = {
  arrivalBuffer: 10,  // 회사에 몇 분 일찍 도착할지 (카드에 "여유 10분"으로 보여 줌: 숨은 규칙 금지)
  stopWait: 3,        // 버스 오기 몇 분 전에 정류장에 서 있을지
};

/**
 * @returns {{
 *   startTime, wakeUp, leaveHome, atStop, busArrival, busNumber, headsign, alightArrival, companyArrival,
 *   routineMinutes, walkToStop, ride, walkToCompany, arrivalBuffer, stopWait
 * }}
 */
export function planCommute(world, { companyId, startTime, routineMinutes, offsets = {}, delayByRoute = {} }, opts = {}) {
  const { arrivalBuffer, stopWait } = { ...PLAN_DEFAULTS, ...opts };
  const idx = makeIndex(world);
  const company = world.companies.find((c) => c.id === companyId);
  if (!company) throw new Error(`회사 '${companyId}' 없음`);
  const route = world.routes.find((r) => r.id === company.routeId);
  const ride = rideMinutes(idx, company.routeId, company.direction, company.boardStopId, company.alightStopId);
  const latestCompanyArrival = startTime - arrivalBuffer;
  const latestBusAtStop = latestCompanyArrival - company.walkMinutes.stopToCompany - ride;

  // 하루 버스 도착 목록에서 latestBusAtStop 이하인 가장 늦은 버스
  const dayStart = 4 * 60;
  const all = arrivalsAtStop(idx, company.boardStopId, dayStart, { perRoute: 400, offsets, delayByRoute })
    .filter((x) => x.routeId === company.routeId && x.direction === company.direction);
  const candidates = all.filter((x) => x.arrivalMinute <= latestBusAtStop);
  if (!candidates.length) throw new Error('출근 시간에 맞는 버스가 없음 (첫차보다 이름)');
  const bus = candidates[candidates.length - 1];

  const atStop = bus.arrivalMinute - stopWait;
  const leaveHome = atStop - company.walkMinutes.homeToStop;
  const wakeUp = leaveHome - routineMinutes;
  const alightArrival = bus.arrivalMinute + ride;
  return {
    startTime,
    wakeUp,
    leaveHome,
    atStop,
    busArrival: bus.arrivalMinute,
    busNumber: route.number,
    headsign: route.directions[company.direction].headsign,
    alightArrival,
    companyArrival: alightArrival + company.walkMinutes.stopToCompany,
    routineMinutes,
    walkToStop: company.walkMinutes.homeToStop,
    ride,
    walkToCompany: company.walkMinutes.stopToCompany,
    arrivalBuffer,
    stopWait,
  };
}

```

## 질문
1. 지난 계획 검토 지적 중 제대로 반영되지 않았거나 새로 생긴 위험이 보이나요?
2. 코드에서 버그·경계 상황(특히 BigButton 포인터 처리, useSpeech 타이밍, TeacherGate 흐름, migrate)이 보이나요?
3. 특수교육 대상 성인 학습자 관점에서 화면 문구·흐름에 고칠 점이 있나요?
4. M3(버스 장면 정식 구현) 전에 꼭 고쳐야 할 것 3가지를 우선순위로.