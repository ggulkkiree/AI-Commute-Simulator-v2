import { useEffect, useReducer, useState } from 'react';
import { initClockIn, stepClockIn, clockInSummary, initClockOut, stepClockOut, clockOutSummary } from '../../engine/workplace.js';
import { createWorkTask, workReducer, workSummary, TASKS } from '../../engine/workTasks.js';
import BigButton from '../../ui/BigButton.jsx';
import TurnCards from '../../ui/TurnCards.jsx';
import { CardPic } from '../../ui/Haebot.jsx';
import { avatarUrl } from '../../ui/avatarArt.js';
import { personUrl } from '../../ui/personPic.js';
import { placeOf } from '../../data/briefing.js';
import { useSpeech } from '../../ui/useSpeech.jsx';
import { josa } from '../../engine/korean.js';
import { useAppState } from '../../storage/useAppState.jsx';
import { Room, useSceneShell, ItemTile, itemLabel } from '../home/RoomKit.jsx';
import { TIDY_PIC, WORK_PIC, breadPic } from '../../data/workPics.js';
import { ownPic, workRoomOf } from '../../data/briefing.js';
import { BookArt, BoxArt } from './WorkArt.jsx';
import PicIcon from '../../ui/PicIcon.jsx';
import './work.css';

// E7 출근해서 일하기 (M8 → 2026-12-24 그림으로 다시): 출근(사원증·준비물·인사) → 일하기(회사별 직무) → 퇴근(정리·사원증·인사)
// 엔진: engine/workplace.js·workTasks.js (Antigravity 작성). 모든 조작은 '누르기'(끌기 없음 — 태블릿·다 수준 공통)

const GREET = {
  'in-polite': { img: 'greet', label: '안녕하세요' }, 'in-leave': { img: 'bye', label: '먼저 갈게요' }, 'in-casual': { img: 'casual', label: '나 왔어!' }, 'in-ignore': { img: 'work', label: '그냥 일해요' },
  'out-polite': { img: 'bye', label: '내일 뵙겠습니다' }, 'out-morning': { img: 'greet', label: '안녕하세요' }, 'out-casual': { img: 'casual', label: '나 먼저 갈게' }, 'out-silent': { img: 'door', label: '그냥 나가요' },
};
/** 회사 앞: 나와 담당자가 마주 섬 */
function Meet({ person, avatar, talk }) {
  return (
    <>
      <img className="room__me is-left" src={avatarUrl(avatar, 'work')} alt="나" draggable="false" />
      {talk && <figure className="wp-person"><img src={personUrl(person?.id, 'work')} alt="" draggable="false" /><figcaption>{person?.name ?? '담당자'}</figcaption></figure>}
    </>
  );
}
const greetCards = (options, companyId) => options.map((o) => ({ id: o.id, ...GREET[o.id], img: ownPic(GREET[o.id]?.img, companyId), aria: o.text, say: o.text.replace(/[()]/g, '') }));

