import { cleanForSpeech } from './speechCore.js';

/** Shared by the collector and player. Never change keys to phonetic spellings. */
export function voiceKey(text) {
  return cleanForSpeech(text).trim().replace(/\s+/g, ' ');
}

export function lookupVoice(pack, text, baseUrl = '/') {
  const key = voiceKey(text);
  const file = Object.hasOwn(pack?.files ?? {}, key) ? pack.files[key] : null;
  return typeof file === 'string' && /^[a-f0-9]{12}\.(mp3|ogg|wav)$/.test(file)
    ? `${baseUrl.replace(/\/?$/, '/')}voice/f1/${file}` : null;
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

/** Supertonic input only; subtitles, keys and device TTS keep their original text. */
export function voiceSpeechText(text) {
  const hours = ['열두', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '열한'];
  return voiceKey(text)
    .replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, (_, h, m) =>
      `${hours[Number(h) % 12]} 시${Number(m) ? ` ${sinoNumber(m.replace(/^0/, ''))} 분` : ''}`)
    .replace(/\d+(?:-\d+)*\s*번/g, (value) => `${value.replace(/\s*번$/, '').split('-').map(sinoNumber).join(' 다시 ')} 번`)
    .replace(/(\d+)\s*(분|초|원)/g, (_, n, unit) => `${sinoNumber(n)} ${unit}`);
}
