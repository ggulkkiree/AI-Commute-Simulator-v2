// 스포트라이트 좌표 계산 (DOM 없이 테스트 가능)
// 대상 사각형(무대 좌표) 주변을 막는 4개의 막이 영역을 만든다. 구멍(대상)은 비워 두어 터치가 그대로 대상에 닿는다.

/** 무대 기준 좌표로 바꾸고 여유(padding)를 더한 구멍 */
export function holeRect(targetRect, stageRect, padding = 12) {
  const x = targetRect.left - stageRect.left - padding;
  const y = targetRect.top - stageRect.top - padding;
  const w = targetRect.width + padding * 2;
  const h = targetRect.height + padding * 2;
  // 무대 밖으로 나가지 않게 자르기
  const left = Math.max(0, x);
  const top = Math.max(0, y);
  const right = Math.min(stageRect.width, x + w);
  const bottom = Math.min(stageRect.height, y + h);
  return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/** 구멍을 둘러싼 4개 막(위·아래·왼쪽·오른쪽) */
export function blockerRects(hole, stageW, stageH) {
  return [
    { key: 'top', left: 0, top: 0, width: stageW, height: hole.top },
    { key: 'bottom', left: 0, top: hole.top + hole.height, width: stageW, height: Math.max(0, stageH - hole.top - hole.height) },
    { key: 'left', left: 0, top: hole.top, width: hole.left, height: hole.height },
    { key: 'right', left: hole.left + hole.width, top: hole.top, width: Math.max(0, stageW - hole.left - hole.width), height: hole.height },
  ];
}

/** 말풍선 위치: 구멍 아래 공간이 넉넉하면 아래, 아니면 위 */
export function bubblePlacement(hole, stageH, bubbleH = 120) {
  const below = stageH - (hole.top + hole.height);
  return below >= bubbleH + 24 ? 'below' : 'above';
}
