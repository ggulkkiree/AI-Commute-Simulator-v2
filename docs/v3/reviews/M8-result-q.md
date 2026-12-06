# M8 결과 검토 요청 (출근 시뮬레이터 v3)

당신이 쓴 M8 계획(돌발 대처·회사에 연락하기, 출근해서 일하기, 차량 통행·공사 우회, 통합·오픈월드 도장)대로 Claude가 화면을 만들고 앱에 연결했습니다. 엔진(contact.js·workplace.js·street.js·cbm.js)은 당신이 썼고 테스트가 모두 통과합니다(전체 293개).
아래 화면 코드를 보고 **전공과 학생(지적·발달장애 성인)이 태블릿으로 쓸 때** 기준으로 검토해 주세요.

1. 꼭 고쳐야 할 것(버그·학생이 막히는 곳·안전 교육상 잘못된 것) — 파일·줄 근거와 고치는 방법
2. 고치면 좋은 것 (최대 6개)
3. 가/나/다 수준 차이가 적절한지
4. 선생님께 여쭤봐야 할 결정 (있으면)

짧고 구체적으로, 한국어 Markdown으로. 코드 전체를 다시 쓰지 말고 바꿀 부분만.

Claude가 이미 고친 것: 출근·퇴근 안내 문구의 고정 시각(09:00·17:00) 삭제, 공사 길을 누르면 빨간불 위반으로도 기록되던 버그, 진행 표시가 상단 바와 겹치던 것, 연락하기 보내기 버튼이 자막과 겹치던 것.
아직 안 된 것: 카페·물류 직무는 회사 지도가 없어 회사 풀에 없음(브라우저 미확인), 통합 Lv.2~3 전체 플레이 브라우저 미확인.

