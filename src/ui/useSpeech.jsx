import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { subtitleChunks, SUBTITLE_MAX_CHARS, chunkMs, speechTimeoutMs, cleanForSpeech, pickKoreanVoice, clampRate, SILENT_WAV } from './speechCore.js';
import { voiceParts, voiceKey } from './voicePack.js';

// 음성 안내 (M2 계획·검토 반영, M2 결과 검토로 보강)
// - audioMap[id] → AI 설정이면 조각별(없으면 문장별) F1 파일 → Web Speech(ko-KR) → 없으면 자막만
// - 자막은 현재 문장만 표시 (subtitle → Subtitle)
// - 재생 '세대' 토큰: 앞 음성의 늦은 onend/onerror/AbortError가 새 음성의 상태를 망가뜨리지 않게
// - say()는 언제나 이전 음성을 멈춘다 (자동 읽기를 안 하는 '가' 수준에서도 이전 장면 음성이 남지 않게)
// - iOS: 첫 '시작' 터치의 동기 핸들러에서 unlock() → 무음 wav 재생 + 빈 발화로 TTS·오디오 둘 다 잠금 해제
// - 말하는 중 표시는 안전 타임아웃으로 반드시 꺼짐
// - volume은 학생 음성 크기 × 기기 최대 음량. 0이면 muted (iOS는 volume 속성이 읽기 전용)

const SpeechContext = createContext(null);
const DEV_MUTE = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('mute');
let packPromise;
let packTries = 0;
/** 목소리 목록. 3초 안에 못 받으면 지금 말만 기기 목소리로 하고, 목록은 계속 받아서 다음 말부터 씀 (느린 컴퓨터에서 그 판 내내 기기 목소리로만 나오던 것) */
function loadVoicePack() {
  if (packPromise) return packPromise;
  packTries += 1;
  const request = Promise.resolve().then(async () => {
    const response = await fetch(`${import.meta.env.BASE_URL}voice/f1/manifest.json`);
    return response.ok ? await response.json() : null;
  });
  const late = new Promise((resolve) => { setTimeout(() => resolve(null), 3000); });
  packPromise = Promise.race([request, late]).catch(() => null);
  request.then((pack) => { packPromise = Promise.resolve(pack); }, () => { if (packTries < 5) packPromise = undefined; }); // 연결이 끊겼으면 다음 말에서 다시 받아 봄
  return packPromise;
}

function recordVoiceMiss(text) {
  if (!import.meta.env.DEV) return;
  try {
    const key = String(text ?? '').split('\n').map(voiceKey).filter(Boolean).join('\n'); // 줄바꿈 = 꼭 끊어 읽는 자리
    const saved = JSON.parse(localStorage.getItem('haessal-voice-misses') ?? '[]');
    const misses = Array.isArray(saved) ? saved.filter((s) => typeof s === 'string') : [];
    if (key && !misses.includes(key)) {
      localStorage.setItem('haessal-voice-misses', JSON.stringify([...new Set([...misses, key])].slice(-3000)));
    }
  } catch { /* Private mode / storage quota must never interrupt speech. */ }
}