/** 출근: 사원증 찍기 → 가방 속 필요한 물건 확인(빠진 물건은 담당자께 말씀드리기) → 출근 인사 */
export function ClockInScene({ company, person, items, packedItemIds, level, seed, missingItem, hintSignal, onFinish, onSceneState }) {
  const [s, dispatch] = useReducer(stepClockIn, null, () => initClockIn({ company, items, packedItemIds, level, seed, missingItem }));
  const { active } = useAppState();
  useSceneShell(s, dispatch, { hintSignal, summary: clockInSummary, onFinish, onSceneState, text: s.feedback?.text, sayKey: s.help.hints + s.counts.wrongTap + s.counts.wrongItemCheck + s.counts.wrongGreeting, endMs: 2300 });
  const item = (id) => s.items.find((x) => x.id === id) ?? { id, name: id };
  const allSeen = s.neededItemIds.filter((id) => s.bagItemIds.includes(id)).every((id) => s.checkedItemIds.includes(id));
  return (
    <Room bg="office" label={`${company.name} 출근하기`} className="room--office">
      {(s.phase !== 'items' || s.awaitingMissingChoice) && <Meet person={person} avatar={active?.avatar} talk={s.phase !== 'stamp'} />}
      {s.phase === 'stamp' && (
        <TurnCards label="무엇을 찍을까요?" glow={s.revealTarget}
          cards={[{ id: 'stamp-card', img: 'idcard', label: '사원증', aria: '사원증 찍기', spot: 'stamp-card' }, { id: 'transit', img: 'buscard', label: '교통카드' }]}
          onPick={(id) => { dispatch({ type: id === 'transit' ? 'TAP_WRONG' : 'STAMP_CARD' }); return id !== 'transit'; }} />
      )}
      {s.phase === 'items' && (s.awaitingMissingChoice ? (
        <TurnCards label="빠진 물건이 있어요" glow={s.revealTarget} cards={[{ id: 'REPORT_MISSING', img: 'ask', label: '말씀드려요', aria: '담당자께 말씀드리기' }, { id: 'IGNORE_MISSING', img: ownPic('work', company.id), label: '그냥 일해요', aria: '그냥 일하기' }]}
          onPick={(id) => { dispatch({ type: id }); return id === 'REPORT_MISSING'; }} />
      ) : (
        <>
          <section className="shelf shelf--low" aria-label="가방 속 물건">
            {s.bagItemIds.map((id) => <ItemTile key={id} id={id} name={itemLabel(item(id))} on={s.checkedItemIds.includes(id)} glow={s.revealTarget === id} aria-pressed={s.checkedItemIds.includes(id)} onClick={() => dispatch({ type: 'CHECK_ITEM', itemId: id })} />)}
          </section>
          <div className="room__go is-corner"><BigButton ariaLabel="확인 완료" disabled={!allSeen && s.checkedItemIds.length === 0} reveal={s.revealTarget === 'ITEMS_DONE'} onPress={() => dispatch({ type: 'ITEMS_DONE' })}>다 있어요 ✓</BigButton></div>
        </>
      ))}
      {s.phase === 'greet' && <TurnCards label="출근 인사 고르기" cards={greetCards(s.greetOptions, company.id)} glow={s.revealTarget} onPick={(id) => { dispatch({ type: 'GREET', optionId: id }); return Boolean(s.greetOptions.find((o) => o.id === id)?.correct); }} />}
    </Room>
  );
}

