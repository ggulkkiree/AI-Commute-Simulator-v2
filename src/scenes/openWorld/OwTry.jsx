import { WorkScene } from '../work/WorkplaceScenes.jsx';
import './openWorld.css';

// 마을에서 일터에 찾아가 '일 해 보기' (3D 마을, 2026-12-22): 한 번만 가볍게. 기록·신뢰도·기술에는 넣지 않음
export default function OwTry({ student, company, seed, hintSignal, paused, onDone, onQuit }) {
  return (
    <>
      <WorkScene company={company} level={student.level} seed={seed} rounds={1} hintSignal={hintSignal} paused={paused} onFinish={() => onDone?.()} />
      <button type="button" className="ow-try__quit" data-testid="ow-try-quit" onClick={() => onQuit?.()}>← 마을로</button>
    </>
  );
}