## src/scenes/home/ContactScene.jsx
```jsx
import { useEffect, useReducer, useRef } from 'react';
import { initContact, contactReducer, contactSummary } from '../../engine/contact.js';
import BigButton from '../../ui/BigButton.jsx';
import { useSpeech } from '../../ui/useSpeech.jsx';
import './home.css';

// E8 회사에 연락하기 (M8) — 엔진: src/engine/contact.js (Antigravity, 테스트 15개)
// 가 = 누구·왜·언제 조각 4개씩, 나 = 3개씩, 다 = 완성 문장 2개 중 고르기
const LEVEL_KO = { ga: '가', na: '나', da: '다' };
// 사건 → 늦는 이유(엔진 REASON_PHRASES 키)·늦는 시간(분). 0분이면 연락할 필요 없음
export const INCIDENT_LATE = {
  'bus-delay': { reason: '버스 지연', minutes: 15 },
  oversleep: { reason: '늦잠', minutes: 15 },
  'crowded-bus': { reason: '만원 버스', minutes: 10 },
  construction: { reason: '도로 공사', minutes: 5 },
  'stop-relocated': { reason: '정류장 이동', minutes: 10 },
  'card-low-balance': { reason: '잔액 부족', minutes: 5 },
  'bit-broken': { reason: '전광판 고장', minutes: 0 },
};
export function lateFromIncidents(incidents = []) {
  const hit = incidents.map((id) => INCIDENT_LATE[id]).filter(Boolean);
  if (!hit.length) return { reason: '버스 지연', minutes: 0 };
  return hit.reduce((a, b) => (b.minutes > a.minutes ? b : a));
}
const SLOT_Q = { who: '👤 누구에게?', reason: '❓ 왜 늦어요?', eta: '⏱️ 언제 도착해요?' };

// clockLate: 게임 시계로 계산한 예상 지각(분, 앞 장면에서 버스를 놓치거나 잘못 탄 시간 포함). 사건 표 값과 큰 쪽을 5분 단위로 올림
export function ContactScene({ company, person, incidents, clockLate = null, level, seed, hintSignal, onFinish }) {
  const base = lateFromIncidents(incidents);
  const worst = Math.max(base.minutes, clockLate ?? 0);
  const late = { reason: base.reason, minutes: worst > 0 ? Math.ceil(worst / 5) * 5 : 0 };
  const [s, dispatch] = useReducer(contactReducer, null, () => initContact({
    company: company?.name ?? '회사',
    person: (person?.name ?? '담당자님').replace(/\s*님$/, ''),
    reason: late.reason,
    lateMinutes: late.minutes,
    level: LEVEL_KO[level] ?? '나',
    seed,
  }));
  const speech = useSpeech();
  useEffect(() => {
    speech.say(s.needsContact
      ? `${late.minutes}분쯤 늦을 것 같아요. 휴대폰으로 회사에 연락해요.`
      : '오늘은 늦지 않아요. 연락이 필요한지 생각해 봐요.', { id: 'contact.start' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const msg = s.activeHint?.message ?? s.feedback?.message;
  useEffect(() => { if (msg) speech.say(msg, { force: true }); }, [msg, s.wrongTarget, s.wrongReason, s.wrongEta, s.hints]); // eslint-disable-line react-hooks/exhaustive-deps
  // 도움 버튼: 1·2번째는 힌트, 3번째부터 정답 보여 주기
  const lastHint = useRef(hintSignal);
  useEffect(() => {
    if (hintSignal === lastHint.current) return;
    lastHint.current = hintSignal;
    dispatch({ type: s.hints >= 2 ? 'REVEAL' : 'REQUEST_HINT' });
  }, [hintSignal]); // eslint-disable-line react-hooks/exhaustive-deps
  const finished = useRef(false);
  useEffect(() => {
    if (!s.done || finished.current) return undefined;
    finished.current = true;
    const t = setTimeout(() => onFinish?.(contactSummary(s)), 1400);
    return () => clearTimeout(t);
  }, [s.done]); // eslint-disable-line react-hooks/exhaustive-deps

  const tone = s.feedback?.kind === 'error' ? 'is-error' : s.feedback?.kind === 'incomplete' ? 'is-warn' : 'is-success';
  return (
    <main className="home-scene home-scene--contact">
      <p className="home-banner">🏢 {company?.name} · {s.needsContact ? `⏰ ${late.minutes}분쯤 늦어요 (${late.reason})` : '✅ 늦지 않았어요'}</p>
      <section className="phone phone--chat" aria-label="휴대폰 메시지">
        <p className="phone__app">💬 메시지</p>
        {s.phase === 'pickContact' && (
          <div className="contact__list" data-spot="contact-list">
            {s.contacts.map((c) => (
              <button key={c.id} type="button"
                className={`contact__person ${s.revealedTarget === c.id ? 'is-reveal' : ''} ${s.selectedContactId === c.id && c.id !== 'target' ? 'is-wrong' : ''}`}
                onClick={() => dispatch({ type: 'SELECT_CONTACT', contactId: c.id })}>
                <b>{c.name}</b><span>{c.role}</span>
              </button>
            ))}
          </div>
        )}
        {s.phase !== 'pickContact' && (
          <div className="contact__thread">
            <p className="contact__to">받는 사람: <b>{s.company} {s.person}님</b></p>
            {s.sentMessage
              ? <p className="bubble bubble--me">{s.sentMessage}</p>
              : (s.preview && <p className="bubble bubble--draft">{s.preview}</p>)}
            {s.replyMessage && <p className="bubble bubble--them">{s.replyMessage}</p>}
          </div>
        )}
      </section>
      <section className="home-choices contact__choices">
        {msg && <p className={`home-note ${s.activeHint ? 'is-info' : tone}`} role="status">{msg}</p>}
        {s.phase === 'pickContact' && (
          <>
            <p className="home-choices__q">📱 누구에게 연락할까요?</p>
            <BigButton variant="ghost" ariaLabel="연락하지 않기" onPress={() => dispatch({ type: 'SKIP' })}>연락 안 해도 돼요</BigButton>
          </>
        )}
        {s.phase === 'compose' && s.mode !== 'sentence' && (
          <>
            {['who', 'reason', 'eta'].map((slot) => (
              <div key={slot} className="contact__slot">
                <p className="contact__q">{SLOT_Q[slot]}</p>
                <div className="contact__chips">
                  {s.choices[slot].map((c) => (
                    <button key={c.id} type="button" aria-pressed={s.slots[slot] === c.id}
                      className={`chip ${s.slots[slot] === c.id ? 'is-on' : ''} ${s.revealedTarget === slot && s.slots[slot] === c.id ? 'is-reveal' : ''}`}
                      onClick={() => dispatch({ type: 'SELECT_SLOT', slot, value: c.id })}>{c.label}</button>
                  ))}
                </div>
              </div>
            ))}
            <BigButton ariaLabel="보내기" onPress={() => dispatch({ type: 'SEND' })}>📤 보내기</BigButton>
          </>
        )}
        {s.phase === 'compose' && s.mode === 'sentence' && (
          <>
            <p className="home-choices__q">📝 보낼 문장을 골라요</p>
            {s.sentenceChoices.map((c) => (
              <button key={c.id} type="button" aria-pressed={s.selectedSentenceId === c.id}
                className={`contact__sentence ${s.selectedSentenceId === c.id ? 'is-on' : ''} ${s.revealedTarget === c.id ? 'is-reveal' : ''}`}
                onClick={() => dispatch({ type: 'SELECT_SENTENCE', sentenceId: c.id })}>{c.text}</button>
            ))}
            <BigButton ariaLabel="보내기" onPress={() => dispatch({ type: 'SEND' })}>📤 보내기</BigButton>
          </>
        )}
        {s.phase === 'reply' && <BigButton ariaLabel="답장 확인" onPress={() => dispatch({ type: 'ACK' })}>답장 읽었어요</BigButton>}
      </section>
    </main>
  );
}

```

