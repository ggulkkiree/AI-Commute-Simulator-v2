import { useEffect } from 'react';
import CutScene from './CutScene.jsx';
import './brief.css';

// 장면 시작 전 안내 카드 (선생님 요청 2026-12-08, QA 2026-12-09 보강)
// 순서: (첫 장면이면) 오늘 할 연습 N가지 → "지금부터 ○○ 연습을 해요" → 할 일 2~3줄 → 이렇게 해요(손으로 어떻게) → [시작하기]
// 설명은 딱 필요한 만큼만. 말소리로도 한 번 읽어 줌. 내용은 data/briefing.js
// 3자 검토(2026-12-10): 음성은 짧게 — (첫 장면이면 몇 가지인지) + 목표 + 할 일 + "준비되면 시작하기". 자막은 한 문장씩 넘어감
// 지도 미리보기가 있는 장면(걷기)은 조작 방법을 첫 코치·할 일이 알려 주므로 음성에서는 뺌 (카드 글에는 남김)
export default function BriefScene({ brief, strip = [], characterId = 'student01', tag, say, onStart, preview = null }) {
  const first = strip.length > 1 && strip[0]?.state === 'now';
  useEffect(() => {
    const ORD = ['첫째', '둘째', '셋째', '넷째'];
    const lines = brief.numbered ? brief.todo.map((t, i) => `${ORD[i] ?? ''}, ${t.replace(/\s*\(.*\)$/, '')}.`) : brief.todo;
    const today = first ? `오늘은 ${strip.length}가지를 연습해요. ` : '';
    const how = brief.how && !preview ? ` 이렇게 해요. ${brief.how}` : '';
    say?.(`${today}지금부터 ${brief.lead} ${lines.join(' ')}${how} 준비되면 '시작하기'를 눌러요.`);
  }, [brief.name]); // eslint-disable-line react-hooks/exhaustive-deps
  const pose = brief.pose === 'seated' ? 'seated-bus' : 'standing-workwear';
  return (
    <CutScene
      bg={brief.bg}
      bgPosition="center"
      character={`/images/characters/poses/${characterId}-${pose}-v2.png`}
      characterStyle={brief.pose === 'seated' ? { left: '12%', height: '80%' } : undefined}
      tag={tag}
      panel={preview}
      ariaLabel={`지금부터 ${brief.name}`}
      title={<><span className="brief__kicker">지금부터</span>{brief.icon} {brief.name}</>}
      actionLabel="시작하기 ▶"
      onAction={onStart}
    >
      {strip.length > 1 && (
        <ol className="brief__strip" aria-label="오늘 할 연습 순서">
          {strip.map((x, i) => (
            <li key={`${x.scene}-${i}`} className={`is-${x.state}`}>{x.state === 'done' ? '✓ ' : ''}{x.name}</li>
          ))}
        </ol>
      )}
      <p className="brief__lead">{brief.lead}</p>
      <ul className={`brief__todo ${brief.numbered ? 'is-numbered' : ''}`} aria-label="이번에 할 일">
        {brief.todo.map((line, i) => <li key={line} data-n={i + 1}>{line}</li>)}
      </ul>
      {brief.how && <p className="brief__how"><b>🖐 이렇게 해요</b> {brief.how}</p>}
    </CutScene>
  );
}
