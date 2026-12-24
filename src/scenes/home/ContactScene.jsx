import { useEffect, useReducer, useRef, useState } from 'react';
import { sfx } from '../../ui/sfx.js';
import PlaceChoice, { StillCabin } from '../busRide/PlaceChoice.jsx';
import { initContact, contactReducer, contactSummary, lateFromIncidents, lateWhy } from '../../engine/contact.js';
import BigButton from '../../ui/BigButton.jsx';
import TurnCards, { SpeakerIcon } from '../../ui/TurnCards.jsx';
import { CardPic } from '../../ui/Haebot.jsx';
import { personUrl } from '../../ui/personPic.js';
import { useSpeech } from '../../ui/useSpeech.jsx';
import { Room, minutesPic, SendIcon } from './RoomKit.jsx';
import { placeOf } from '../../data/briefing.js';

// E8 회사에 연락하기 (M8 → 2026-12-24 그림으로 다시) — 엔진: src/engine/contact.js (Antigravity, 테스트 15개)
// 휴대폰에 지금 일이 그림으로 보임 → 연락할 사람 고르기 → 누구·왜·언제를 하나씩 고르기 → 보내기 → 답장
// 가 = 누구·왜·언제 조각 4개씩, 나 = 3개씩, 다 = 완성 문장 2개 중 고르기
const LEVEL_KO = { ga: '가', na: '나', da: '다' };
const ASK = { who: '누구에게 보내요?', reason: '왜 늦어요?', eta: '언제 도착해요?' };
// 엔진의 말 조각 → 그림 (글자를 못 읽어도 고를 수 있게)
const WHY = [[/길을|헤맴/, '길 잘못 감', { img: 'lost' }], [/다른 버스|잘못/, '다른 버스', { node: <CardPic img="board" className="is-not" /> }], [/놓/, '버스 놓침', { img: 'leave' }], [/늦잠/, '늦잠', { img: 'wakeup' }], [/충전|잔액/, '카드 충전', { img: 'charge' }], [/만원/, '만원 버스', { img: 'full' }], [/공사/, '길 공사', { img: 'roadwork' }], [/정류장/, '정류장 이동', { img: 'stop' }], [/버스 시간|전광판/, '버스 시간', { img: 'timetable' }], [/비/, '비', { img: 'weather' }], [/버스/, '버스 늦음', { img: 'late' }]];
const whyOf = (label) => WHY.find(([re]) => re.test(label)) ?? WHY.at(-1);
const whyPic = (label) => whyOf(label)[2];
const shortOf = (slot, label, co = '') => (slot === 'who' ? label.replace(co, '').replace('미래상사', '').trim() : slot === 'reason' ? whyOf(label)[1] : slot === 'eta' ? label.replace('쯤 늦게', ' 늦게').replace('넘게 늦게', '넘게') : label);
const lateText = (n) => (n >= 60 ? '한 시간 넘게' : `${n}분쯤`);
const etaPic = (label) => { const n = /한 시간/.test(label) ? 60 : Number(/(\d+)분/.exec(label)?.[1] ?? 0); return n ? { node: minutesPic(n) } : { img: 'ontime' }; };
const WHO = [[/엄마/, 'c_mom'], [/민수/, 'c_friend'], [/박선생/, 'c_teacher'], [/이과장/, 'c_other'], [/최대리/, 'c_center']];
// 얼굴 옆의 작은 그림 = 그 사람이 있는 곳 (우리 회사 사람을 얼굴이 아니라 회사 그림으로 알아보게)
const AT = { c_mom: 'images/cards/place-home', c_center: 'images/cards/place-job-center', c_friend: 'town/map/park', c_teacher: 'town/map/public', c_other: 'town/map/bank' };
const URL0 = import.meta.env?.BASE_URL ?? '/';
const facePic = (id, at) => <span className="card-pic is-face"><img src={personUrl(id)} alt="" draggable="false" decoding="sync" />{(at ?? AT[id]) && <i><img src={`${URL0}${at ?? AT[id]}.webp`} alt="" draggable="false" decoding="sync" /></i>}</span>;
const pictureOf = ({ node, ...rest }) => node ?? <CardPic {...rest} />;