/** 퇴근: 정리 순서대로 → 퇴근 도장(도장 없이 나가기 = 오류) → 퇴근 인사 */
export function ClockOutScene({ company, person, level, seed, errorless = false, hintSignal, onFinish, onSceneState }) {
  const [s, dispatch] = useReducer(stepClockOut, null, () => initClockOut({ company, level, seed, errorless }));
  const { active } = useAppState();
  useSceneShell(s, dispatch, { hintSignal, summary: clockOutSummary, onFinish, onSceneState, text: s.feedback?.text, sayKey: s.help.hints + s.counts.wrongTidyOrder + s.counts.skipTidy + s.counts.missedClockOut + s.counts.wrongGreeting, endMs: 2300 });
  // 무오류 학습(튜토리얼 단계): 틀릴 보기를 아예 보여 주지 않고 다음 할 일 하나만 반짝여 보여 줌 (선생님 결정 2026-12-06)
  const tidyShown = errorless ? s.tidyOptions.filter((o) => o.id === s.nextTidyStepId) : s.tidyOptions.filter((o) => !s.completedTidyIds.includes(o.id));
  const greetShown = errorless ? s.greetOptions.filter((o) => o.correct) : s.greetOptions;
  const stamp = [{ id: 'stamp-card', img: 'idcard', label: '사원증', aria: '사원증 찍기', spot: 'stamp-card' }, ...(errorless ? [] : [{ id: 'leave', img: 'door', label: '그냥 나가요', aria: '바로 나가기' }])];
  const tidying = s.phase === 'tidy';
  return (
    <Room key={tidying ? 'table' : 'office'} bg={tidying ? workRoomOf(company.id) : 'office'} label={`${company.name} 퇴근하기`} className={tidying ? 'room--table' : 'room--office'}>
      {!tidying && <Meet person={person} avatar={active?.avatar} talk={s.phase !== 'stamp'} />}
      {tidying && (
        <>
          <ol className="wp-line" aria-label="정리한 일">{s.tidyOrder.map((id, i) => { const ok = s.completedTidyIds.includes(id); return <li key={id} className={`${ok ? 'is-done' : ''} ${i === s.completedTidyIds.length ? 'is-now' : ''}`}>{ok ? <CardPic {...TIDY_PIC(id)} /> : <span className="plan__hole">{i + 1}</span>}{ok && <i aria-hidden="true">✓</i>}</li>; })}</ol>
          <TurnCards key={s.completedTidyIds.length} label="무엇부터 정리할까요?" glow={errorless ? s.nextTidyStepId : s.revealTarget} cards={tidyShown.map((o) => ({ id: o.id, ...TIDY_PIC(o.id), aria: o.label, say: o.label }))} /* 짧은 이름은 TIDY_PIC에 */
            onPick={(id) => { dispatch({ type: 'TIDY_STEP', stepId: id }); return id === s.nextTidyStepId; }} />
        </>
      )}
      {s.phase === 'stamp' && <TurnCards label="퇴근할 때" glow={errorless ? 'stamp-card' : s.revealTarget} cards={stamp} onPick={(id) => { dispatch({ type: id === 'leave' ? 'LEAVE' : 'STAMP_CARD' }); return id !== 'leave'; }} />}
      {s.phase === 'greet' && <TurnCards label="퇴근 인사 고르기" cards={greetCards(greetShown, company.id)} glow={errorless ? greetShown[0]?.id : s.revealTarget} onPick={(id) => { dispatch({ type: 'GREET', optionId: id }); return Boolean(s.greetOptions.find((o) => o.id === id)?.correct); }} />}
    </Room>
  );
}

// 직무 오류 → 학생에게 들려줄 말 (탓하지 않는 말투, 한 문장)
const WORK_MSG = {
  WRONG_SLOT: '다른 칸이에요. 다시 골라요.',
  UNORDERED_ITEM: '주문에 없는 빵이에요.',
  WRONG_BASKET: '스티커를 다시 봐요.',
  MISSED_DAMAGED: '찌그러진 상자예요.',
  WRONG_TYPE: '종류가 달라요.',
  WRONG_STEP: '순서가 달라요.',
  COUNT_UNDER: '개수가 모자라요.',
  COUNT_OVER: '너무 많이 담았어요.',
};
// 같은 일도 수준마다 볼 것이 다름: 책장 = 다 색 / 나 색과 번호 / 가 번호, 상자 = 다 찌그러졌는지만 / 나·가 동네 스티커
const LOOK = { color: ['색을', '같은 색 책장에 꽂아요.'], number: ['번호를', '번호가 맞는 책장에 꽂아요.'], colorAndNumber: ['색과 번호를', '색과 번호를 보고 꽂아요.'] };
const lookOf = (s) => LOOK[s.target?.matchBy] ?? LOOK.colorAndNumber;
const onlyDamage = (s) => s.slots.some((x) => x.id === 'normal');
const workMsg = (s, code) => (code === 'WRONG_SHELF' ? `다른 칸이에요. ${lookOf(s)[0]} 다시 봐요.`
  : code === 'WRONG_BASKET' && onlyDamage(s) ? '멀쩡한 상자예요. 다시 골라요.'
    : WORK_MSG[code] ?? '다시 해 봐요.');
const SHELF_COLOR = { red: '#e5484d', blue: '#3e63dd', green: '#30a46c' };
const REGION_COLOR = { sunshine: '#f2a516', byeolbit: '#7b61d1', jungang: '#1f8f77' };
const REGION_MARK = { sunshine: 'sun', byeolbit: 'star', jungang: 'city' }; // PicIcon 이름

