import './mission.css';

// '지금 할 일' 목록 (선생님 요청 2026-12-08): 게임의 퀘스트 목록처럼 장면 왼쪽에 할 일을 순서대로.
// 지난 것은 ✓, 지금 할 것은 밝게(번호 + 살짝 커짐), 다음 것은 흐리게. 다 하면 "다 했어요!"
export default function MissionTracker({ missions, index, placement = 'left' }) {
  if (!missions?.length) return null;
  const done = index >= missions.length;
  return (
    <aside className={`mission is-${placement}`} aria-label="지금 할 일" role="status">
      <p className="mission__head">{done ? '🎉 다 했어요!' : `지금 할 일 ${index + 1}/${missions.length}`}</p>
      <ol className="mission__list">
        {missions.map((m, i) => (
          <li key={m.id} className={i < index ? 'is-done' : i === index ? 'is-now' : 'is-next'}>
            <span className="mission__mark" aria-hidden="true">{i < index ? '✓' : i + 1}</span>
            <span>{m.text}</span>
          </li>
        ))}
      </ol>
    </aside>
  );
}
