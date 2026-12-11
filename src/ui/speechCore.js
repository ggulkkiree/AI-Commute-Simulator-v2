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

function breakTier(left, right) {
  if (/[,，]$/.test(left)) return 3;
  if (CONJ.test(right)) return 3;
  const lastWord = left.slice(left.lastIndexOf(' ') + 1);
  if (lastWord.length >= 2 && /[고서]$/.test(lastWord)) return 2;
  return 0;
}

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

/** 문장 부호와 닫는 따옴표를 함께 유지. 짧은 문장은 maxChars까지 묶고, 긴 한 문장은 의미 단위로 나눔 */
export function splitSubtitle(text, maxChars = 44) {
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

  const chunks = [];
  let lastWasSplit = false; // 나눈 문장의 조각에는 앞뒤 문장을 붙이지 않음 (한 문장이 어디서 끝나는지 헷갈리지 않게)
  for (const raw of sentences.filter(Boolean)) {
    const sentence = raw.replace(/\s+/g, ' ');
    const pieces = splitLong(sentence, maxChars);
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
