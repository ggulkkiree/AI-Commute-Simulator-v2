import { useEffect } from 'react';
import CutScene from './CutScene.jsx';
import './brief.css';

// 장면 시작 전 안내 카드 (선생님 요청 2026-12-08): 오늘 할 일 순서 띠 + "이번에는 ○○" + 할 일 2~3개 + [시작하기]
// 말소리로도 한 번 읽어 줌. 내용은 data/briefing.js
export default function BriefScene({ brief, strip = [], characterId = 'student01', tag, say, onStart }) {
  useEffect(() => {
    const ORD = ['첫째', '둘째', '셋째', '넷째'];
    const lines = brief.numbered ? brief.todo.map((t, i) => `${ORD[i] ?? ''}, ${t.replace(/\s*\(.*\)$/, '')}.`) : brief.todo;
    say?.(`이번에는 ${brief.name}. ${lines.join(' ')}`);
  }, [brief.name]); // eslint-disable-line react-hooks/exhaustive-deps
  const pose = brief.pose === 'seated' ? 'seated-bus' : 'standing-workwear';
  return (
    <CutScene
      bg={brief.bg}
      bgPosition="center"
      character={`/images/characters/poses/${characterId}-${pose}-v2.png`}
      characterStyle={brief.pose === 'seated' ? { left: '12%', height: '80%' } : undefined}
      tag={tag}
      ariaLabel={`이번에는 ${brief.name}`}
      title={<><span className="brief__kicker">이번에는</span>{brief.icon} {brief.name}</>}
      actionLabel="시작하기 ▶"
      onAction={onStart}
    >
      {strip.length > 1 && (
        <ol className="brief__strip" aria-label="오늘 할 일 순서">
          {strip.map((x, i) => (
            <li key={`${x.scene}-${i}`} className={`is-${x.state}`}>{x.state === 'done' ? '✓ ' : ''}{x.name}</li>
          ))}
        </ol>
      )}
      <ul className={`brief__todo ${brief.numbered ? 'is-numbered' : ''}`} aria-label="이번에 할 일">
        {brief.todo.map((line, i) => <li key={line} data-n={i + 1}>{line}</li>)}
      </ul>
      {brief.numbered && <p className="brief__note">해 보는 동안 화면에 지금 할 일이 하나씩 나와요. 해내면 ✓ 표시가 돼요.</p>}
    </CutScene>
  );
}
