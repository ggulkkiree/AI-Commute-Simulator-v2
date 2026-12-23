// 지도 건물 간판의 글 나누기 (순수 함수)
// 낱말은 되도록 자르지 않는다. 한두 글자만 넘치면 글자를 조금 줄여 한 줄로 ('햇살편의/점'처럼 끊기지 않게)

const len = (s) => Array.from(s).length;

/** @returns {{ lines: string[], squeeze: number }} squeeze = 글자 크기에 곱할 값 (1 = 그대로) */
export function signLines(name, width) {
  const fit = Math.max(1, Math.floor((width - 28) / 28)); // 가장 큰 글자 크기에서 한 줄에 들어가는 글자 수
  const n = len(name);
  if (n <= fit) return { lines: [name], squeeze: 1 };
  const words = name.split(' ');
  if (words.length > 1 && words.every((w) => len(w) <= fit)) {
    const lines = [];
    for (const w of words) {
      const last = lines[lines.length - 1];
      if (last && len(`${last} ${w}`) <= fit) lines[lines.length - 1] = `${last} ${w}`;
      else lines.push(w);
    }
    return { lines, squeeze: 1 };
  }
  if (n <= fit + 2) return { lines: [name], squeeze: fit / n };
  const chars = Array.from(name);
  return { lines: Array.from({ length: Math.ceil(n / fit) }, (_, i) => chars.slice(i * fit, (i + 1) * fit).join('')), squeeze: 1 };
}

/** 간판 자리 (지도 좌표) */
export function signBox(b) {
  const h = signLines(b.name, b.w).lines.length * 30 + 8;
  return { x: b.x + 10, y: b.y + b.h - 8 - h, w: b.w - 20, h };
}

/** 정류장 이름표 자리 (지도 좌표). north = 큰길 위쪽 정류장 */
export function stopLabelBox(n, north, big = false) {
  return { x: n.x - 96, y: n.y + (north ? -66 : 64) - 24, w: 192, h: big ? 62 : 52 };
}
