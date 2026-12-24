import { useEffect } from 'react';

// 효과음 (2026-12-25 선생님 '파는 게임처럼'): 소리 파일 없이 그 자리에서 만들어 냄 (WebAudio) — 내려받을 것도, 저작권 걱정도 없음
// - 누름·맞음·다시·별, 카드 삑, 하차벨 딩동, 버스 문 치익, 엔진, 발걸음, 신호등 소리, 비, 새소리, 자명종
// - 크기는 학생마다 (선생님 설정의 '효과음 크기', 0이면 없음). 말하는 동안에는 작아짐. 쉬는 동안에는 멈춤
// - 브라우저는 처음 누르기 전에는 소리를 막음 → unlock()을 부른 뒤부터 남
const DEV_MUTE = import.meta.env?.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('mute');
const now = { volume: .7, duck: false, hold: false };
let ctx = null; let bus = null; let bed = null; const loops = new Map(); const lastAt = new Map();

/** 소리를 만드는 붓: 어느 소리판(ctx)에나 그릴 수 있게 (시험 때는 OfflineAudioContext) */
export function brush(c, to, t0 = c.currentTime) {
  const env = (g, t, a, d) => { const n = c.createGain(); n.gain.setValueAtTime(0, t); n.gain.linearRampToValueAtTime(g, t + a); n.gain.exponentialRampToValueAtTime(Math.max(1e-4, g * .001), t + d); return n; };
  const side = (pan) => { if (!pan || !c.createStereoPanner) return to; const p = c.createStereoPanner(); p.pan.value = pan; p.connect(to); return p; };
  const tone = ({ f, end = f, t = 0, d = .1, g = .1, a = .004, type = 'sine', pan = 0 }) => {
    const o = c.createOscillator(); const n = env(g, t0 + t, a, d); o.type = type; o.frequency.setValueAtTime(f, t0 + t); if (end !== f) o.frequency.exponentialRampToValueAtTime(end, t0 + t + d * .8);
    o.connect(n).connect(side(pan)); o.start(t0 + t); o.stop(t0 + t + d + .02);
  };
  const hiss = ({ t = 0, d = .2, g = .1, a = .008, f = 1000, end = f, q = .8, type = 'bandpass', pan = 0 }) => {
    const s = c.createBufferSource(); s.buffer = noiseOf(c); s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t0 + t); if (end !== f) b.frequency.exponentialRampToValueAtTime(end, t0 + t + d);
    const n = env(g, t0 + t, a, d); s.connect(b).connect(n).connect(side(pan)); s.start(t0 + t, Math.random() * 1.2); s.stop(t0 + t + d + .02);
  };
  /** 종소리: 맑은 배음 셋 */
  const bell = ({ f, t = 0, d = .5, g = .12, pan = 0 }) => { tone({ f, t, d, g, pan }); tone({ f: f * 2.01, t, d: d * .6, g: g * .32, pan }); tone({ f: f * 3.02, t, d: d * .3, g: g * .13, pan }); };
  return { tone, hiss, bell };
}
const noises = new WeakMap();
function noiseOf(c) {
  if (!noises.has(c)) { const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const x = b.getChannelData(0); for (let i = 0; i < x.length; i += 1) x[i] = Math.random() * 2 - 1; noises.set(c, b); }
  return noises.get(c);
}

