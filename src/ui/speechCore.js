// 음성 안내 핵심 로직 (DOM 없이 테스트 가능한 부분)

/** iOS 오디오 잠금 해제용 아주 짧은 무음 wav (data URI) */
export const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';

// 긴 한 문장을 나눌 자리 (DESIGN.md 9장: 44자보다 긴 한 문장이 자막 두 줄을 넘어 잘리던 빈틈)
// - 띄어쓰기 자리에서만 나눔(단어 가운데는 절대 자르지 않음)
// - 자연스러운 자리를 먼저: 쉼표 뒤, '그리고·그래서·그런데·하지만' 앞, '-고 '·'-서 '로 끝나는 말 뒤
//   단, 너무 한쪽으로 치우치면 가운데에 가까운 띄어쓰기를 씀
// - 두 조각이 모두 maxChars 이하가 되는 자리를 우선. 그래도 긴 조각은 다시 나눔. 띄어쓰기가 없으면 그대로 둠
const CONJ = /^(그리고|그래서|그런데|하지만|그러면)(?=[\s,]|$)/;
const BREAK_WEIGHT = 0.12; // 자연스러운 자리 1단계가 가운데에서 벗어나도 되는 만큼(전체 길이 비율)

// '-고'·'-서'로 끝나는 이름씨(냉장고·창고·문서·순서…) 뒤는 말 끝이 아니므로 나누지 않음 (M12 결과 검토)
// - '-서': 이음 '-아서/-어서/-해서'와 '-에서'는 바로 앞 글자가 받침 없는 ㅏ·ㅐ·ㅓ·ㅔ·ㅕ·ㅘ·ㅙ·ㅝ·ㅞ (가서·해서·걸어서·와서·줘서·집에서)
//   → 문서·순서·계산서(받침 있음), 도서·부서(ㅗ·ㅜ)는 저절로 빠짐
// - '-고': 움직씨 줄기는 받침 ㅇ으로 끝나지 않음 → 냉장고·창고·광고·경고는 저절로 빠짐
// - 그래도 걸리는 낱말은 아래 목록으로 뺌
const NOUN_GO = new Set(['사고', '최고', '금고', '원고', '재고', '연고']);
const NOUN_SEO = new Set(['교과서']);
const SEO_VOWELS = new Set([0, 1, 4, 5, 6, 9, 10, 14, 15]); // ㅏ ㅐ ㅓ ㅔ ㅕ ㅘ ㅙ ㅝ ㅞ

function hangul(ch) {
  const code = (ch ?? '').charCodeAt(0) - 0xac00;
  if (!(code >= 0 && code < 11172)) return null;
  return { vowel: Math.floor(code / 28) % 21, final: code % 28 };
}

/** '찍고'·'걸어가서'처럼 이어 주는 말로 끝나는 낱말인가 (이름씨 끝 '고·서'는 아님) */
export function endsWithConnective(word) {
  const w = String(word ?? '');
  if (w.length < 2) return false;
  const last = w[w.length - 1];
  const prev = hangul(w[w.length - 2]);
  if (!prev) return false;
  if (last === '고') return !NOUN_GO.has(w) && prev.final !== 21; // 21 = 받침 ㅇ
  if (last === '서') return !NOUN_SEO.has(w) && prev.final === 0 && SEO_VOWELS.has(prev.vowel);
  return false;
}

function breakTier(left, right) {
  if (/[,，]$/.test(left)) return 3;
  if (CONJ.test(right)) return 3;
  const lastWord = left.slice(left.lastIndexOf(' ') + 1);
  if (endsWithConnective(lastWord)) return 2;
  return 0;
}

/** 학생 글자 크기에 맞춘 자막 한 조각의 최대 글자 수 (글자가 클수록 짧게 — 두 줄을 넘지 않게) */
export const SUBTITLE_MAX_CHARS = { normal: 44, large: 36, xlarge: 30 };
export function subtitleMaxChars(textSize) {
  return SUBTITLE_MAX_CHARS[textSize] ?? SUBTITLE_MAX_CHARS.normal;
}
/** 학생 글자 크기로 나눈 자막 조각들 (화면·목소리 모으기가 함께 씀) */
export const subtitleChunks = (text, textSize) => splitSubtitle(text, subtitleMaxChars(textSize), SUBTITLE_MAX_CHARS.normal);

