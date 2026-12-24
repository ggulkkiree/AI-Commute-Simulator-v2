import { later } from './ui/later.jsx';

// 나중에 받는 큰 화면 세 묶음 (첫 화면이 뜬 뒤 main.jsx가 미리 받아 둠)
let score = null;
/** 연습·출근 장면 모두 (채점도 함께) */
export const PlayScene = later(async () => { const m = await import('./scenes/PlayScene.jsx'); score = m.scoreRun; return m; });
/** 오픈월드 마을·면접·정산 */
export const WorldScreens = later(() => import('./scenes/openWorld/WorldScreens.jsx'));
/** 선생님 설정·편집·그래프 */
export const Settings = later(() => import('./teacher/Settings.jsx'));

/** 판 채점 (engine/scoring.js). 장면을 끝낸 다음에만 부르므로 그때는 이미 받아 둔 뒤임 */
export const scoreRun = (summaries) => score(summaries);

/** 하나씩 차례로: 지금 화면에 필요한 그림과 소리를 밀어내지 않게 */
export async function loadParts() {
  for (const part of [PlayScene, WorldScreens, Settings]) await part.load();
}