// 일하기 힌트 도움 사다리의 말 (1 볼 곳 → 2 구체적으로 → 3 정답 자리)
function hintLine(s, ev) {
  const clean = s.companyId === 'banjjak-clean';
  if (ev.rung === 1) {
    return {
      countPack: '주문서를 봐요.',
      sequence: clean ? '무엇부터 할까요?' : '무엇부터 넣을까요?',
      sortByType: '무슨 종류인지 봐요.',
      sortByLabel: `책의 ${lookOf(s)[0]} 봐요.`,
      sortWithReject: onlyDamage(s) ? '상자가 찌그러졌나요?' : '상자의 스티커를 봐요.',
    }[s.kind] ?? '다시 잘 봐요.';
  }
  if (ev.rung === 2) {
    const h = ev.hint ?? {};
    if (s.kind === 'countPack') {
      if (h.action === 'submitRound') return '주문서와 똑같아요.';
      const label = s.target.cards.find((c) => c.typeId === h.typeId)?.label ?? '빵';
      return `${josa(label, '은/는')} ${h.required}개 필요해요.`;
    }
    if (s.kind === 'sequence') return `${(s.target.stepIndex ?? 0) + 1}번째를 생각해 봐요.`;
    return '어느 칸과 같을까요?';
  }
  return '반짝이는 곳을 눌러요.';
}

