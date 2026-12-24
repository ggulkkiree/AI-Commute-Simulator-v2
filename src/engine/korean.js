// 한국어 조사 도우미: 받침에 따라 을/를, 이/가, 은/는, 이에요/예요, (으)로
// 정류장·회사 이름이 바뀌어도(실제 동네 이름) 자연스럽게 읽히도록 (M3 결과 검토)

/** 마지막 글자에 받침이 있나 (한글이 아니면 숫자·영문 읽기 기준으로 대충 판단) */
export function hasBatchim(word) {
  const s = String(word ?? '').trim();
  if (!s) return false;
  const clock = /\d:(\d\d)$/.exec(s); // 시각은 '여덟 시 오 분'(받침 있음), '여덟 시'(없음)로 읽음
  if (clock) return clock[1] !== '00';
  const ch = s[s.length - 1];
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  if (/[0-9]/.test(ch)) return '013678'.includes(ch); // 영·일·삼·육·칠·팔
  return /[lmnrLMNR]/.test(ch);
}

/** 'ㄹ' 받침인가 (으로/로 구분) */
function endsWithRieul(word) {
  const s = String(word ?? '').trim();
  const code = s.charCodeAt(s.length - 1);
  return code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 === 8;
}

const PAIRS = {
  '을/를': ['을', '를'],
  '이/가': ['이', '가'],
  '은/는': ['은', '는'],
  '과/와': ['과', '와'],
  '이에요/예요': ['이에요', '예요'],
  '이라고/라고': ['이라고', '라고'],
};

/** josa('햇살약국', '을/를') → '햇살약국을' */
export function josa(word, kind) {
  if (kind === '으로/로') return `${word}${hasBatchim(word) && !endsWithRieul(word) ? '으로' : '로'}`;
  const pair = PAIRS[kind];
  if (!pair) throw new Error(`조사 '${kind}' 모름`);
  return `${word}${hasBatchim(word) ? pair[0] : pair[1]}`;
}

/** 숫자를 한국어 정거장 수로: 1 → '한', 2 → '두' ... */
export function countWord(n) {
  return ['영', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'][n] ?? String(n);
}
