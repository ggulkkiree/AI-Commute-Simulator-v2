import { CardPic } from './Haebot.jsx';
import './quest.css';

// 할 일 타임라인 (선생님 2026-12-24: '옆에 퀘스트 타임라인이나 체크리스트처럼 — 전체과제 제시법처럼')
// - 왼쪽 줄 = 오늘 할 일 전체(장면 그림): 지난 것 ✓ · 지금은 크게 · 맨 아래는 도착할 곳
// - 오른쪽 칸 = 지금 장면에서 할 일(그림 + 한 낱말): 하나씩 ✓
// 글을 못 읽어도 그림으로 따라가고, 누르면 그 할 일을 읽어 줌. 틀려도 지워지거나 처음으로 돌아가지 않음
// props: strip [{ scene, name, pic, state }] · goal { pic, name } · missions [{ id, text, short, pic }] · index · unsure [지나왔지만 맞았는지 모르는 할 일 id — ✓ 하지 않음] · onSay(text)
const stateOf = (i, index) => (i < index ? 'done' : i === index ? 'now' : 'next');
const SAY = { done: '했어요', now: '지금 할 일', next: '다음에 할 일' };

export default function QuestTimeline({ strip = [], goal = null, missions = [], index = 0, unsure = [], onSay }) {
  const chain = strip.length > 1 ? [...strip, ...(goal ? [{ ...goal, scene: 'goal', state: 'goal' }] : [])] : [];
  if (!chain.length && !missions.length) return null;
  const at = Math.max(0, strip.findIndex((x) => x.state === 'now'));
  const now = missions[index];
  return (
    <aside className={`quest ${chain.length ? '' : 'is-solo'} ${missions.length ? '' : 'is-chain'}`} aria-label="할 일"
      style={{ '--k': Math.min(1, 9 / Math.max(1, chain.length)), '--p': `${(at / Math.max(1, chain.length - 1)) * 100}%` }}>
      {chain.length > 0 && (
        <ol className="quest__chain" aria-label="오늘 할 일 순서">
          {chain.map((x, i) => (
            <li key={`${x.scene}-${i}`} className={`is-${x.state}`} aria-label={`${x.name}${SAY[x.state] ? `, ${SAY[x.state]}` : ', 도착'}`}>
              <CardPic img={x.pic} />{x.state === 'done' && <i aria-hidden="true">✓</i>}
            </li>
          ))}
        </ol>
      )}
      {missions.length > 0 && (
        <ol className="quest__steps" aria-label="지금 할 일">
          {missions.map((m, i) => {
            const at = stateOf(i, index);
            const st = at === 'done' && unsure.includes(m.id) ? 'past' : at;
            return (
              <li key={m.id} className={`is-${st}`}>
                <button type="button" onClick={() => onSay?.(m.text)} aria-label={`${m.text}. ${SAY[st] ?? ''}`.trim()}>
                  <CardPic img={m.pic} />{st === 'done' && <i aria-hidden="true">✓</i>}<b>{m.short}</b>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      <span className="quest__live" role="status">{now ? `지금 할 일: ${now.text}` : ''}</span>
    </aside>
  );
}