function splitLong(sentence, maxChars) {
  if (sentence.length <= maxChars) return [sentence];
  const total = sentence.length;
  let best = null;
  for (let i = 0; i < total; i += 1) {
    if (sentence[i] !== ' ') continue;
    const left = sentence.slice(0, i).trim();
    const right = sentence.slice(i + 1).trim();
    if (!left || !right) continue;
    const fits = left.length <= maxChars && right.length <= maxChars;
    const score = Math.abs(left.length - right.length) / total - breakTier(left, right) * BREAK_WEIGHT;
    if (!best || (fits && !best.fits) || (fits === best.fits && score < best.score)) best = { left, right, fits, score };
  }
  if (!best) return [sentence]; // 띄어쓰기 없는 아주 긴 낱말: 자르지 않음
  return [...splitLong(best.left, maxChars), ...splitLong(best.right, maxChars)];
}

/** 문장마다 나누기: 문장 부호와 닫는 따옴표까지 한 문장. 3.5 같은 소수점에서는 안 나눔 */
export function splitSentences(text) {
  const source = String(text ?? '').trim();
  const sentences = [];
  let start = 0;
  for (const match of source.matchAll(/[.!?]+["'”’」』]*/g)) {
    const end = match.index + match[0].length;
    if (match[0] === '.' && /\d/.test(source[match.index - 1] ?? '') && /\d/.test(source[end] ?? '')) continue;
    sentences.push(source.slice(start, end).trim());
    start = end;
  }
  sentences.push(source.slice(start).trim());
  return sentences.filter(Boolean).map((s) => s.replace(/\s+/g, ' '));
}

/**
 * 문장 부호와 닫는 따옴표를 함께 유지. 짧은 문장은 maxChars까지 묶고, 긴 한 문장은 의미 단위로 나눔
 * 줄바꿈(\n) = 꼭 끊어 읽는 자리: 앞뒤 문장을 한 덩어리로 묶지 않음 (한 번에 한 가지만 말하기, 2026-12-24)
 * maxSentence: 한 문장을 이보다 길 때만 나눔. 글자가 크면 문장을 덜 묶되(maxChars), 한 문장은 가운데에서 자르지 않음 — 큰 글자도 44자가 두 줄에 들어감
 */
export function splitSubtitle(text, maxChars = 44, maxSentence = maxChars) {
  const source = String(text ?? '').trim();
  if (source.includes('\n')) return source.split(/\s*\n\s*/).filter(Boolean).flatMap((part) => splitSubtitle(part, maxChars, maxSentence));
  const chunks = [];
  let lastWasSplit = false; // 나눈 문장의 조각에는 앞뒤 문장을 붙이지 않음 (한 문장이 어디서 끝나는지 헷갈리지 않게)
  for (const sentence of splitSentences(source)) {
    const pieces = splitLong(sentence, Math.max(maxChars, maxSentence));
    if (pieces.length > 1) {
      chunks.push(...pieces);
      lastWasSplit = true;
      continue;
    }
    const last = chunks.length - 1;
    if (last >= 0 && !lastWasSplit && chunks[last].length + 1 + sentence.length <= maxChars) chunks[last] += ` ${sentence}`;
    else chunks.push(sentence);
    lastWasSplit = false;
  }
  return chunks;
}

/** 천천히 읽을 시간과 문장 사이 여유 */
export function chunkMs(chunk, rate = 1) {
  const chars = String(chunk ?? '').replace(/\s+/g, '').length;
  return Math.max(1500, Math.round(chars / 5 * 1000 / Math.max(0.5, rate) + 700));
}

/** 말하는 중 표시를 강제로 끄는 안전 타임아웃 (안드로이드 onend 누락 대비) */
export function speechTimeoutMs(text, rate = 1) {
  const chars = String(text ?? '').replace(/\s+/g, '').length;
  // 한국어 TTS는 보통 초당 5~7자. 넉넉하게 초당 4자 + 3초 여유, 속도가 느릴수록 길게
  const ms = (chars / 4) * 1000 / Math.max(0.5, rate) + 3000;
  return Math.min(Math.round(ms), 30000);
}

/** TTS에 넘기기 전 문장 다듬기: 이모지·특수기호 제거 */
export function cleanForSpeech(text) {
  return String(text ?? '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/[·•]/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 한국어 음성 고르기: ko-KR 우선, 없으면 null(자막만) */
export function pickKoreanVoice(voices = []) {
  const ko = voices.filter((v) => /^ko(-|_|$)/i.test(v.lang || ''));
  if (!ko.length) return null;
  return ko.find((v) => v.localService) || ko[0];
}

/** 음성 속도는 0.7~1.0 사이로 */
export function clampRate(rate) {
  const r = Number(rate);
  if (!Number.isFinite(r)) return 1;
  return Math.min(1, Math.max(0.7, r));
}