// clockLate: 게임 시계로 계산한 예상 지각(분, 앞 장면에서 버스를 놓치거나 잘못 탄 시간 포함). 사건 표 값과 큰 쪽을 5분 단위로 올림
// boardStop: 버스에서 연락하는 판이면 버스를 탄 정류장 — 먼저 앉거나 손잡이를 잡고, 그다음 휴대폰 (서서 휴대폰부터 보지 않게)
export function ContactScene({ boardStop = null, sky = null, ...props }) {
  const { stop, level, hintSignal, paused, onSceneState, onFinish } = props;
  const [place, setPlace] = useState(null);
  const unsafe = useRef(0);
  const choosing = Boolean(stop) && !place;
  useEffect(() => { if (choosing) onSceneState?.({ phase: 'place' }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (choosing) {
    return <main className="room" aria-label="버스 안"><PlaceChoice level={level} paused={paused} hintSignal={hintSignal} sky={sky} onUnsafe={() => { unsafe.current += 1; }} onPlaced={setPlace} /></main>;
  }
  return <ContactChat {...props} back={place ? <StillCabin place={place} stop={boardStop} sky={sky} /> : null} onFinish={(sm) => onFinish?.(place ? { ...sm, place, unsafe: unsafe.current } : sm)} />;
}

function ContactChat({ company, person, incidents, stop = null, walkLateMin = 0, clockLate = null, level, seed, hintSignal, paused = false, onFinish, onSceneState, back = null }) {
  const base = lateFromIncidents(incidents);
  // 게임 시계가 있으면(정류장·버스를 실제로 겪은 판) 시계 기준 — 늦잠·지연·만원·잔액 부족은 이미 시계에 들어 있음.
  // 여유 시간 덕분에 제시간이면 '연락 안 해도 돼요'가 정답 (M8 통합 확인: 시계는 제시간인데 '15분 늦어요'로 나오던 문제)
  const worst = clockLate != null ? clockLate : base.minutes;
  const why = lateWhy(incidents, stop, walkLateMin); // 앞 정류장에서 버스를 잘못 탔거나 놓쳤으면, 걷다가 늦었으면 그것이 까닭
  const late = { reason: why.reason, minutes: worst > 0 ? Math.ceil(worst / 5) * 5 : 0 };
  const [s, dispatch] = useReducer(contactReducer, null, () => initContact({
    company: company?.name ?? '회사',
    person: (person?.name ?? '담당자님').replace(/\s*님$/, ''),
    reason: late.reason,
    alsoTrue: why.alsoTrue,
    lateMinutes: late.minutes,
    level: LEVEL_KO[level] ?? '나',
    seed,
  }));
  const speech = useSpeech();
  const sayNow = (text) => speech.say(text, { force: true });
  useEffect(() => { onSceneState?.(s); }, [s]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // 가 수준은 지각 이유·시간을 알려 주지 않음 — 스스로 떠올려 고르기 (선생님 결정 2026-12-06)
    speech.say(level === 'ga' ? '회사에 연락해야 할까요?' : s.needsContact ? `${lateText(late.minutes)} 늦어요. 누구에게 알릴까요?` : '오늘은 안 늦어요. 연락해야 할까요?');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // 늦지 않은 날의 정답은 '연락 안 해도 돼요' — 엔진의 정답 보여 주기는 연락처를 가리키므로 화면에서 바로잡음 (M8 결과 검토 1-5)
  const revealSkip = !s.needsContact && s.phase === 'pickContact' && s.revealedTarget != null;
  const noNeed = !s.needsContact && s.phase === 'pickContact' && s.activeHint; // 안 늦는 날에는 연락할 사람을 찾으라고 하지 않음
  const msg = revealSkip ? '반짝이는 그림을 눌러요.' : noNeed ? (level === 'ga' && s.hints <= 1 ? '시계를 봐요. 늦을까요?' : '안 늦어요. 연락해야 할까요?') : (s.activeHint?.message ?? s.feedback?.message);
  useEffect(() => { if (msg) sayNow(msg); }, [msg, s.needless, s.wrongTarget, s.wrongReason, s.wrongEta, s.hints]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (s.phase !== 'reply') return undefined; sfx.play('send'); const t = setTimeout(() => sfx.play('reply'), 620); return () => clearTimeout(t); }, [s.phase]);
  useEffect(() => { // 답장도 읽어 줌
    if (!s.replyMessage) return undefined;
    const t = setTimeout(() => sayNow(s.replyMessage), 1300);
    return () => clearTimeout(t);
  }, [s.replyMessage]); // eslint-disable-line react-hooks/exhaustive-deps
  // 도움 버튼: 1·2번째는 힌트, 3번째부터 정답 보여 주기
  const lastHint = useRef(hintSignal);
  const hintFrom = useRef({ phase: s.phase, n: 0 }); // 단계마다 말 힌트부터 (연락할 사람을 고를 때 쓴 힌트는 세지 않음)
  if (hintFrom.current.phase !== s.phase) hintFrom.current = { phase: s.phase, n: s.hints };
  const asking = useRef(0); // 고른 뒤 다음 물음으로 넘어가는 시계
  useEffect(() => () => clearTimeout(asking.current), []);
  useEffect(() => {
    if (hintSignal === lastHint.current) return;
    lastHint.current = hintSignal;
    // 지금 묻는 것에 맞는 도움. 이미 맞게 고른 칸이면 아직 안 된 칸을, 다 됐으면 '보내기'를 (빨리 여러 번 눌러도 같은 것만 되풀이하지 않게)
    if (s.phase === 'reply') { setNudge('ack'); sayNow("'읽었어요'를 눌러요."); return; }
    const left = composing ? ['who', 'reason', 'eta'].filter((k) => s.slots[k] !== s.answer[k]) : null;
    if (left && !left.length) { setAsk(null); setNudge('send'); sayNow("'보내기'를 눌러요."); return; }
    const target = left ? (left.includes(ask) ? ask : left[0]) : undefined;
    clearTimeout(asking.current); // 도움을 눌렀으면 도움이 가리키는 칸이 먼저
    if (target && target !== ask) setAsk(target);
    dispatch({ type: s.hints - hintFrom.current.n >= 2 ? 'REVEAL' : 'REQUEST_HINT', target });
  }, [hintSignal]); // eslint-disable-line react-hooks/exhaustive-deps
  const finished = useRef(false);
  useEffect(() => {
    if (!s.done || finished.current || paused) return undefined;
    const t = setTimeout(() => { finished.current = true; onFinish?.(contactSummary(s)); }, 2400); // 마지막 안내가 끝까지 들리게
    return () => clearTimeout(t);
  }, [s.done, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  const whoId = (label) => WHO.find(([re]) => re.test(label))?.[1] ?? person?.id;
  const mine = company?.id ? `images/cards/place-${company.id}` : undefined; // 우리 회사 그림
  const partPic = { who: (label) => ({ node: facePic(whoId(label), whoId(label) === person?.id ? mine : undefined) }), reason: whyPic, eta: etaPic };
  const chosen = (slot) => s.choices?.[slot].find((c) => c.id === s.slots[slot])?.label;

  // 누구 → 왜 → 언제를 하나씩. 틀리게 보냈으면 나 수준은 틀린 것만 다시 물음, 가 수준은 스스로 눌러 바꿈
  const composing = s.phase === 'compose' && s.mode !== 'sentence';
  const [ask, setAsk] = useState('who');
  const [nudge, setNudge] = useState(null); // 힌트를 눌렀을 때 남은 것이 단추 하나뿐이면 그 단추가 반짝
  const tries = s.wrongTarget + s.wrongReason + s.wrongEta;
  const lastTries = useRef(tries);
  useEffect(() => {
    if (!composing) { lastTries.current = tries; return; }
    if (tries > lastTries.current && level !== 'ga') setAsk(['who', 'reason', 'eta'].find((k) => s.slots[k] !== s.answer[k]) ?? null);
    lastTries.current = tries;
  }, [tries, composing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // 도움으로 하나 채워졌으면 → 남은 빈칸을 물음 (다 찼으면 보내기)
    if (!composing || !s.revealedTarget) return undefined;
    const t = setTimeout(() => setAsk(['who', 'reason', 'eta'].find((k) => s.slots[k] !== s.answer[k]) ?? null), 1100);
    return () => clearTimeout(t);
  }, [s.revealed]); // eslint-disable-line react-hooks/exhaustive-deps
  const seenTries = useRef(0);
  useEffect(() => { // 틀려서 다시 묻는 것이면 '다시 골라요'부터
    if (!composing || !ask) return;
    sayNow(tries > seenTries.current ? `다시 골라요. ${ASK[ask]}` : ASK[ask]);
    seenTries.current = tries;
  }, [ask, composing]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (slot) => (id) => {
    dispatch({ type: 'SELECT_SLOT', slot, value: id });
    const again = tries > 0 && level !== 'ga'; // 틀려서 고치는 중이면 아직 틀린 칸도 (가 수준은 스스로 찾음)
    const nextSlot = ['who', 'reason', 'eta'].find((k) => k !== slot && (s.slots[k] == null || (again && s.slots[k] !== s.answer[k]))) ?? null;
    sayNow(s.choices[slot].find((c) => c.id === id)?.label);
    clearTimeout(asking.current);
    asking.current = setTimeout(() => setAsk(nextSlot), 900);
    return true;
  };
  const full = s.mode === 'sentence' ? s.selectedSentenceId != null : ['who', 'reason', 'eta'].every((k) => s.slots?.[k] != null);
  // 다: 완성 문장 두 개 — 문장마다 누구·왜·언제 그림을 붙임
  const partsOf = (text) => {
    const who = text.split(',')[0];
    const rest = text.split('안녕하세요. ')[1] ?? '';
    const eta = /(\d+분쯤 늦게|한 시간 넘게 늦게|제시간에)/.exec(rest)?.[1] ?? '';
    return { who, reason: rest.split(eta)[0].trim(), eta };
  };

  const big = `chat__now ${s.phase === 'pickContact' || s.phase === 'skipped' ? 'is-big' : ''}`; // 고르기 전에는 지금 일을 크게
  return (
    <Room bg="home-hall" back={back} label="회사에 연락하기" className="room--split">
      <section className="handy handy--chat" aria-label="휴대폰 메시지">
        {level === 'ga' ? <p className={big}><CardPic img={placeOf(company?.id)} /><b>{company?.name}</b></p>
          : s.needsContact ? <p className={big}>{pictureOf(whyPic(s.reason))}{minutesPic(Math.min(late.minutes, 60))}<b>{lateText(late.minutes).replace('쯤', '')} 늦어요</b></p>
            : <p className={big}><CardPic img="ontime" /><b>안 늦어요</b></p>}
        {s.phase !== 'pickContact' && s.phase !== 'skipped' && (
          <div className="chat__thread">
            <p className="chat__to">{facePic(person?.id)}<b>{s.person}님</b></p>
            {s.sentMessage ? <p className="bubble bubble--me">{s.sentMessage}</p>
              : composing && (
                <div className="chat__parts">{['who', 'reason', 'eta'].map((k) => (
                  <button key={k} type="button" className={ask === k ? 'is-now' : ''} aria-label={`${ASK[k]} ${chosen(k) ?? '아직 안 골랐어요'}`} onClick={() => setAsk(k)}>
                    {chosen(k) ? pictureOf(partPic[k](chosen(k))) : <span className="card-pic is-hole"><i>?</i></span>}
                  </button>
                ))}</div>
              )}
            {s.replyMessage && <p className="bubble bubble--them">{s.replyMessage}</p>}
          </div>
        )}
      </section>

      {s.phase === 'pickContact' && (
        <>
          <TurnCards className="is-side" label="연락할 사람 고르기" data-spot="contact-list" glow={revealSkip || (!s.needsContact && s.needless >= 2 && level !== 'ga') ? 'skip' : s.needsContact ? s.revealedTarget : null}
            cards={[...s.contacts.map((c) => ({ id: c.id, node: c.id === 'target' ? facePic(person?.id, mine) : facePic(c.id), label: c.id === 'target' ? `${c.name}님` : c.name, aria: `${c.name}, ${c.role}`, say: `${c.name}, ${c.role}` })), { id: 'skip', node: <CardPic img="phone" className="is-not" />, label: '안 알려요', aria: '연락하지 않기', say: '회사에 연락하지 않아요.' }]}
            onPick={(id) => { dispatch(id === 'skip' ? { type: 'SKIP' } : { type: 'SELECT_CONTACT', contactId: id }); return id === 'skip' || (id === 'target' && s.needsContact); }} />
        </>
      )}
      {composing && ask && (
        <>
          <TurnCards key={`${ask}-${tries}`} className="is-side" label={ASK[ask]} onPick={choose(ask)}
            cards={s.choices[ask].map((c) => ({ id: c.id, ...partPic[ask](c.label), label: shortOf(ask, c.label, company?.name), say: c.label }))} />
        </>
      )}
      {composing && !ask && <div className="room__go is-side"><BigButton ariaLabel="보내기" disabled={!full} reveal={(nudge === 'send' || s.revealedTarget != null) && ['who', 'reason', 'eta'].every((k) => s.slots[k] === s.answer[k])} onPress={() => dispatch({ type: 'SEND' })}>보내기<SendIcon /></BigButton></div>}
      {s.phase === 'compose' && s.mode === 'sentence' && (
        <section className="say-list is-side" aria-label="보낼 문장 고르기">
          {s.sentenceChoices.map((c) => {
            const p = partsOf(c.text);
            return (
              <button key={c.id} type="button" aria-pressed={s.selectedSentenceId === c.id} aria-label={c.text}
                className={`say-line is-pics ${s.selectedSentenceId === c.id ? 'is-on' : ''} ${s.revealedTarget === c.id && s.selectedSentenceId !== c.id ? 'is-glow' : ''}`}
                onClick={() => { sayNow(c.text); dispatch({ type: 'SELECT_SENTENCE', sentenceId: c.id }); }}>
                <i className="say-line__say" aria-hidden="true"><SpeakerIcon /></i>
                {['who', 'reason', 'eta'].map((k) => <span key={k}>{pictureOf(partPic[k](p[k]))}<b>{shortOf(k, p[k], company?.name)}</b></span>)}
              </button>
            );
          })}
          <div className="room__go is-inline"><BigButton ariaLabel="보내기" disabled={!full} reveal={s.revealedTarget != null && s.selectedSentenceId === s.revealedTarget} onPress={() => dispatch({ type: 'SEND' })}>보내기<SendIcon /></BigButton></div>
        </section>
      )}
      {s.phase === 'reply' && <div className="room__go is-side"><BigButton ariaLabel="답장 확인" reveal={nudge === 'ack'} onPress={() => dispatch({ type: 'ACK' })}>읽었어요 ✓</BigButton></div>}
    </Room>
  );
}