## src/scenes/work/WorkplaceScenes.jsx
```jsx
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

```

## src/scenes/walk/CarLayer.jsx
```jsx
import { useEffect, useState } from 'react';
import { carState } from '../../engine/street.js';
import { startTicker } from '../../ui/ticker.js';

// 신호 없는 횡단보도를 지나가는 차 (M8, E3 Lv.3) — 지도 SVG 안에 그림
// 자기 타이머로만 다시 그려서 지도 전체가 매 프레임 다시 그려지지 않게 한다.
// 차는 횡단보도와 수직인 찻길을 따라 progress 0→1로 지나감 (0.15~0.80 = 위험 구간: 엔진 street.js)
const ICON = { car: '🚗', bus: '🚌', truck: '🚚' };
const REACH = 230; // 횡단보도 가운데에서 차가 나타나고 사라지는 거리 (지도 단위)

export default function CarLayer({ map, plan, tRef, paused }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (paused) return undefined;
    let last = -1;
    return startTicker(() => {
      const now = Math.round(tRef.current * 20) / 20;
      if (now !== last) { last = now; setT(now); }
    });
  }, [paused, tRef]);
  const node = (id) => map.nodes.find((n) => n.id === id);
  return (
    <g className="car-layer" pointerEvents="none">
      {Object.keys(plan).map((cwId) => {
        const e = map.edges.find((x) => x.id === cwId);
        if (!e) return null;
        const a = node(e.a); const b = node(e.b);
        const mx = (a.x + b.x) / 2; const my = (a.y + b.y) / 2;
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const rx = -(b.y - a.y) / len; const ry = (b.x - a.x) / len; // 찻길 방향 = 횡단보도에 수직
        const st = carState(plan, cwId, t);
        return (
          <g key={cwId}>
            {st.danger && <circle cx={mx} cy={my} r={len / 2 + 18} fill="none" stroke="#ef4444" strokeWidth="6" strokeDasharray="14 10" opacity=".8" />}
            {st.cars.map((c) => {
              const s = (c.dir === 'L' ? 1 : -1) * (c.progress * 2 - 1) * REACH;
              return <text key={c.carId} x={mx + rx * s} y={my + ry * s + 22} fontSize="64" textAnchor="middle"
                transform={c.dir === 'L' ? undefined : `scale(-1,1) translate(${-2 * (mx + rx * s)},0)`}>{ICON[c.kind] ?? ICON.car}</text>;
            })}
          </g>
        );
      })}
    </g>
  );
}

```

