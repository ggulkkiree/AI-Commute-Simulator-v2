import { cleanForSpeech, splitSentences } from './speechCore.js';

/** Shared by the collector and player. Never change keys to phonetic spellings. */
export function voiceKey(text) {
  return cleanForSpeech(text).trim().replace(/\s+/g, ' ');
}

/** 목소리 묶음에 있는 이름. 끝의 마침표만 다르면 같은 말('교통카드' = '교통카드.'). 없으면 null */
export function findVoiceKey(pack, text) {
  const key = voiceKey(text);
  return [key, `${key}.`, key.replace(/\.$/, '')].find((k) => k && Object.hasOwn(pack?.files ?? {}, k)) ?? null;
}

export function lookupVoice(pack, text, baseUrl = '/') {
  const key = findVoiceKey(pack, text);
  const file = key == null ? null : pack.files[key];
  return typeof file === 'string' && /^[a-f0-9]{12}\.(mp3|ogg|wav)$/.test(file)
    ? `${baseUrl.replace(/\/?$/, '/')}voice/f1/${file}` : null;
}

/**
 * 자막 한 조각을 들려줄 순서. 통째로 만든 파일이 있으면 그것 하나, 없으면 문장마다 하나씩.
 * 한 문장이라도 파일이 없으면 null → 조각 전체를 기기 목소리로 (한 조각 안에서 목소리가 바뀌지 않게)
 */
export function voiceParts(pack, chunk, baseUrl = '/') {
  const whole = lookupVoice(pack, chunk, baseUrl);
  if (whole) return [{ text: chunk, src: whole }];
  const parts = splitSentences(chunk).map((text) => ({ text, src: lookupVoice(pack, text, baseUrl) }));
  return parts.length > 1 && parts.every((p) => p.src) ? parts : null;
}

function sinoNumber(digits) {
  const n = Number(digits);
  if (n === 0) return '영';
  if (n >= 10000 || /^0\d/.test(digits)) {
    return [...digits].map((d) => '영일이삼사오육칠팔구'[Number(d)]).join('');
  }
  return [...String(n)].map((d, i, all) => {
    const place = all.length - i - 1;
    return d === '0' ? '' : `${d === '1' && place ? '' : '영일이삼사오육칠팔구'[Number(d)]}${['', '십', '백', '천'][place]}`;
  }).join('');
}

/** 돈: 10500 → 만 오백 */
function moneyNumber(n) {
  const man = Math.floor(n / 10000);
  const rest = n % 10000;
  return [man ? `${man === 1 ? '' : sinoNumber(String(man))}만` : '', rest || !man ? sinoNumber(String(rest)) : ''].filter(Boolean).join(' ');
}

/** 세는 말: 3 → 세, 12 → 열두, 20 → 스무. 스물을 넘으면 이십일처럼 */
const ONES = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉'];
function countNumber(digits) {
  const n = Number(digits);
  if (n < 1 || n > 20 || /^0/.test(digits)) return sinoNumber(digits);
  return n === 20 ? '스무' : `${n >= 10 ? '열' : ''}${ONES[n % 10]}`;
}

/** Supertonic input only; subtitles, keys and device TTS keep their original text. */
export function voiceSpeechText(text) {
  const hour = (h) => `${Number(h) % 12 ? countNumber(String(Number(h) % 12)) : '열두'} 시`;
  return voiceKey(text)
    .replace(/['"‘’“”「」『』]/g, '') // 따옴표가 있으면 말이 20~30% 빨라짐 (2026-12-24 재 봄)
    .replace(/\([^)]*\)(?=[가-힣])/g, '') // 정류장(방면)을 → 정류장을
    .replace(/\s*\(([^)]*)\)/g, ', $1').replace(/:(?!\d)/g, ',').replace(/[▲▼▶◀→←✓★]\s*/g, '')
    .replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, (_, h, m) =>
      `${hour(h)}${Number(m) ? ` ${sinoNumber(m.replace(/^0/, ''))} 분` : ''}`)
    .replace(/(\d+)\s*시(?!간)/g, (_, h) => hour(h))
    .replace(/([\d,]*\d)\s*원/g, (_, n) => `${moneyNumber(Number(n.replace(/,/g, '')))} 원`)
    .replace(/(\d+)\s*번째/g, (_, n) => `${n === '1' ? '첫' : countNumber(n)} 번째`)
    .replace(/\d+(?:-\d+)*\s*번/g, (value) => {
      const n = value.replace(/\s*번$/, '');
      return `${/^\d+$/.test(n) ? countNumber(n) : n.split('-').map(sinoNumber).join(' 다시 ')} 번`; // 세 번 / 이백 번(버스)
    })
    .replace(/(\d+)\s*(개|가지|시간|명|장|곳|판|칸)/g, (_, n, unit) => `${countNumber(n)} ${unit}`)
    .replace(/(\d+)\s*(분|초|일|주|점|단계)/g, (_, n, unit) => `${sinoNumber(n)} ${unit}`)
    .replace(/\d+/g, sinoNumber);
}