/** 일하기: 회사별 직무 (포장·도서 분류·음료 순서·상자 분류…). 물건이 하나씩 나오고, 놓을 곳을 고름 */
// timing: 학생 시간 여유('normal'|'slow'|'unlimited'). 부르는 쪽이 넘기지 않으면 지금 학생 설정(students[].timing)을 앱 상태에서 읽음
//   — 버스 장면과 같은 규칙: 제한 없음이면 남은 시간 막대·시간 끝 종료가 없고, 느리게는 1.6배 (engine/workTasks.js: timeLimitFor)
export function WorkScene({ company, level, seed, rounds, hintSignal, paused = false, timing, onFinish, onSceneState }) {
  const { active } = useAppState();
  const studentTiming = timing ?? active?.timing ?? 'normal';
  const [s, dispatch] = useReducer(workReducer, null, () => createWorkTask(company.id, { level, seed, rounds, timing: studentTiming }));
  const clean = s.companyId === 'banjjak-clean'; // 순서대로 하기: 음료 대신 청소
  const sorting = s.kind === 'sortByLabel' || s.kind === 'sortWithReject' || s.kind === 'sortByType';
  const last = s.events[s.events.length - 1];
  const lastErr = [...s.events].reverse().find((e) => e.type === 'error' || (e.type === 'submitRound' && !e.ok));
  const errCode = lastErr?.code ?? lastErr?.errors?.[0]?.code;
  const done = s.phase === 'done';
  const text = done ? (s.timedOut ? '일하는 시간이 끝났어요.' : '오늘 일을 다 했어요!')
    : last?.type === 'roundDone' ? '잘했어요! 하나 더 해요.'
      : last?.type === 'error' || (last?.type === 'submitRound' && !last.ok) ? workMsg(s, errCode)
        : last?.type === 'hint' ? hintLine(s, last)
          : last?.type === 'hintLimit' ? (s.maxHints === 0 ? '이번 일은 스스로 해 봐요.' : hintLine(s, { rung: 2, hint: last.hint })) : null;
  useSceneShell(s, dispatch, { hintSignal, hintAction: { type: 'hint' }, summary: workSummary, onFinish, onSceneState, done, text, sayKey: s.events.length, endMs: 2300 });
  const speech = useSpeech();
  const HOW = { countPack: '주문서대로 빵을 담아요.', sequence: clean ? '차례대로 청소해요.' : '차례대로 넣어요.', sortByType: '같은 종류끼리 놓아요.', sortByLabel: lookOf(s)[1], sortWithReject: onlyDamage(s) ? '찌그러진 상자는 따로 놓아요.' : '스티커가 같은 칸에 놓아요.' };
  useEffect(() => { speech.say(HOW[s.kind] ?? '차근차근 해요.', { id: 'work.start' }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // 제한 시간 (다 수준은 없음)
  useEffect(() => {
    if (s.timeLimitSec == null || done || paused) return undefined; // 잠시 쉬는 동안 시간 멈춤 (M8 결과 검토 1-8)
    const t = setInterval(() => dispatch({ type: 'tick', seconds: 1 }), 1000);
    return () => clearInterval(t);
  }, [s.timeLimitSec, done, paused]);
  const hint = s.activeHint;
  const free = s.items.filter((it) => s.placed[it.id] === undefined);
  const inBox = s.items.filter((it) => s.placed[it.id] === 'box');
  // 힌트가 가리키는 빵: 지금 상자에 담긴 개수로 다시 셈 — 다 담았으면 반짝임이 꺼짐 (따라 누르다 너무 많이 담지 않게)
  const hintGap = hint?.typeId ? (s.target.cards?.find((c) => c.typeId === hint.typeId)?.count ?? 0) - inBox.filter((it) => it.typeId === hint.typeId).length : 0;
  const [bad, setBad] = useState({ id: null, n: 0 }); // 틀린 카드는 한 번 흔들림
  const act = (a) => { const ok = workReducer(s, a).errors.length === s.errors.length; dispatch(a); setBad((b) => (ok ? { ...b, id: null } : { id: a.stepId ?? a.slotId, n: b.n + 1 })); return ok; };

  // 정리하기: 물건이 한 번에 하나씩 가운데에 나오고, 아래에서 놓을 칸을 고름
  const now = sorting ? free.find((it) => it.id === hint?.itemId) ?? free[0] : null;
  const thing = (it) => (s.kind === 'sortByType' ? <CardPic {...WORK_PIC(it.name, it.icon)} />
    : s.kind === 'sortByLabel' ? <BookArt color={SHELF_COLOR[it.label.color]} num={it.label.number} />
      : <BoxArt color={REGION_COLOR[it.region]} mark={REGION_MARK[it.region]} name={it.regionLabel} damaged={it.damaged} />);
  const bin = (sl) => (s.kind === 'sortByType' ? WORK_PIC(sl.label, sl.icon)
    : s.kind === 'sortByLabel' ? { node: <span className="card-pic is-shelf" style={{ '--c': sl.color ? SHELF_COLOR[sl.color] : '#7d8798' }}><i /><i /><i />{sl.range && <b>{sl.range[0]}<br />~{sl.range[1]}</b>}</span> }
      : sl.isReject ? { img: 'box-bad' } : !REGION_MARK[sl.id] ? { img: 'box-ok' } : { node: <span className="card-pic is-bin" style={{ '--c': REGION_COLOR[sl.id] }}><PicIcon name={REGION_MARK[sl.id]} /></span> });
  const binName = (sl) => (s.kind === 'sortByLabel' ? (sl.color ? sl.label.split(' ')[0] : '책장') : sl.label);

  return (
    <Room bg={workRoomOf(company.id)} label={`${company.name} 일하기`} className={`room--table room--work is-${s.kind}`}>
      <div className="room-signs wp-top">
        <span className="room-sign"><CardPic img={placeOf(company.id)} /><b>{company.name}</b></span>
        <span className="wp-rounds" role="img" aria-label={`${s.rounds}번 중 ${Math.min(s.round, s.rounds)}번째`}>{Array.from({ length: s.rounds }, (_, i) => <i key={i} className={i + 1 < s.round || done ? 'is-done' : i + 1 === s.round ? 'is-now' : ''} />)}</span>
        {s.timeLimitSec != null && <span className="wp-timer" role="img" aria-label={`남은 시간 ${Math.max(0, s.timeLimitSec - s.elapsedSec)}초`}><i style={{ width: `${Math.max(0, 100 - (s.elapsedSec / s.timeLimitSec) * 100)}%` }} /></span>}
      </div>

      {s.kind === 'countPack' && (
        <>
          <section className="wp-order" aria-label="주문서">{s.target.cards.map((c) => (
            <p key={c.typeId} className={hint?.typeId === c.typeId && hintGap !== 0 ? 'is-glow' : ''} aria-label={`${c.label} ${c.count}개`}>{Array.from({ length: c.count }, (_, i) => <CardPic key={i} {...breadPic(c.typeId)} />)}<b>{c.count}</b></p>
          ))}</section>
          <section className="wp-box" aria-label="포장 상자">{inBox.map((it) => (
            <button key={it.id} type="button" className={!hint?.look && hint?.typeId === it.typeId && hintGap < 0 ? 'is-glow' : ''} aria-label={`${it.label} 빼기`} onClick={() => dispatch({ type: 'remove', itemId: it.id })}><CardPic {...breadPic(it.typeId)} /></button>
          ))}</section>
          <section className="shelf shelf--low" aria-label="진열대">{[...new Map(s.items.map((it) => [it.typeId, it.label])).entries()].map(([typeId, label]) => {
            const one = free.find((it) => it.typeId === typeId);
            return <ItemTile key={typeId} name={label} off={!one} disabled={!one} glow={!hint?.look && hint?.typeId === typeId && hintGap > 0} aria-label={`${label} 담기`} onClick={() => dispatch({ type: 'place', itemId: one.id, slotId: 'box' })}><CardPic {...breadPic(typeId)} /></ItemTile>;
          })}</section>
          <div className="room__go is-corner"><BigButton ariaLabel="포장 끝" disabled={inBox.length === 0} reveal={hint?.action === 'submitRound'} onPress={() => dispatch({ type: 'submitRound' })}>다 담았어요 ✓</BigButton></div>
        </>
      )}

      {s.kind === 'sequence' && (
        <>
          <section className="wp-recipe" aria-label={`${s.target.drinkName} 순서`}>
            <h2>{s.target.drinkName}</h2>
            <ol className="wp-line">{s.slots.map((sl, i) => {
              const id = s.placed[sl.id]; const plan = s.target.steps[i];
              const open = s.target.recipeCardOpen || s.target.alwaysShowHint;
              const it = s.items.find((x) => x.id === (id ?? plan));
              return <li key={sl.id} className={`${id ? 'is-done' : ''} ${!id && i === (s.target.stepIndex ?? 0) ? 'is-now' : ''} ${hint?.slotId === sl.id ? 'is-glow' : ''}`} aria-label={id || open ? it?.label : `${i + 1}번째`}>{id || open ? <CardPic {...WORK_PIC(it?.label, it?.icon, true)} /> : <span className="plan__hole">{i + 1}</span>}{id && <i aria-hidden="true">✓</i>}</li>;
            })}</ol>
          </section>
          <section key={`${s.round}`} className="shelf shelf--low" aria-label="다음 고르기">{s.items.map((it) => {
            const used = Object.values(s.placed).includes(it.id);
            return <ItemTile key={it.id} name={it.label} on={used} disabled={used} no={bad.id === it.id ? bad.n : 0} glow={hint?.stepId === it.id} onClick={() => act({ type: 'pressStep', stepId: it.id })}><CardPic {...WORK_PIC(it.label, it.icon, true)} /></ItemTile>;
          })}</section>
        </>
      )}

      {sorting && now && (
        <>
          <div className="wp-now"><span className="wp-pile" aria-hidden="true">{free.slice(1, 5).map((it) => <i key={it.id} />)}</span><div key={now.id} className={`wp-thing ${hint?.itemId === now.id ? 'is-glow' : ''}`}>{thing(now)}{s.kind === 'sortByType' && <b>{now.name}</b>}</div></div>
          <TurnCards key={now.id} label="어디에 놓을까요?" glow={hint?.slotId ?? null} cards={s.slots.map((sl) => ({ id: sl.id, ...bin(sl), label: binName(sl), aria: `${sl.label} 칸` }))} onPick={(id) => act({ type: 'place', itemId: now.id, slotId: id })} />
        </>
      )}
    </Room>
  );
}