## src/ui/OpenWorldStamps.jsx
```jsx
import { unlockRule } from '../data/practice.js';
import { unlockProgress } from '../engine/scoring.js';
import './openWorldStamps.css';

// 오픈월드 입장 도장 (M8): 통합 단계를 실수 없이 통과한 횟수(누적)를 도장 칸으로
// - 규칙(횟수·회사 수·지원 수준)은 practice.unlockRule 데이터에서
// - 규칙 대상이 아닌 지원 수준이면 안 보임 (다 수준 입장 여부는 선생님 확인 필요)
export default function OpenWorldStamps({ history = [], support, compact = false }) {
  if (support && !unlockRule.support.includes(support)) return null;
  const p = unlockProgress(history, unlockRule);
  const n = Math.min(p.passes, unlockRule.passes);
  const needCompanies = unlockRule.distinctCompanies ?? 1;
  const moreCompanies = n >= unlockRule.passes && !p.unlocked ? needCompanies - p.companies.length : 0;
  const label = p.unlocked
    ? '🌏 오픈월드가 열렸어요!'
    : moreCompanies > 0
      ? `다른 회사로 ${moreCompanies}번 더 하면 오픈월드가 열려요`
      : `실전 출근을 실수 없이 ${unlockRule.passes - n}번 더 하면 오픈월드가 열려요`;
  return (
    <div className={`ow-stamps ${compact ? 'ow-stamps--compact' : ''} ${p.unlocked ? 'is-open' : ''}`}
      role="status" aria-label={`오픈월드 도장 ${unlockRule.passes}개 중 ${n}개. ${label}`}>
      <span className="ow-stamps__row" aria-hidden="true">
        {Array.from({ length: unlockRule.passes }, (_, i) => (
          <span key={i} className={`ow-stamps__cell ${i < n ? 'is-on' : ''}`}>{i < n ? '⭐' : ''}</span>
        ))}
      </span>
      <span className="ow-stamps__label">{label}</span>
    </div>
  );
}

```

## src/data/world/maps/haessalDongTraffic.js
```jsx
// 햇살동 '차와 공사' 판 (E3 Lv.3, M8): 꿈길 교차로(i4)의 작은 길(꿈길)을 건너는 횡단보도에 신호등이 없음
// → 집에서 정류장까지 가는 길(평소 길·공사로 돌아가는 길 모두)에 신호 없는 횡단보도가 하나씩 있어
//   차가 지나갈 때까지 기다렸다가 건너는 연습을 한다. 큰길(햇살대로) 횡단보도는 그대로 신호가 있음.
import { haessalDong } from './haessalDong.js';

const SIDE = 'sig-i4-side';
export const haessalDongTraffic = {
  ...haessalDong,
  id: 'haessal-dong-traffic',
  variantOf: 'haessal-dong', // 정류장 데이터의 지도 연결·사건(공사) 지도는 'haessal-dong' 그대로
  name: '햇살동 (차와 공사)',
  edges: haessalDong.edges.map((e) => (e.signalId === SIDE ? { ...e, signalId: null } : e)),
  signals: haessalDong.signals.filter((s) => s.id !== SIDE),
  nodes: haessalDong.nodes.map((n) => (n.id === 'i4-nw' ? { ...n, hint: '꿈길 교차로예요. 꿈길에는 신호등이 없어요. 차가 지나가면 건너요.' } : n)),
};

```