// textSize: 학생 글자 크기(normal·large·xlarge) — 글자가 클수록 자막 조각을 짧게 (M12 결과 검토)
export function SpeechProvider({ children, rate = 1, volume = 1, maxVolume = 1, auto = true, audioMap = {}, textSize = 'normal', voiceSetting = 'ai' }) {
  const [lastText, setLastText] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const lastId = useRef(null);
  const timeout = useRef(null);
  const chunkTimer = useRef(null);
  const audioEl = useRef(null);
  const voice = useRef(null);
  const utter = useRef(null);      // Chrome GC로 onend가 사라지는 것 방지
  const seq = useRef(0);           // 재생 세대
  const unlocked = useRef(false);
  // 개발 확인용 무음: 개발 서버에서 주소에 ?mute 를 붙이면 소리 없이 자막만 (배포 빌드에서는 무시)
  const vol = DEV_MUTE ? 0 : Math.max(0, Math.min(1, volume * maxVolume));

  const hasTTS = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => { void loadVoicePack(); }, []);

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
    clearTimeout(chunkTimer.current);
    if (hasTTS) window.speechSynthesis.cancel();
    const a = audioEl.current;
    if (a) {
      a.onended = null;
      a.onerror = null;
      a.ontimeupdate = null;
      a.onloadedmetadata = null;
      a.ondurationchange = null;
      a.pause();
    }
    utter.current = null;
    setSpeaking(false);
  }, [hasTTS]);

  const play = useCallback((text, id, withAudio = true) => {
    stopAll();
    const my = seq.current;
    const r = clampRate(rate);
    const chunks = subtitleChunks(text, textSize);
    setSubtitle(chunks[0] ?? '');
    if (!chunks.length) return;
    const done = () => {
      if (seq.current !== my) return; // 늦게 온 이전 세대 신호
      setSubtitle(chunks[chunks.length - 1]);
      stopAll();
    };
    const safetyMs = Math.max(speechTimeoutMs(text, r), chunks.reduce((ms, chunk) => ms + chunkMs(chunk, r), 0) + 3000);
    const resetSafety = (ms = safetyMs) => {
      clearTimeout(timeout.current);
      timeout.current = setTimeout(done, ms);
    };
    resetSafety();
    if (withAudio) setSpeaking(true); // 소리 없이 자막만 넘길 때는 '말하는 중' 표시 안 함

    const showTimed = (index = 0) => {
      if (seq.current !== my) return;
      clearTimeout(chunkTimer.current);
      setSubtitle(chunks[index]);
      chunkTimer.current = setTimeout(() => {
        if (seq.current !== my) return;
        if (index + 1 < chunks.length) showTimed(index + 1);
        else done();
      }, chunkMs(chunks[index], r));
    };

    const speakTTS = async () => {
      if (seq.current !== my) return;
      clearTimeout(chunkTimer.current);
      const pack = voiceSetting === 'ai' ? await loadVoicePack() : null;
      if (seq.current !== my) return;
      if (hasTTS && !voice.current) voice.current = pickKoreanVoice(window.speechSynthesis.getVoices());
      // 들려줄 순서: 조각마다 통째 파일 하나, 또는 문장마다 하나씩, 없으면 기기 목소리. 자막은 조각 단위로 그대로
      const queue = chunks.flatMap((chunk) => {
        const parts = voiceSetting === 'ai' ? voiceParts(pack, chunk, import.meta.env.BASE_URL) : null;
        if (voiceSetting === 'ai' && !parts) recordVoiceMiss(chunk);
        return (parts ?? [{ text: chunk, src: null }]).map((part) => ({ ...part, chunk }));
      });
      const speakPart = (index) => {
        if (seq.current !== my) return;
        if (index >= queue.length) return done();
        const { text: words, src, chunk } = queue[index];
        clearTimeout(chunkTimer.current);
        setSubtitle(chunk);
        const deviceTTS = () => {
          if (seq.current !== my) return;
          const clean = cleanForSpeech(words);
          if (!hasTTS || !voice.current || !clean) {
            chunkTimer.current = setTimeout(() => speakPart(index + 1), chunkMs(words, r));
            return;
          }
          const u = new SpeechSynthesisUtterance(clean);
          u.lang = 'ko-KR';
          u.voice = voice.current;
          u.rate = r;
          u.volume = vol;
          const next = () => {
            if (seq.current === my && utter.current === u) {
              utter.current = null;
              speakPart(index + 1);
            }
          };
          u.onend = next;
          u.onerror = next;
          utter.current = u;
          // cancel() 직후의 speak()는 한 틱 미룸
          setTimeout(() => {
            if (seq.current === my && utter.current === u) window.speechSynthesis.speak(u);
          }, 0);
        };
        const a = audioEl.current;
        if (!src || !a) return deviceTTS();
        let active = true;
        const finish = (failed) => {
          if (seq.current !== my || !active) return;
          active = false;
          a.onended = null;
          a.onerror = null;
          a.onloadedmetadata = null;
          a.ondurationchange = null;
          a.pause();
          if (failed) deviceTTS();
          else speakPart(index + 1);
        };
        const metadata = () => {
          if (seq.current !== my || !active || !Number.isFinite(a.duration) || a.duration <= 0) return;
          const rest = queue.slice(index + 1).reduce((ms, part) => ms + chunkMs(part.text, r), 0);
          resetSafety(Math.max(safetyMs, a.duration / r * 1000 + rest + 3000));
        };
        a.onended = () => finish(false);
        a.onerror = () => finish(true);
        a.onloadedmetadata = metadata;
        a.ondurationchange = metadata;
        a.src = src;
        a.muted = false;
        try { a.volume = vol; } catch { /* iOS 읽기 전용 */ }
        a.playbackRate = r;
        try { a.play().catch(() => finish(true)); } catch { finish(true); }
      };
      speakPart(0);
    };

    // 개발 확인용 무음(?mute): 소리 없이 여러 판을 돌려 목소리가 없는 말을 모음. 글자 크기마다 나뉘는 자리가 달라서 세 크기를 모두 봄
    if (DEV_MUTE && voiceSetting === 'ai') {
      void loadVoicePack().then((pack) => {
        if (Object.keys(SUBTITLE_MAX_CHARS).some((size) => subtitleChunks(text, size).some((chunk) => !voiceParts(pack, chunk)))) recordVoiceMiss(text);
      });
    }
    if (!withAudio || vol === 0) return showTimed();
    const src = id ? audioMap[id] : null;
    const a = audioEl.current;
    if (src && a) {
      const lengths = chunks.map((chunk) => chunk.replace(/\s+/g, '').length);
      const total = lengths.reduce((sum, length) => sum + length, 0);
      let usingAudio = true;
      let timing = false;
      const fallback = () => {
        if (seq.current !== my || !usingAudio) return;
        usingAudio = false;
        a.onended = null;
        a.onerror = null;
        a.ontimeupdate = null;
        a.onloadedmetadata = null;
        a.ondurationchange = null;
        a.pause();
        resetSafety();
        speakTTS();
      };
      const progress = () => {
        if (seq.current !== my || !usingAudio) return;
        if (!Number.isFinite(a.duration) || a.duration <= 0) {
          if (!timing) { timing = true; showTimed(); }
          return;
        }
        clearTimeout(chunkTimer.current);
        timing = false;
        const position = a.currentTime / a.duration * total;
        let index = 0;
        let end = lengths[0];
        while (index + 1 < chunks.length && position >= end) end += lengths[++index];
        setSubtitle(chunks[index]);
      };
      const metadata = () => {
        if (seq.current !== my || !usingAudio) return;
        if (Number.isFinite(a.duration) && a.duration > 0) {
          resetSafety(Math.max(safetyMs, (a.duration - a.currentTime) / r * 1000 + 3000));
        }
        progress();
      };
      a.onended = done;
      a.onerror = fallback;
      a.ontimeupdate = progress;
      a.onloadedmetadata = metadata;
      a.ondurationchange = metadata;
      a.src = src;
      a.muted = false;
      try { a.volume = vol; } catch { /* iOS 읽기 전용 */ }
      a.playbackRate = r;
      timing = true;
      showTimed();
      try { a.play().catch(fallback); } catch { fallback(); }
      return;
    }
    speakTTS();
  }, [audioMap, hasTTS, rate, stopAll, vol, textSize, voiceSetting]);

  /** 안내하기: 이전 음성은 항상 멈추고 자막을 바꾼다. 음성은 auto이거나 force일 때만 */
  const say = useCallback((text, { id = null, force = false } = {}) => {
    setLastText(text);
    lastId.current = id;
    play(text, id, auto || force);
  }, [auto, play]);

  /** 이 말을 다 듣는 데 걸리는 시간(어림, ms). 듣고 나서 누를 시간을 남겨 줄 때 씀 */
  const lengthOf = useCallback((text) => subtitleChunks(text, textSize).reduce((ms, chunk) => ms + chunkMs(chunk, clampRate(rate)), 0), [rate, textSize]);

  /** 다시 듣기 */
  const repeat = useCallback(() => {
    if (lastText) play(lastText, lastId.current);
  }, [lastText, play]);

  /** 말을 그치고 자막도 지움 (학생이 골라서 앞의 말이 필요 없어졌을 때). '다시 듣기'는 그대로 됨 */
  const hush = useCallback(() => { stopAll(); setSubtitle(''); }, [stopAll]);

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

  const value = useMemo(() => ({ say, repeat, stop: stopAll, hush, unlock, lengthOf, lastText, subtitle, speaking }), [say, repeat, stopAll, hush, unlock, lengthOf, lastText, subtitle, speaking]);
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
