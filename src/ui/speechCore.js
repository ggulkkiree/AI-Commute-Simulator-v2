// 음성 안내 핵심 로직 (DOM 없이 테스트 가능한 부분)

/** iOS 오디오 잠금 해제용 아주 짧은 무음 wav (data URI) */
export const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';

/** 문장 부호와 닫는 따옴표를 함께 유지 */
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
  for (const sentence of sentences.filter(Boolean)) {
    const last = chunks.length - 1;
    if (last >= 0 && chunks[last].length + 1 + sentence.length <= maxChars) chunks[last] += ` ${sentence}`;
    else chunks.push(sentence);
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
