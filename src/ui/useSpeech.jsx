import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { speechTimeoutMs, cleanForSpeech, pickKoreanVoice, clampRate, SILENT_WAV } from './speechCore.js';

// 음성 안내 (M2 계획·검토 반영, M2 결과 검토로 보강)
// - 1순위: 녹음 파일(audioMap[id]) → 실패하면 2순위: Web Speech(ko-KR) → 없으면 자막만
// - 자막은 항상 표시 (lastText → Subtitle)
// - 재생 '세대' 토큰: 앞 음성의 늦은 onend/onerror/AbortError가 새 음성의 상태를 망가뜨리지 않게
// - say()는 언제나 이전 음성을 멈춘다 (자동 읽기를 안 하는 '가' 수준에서도 이전 장면 음성이 남지 않게)
// - iOS: 첫 '시작' 터치의 동기 핸들러에서 unlock() → 무음 wav 재생 + 빈 발화로 TTS·오디오 둘 다 잠금 해제
// - 말하는 중 표시는 안전 타임아웃으로 반드시 꺼짐
// - volume은 학생 음성 크기 × 기기 최대 음량. 0이면 muted (iOS는 volume 속성이 읽기 전용)

const SpeechContext = createContext(null);
const DEV_MUTE = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('mute');

export function SpeechProvider({ children, rate = 1, volume = 1, maxVolume = 1, auto = true, audioMap = {} }) {
  const [lastText, setLastText] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const lastId = useRef(null);
  const timeout = useRef(null);
  const audioEl = useRef(null);
  const voice = useRef(null);
  const utter = useRef(null);      // Chrome GC로 onend가 사라지는 것 방지
  const seq = useRef(0);           // 재생 세대
  const unlocked = useRef(false);
  // 개발 확인용 무음: 개발 서버에서 주소에 ?mute 를 붙이면 소리 없이 자막만 (배포 빌드에서는 무시)
  const vol = DEV_MUTE ? 0 : Math.max(0, Math.min(1, volume * maxVolume));

  const hasTTS = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (!hasTTS) return undefined;
    const load = () => { voice.current = pickKoreanVoice(window.speechSynthesis.getVoices()); };
    load();
    window.speechSynthesis.addEventListener?.('voiceschanged', load);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', load);
  }, [hasTTS]);

  const stopAll = useCallback(() => {
    seq.current += 1; // 이전 세대의 콜백은 모두 무시
    clearTimeout(timeout.current);
    if (hasTTS) window.speechSynthesis.cancel();
    const a = audioEl.current;
    if (a) { a.onended = null; a.onerror = null; a.pause(); }
    utter.current = null;
    setSpeaking(false);
  }, [hasTTS]);

  const speakTTS = useCallback((text, my, r, done) => {
    if (hasTTS && !voice.current) voice.current = pickKoreanVoice(window.speechSynthesis.getVoices());
    if (!hasTTS || !voice.current || vol === 0) return done();
    const clean = cleanForSpeech(text);
    if (!clean) return done();
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = 'ko-KR';
    u.voice = voice.current;
    u.rate = r;
    u.volume = vol;
    u.onend = done;
    u.onerror = done;
    utter.current = u;
    // cancel() 직후 같은 틱의 speak()가 무시되는 브라우저가 있어 한 틱 미룸
    setTimeout(() => { if (seq.current === my) window.speechSynthesis.speak(u); }, 0);
    return undefined;
  }, [hasTTS, vol]);

  const play = useCallback((text, id) => {
    stopAll();
    const my = seq.current;
    const r = clampRate(rate);
    const done = () => {
      if (seq.current !== my) return; // 늦게 온 이전 세대 신호
      clearTimeout(timeout.current);
      setSpeaking(false);
    };
    timeout.current = setTimeout(done, speechTimeoutMs(text, r));
    setSpeaking(true);

    const src = id ? audioMap[id] : null;
    const a = audioEl.current;
    if (src && a) {
      const fallback = () => { if (seq.current === my) speakTTS(text, my, r, done); };
      a.onended = done;
      a.onerror = fallback;
      a.src = src;
      a.muted = vol === 0;
      try { a.volume = vol; } catch { /* iOS 읽기 전용 */ }
      a.playbackRate = r;
      a.play().catch(fallback);
      return;
    }
    speakTTS(text, my, r, done);
  }, [audioMap, rate, speakTTS, stopAll, vol]);

  /** 안내하기: 이전 음성은 항상 멈추고 자막을 바꾼다. 음성은 auto이거나 force일 때만 */
  const say = useCallback((text, { id = null, force = false } = {}) => {
    setLastText(text);
    lastId.current = id;
    if (auto || force) play(text, id);
    else stopAll();
  }, [auto, play, stopAll]);

  /** 다시 듣기 */
  const repeat = useCallback(() => {
    if (lastText) play(lastText, lastId.current);
  }, [lastText, play]);

  /** 첫 터치의 동기 핸들러 안에서 부른다 (iOS 잠금 해제). 바로 뒤의 say()를 방해하지 않는다 */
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
      // 별도 오디오 객체로 무음 재생 → 공용 audio 요소의 다음 재생에 영향 없음
      const a = new Audio(SILENT_WAV);
      a.play().catch(() => {});
      const shared = audioEl.current;
      if (shared && !shared.src) { shared.src = SILENT_WAV; shared.play().catch(() => {}); }
    } catch { /* 무시 */ }
  }, [hasTTS]);

  // iOS: 다른 앱에 다녀온 뒤 TTS 큐가 멈추는 문제 → 화면이 다시 보이면 비우기. 언마운트 때도 정리
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible') stopAll(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { document.removeEventListener('visibilitychange', onVis); stopAll(); };
  }, [stopAll]);

  const value = useMemo(() => ({ say, repeat, stop: stopAll, unlock, lastText, speaking }), [say, repeat, stopAll, unlock, lastText, speaking]);
  return (
    <SpeechContext.Provider value={value}>
      {children}
      {/* 공용 오디오 요소 (녹음 파일 재생) */}
      <audio ref={audioEl} preload="none" playsInline style={{ display: 'none' }} />
    </SpeechContext.Provider>
  );
}

export function useSpeech() {
  const ctx = useContext(SpeechContext);
  if (!ctx) throw new Error('useSpeech는 SpeechProvider 안에서 써야 해요');
  return ctx;
}
