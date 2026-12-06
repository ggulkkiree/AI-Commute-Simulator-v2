import { useEffect, useReducer, useRef, useState } from 'react';
import { initClockIn, stepClockIn, clockInSummary, initClockOut, stepClockOut, clockOutSummary } from '../../engine/workplace.js';
import { createWorkTask, workReducer, workSummary, TASKS } from '../../engine/workTasks.js';
import { ITEM_EMOJI } from '../home/E1Scenes.jsx';
import BigButton from '../../ui/BigButton.jsx';
import { useSpeech } from '../../ui/useSpeech.jsx';
import './work.css';

// E7 출근해서 일하기 (M8): 출근(도장·준비물·인사) → 일하기(회사별 직무 4종) → 퇴근(정리·도장·인사)
// 엔진: engine/workplace.js·workTasks.js (Antigravity 작성). 모든 조작은 '누르기'(끌기 없음 — 태블릿·다 수준 공통)

function useShell(state, dispatch, { hintSignal, hintAction = { type: 'ASK_HINT' }, summary, onFinish, done, text, sayKey }) {
  const speech = useSpeech();
  useEffect(() => { if (text) speech.say(text, { force: true }); }, [text, sayKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastHint = useRef(hintSignal);
  useEffect(() => {
    if (hintSignal === lastHint.current) return;
    lastHint.current = hintSignal;
    dispatch(hintAction);
  }, [hintSignal]); // eslint-disable-line react-hooks/exhaustive-deps
  const finished = useRef(false);
  useEffect(() => {
    if (!done || finished.current) return undefined;
    finished.current = true;
    const t = setTimeout(() => onFinish?.(summary(state)), 1300);
    return () => clearTimeout(t);
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
}

const Note = ({ fb }) => (fb?.text ? <p className={`home-note is-${fb.tone === 'success' ? 'success' : fb.tone ?? 'info'}`} role="status">{fb.text}</p> : null);
const STEPS_IN = [['stamp', '출근 도장'], ['items', '준비물'], ['greet', '인사']];
const STEPS_OUT = [['tidy', '정리'], ['stamp', '퇴근 도장'], ['greet', '인사']];
function Progress({ steps, phase }) {
  const at = steps.findIndex(([id]) => id === phase);
  return (
    <ol className="wp-progress" aria-label="진행 단계">
      {steps.map(([id, name], i) => <li key={id} className={i < at || phase === 'done' ? 'is-done' : i === at ? 'is-now' : ''}>{i < at || phase === 'done' ? '✔' : i + 1} {name}</li>)}
    </ol>
  );
}
function Terminal({ label, reveal, onStamp, onWrong }) {
  return (
    <div className="wp-terminal">
      <button type="button" className="wp-terminal__screen" onClick={onWrong} aria-label="단말기 화면">🕘 출퇴근 기록</button>
      <BigButton ariaLabel={label} reveal={reveal} onPress={onStamp} data-spot="stamp-card">🪪 {label}</BigButton>
    </div>
  );
}
function Greets({ options, revealTarget, onPick, title }) {
  return (
    <div className="wp-greets">
      <p className="home-choices__q">{title}</p>
      {options.map((o) => <BigButton key={o.id} variant="ghost" ariaLabel={o.text} reveal={revealTarget === o.id} onPress={() => onPick(o.id)}>{o.text}</BigButton>)}
    </div>
  );
}

/** 출근: 사원증 찍기 → 가방 속 필요한 물건 확인(빠진 물건은 담당자께 말씀드리기) → 출근 인사 */
export function ClockInScene({ company, person, items, packedItemIds, level, seed, missingItem, hintSignal, onFinish }) {
  const [s, dispatch] = useReducer(stepClockIn, null, () => initClockIn({ company, items, packedItemIds, level, seed, missingItem }));
  useShell(s, dispatch, { hintSignal, summary: clockInSummary, onFinish, done: s.done, text: s.feedback?.text, sayKey: s.help.hints + s.counts.wrongItemCheck + s.counts.wrongGreeting });
  const name = (id) => s.items.find((x) => x.id === id)?.name ?? id;
  return (
    <main className="wp-scene">
      <Progress steps={STEPS_IN} phase={s.phase} />
      <p className="home-banner">🏢 {company.name} · {company.job}</p>
      <Note fb={s.feedback} />
      {s.phase === 'stamp' && <Terminal label="사원증 찍기" reveal={s.revealTarget === 'stamp-card'} onStamp={() => dispatch({ type: 'STAMP_CARD' })} onWrong={() => dispatch({ type: 'TAP_WRONG' })} />}
      {s.phase === 'items' && (
        <section className="wp-items">
          <p className="home-choices__q">🎒 오늘 일할 때 필요한 물건을 눌러 확인해요</p>
          <div className="wp-items__grid">
            {s.bagItemIds.map((id) => (
              <button key={id} type="button" className={`item-card ${s.checkedItemIds.includes(id) ? 'is-packed' : ''} ${s.revealTarget === id ? 'is-reveal' : ''}`}
                aria-pressed={s.checkedItemIds.includes(id)} onClick={() => dispatch({ type: 'CHECK_ITEM', itemId: id })}>
                <span className="item-card__icon">{ITEM_EMOJI[id] ?? '📦'}</span><b>{name(id)}</b><span>{s.checkedItemIds.includes(id) ? '✔ 확인' : ''}</span>
              </button>
            ))}
          </div>
          {s.awaitingMissingChoice ? (
            <div className="home-choices__row">
              <BigButton ariaLabel="담당자께 말씀드리기" reveal={s.revealTarget === 'REPORT_MISSING'} onPress={() => dispatch({ type: 'REPORT_MISSING' })}>🙋 {person?.name ?? '담당자'}께 말씀드리기</BigButton>
              <BigButton variant="ghost" ariaLabel="그냥 일하기" onPress={() => dispatch({ type: 'IGNORE_MISSING' })}>그냥 일하기</BigButton>
            </div>
          ) : (
            <BigButton ariaLabel="확인 완료" reveal={s.revealTarget === 'ITEMS_DONE'} onPress={() => dispatch({ type: 'ITEMS_DONE' })}>확인 완료</BigButton>
          )}
        </section>
      )}
      {s.phase === 'greet' && <Greets title={`👋 ${person?.name ?? '담당자'}께 출근 인사`} options={s.greetOptions} revealTarget={s.revealTarget} onPick={(id) => dispatch({ type: 'GREET', optionId: id })} />}
    </main>
  );
}

/** 퇴근: 정리 순서대로 → 퇴근 도장(도장 없이 나가기 = 오류) → 퇴근 인사 */
export function ClockOutScene({ company, person, level, seed, hintSignal, onFinish }) {
  const [s, dispatch] = useReducer(stepClockOut, null, () => initClockOut({ company, level, seed }));
  useShell(s, dispatch, { hintSignal, summary: clockOutSummary, onFinish, done: s.done, text: s.feedback?.text, sayKey: s.help.hints + s.counts.wrongTidyOrder + s.counts.skipTidy + s.counts.missedClockOut + s.counts.wrongGreeting });
  return (
    <main className="wp-scene">
      <Progress steps={STEPS_OUT} phase={s.phase} />
      <p className="home-banner">🏢 {company.name} · 오늘 일 끝!</p>
      <Note fb={s.feedback} />
      {s.phase === 'tidy' && (
        <section className="wp-tidy">
          <p className="home-choices__q">🧹 순서대로 정리해요</p>
          <ol className="wp-tidy__done">{s.completedTidyIds.map((id) => <li key={id}>✔ {s.tidyOptions.find((x) => x.id === id)?.label}</li>)}</ol>
          <div className="wp-tidy__opts">
            {s.tidyOptions.filter((o) => !s.completedTidyIds.includes(o.id)).map((o) => (
              <BigButton key={o.id} variant="ghost" ariaLabel={o.label} reveal={s.revealTarget === o.id} onPress={() => dispatch({ type: 'TIDY_STEP', stepId: o.id })}>{o.label}</BigButton>
            ))}
          </div>
        </section>
      )}
      {s.phase === 'stamp' && (
        <div className="wp-out">
          <Terminal label="퇴근 도장 찍기" reveal={s.revealTarget === 'stamp-card'} onStamp={() => dispatch({ type: 'STAMP_CARD' })} onWrong={() => {}} />
          <BigButton variant="ghost" ariaLabel="바로 나가기" onPress={() => dispatch({ type: 'LEAVE' })}>🚪 바로 나가기</BigButton>
        </div>
      )}
      {s.phase === 'greet' && <Greets title={`👋 ${person?.name ?? '담당자'}께 퇴근 인사`} options={s.greetOptions} revealTarget={s.revealTarget} onPick={(id) => dispatch({ type: 'GREET', optionId: id })} />}
    </main>
  );
}

// 직무 오류 → 학생에게 보일 말 (탓하지 않는 말투)
const WORK_MSG = {
  WRONG_SLOT: '그 칸이 아니에요. 다시 골라 봐요.',
  UNORDERED_ITEM: '주문에 없는 빵이에요. 주문서를 봐요.',
  WRONG_SHELF: '번호(색)를 다시 봐요. 다른 칸이에요.',
  WRONG_BASKET: '스티커의 동네 이름을 다시 봐요.',
  MISSED_DAMAGED: '찌그러진 상자는 확인 필요 칸에 놓아요.',
  WRONG_STEP: '순서가 달라요. 레시피를 다시 봐요.',
  COUNT_UNDER: '개수가 모자라요. 주문서를 세어 봐요.',
  COUNT_OVER: '너무 많이 담았어요. 하나 빼 봐요.',
};
const SHELF_COLOR = { red: '#e5484d', blue: '#3e63dd', green: '#30a46c' };

/** 일하기: 회사별 직무 (포장·도서 분류·음료 순서·상자 분류) */
export function WorkScene({ company, level, seed, rounds, hintSignal, onFinish }) {
  const [s, dispatch] = useReducer(workReducer, null, () => createWorkTask(company.id, { level, seed, rounds }));
  const [picked, setPicked] = useState(null);
  const last = s.events[s.events.length - 1];
  const lastErr = [...s.events].reverse().find((e) => e.type === 'error' || (e.type === 'submitRound' && !e.ok));
  const errCode = lastErr?.code ?? lastErr?.errors?.[0]?.code;
  const done = s.phase === 'done';
  const text = done ? (s.timedOut ? '시간이 다 됐어요. 오늘 일은 여기까지예요.' : '오늘 일을 다 했어요! 수고했어요.')
    : last?.type === 'roundDone' ? `잘했어요! ${s.round}번째 일을 해요.`
      : last?.type === 'error' || (last?.type === 'submitRound' && !last.ok) ? WORK_MSG[errCode] ?? '다시 해 봐요.'
        : last?.type === 'hint' ? '반짝이는 곳을 봐요.' : null;
  useShell(s, dispatch, { hintSignal, hintAction: { type: 'hint' }, summary: workSummary, onFinish, done, text, sayKey: s.events.length });
  const speech = useSpeech();
  useEffect(() => { speech.say(`${TASKS[company.id]?.title ?? '오늘 일'}을 해요.`, { id: 'work.start' }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // 제한 시간 (다 수준은 없음)
  useEffect(() => {
    if (s.timeLimitSec == null || done) return undefined;
    const t = setInterval(() => dispatch({ type: 'tick', seconds: 1 }), 1000);
    return () => clearInterval(t);
  }, [s.timeLimitSec, done]);
  useEffect(() => { setPicked(null); }, [s.round]);
  const hint = s.activeHint;
  const place = (slotId) => { if (picked) { dispatch({ type: 'place', itemId: picked, slotId }); setPicked(null); } };
  const free = s.items.filter((it) => s.placed[it.id] === undefined);
  const tone = last?.type === 'error' || (last?.type === 'submitRound' && !last.ok) ? 'warn' : 'success';

  return (
    <main className="wp-scene wp-scene--work">
      <div className="wp-work__head">
        <p className="home-banner">🏢 {company.name} · {TASKS[company.id]?.title} · {Math.min(s.round, s.rounds)}/{s.rounds}번째</p>
        {s.timeLimitSec != null && <div className="wp-timer" aria-label={`남은 시간 ${Math.max(0, s.timeLimitSec - s.elapsedSec)}초`}><span style={{ width: `${100 - (s.elapsedSec / s.timeLimitSec) * 100}%` }} /></div>}
      </div>
      {text && <p className={`home-note is-${tone}`} role="status">{text}</p>}

      {s.kind === 'countPack' && (
        <section className="wp-pack">
          <div className="wp-order"><p className="wp-order__t">🧾 주문서</p>
            {s.target.cards.map((c) => <p key={c.typeId} className={hint?.typeId === c.typeId ? 'is-reveal' : ''}>{c.label} <b>{c.count}개</b></p>)}
          </div>
          <div className="wp-tray" aria-label="진열대">
            {free.map((it) => <button key={it.id} type="button" className="wp-chip" onClick={() => dispatch({ type: 'place', itemId: it.id, slotId: 'box' })}>🍞 {it.label}</button>)}
          </div>
          <div className={`wp-box ${hint?.slotId === 'box' ? 'is-reveal' : ''}`} aria-label="포장 상자">
            <p className="wp-order__t">📦 포장 상자 <small>(누르면 빼요)</small></p>
            {s.items.filter((it) => s.placed[it.id] === 'box').map((it) => <button key={it.id} type="button" className="wp-chip is-in" onClick={() => dispatch({ type: 'remove', itemId: it.id })}>{it.label}</button>)}
          </div>
          <BigButton ariaLabel="포장 끝" reveal={hint?.action === 'submitRound'} onPress={() => dispatch({ type: 'submitRound' })}>포장 끝</BigButton>
        </section>
      )}

      {s.kind === 'sequence' && (
        <section className="wp-seq">
          <div className="wp-order"><p className="wp-order__t">☕ {s.target.drinkName}</p>
            {(s.target.recipeCardOpen || s.target.alwaysShowHint) && <p className="wp-recipe">{s.target.steps.map((id) => s.items.find((x) => x.id === id)?.label ?? id).join(' → ')}</p>}
          </div>
          <div className="wp-seq__slots">{s.slots.map((sl) => <span key={sl.id} className={`wp-slot ${s.placed[sl.id] ? 'is-filled' : ''} ${hint?.slotId === sl.id ? 'is-reveal' : ''}`}>{s.placed[sl.id] ? s.items.find((x) => x.id === s.placed[sl.id])?.label : sl.label}</span>)}</div>
          <div className="wp-tray">{s.items.map((it) => <button key={it.id} type="button" className={`wp-chip ${hint?.stepId === it.id ? 'is-reveal' : ''}`} onClick={() => dispatch({ type: 'pressStep', stepId: it.id })}>{it.label}</button>)}</div>
        </section>
      )}

      {(s.kind === 'sortByLabel' || s.kind === 'sortWithReject') && (
        <section className="wp-sort">
          <p className="home-choices__q">{s.kind === 'sortByLabel' ? '📚 책을 누르고, 맞는 책장을 눌러요' : '📦 상자를 누르고, 맞는 칸을 눌러요'}</p>
          <div className="wp-tray">
            {free.map((it) => (
              <button key={it.id} type="button" aria-pressed={picked === it.id}
                className={`wp-chip ${picked === it.id ? 'is-on' : ''} ${hint?.itemId === it.id ? 'is-reveal' : ''} ${it.damaged ? 'is-damaged' : ''}`}
                style={it.label?.color ? { borderLeft: `.6em solid ${SHELF_COLOR[it.label.color]}` } : undefined}
                onClick={() => setPicked((cur) => (cur === it.id ? null : it.id))}>
                {s.kind === 'sortByLabel' ? `📕 ${it.label.number}` : `${it.damaged ? '💥 찌그러짐 ' : '📦 '}${it.regionLabel}`}
              </button>
            ))}
          </div>
          <div className="wp-bins">
            {s.slots.map((sl) => (
              <button key={sl.id} type="button" className={`wp-bin ${hint?.slotId === sl.id ? 'is-reveal' : ''} ${sl.isReject ? 'is-reject' : ''}`}
                style={sl.color ? { borderTop: `.6em solid ${SHELF_COLOR[sl.color]}` } : undefined}
                onClick={() => place(sl.id)} aria-label={`${sl.label} 칸`}>
                <b>{sl.label}</b><span>{s.items.filter((it) => s.placed[it.id] === sl.id).length}개</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
