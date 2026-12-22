import { useEffect, useReducer, useRef, useState } from 'react';
import { initClockIn, stepClockIn, clockInSummary, initClockOut, stepClockOut, clockOutSummary } from '../../engine/workplace.js';
import { createWorkTask, workReducer, workSummary, TASKS } from '../../engine/workTasks.js';
import { ITEM_EMOJI } from '../home/E1Scenes.jsx';
import BigButton from '../../ui/BigButton.jsx';
import { useSpeech } from '../../ui/useSpeech.jsx';
import { josa } from '../../engine/korean.js';
import { useAppState } from '../../storage/useAppState.jsx';
import './work.css';

// E7 출근해서 일하기 (M8): 출근(도장·준비물·인사) → 일하기(회사별 직무 4종) → 퇴근(정리·도장·인사)
// 엔진: engine/workplace.js·workTasks.js (Antigravity 작성). 모든 조작은 '누르기'(끌기 없음 — 태블릿·다 수준 공통)

function useShell(state, dispatch, { hintSignal, hintAction = { type: 'ASK_HINT' }, summary, onFinish, done, text, sayKey, onSceneState }) {
  useEffect(() => { onSceneState?.(state); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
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
    const t = setTimeout(() => { finished.current = true; onFinish?.(summary(state)); }, 2300); // 마지막 안내가 끝까지 들리게
    return () => clearTimeout(t);
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
}

const Note = ({ fb }) => (fb?.text ? <p className={`home-note is-${fb.tone === 'success' ? 'success' : fb.tone ?? 'info'}`} role="status">{fb.text}</p> : null);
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
export function ClockInScene({ company, person, items, packedItemIds, level, seed, missingItem, hintSignal, onFinish, onSceneState }) {
  const [s, dispatch] = useReducer(stepClockIn, null, () => initClockIn({ company, items, packedItemIds, level, seed, missingItem }));
  useShell(s, dispatch, { hintSignal, summary: clockInSummary, onFinish, onSceneState, done: s.done, text: s.feedback?.text, sayKey: s.help.hints + s.counts.wrongItemCheck + s.counts.wrongGreeting });
  const name = (id) => s.items.find((x) => x.id === id)?.name ?? id;
  return (
    <main className="wp-scene">
      {/* 단계 표시는 앱의 '지금 할 일' 목록이 대신함 (선생님 요청 2026-12-08) */}
      <p className="home-banner"><span>🏢 {company.name} · {company.job}</span></p>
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
export function ClockOutScene({ company, person, level, seed, errorless = false, hintSignal, onFinish, onSceneState }) {
  const [s, dispatch] = useReducer(stepClockOut, null, () => initClockOut({ company, level, seed, errorless }));
  const speech = useSpeech();
  // 무오류 학습(튜토리얼 단계): 틀릴 보기를 아예 보여 주지 않고 다음 할 일 하나만 반짝여 보여 줌 (선생님 결정 2026-12-06)
  useEffect(() => { if (errorless) speech.say('일하는 시간이 끝나면 자리를 정리하고 퇴근해요. 반짝이는 것을 눌러요.', { id: 'clockOut.errorless' }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const tidyShown = errorless ? s.tidyOptions.filter((o) => o.id === s.nextTidyStepId) : s.tidyOptions.filter((o) => !s.completedTidyIds.includes(o.id));
  const greetShown = errorless ? s.greetOptions.filter((o) => o.correct) : s.greetOptions;
  useShell(s, dispatch, { hintSignal, summary: clockOutSummary, onFinish, onSceneState, done: s.done, text: s.feedback?.text, sayKey: s.help.hints + s.counts.wrongTidyOrder + s.counts.skipTidy + s.counts.missedClockOut + s.counts.wrongGreeting });
  return (
    <main className="wp-scene">

      <p className="home-banner"><span>🏢 {company.name} · 오늘 일 끝!</span></p>
      <Note fb={s.feedback} />
      {s.phase === 'tidy' && (
        <section className="wp-tidy">
          <p className="home-choices__q">🧹 순서대로 정리해요</p>
          <ol className="wp-tidy__done">{s.completedTidyIds.map((id) => <li key={id}>✔ {s.tidyOptions.find((x) => x.id === id)?.label}</li>)}</ol>
          <div className="wp-tidy__opts">
            {tidyShown.map((o) => (
              <BigButton key={o.id} variant="ghost" ariaLabel={o.label} reveal={errorless || s.revealTarget === o.id} onPress={() => dispatch({ type: 'TIDY_STEP', stepId: o.id })}>{o.label}</BigButton>
            ))}
          </div>
        </section>
      )}
      {s.phase === 'stamp' && (
        <div className="wp-out">
          <Terminal label="퇴근 도장 찍기" reveal={errorless || s.revealTarget === 'stamp-card'} onStamp={() => dispatch({ type: 'STAMP_CARD' })} onWrong={() => speech.say('아래 퇴근 도장 찍기 버튼을 눌러요.', { force: true })} />
          {!errorless && <BigButton variant="ghost" ariaLabel="바로 나가기" onPress={() => dispatch({ type: 'LEAVE' })}>🚪 바로 나가기</BigButton>}
        </div>
      )}
      {s.phase === 'greet' && <Greets title={`👋 ${person?.name ?? '담당자'}께 퇴근 인사`} options={greetShown} revealTarget={errorless ? greetShown[0]?.id : s.revealTarget} onPick={(id) => dispatch({ type: 'GREET', optionId: id })} />}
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
  WRONG_TYPE: '종류가 달라요. 칸 이름을 봐요.',
  WRONG_STEP: '순서가 달라요. 레시피를 다시 봐요.', // 레시피가 숨겨진 가 수준은 아래 WRONG_STEP_RECALL
  COUNT_UNDER: '개수가 모자라요. 주문서를 세어 봐요.',
  COUNT_OVER: '너무 많이 담았어요. 하나 빼 봐요.',
};
const SHELF_COLOR = { red: '#e5484d', blue: '#3e63dd', green: '#30a46c' };
const BOOK = { red: '📕', blue: '📘', green: '📗' }; // 책 색 = 책장 색 단서 (M8 결과 검토 1-7)
const BREAD = { 'white-bread': '🍞', croissant: '🥐', bagel: '🥯', muffin: '🧁', scone: '🍪' };

// 일하기 힌트 도움 사다리의 말 (1 볼 곳 → 2 구체적으로 → 3 정답 자리)
function hintLine(s, ev) {
  const clean = s.companyId === 'banjjak-clean';
  if (ev.rung === 1) {
    return {
      countPack: '주문서를 봐요. 무엇을 몇 개 담아요?',
      sequence: clean ? '청소할 곳을 봐요. 무엇부터 할까요?' : '음료 이름을 봐요. 무엇부터 넣을까요?',
      sortByType: '무슨 종류인지 봐요. 같은 종류 칸이 있어요.',
      sortByLabel: '책의 색과 번호를 봐요. 같은 표시의 책장이 있어요.',
      sortWithReject: '상자의 스티커를 봐요. 찌그러진 상자도 있는지 봐요.',
    }[s.kind] ?? '다시 잘 봐요.';
  }
  if (ev.rung === 2) {
    const h = ev.hint ?? {};
    if (s.kind === 'countPack') {
      if (h.action === 'submitRound') return "다 담은 것 같아요. 주문서와 같은지 세어 봐요.";
      const label = s.target.cards.find((c) => c.typeId === h.typeId)?.label ?? '빵';
      return `${josa(label, '은/는')} ${h.required}개 필요해요. 지금 ${h.actual}개 담았어요.`;
    }
    if (s.kind === 'sequence') return `반짝이는 ${(s.target.stepIndex ?? 0) + 1}번째 칸에 ${clean ? '할 일을' : '넣을 재료를'} 떠올려 봐요.`;
    return '반짝이는 것을 골라요. 어느 칸과 같은 표시예요?';
  }
  return '반짝이는 곳을 봐요.';
}

/** 일하기: 회사별 직무 (포장·도서 분류·음료 순서·상자 분류) */
// timing: 학생 시간 여유('normal'|'slow'|'unlimited'). 부르는 쪽이 넘기지 않으면 지금 학생 설정(students[].timing)을 앱 상태에서 읽음
//   — 버스 장면과 같은 규칙: 제한 없음이면 남은 시간 막대·시간 끝 종료가 없고, 느리게는 1.6배 (engine/workTasks.js: timeLimitFor)
export function WorkScene({ company, level, seed, rounds, hintSignal, paused = false, timing, onFinish, onSceneState }) {
  const { active } = useAppState();
  const studentTiming = timing ?? active?.timing ?? 'normal';
  const [s, dispatch] = useReducer(workReducer, null, () => createWorkTask(company.id, { level, seed, rounds, timing: studentTiming }));
  const clean = s.companyId === 'banjjak-clean'; // 순서대로 하기: 음료 대신 청소
  const sorting = s.kind === 'sortByLabel' || s.kind === 'sortWithReject' || s.kind === 'sortByType';
  const [picked, setPicked] = useState(null);
  const [tip, setTip] = useState(null); // 화면에서만 주는 안내 (물건을 먼저 고르지 않고 칸을 누름 등)
  const last = s.events[s.events.length - 1];
  const lastErr = [...s.events].reverse().find((e) => e.type === 'error' || (e.type === 'submitRound' && !e.ok));
  const errCode = lastErr?.code ?? lastErr?.errors?.[0]?.code;
  const done = s.phase === 'done';
  const text = done ? (s.timedOut ? '일하는 시간이 끝났어요. 시간이 끝나면 정리하고 퇴근해요.' : '오늘 일을 다 했어요! 수고했어요.')
    : last?.type === 'roundDone' ? `잘했어요! ${s.round}번째 일을 해요.`
      : last?.type === 'error' || (last?.type === 'submitRound' && !last.ok)
        ? (errCode === 'WRONG_STEP' && !s.target.recipeCardOpen && !s.target.alwaysShowHint
          ? (s.hintsUsed < s.maxHints ? "순서가 달라요. 생각나지 않으면 위의 '힌트'를 눌러요." : `순서가 달라요. ${clean ? '첫 번째 일' : '처음 재료'}부터 다시 생각해 봐요.`) // 가 수준: 레시피를 외워서 함 (M8 결과 검토 1-6)
          : errCode === 'WRONG_STEP' && clean ? '순서가 달라요. 청소 순서를 다시 봐요.' : WORK_MSG[errCode] ?? '다시 해 봐요.')
        : last?.type === 'hint' ? hintLine(s, last)
          : last?.type === 'hintLimit' ? (s.maxHints === 0 ? '이번 일은 스스로 해 봐요. 어려우면 선생님을 불러요.' : '힌트를 다 썼어요. 어려우면 선생님을 불러요.') : null;
  useShell(s, dispatch, { hintSignal, hintAction: { type: 'hint' }, summary: workSummary, onFinish, onSceneState, done, text, sayKey: s.events.length });
  const speech = useSpeech();
  // 시작 음성: ① 무슨 일 ② 누를 것 (학생 검토 2026-12-09: "○○을 해요" 한 줄뿐이라 조작을 몰랐음)
  const HOW = {
    countPack: "주문서를 봐요. 빵을 누르면 상자에 들어가요. 다 담으면 '포장 끝'을 눌러요.",
    sequence: clean ? '할 일을 순서대로 하나씩 눌러요.' : '재료를 순서대로 하나씩 눌러요.',
    sortByType: '물건을 누르고, 같은 종류 칸을 눌러요.',
    sortByLabel: '책을 누르고, 같은 표시의 책장을 눌러요.',
    sortWithReject: '상자를 누르고, 맞는 칸을 눌러요.',
  };
  useEffect(() => { speech.say(`${josa(TASKS[company.id]?.title ?? '오늘 일', '을/를')} 해요. ${HOW[s.kind] ?? ''}`, { id: 'work.start' }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // 힌트를 다 썼거나 없는 수준이면 조용히 무시하지 않고 이유를 말함 (학생 검토 2026-12-09) — 엔진의 hintLimit 사건으로 위 text에서 말함
  // 제한 시간 (다 수준은 없음)
  useEffect(() => {
    if (s.timeLimitSec == null || done || paused) return undefined; // 잠시 쉬는 동안 시간 멈춤 (M8 결과 검토 1-8)
    const t = setInterval(() => dispatch({ type: 'tick', seconds: 1 }), 1000);
    return () => clearInterval(t);
  }, [s.timeLimitSec, done, paused]);
  useEffect(() => { setPicked(null); setTip(null); }, [s.round]);
  const hint = s.activeHint;
  // 칸 누르기: 물건을 안 골랐으면 안내, 틀린 칸이면 고른 물건을 그대로 둠 — 바로 다른 칸을 누를 수 있게 (M8 결과 검토 1-7)
  const place = (slotId) => {
    if (!picked) { setTip(s.kind === 'sortByLabel' ? '먼저 위에서 책을 눌러 골라요.' : s.kind === 'sortByType' ? '먼저 위에서 물건을 눌러 골라요.' : '먼저 위에서 상자를 눌러 골라요.'); return; }
    setTip(null);
    dispatch({ type: 'place', itemId: picked, slotId });
  };
  useEffect(() => { if (picked && s.placed[picked] !== undefined) setPicked(null); }, [s.placed, picked]);
  useEffect(() => { if (tip) speech.say(tip, { force: true }); }, [tip]); // eslint-disable-line react-hooks/exhaustive-deps
  const free = s.items.filter((it) => s.placed[it.id] === undefined);
  const tone = last?.type === 'error' || (last?.type === 'submitRound' && !last.ok) ? 'warn' : 'success';

  return (
    <main className="wp-scene wp-scene--work">
      <div className="wp-work__head">
        <p className="home-banner"><span>🏢 {company.name} · {TASKS[company.id]?.title} · {Math.min(s.round, s.rounds)}/{s.rounds}번째</span></p>
        {s.timeLimitSec != null && <div className="wp-timer" aria-label={`남은 시간 ${Math.max(0, s.timeLimitSec - s.elapsedSec)}초`}><span style={{ width: `${Math.max(0, 100 - (s.elapsedSec / s.timeLimitSec) * 100)}%` }} /></div>}
      </div>
      {(tip || text) && <p className={`home-note is-${tip ? 'info' : tone}`} role="status">{tip ?? text}</p>}

      {s.kind === 'countPack' && (
        <section className="wp-pack">
          <div className="wp-order"><p className="wp-order__t">🧾 주문서</p>
            {s.target.cards.map((c) => <p key={c.typeId} className={hint?.typeId === c.typeId ? 'is-reveal' : ''}>{c.label} <b>{c.count}개</b></p>)}
          </div>
          <div className="wp-tray" aria-label="진열대">
            {free.map((it) => <button key={it.id} type="button" className={`wp-chip ${hint?.typeId === it.typeId && !(hint.actual > hint.required) ? 'is-reveal' : ''}`} onClick={() => dispatch({ type: 'place', itemId: it.id, slotId: 'box' })}>{BREAD[it.typeId] ?? '🍞'} {it.label}</button>)}
          </div>
          <div className={`wp-box ${hint?.slotId === 'box' ? 'is-reveal' : ''}`} aria-label="포장 상자">
            <p className="wp-order__t">📦 포장 상자 <small>(누르면 빼요)</small></p>
            {s.items.filter((it) => s.placed[it.id] === 'box').map((it) => <button key={it.id} type="button" className={`wp-chip is-in ${hint?.typeId === it.typeId && hint.actual > hint.required ? 'is-reveal' : ''}`} onClick={() => dispatch({ type: 'remove', itemId: it.id })}>{BREAD[it.typeId] ?? '🍞'} {it.label}</button>)}
          </div>
          <BigButton ariaLabel="포장 끝" reveal={hint?.action === 'submitRound'} onPress={() => dispatch({ type: 'submitRound' })}>포장 끝</BigButton>
        </section>
      )}

      {s.kind === 'sequence' && (
        <section className="wp-seq">
          <div className="wp-order"><p className="wp-order__t">{clean ? '🧹' : '☕'} {s.target.drinkName}</p>
            {(s.target.recipeCardOpen || s.target.alwaysShowHint) && <p className="wp-recipe">{s.target.steps.map((id) => s.items.find((x) => x.id === id)?.label ?? id).join(' → ')}</p>}
          </div>
          <div className="wp-seq__slots">{s.slots.map((sl) => <span key={sl.id} className={`wp-slot ${s.placed[sl.id] ? 'is-filled' : ''} ${hint?.slotId === sl.id ? 'is-reveal' : ''}`}>{s.placed[sl.id] ? s.items.find((x) => x.id === s.placed[sl.id])?.label : sl.label}</span>)}</div>
          <div className="wp-tray">{s.items.map((it) => <button key={it.id} type="button" className={`wp-chip ${hint?.stepId === it.id ? 'is-reveal' : ''}`} onClick={() => dispatch({ type: 'pressStep', stepId: it.id })}>{it.icon ? `${it.icon} ` : ''}{it.label}</button>)}</div>
        </section>
      )}

      {sorting && (
        <section className="wp-sort">
          <p className="home-choices__q">{s.kind === 'sortByLabel' ? '📚 책을 누르고, 맞는 책장을 눌러요' : s.kind === 'sortByType' ? '물건을 누르고, 같은 종류 칸을 눌러요' : '📦 상자를 누르고, 맞는 칸을 눌러요'}</p>
          <div className="wp-tray">
            {free.map((it) => (
              <button key={it.id} type="button" aria-pressed={picked === it.id}
                className={`wp-chip ${picked === it.id ? 'is-on' : ''} ${hint?.itemId === it.id ? 'is-reveal' : ''} ${it.damaged ? 'is-damaged' : ''}`}
                style={it.label?.color ? { borderLeft: `.6em solid ${SHELF_COLOR[it.label.color]}` } : undefined}
                onClick={() => setPicked((cur) => (cur === it.id ? null : it.id))}>
                {s.kind === 'sortByType' ? `${it.icon} ${it.name}` : s.kind === 'sortByLabel' ? `${BOOK[it.label.color] ?? '📘'} ${it.label.number}` : `${it.damaged ? '💥 찌그러짐 ' : '📦 '}${it.regionLabel}`}
              </button>
            ))}
          </div>
          <div className="wp-bins">
            {s.slots.map((sl) => (
              <button key={sl.id} type="button" className={`wp-bin ${hint?.slotId === sl.id ? 'is-reveal' : ''} ${sl.isReject ? 'is-reject' : ''}`}
                style={sl.color ? { borderTop: `.6em solid ${SHELF_COLOR[sl.color]}` } : undefined}
                onClick={() => place(sl.id)} aria-label={`${sl.label} 칸`}>
                <b>{sl.icon ? `${sl.icon} ` : ''}{sl.label}</b><span>{s.items.filter((it) => s.placed[it.id] === sl.id).length}개</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