## WalkScene.jsx·scoring.js 바뀐 부분 (git diff)
```diff
diff --git a/src/engine/scoring.js b/src/engine/scoring.js
index a7518a9..f21bf11 100644
--- a/src/engine/scoring.js
+++ b/src/engine/scoring.js
@@ -17,6 +17,8 @@ export function fromWalk(s) {
   if (s.status !== 'arrived') errors.push(E('critical', 'notArrived'));      // 상태가 빠져도 도착으로 보지 않음
   if (s.signalViolations?.length) errors.push(E('critical', 'redLight', s.signalViolations.length));
   if (s.wrongStopVisits > 0) errors.push(E('task', 'wrongSide', s.wrongStopVisits));
+  if (s.carViolations?.length) errors.push(E('critical', 'cross_while_car', s.carViolations.length)); // 차가 오는데 건너려 함 (M8)
+  if (s.constructionTries > 0) errors.push(E('task', 'enter_construction', s.constructionTries));    // 공사 길로 들어가려 함 (M8)
   if (s.offPathHints === 1) errors.push(E('allowed', 'offPathOnce'));        // 손이 한 번 삐끗한 것은 감점 없음
   let hints = s.hintsUsed ?? 0;
   if (hints > 0) reasons.push('helped');
@@ -24,6 +26,8 @@ export function fromWalk(s) {
   if (s.offPathHints >= 2) { hints += s.offPathHints - 1; reasons.push('offPath'); }
   // 빨간불 자동 멈춤은 시뮬레이터가 대신 멈춰 준 것 → 멈춘 횟수만큼 도움 (보행 안전 핵심 행동)
   if (s.signalAutoStops > 0) { hints += s.signalAutoStops; reasons.unshift('autoStop'); }
+  // 차 자동 멈춤(auto 모드)도 시뮬레이터가 대신 멈춰 준 것
+  if (s.carWaits > 0) { hints += s.carWaits; if (!reasons.includes('autoStop')) reasons.unshift('autoStop'); }
   return { errors, help: { hints, revealed: 0, reasons } };
 }
 
@@ -55,7 +59,8 @@ export function fromBusRide(s) {
 import { fromCard, fromAlarm, fromBag } from './homeE1.js';
 import { fromMorning, fromWeatherApp, fromEntryItems } from './homeE2.js';
 import { fromContact } from './contact.js';
-export const ADAPTERS = { walk: fromWalk, busStop: fromBusStop, busRide: fromBusRide, card: fromCard, alarm: fromAlarm, bag: fromBag, morning: fromMorning, weatherApp: fromWeatherApp, entryItems: fromEntryItems, contact: fromContact };
+import { fromClockIn, fromClockOut, fromWork } from './workplace.js';
+export const ADAPTERS = { walk: fromWalk, busStop: fromBusStop, busRide: fromBusRide, card: fromCard, alarm: fromAlarm, bag: fromBag, morning: fromMorning, weatherApp: fromWeatherApp, entryItems: fromEntryItems, contact: fromContact, clockIn: fromClockIn, work: fromWork, clockOut: fromClockOut };
 
 /** 결과 하나 → 장면 점수 0~3 */
 export function sceneScore({ errors, help }) {
diff --git a/src/scenes/walk/WalkScene.jsx b/src/scenes/walk/WalkScene.jsx
index f09c934..8745907 100644
--- a/src/scenes/walk/WalkScene.jsx
+++ b/src/scenes/walk/WalkScene.jsx
@@ -8,6 +8,8 @@ import { startTicker } from '../../ui/ticker.js';
 import { josa } from '../../engine/korean.js';
 import { signalStates, crossingDecision, showRedRemain } from '../../engine/signals.js';
 import SignalWidget from './SignalWidget.jsx';
+import CarLayer from './CarLayer.jsx';
+import { planTraffic, decideCross } from '../../engine/street.js';
 import './walkScene.css';
 
 // 동네 걷기 장면 (기획서 10장, M4)
@@ -44,6 +46,9 @@ export default function WalkScene({
   targetStopId, signalMode = 'auto', onClock, onFinish, onCoachEvent, chooseSide = false,
   quietStart = false, // 오리엔테이션: 장면 시작 음성 대신 코치 안내만 (시작 안내가 덮이지 않게)
   companyGoal = null, // E6 회사 찾아가기: { name, job } — 내린 정류장(places.start)에서 회사 입구(places.company)까지
+  traffic = false,      // E3 Lv.3 (M8): 신호 없는 횡단보도에 차가 지나감 — 차가 다가오거나 지나가는 중에 건너려 하면 멈춤(self 모드는 기록)
+  blockedEdgeId = null, // 공사로 막힌 길 (사건 construction) — 들어가려 하면 막고 기록, 안내·발자국은 돌아가는 길 기준
+  seed = 1,
 }) {
   // 오리엔테이션 코치에게 알리는 장면 이벤트 (M6) — 같은 이벤트는 한 번만
   const coachRef = useRef(onCoachEvent); coachRef.current = onCoachEvent;
@@ -52,6 +57,12 @@ export default function WalkScene({
   const speech = useSpeech();
   const g = useMemo(() => buildGraph(map), [map]);
   const mpu = useMemo(() => minutesPerUnit(map), [map]);
+  // 길 찾기(발자국·힌트·최단 거리)는 막힌 길을 뺀 그래프로
+  const gRoute = useMemo(() => (blockedEdgeId ? buildGraph(map, { blocked: [blockedEdgeId] }) : g), [map, g, blockedEdgeId]);
+  const trafficPlan = useMemo(() => (traffic ? planTraffic({
+    crosswalkIds: map.edges.filter((e) => e.kind === 'crosswalk' && !e.signalId).map((e) => e.id),
+    level: support?.id ?? 'na', seed, durationSec: 900,
+  }) : null), [traffic, map, support, seed]);
   const startNode = companyGoal ? map.places.start : map.places.home;
   const targetNode = companyGoal ? map.places.company : map.places.stops[targetStopId];
   const targetStop = companyGoal ? null : stops.find((s) => s.id === targetStopId);
@@ -73,7 +84,9 @@ export default function WalkScene({
   const fingerRef = useRef(null);      // 끄는 중인 손가락 (지도 좌표)
   const tapRef = useRef(null);         // 누른 목적 교차점
   const walkedRef = useRef(0);
-  const statsRef = useRef({ wrongStopVisits: 0, offPathHints: 0, hintsUsed: 0, modeSwitches: 0, signalWaits: 0, signalAutoStops: 0, signalViolations: [], waitMinutes: 0 });
+  const statsRef = useRef({ wrongStopVisits: 0, offPathHints: 0, hintsUsed: 0, modeSwitches: 0, signalWaits: 0, signalAutoStops: 0, signalViolations: [], waitMinutes: 0, carViolations: [], carWaits: 0, constructionTries: 0, traffic, blockedEdgeId });
+  const carWaitRef = useRef(null);      // auto: 차가 지나가길 기다리는 횡단보도
+  const streetNotedRef = useRef({});    // 차·공사 기록 중복 방지 (3초)
   const lastNodeRef = useRef(startNode);
   const hintSaidRef = useRef(null);
   const offPathAtRef = useRef(-Infinity); // 장면 시간(초) 기준
@@ -98,6 +111,7 @@ export default function WalkScene({
   const stopNodes = useMemo(() => new Set(map.nodes.filter((n) => n.hint || stopAtNode.has(n.id)
     || (g.adj.get(n.id) ?? []).some(({ edgeId }) => g.edge.get(edgeId).kind === 'crosswalk')).map((n) => n.id)), [map, g, stopAtNode]);
   const canEnter = (e) => {
+    if (blockedEdgeId && e.id === blockedEdgeId) { noteConstruction(e.id); return false; }
     if (crossingDecision(signalMode, e, statesRef.current) !== 'go') return false;
     // 신호 없는 횡단보도: 처음 들어설 때 잠깐 멈춰 좌우를 살핌 (신호 판단이 있는 모드만)
     if (e.kind === 'crosswalk' && !e.signalId && signalMode !== 'off') {
@@ -108,10 +122,40 @@ export default function WalkScene({
         return false;
       }
       if (lookRef.current?.edgeId === e.id && sceneTRef.current < lookRef.current.until) return false;
+      if (trafficPlan && !decideCross(trafficPlan, e.id, sceneTRef.current).ok) { noteCar(e.id); return false; }
     }
     return true;
   };
 
+  // 차가 다가오거나 지나가는 중에 신호 없는 횡단보도로 들어가려 함
+  function noteCar(edgeId) {
+    const t = sceneTRef.current;
+    if (signalMode === 'self') {
+      fingerRef.current = null; tapRef.current = null;
+      lockUntilRef.current = t + 1;
+      const last = streetNotedRef.current[edgeId];
+      if (last != null && t - last < 3) return;
+      streetNotedRef.current[edgeId] = t;
+      statsRef.current.carViolations.push({ edgeId, t: Math.round(t) });
+      speech.say('잠깐 멈춰요! 차가 오고 있어요. 차가 지나간 다음에 건너요.', { force: true });
+    } else if (carWaitRef.current !== edgeId) {
+      carWaitRef.current = edgeId;
+      statsRef.current.carWaits += 1;
+      speech.say('차가 오고 있어요. 기다려요.', { force: true });
+    }
+  }
+  // 공사로 막힌 길로 들어가려 함
+  function noteConstruction(edgeId) {
+    fingerRef.current = null; tapRef.current = null;
+    const t = sceneTRef.current;
+    lockUntilRef.current = t + 0.5;
+    const last = streetNotedRef.current[`c:${edgeId}`];
+    if (last != null && t - last < 3) return;
+    streetNotedRef.current[`c:${edgeId}`] = t;
+    statsRef.current.constructionTries += 1;
+    speech.say('공사 중이에요. 이 길로는 못 가요. 다른 길로 돌아가요.', { force: true });
+  }
+
   // 처음 안내
   useEffect(() => { emit('walk:start'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
   useEffect(() => {
@@ -154,6 +198,7 @@ export default function WalkScene({
   const autoSaidRef = useRef(null);
   function onSignalBlocked(edgeId) {
     const e = g.edge.get(edgeId);
+    if (edgeId === blockedEdgeId) return; // 공사로 막힌 길: 신호와 상관없음 (noteConstruction이 안내·기록)
     if (!e.signalId) return; // 신호 없는 횡단보도에서 잠깐 멈춤 (기록 없음)
     const phase = statesRef.current[e.signalId]?.phase;
     const decision = crossingDecision(signalMode, e, statesRef.current);
@@ -237,6 +282,9 @@ export default function WalkScene({
         const e = g.edge.get(waitingRef.current);
         if (crossingDecision(signalMode, e, statesRef.current) === 'go') { waitingRef.current = null; speech.say('초록불이에요. 건너요.', { force: true }); }
       }
+      if (carWaitRef.current && trafficPlan && decideCross(trafficPlan, carWaitRef.current, sceneTRef.current).ok) {
+        carWaitRef.current = null; speech.say('차가 지나갔어요. 건너요.', { force: true });
+      }
       let r = null;
       const opts = { canEnter };
       if (tapRef.current) {
@@ -282,7 +330,7 @@ export default function WalkScene({
   useEffect(() => {
     if (!done || finished.current) return undefined;
     finished.current = true;
-    const optimal = shortestPath(g, startNode, targetNode)?.length ?? walkedRef.current;
+    const optimal = shortestPath(gRoute, startNode, targetNode)?.length ?? walkedRef.current;
     const t = setTimeout(() => onFinish?.({
       status: 'arrived',
       stopId: targetStopId,
@@ -301,7 +349,7 @@ export default function WalkScene({
     if (!hintSignal) return;
     statsRef.current.hintsUsed += 1;
     const here = posRef.current.node ?? posRef.current.to;
-    const path = shortestPath(g, here, targetNode);
+    const path = shortestPath(gRoute, here, targetNode);
     const next = path?.nodes[1] ? g.node.get(path.nodes[1]) : null;
     if (next?.hint) speech.say(next.hint, { force: true });
     else speech.say(`주황색 동그라미가 ${goalName}이에요. 인도를 따라가요.`, { force: true });
@@ -343,7 +391,7 @@ export default function WalkScene({
     if (r.invalid) return;
     if (r.blockedBy) {
       const decision = crossingDecision(signalMode, g.edge.get(r.blockedBy), statesRef.current);
-      if (decision !== 'violation') tapRef.current = id; // 자동 멈춤·좌우 보기: 끝나면 그대로 건넘
+      if (decision !== 'violation' && sceneTRef.current >= lockUntilRef.current) tapRef.current = id; // 자동 멈춤·좌우 보기: 끝나면 그대로 건넘 (차·공사로 막혀 잠기면 다시 눌러야 함)
       onSignalBlocked(r.blockedBy);
       return;
     }
@@ -352,11 +400,11 @@ export default function WalkScene({
 
   const footsteps = useMemo(() => {
     if (guide !== 'footsteps' || done || chooseSide) return []; // 길 건너편 고르기: 정답 길을 보여 주지 않음
-    if (pos.node) return shortestPath(g, pos.node, targetNode)?.nodes ?? [];
+    if (pos.node) return shortestPath(gRoute, pos.node, targetNode)?.nodes ?? [];
     // 길 위: 앞·뒤 끝 중 목적지까지 더 가까운 쪽으로
     const len = Math.hypot(g.node.get(pos.to).x - g.node.get(pos.from).x, g.node.get(pos.to).y - g.node.get(pos.from).y);
-    const ahead = shortestPath(g, pos.to, targetNode);
-    const back = shortestPath(g, pos.from, targetNode);
+    const ahead = shortestPath(gRoute, pos.to, targetNode);
+    const back = shortestPath(gRoute, pos.from, targetNode);
     const viaAhead = ahead ? ahead.length + (len - pos.d) : Infinity;
     const viaBack = back ? back.length + pos.d : Infinity;
     return (viaAhead <= viaBack ? ahead?.nodes : back?.nodes) ?? [];
@@ -416,7 +464,10 @@ export default function WalkScene({
           footsteps={footsteps}
           tapNodes={tapNodes}
           onTapNode={onTapNode}
-        />
+          blocked={blockedEdgeId ? [blockedEdgeId] : []}
+        >
+          {trafficPlan && <CarLayer map={map} plan={trafficPlan} tRef={sceneTRef} paused={paused || done} />}
+        </MapView>
         {wrongStop && (
           <div className="walk-scene__compare" role="status">
             <div className="walk-scene__compare-card is-here"><small>여기</small><b>{wrongStop.here.name}</b><span>{wrongStop.here.toward}</span></div>
```
