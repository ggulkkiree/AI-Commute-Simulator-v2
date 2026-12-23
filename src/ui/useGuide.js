import { useEffect, useRef, useState } from 'react';

// 해봇 차례 진행 (선생님 2026-12-24: 'ai 도우미가 들어와서 지금은 뭘 해볼꺼야! 하고 퇴장하고 클릭해야 하는 버튼 눌러보고')
//   gap(숨 고르기: 앞의 칭찬이 보일 틈) → bot(들어와 한마디) → leave(나감) → demo(손이 눌러 보임, 있을 때만) → turn(내 차례)
// - gap~demo 동안 장면은 멈추고 누름도 막힘(hold). turn이 되면 장면의 진짜 버튼을 누름
// - 말이 끝나지 않아도 정해진 시간이 지나면 반드시 넘어감 (소리가 막힌 기기에서 멈춰 있지 않게)
export const LEAVE_MS = 420;
export const DEMO_MS = 1900;
export const GAP_MS = 750;
const REPEAT_MS = 14000; // 손이 답을 가리키는데도 가만히 있을 때 같은 말을 다시
const REPEAT_MAX = 4;
const MIN_SAY_MS = 1100;
const maxSayMs = (text) => 4200 + String(text ?? '').length * 190;

export const firstPhase = (step) => (!step ? 'none' : step.bot ? 'gap' : step.demo ? 'demo' : 'turn');

export function useGuide({ step, message, level, speech, frozen = false }) {
  const key = step ? `${step.id}#${step.rung ?? 0}` : null;
  const [st, setSt] = useState({ key: null, phase: 'none' });
  let phase = st.phase;
  if (st.key !== key) { phase = firstPhase(step); setSt({ key, phase }); } // 단계가 바뀌면 한 프레임도 비지 않게 바로 첫 모습
  const to = (next) => setSt((x) => (x.key === key ? { ...x, phase: next } : x));
  const speaking = useRef(false); speaking.current = speech.speaking;
  const since = useRef(0);
  const said = useRef(null); // 해봇이 이 단계에서 한 말
  const talk = (text) => { said.current = text; speech.say(text, { force: true }); };

  useEffect(() => { // 단계가 끝나면 그 단계의 말은 지움 (초록불인데 '기다려요'가 남아 있지 않게)
    if (said.current && speech.lastText === said.current) speech.hush?.();
    said.current = null;
  }, [step?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { // 말하기: 해봇이 있으면 말이 끝날 때까지 서 있음
    if (!step || frozen) return undefined;
    if (phase === 'turn') { if (message && !step.bot) talk(message); return undefined; }
    if (phase !== 'bot') return undefined;
    talk(message);
    since.current = performance.now();
    const t = setInterval(() => {
      const ms = performance.now() - since.current;
      if ((ms > MIN_SAY_MS && !speaking.current) || ms > maxSayMs(message)) to(step.hi ? 'turn' : 'leave');
    }, 140);
    return () => clearInterval(t);
  }, [key, phase, frozen]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { // 숨 고르기 → 들어오기, 나가기 → 시범 → 내 차례
    if (frozen || !['gap', 'leave', 'demo'].includes(phase)) return undefined;
    const t = setTimeout(() => to(phase === 'gap' ? 'bot' : phase === 'leave' && step?.demo ? 'demo' : 'turn'), phase === 'gap' ? (step?.rung ? 200 : GAP_MS) : phase === 'leave' ? LEAVE_MS : DEMO_MS);
    return () => clearTimeout(t);
  }, [key, phase, frozen]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { // 마지막 칸(손이 가리킴)에서도 가만히 있으면 말만 가끔 다시 들려줌. 화면을 누르면 처음부터 다시 셈 (재촉하지 않게 네 번까지)
    if (phase !== 'turn' || frozen || !step?.point || !message) return undefined;
    let n = 0; let t;
    const again = () => {
      clearTimeout(t);
      if (n < REPEAT_MAX) t = setTimeout(() => { n += 1; if (!speaking.current) talk(message); again(); }, REPEAT_MS);
    };
    again();
    window.addEventListener('pointerdown', again, true);
    return () => { clearTimeout(t); window.removeEventListener('pointerdown', again, true); };
  }, [key, phase, frozen]); // eslint-disable-line react-hooks/exhaustive-deps

  const wrong = step?.wrong ?? 0;
  const heard = useRef({ key: null, wrong: 0 });
  useEffect(() => { // 마지막 칸에서 또 틀려도 조용히 흔들리기만 하지 않고 그 칸의 말을 다시 들려줌
    if (heard.current.key === key && wrong > heard.current.wrong && phase === 'turn' && !frozen && message) talk(message);
    heard.current = { key, wrong };
  }, [key, wrong]); // eslint-disable-line react-hooks/exhaustive-deps

  const skip = () => { // 눌러서 빨리 넘기기 (다 수준은 끝까지 들음)
    if (phase === 'bot' && level !== 'da' && performance.now() - since.current > 600) to(step?.hi ? 'turn' : 'leave');
  };
  // busy = 장면은 멈춤 (인사 단계는 해봇을 누를 때까지) / talking = 말풍선이 떠 있음 (자막은 감춤)
  return { phase, skip, busy: Boolean(step) && (phase !== 'turn' || Boolean(step.hi)), talking: phase === 'bot' || phase === 'leave' || Boolean(step?.hi && phase === 'turn') };
}