/** 한 번 나는 소리들 */
export const SOUNDS = {
  tap: (s) => { s.tone({ f: 430, end: 640, d: .065, g: .13 }); s.hiss({ f: 2400, d: .02, g: .03 }); },
  pop: (s) => s.tone({ f: 330, end: 760, d: .11, g: .17 }),
  drop: (s) => s.tone({ f: 620, end: 300, d: .12, g: .13 }),
  good: (s) => { s.bell({ f: 784, g: .13, d: .5 }); s.bell({ f: 1047, t: .09, g: .14, d: .6 }); s.bell({ f: 1319, t: .18, g: .11, d: .7 }); },
  no: (s) => { s.tone({ f: 330, end: 300, d: .17, g: .15, type: 'triangle', a: .012 }); s.tone({ f: 262, end: 240, t: .17, d: .24, g: .15, type: 'triangle', a: .012 }); }, // 놀라지 않게 낮고 둥글게
  star: (s) => [1047, 1319, 1568, 2093].forEach((f, i) => s.bell({ f, t: i * .075, g: .10, d: .55, pan: (i - 1.5) * .25 })),
  party: (s) => { [[523, 0], [659, .13], [784, .26], [1047, .40], [784, .56], [1047, .70]].forEach(([f, t], i) => { s.bell({ f, t, g: .13, d: i === 5 ? 1.3 : .5 }); s.tone({ f: f / 2, t, d: .3, g: .05, type: 'triangle' }); }); [1319, 1568, 2093, 2637].forEach((f, i) => s.bell({ f, t: .86 + i * .07, g: .06, d: .8, pan: (i - 1.5) * .4 })); },
  whoosh: (s) => { s.hiss({ f: 420, end: 1900, d: .22, g: .15, a: .09, q: .7 }); s.hiss({ t: .16, f: 1900, end: 600, d: .24, g: .10, a: .03, q: .7 }); },
  card: (s) => { s.tone({ f: 1976, d: .13, g: .15, a: .002 }); s.tone({ f: 3952, d: .09, g: .03, a: .002 }); },
  cardNo: (s) => [0, .16].forEach((t) => s.tone({ f: 740, t, d: .12, g: .15, type: 'triangle' })),
  bell: (s) => { s.bell({ f: 988, g: .19, d: .75 }); s.bell({ f: 784, t: .34, g: .19, d: 1.1 }); },
  door: (s) => { s.hiss({ f: 5200, end: 2600, d: .62, g: .16, a: .02, q: .5 }); s.hiss({ t: .1, f: 900, end: 500, d: .5, g: .05 }); s.tone({ f: 96, end: 58, t: .60, d: .14, g: .26 }); s.hiss({ t: .60, f: 700, d: .05, g: .08 }); },
  brake: (s) => { s.hiss({ f: 1500, end: 700, d: .9, g: .035, a: .25, q: 5 }); s.hiss({ t: .85, f: 4600, end: 2400, d: .5, g: .10, a: .01, q: .5 }); },
  step: (s, { n = 0 } = {}) => { s.hiss({ f: 420 + (n % 2) * 90, d: .07, g: .22, a: .003, q: .9, pan: n % 2 ? .18 : -.18 }); s.tone({ f: 128 - (n % 2) * 14, end: 70, d: .06, g: .07 }); },
  signal: (s) => [0, .13].forEach((t) => s.tone({ f: 2350, end: 3050, t, d: .085, g: .05, a: .012 })),   // 초록불 소리
  open: (s) => { s.hiss({ f: 2600, d: .03, g: .12 }); s.tone({ f: 210, end: 140, d: .07, g: .14 }); s.hiss({ t: .09, f: 380, end: 900, d: .5, g: .05, a: .12, q: 2 }); },
  alarm: (s) => { for (let i = 0; i < 15; i += 1) s.tone({ f: i % 2 ? 2520 : 2130, t: i * .052, d: .07, g: .10, type: 'triangle', a: .002 }); },
  send: (s) => { s.tone({ f: 620, end: 1500, d: .17, g: .10 }); s.hiss({ f: 1800, end: 5200, d: .2, g: .03, a: .05 }); },
  reply: (s) => { s.bell({ f: 988, g: .11, d: .28 }); s.bell({ f: 1319, t: .11, g: .12, d: .45 }); },
  wash: (s) => { s.hiss({ f: 2600, d: 1.7, g: .07, a: .15, q: .4 }); for (let i = 0; i < 7; i += 1) s.tone({ f: 700 + ((i * 311) % 600), end: 1500, t: .15 + i * .2, d: .07, g: .05 }); },
  shower: (s) => { s.hiss({ f: 4200, d: 2.3, g: .10, a: .2, q: .35 }); s.hiss({ f: 900, d: 2.3, g: .04, a: .2 }); },
  dress: (s) => [0, .32, .7].forEach((t) => s.hiss({ t, f: 1300, end: 2900, d: .26, g: .15, a: .06, q: .6 })),
  eat: (s) => [0, .34, .68, 1.02].forEach((t) => { s.hiss({ t, f: 1500, d: .07, g: .24, q: 1.4 }); s.hiss({ t: t + .05, f: 900, d: .09, g: .17, q: 1.4 }); }),
  zip: (s) => { s.hiss({ f: 1700, end: 4600, d: .42, g: .08, a: .02, q: 3 }); s.tone({ f: 330, end: 620, t: .44, d: .1, g: .12 }); },
};

