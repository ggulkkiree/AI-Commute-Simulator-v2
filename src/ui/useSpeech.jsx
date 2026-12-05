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
