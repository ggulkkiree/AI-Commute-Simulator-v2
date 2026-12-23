// 화면 가득 걷기: 지도를 잡을 때 비워 둘 자리 (시계·자막·할 일 목록·작은 지도·걷는 방법 버튼) — 가려서 못 누르는 동그라미가 없게
// 화면 비율 0~1. 화면의 카드 자리를 바꾸면 여기도 함께 (tests/engine/walkCam.test.js가 모든 갈림길을 확인)
const band = { t: .145, b: .855 };
export const WALK_VIEW = {
  guided: { base: 800, safe: { l: .02, r: .98, ...band }, avoid: [{ l: 0, r: .165, t: 0, b: .42 }] },
  practice: { base: 980, safe: { l: .15, r: .98, ...band }, avoid: [{ l: .8, r: 1, t: 0, b: .41 }, { l: .84, r: 1, t: .75, b: 1 }] },
};
