import { useRef } from 'react';
import { WorkScene } from '../work/WorkplaceScenes.jsx';
import { workSummary } from '../../engine/workTasks.js';
import './openWorld.css';

// 마을에서 일터에 찾아가 '일 해 보기' (3D 마을, 2026-12-22): 한 번만 가볍게
// 결과는 선생님 화면의 '일 기록'에만 남음 (선생님 확정). 학생의 신뢰도·기술 레벨에는 넣지 않음
export default function OwTry({ student, company, seed, hintSignal, paused, onDone, onQuit }) {
  const last = useRef(null);
  return (
    <>
      <WorkScene company={company} level={student.level} seed={seed} rounds={1} hintSignal={hintSignal} paused={paused}
        onSceneState={(s) => { last.current = s; }} onFinish={(sm) => onDone?.(sm)} />
      <button type="button" className="ow-try__quit" data-testid="ow-try-quit" onClick={() => {
        const s = last.current;
        // 다 끝낸 뒤 바로 나가면 끝까지 한 것. 아무것도 안 하고 나가면 기록하지 않음
        if (s?.phase === 'done') onDone?.(workSummary(s));
        else onQuit?.(s?.events.length ? workSummary(s) : null);
      }}>← 마을로</button>
    </>
  );
}