/** 계속 나는 소리들: 세기(0~1)를 바꿀 수 있음 */
const LOOPS = {
  engine: (c, to) => { // 버스 엔진: 낮은 떨림 + 바람
    const g = c.createGain(); g.gain.value = 0; const low = c.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 170; const a = c.createOscillator(); a.type = 'sawtooth'; const b = c.createOscillator(); b.type = 'square'; const bg = c.createGain(); bg.gain.value = .5;
    const s = c.createBufferSource(); s.buffer = noiseOf(c); s.loop = true; const w = c.createBiquadFilter(); w.type = 'lowpass'; w.frequency.value = 240; const wg = c.createGain(); wg.gain.value = .9;
    a.connect(low); b.connect(bg).connect(low); low.connect(g); s.connect(w).connect(wg).connect(g); g.connect(to); a.start(); b.start(); s.start();
    return { set(v, t) { a.frequency.setTargetAtTime(38 + 46 * v, t, .25); b.frequency.setTargetAtTime(19 + 23 * v, t, .25); low.frequency.setTargetAtTime(130 + 260 * v, t, .25); w.frequency.setTargetAtTime(180 + 620 * v, t, .3); g.gain.setTargetAtTime(v <= 0 ? 0 : .03 + .085 * v, t, .18); }, stop() { a.stop(); b.stop(); s.stop(); g.disconnect(); } };
  },
  road: (c, to) => wind(c, to, 'lowpass', 420, .055),
  rain: (c, to) => wind(c, to, 'highpass', 2100, .030),
  birds: (c, to) => { // 새소리: 가끔 짧게
    let on = 0; let timer = 0;
    const sing = () => { if (on > 0 && !now.hold && !now.duck) { const s = brush(c, to); const f = 2900 + Math.random() * 1500; const pan = Math.random() * 1.6 - .8; const n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i += 1) s.tone({ f, end: f * (1.15 + Math.random() * .25), t: i * .12, d: .075, g: .022 * on, a: .015, pan }); } timer = setTimeout(sing, 2600 + Math.random() * 4600); };
    timer = setTimeout(sing, 900); return { set(v) { on = v; }, stop() { clearTimeout(timer); } };
  },
};
function wind(c, to, type, f, k) {
  const g = c.createGain(); g.gain.value = 0; const s = c.createBufferSource(); s.buffer = noiseOf(c); s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; s.connect(b).connect(g).connect(to); s.start();
  return { set(v, t) { g.gain.setTargetAtTime(k * v, t, .35); }, stop() { s.stop(); g.disconnect(); } };
}

const live = () => (ctx && ctx.state === 'running' && now.volume > 0 && !now.hold ? ctx : null);
function level() { if (!ctx) return; const t = ctx.currentTime; bus.gain.setTargetAtTime(now.hold ? 0 : now.volume * (now.duck ? .55 : 1), t, .06); bed.gain.setTargetAtTime(now.hold ? 0 : now.volume * (now.duck ? .35 : 1), t, .15); }

export const sfx = {
  /** 처음 누를 때 부름 (그 전에는 브라우저가 소리를 막음) */
  unlock() {
    if (DEV_MUTE || typeof window === 'undefined') return;
    if (!ctx) {
      const Ctx = window.AudioContext ?? window.webkitAudioContext; if (!Ctx) return;
      try { ctx = new Ctx({ latencyHint: 'interactive' }); } catch { return; }
      const soft = ctx.createDynamicsCompressor(); soft.threshold.value = -14; soft.ratio.value = 5; soft.connect(ctx.destination); // 여러 소리가 겹쳐도 커지지 않게
      bus = ctx.createGain(); bed = ctx.createGain(); bus.connect(soft); bed.connect(soft); level();
      for (const [name, want] of loops) if (!want.node && want.v > 0) start(name);
    }
    if (ctx.state === 'suspended') ctx.resume().then(() => { for (const [name, want] of loops) if (!want.node && want.v > 0) start(name); }).catch(() => {});
  },
  /** { volume 0~1, duck 말하는 중, hold 쉬는 중 } */
  set(x) { Object.assign(now, x); level(); },
  play(name, opts) {
    const c = live(); if (!c || !SOUNDS[name]) return; const t = c.currentTime;
    if (t - (lastAt.get(name) ?? -9) < (name === 'step' ? .09 : .28)) return; // 같은 소리가 겹쳐 나지 않게
    lastAt.set(name, t); SOUNDS[name](brush(c, bus), opts);
  },
  /** 계속 나는 소리의 세기 (0 = 그침) */
  loop(name, v) {
    const w = loops.get(name) ?? { v: 0, node: null }; if (Math.abs(w.v - v) < .02 && (v > 0 || !w.node)) return; w.v = v; loops.set(name, w);
    if (v > 0 && !w.node) start(name); if (w.node) { w.node.set(v, ctx.currentTime); clearTimeout(w.end); if (v <= 0) w.end = setTimeout(() => { w.node?.stop(); w.node = null; }, 1300); }
  },
};
function start(name) { const w = loops.get(name); if (!ctx || ctx.state !== 'running' || !w) return; w.node = LOOPS[name](ctx, bed); w.node.set(w.v, ctx.currentTime); }

/** 이 화면에 있는 동안 계속 나는 소리 */
export function useLoop(name, v) {
  useEffect(() => { sfx.loop(name, v); }, [name, v]);
  useEffect(() => () => sfx.loop(name, 0), [name]);
}
