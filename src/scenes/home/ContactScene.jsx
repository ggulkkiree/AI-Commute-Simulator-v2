import { useEffect, useReducer, useRef, useState } from 'react';
import { initContact, contactReducer, contactSummary } from '../../engine/contact.js';
import BigButton from '../../ui/BigButton.jsx';
import TurnCards from '../../ui/TurnCards.jsx';
import { CardPic } from '../../ui/Haebot.jsx';
import { personUrl } from '../../ui/personPic.js';
import { useSpeech } from '../../ui/useSpeech.jsx';
import { Room, minutesPic } from './RoomKit.jsx';

// E8 회사에 연락하기 (M8 → 2026-12-24 그림으로 다시) — 엔진: src/engine/contact.js (Antigravity, 테스트 15개)
// 휴대폰에 지금 일이 그림으로 보임 → 연락할 사람 고르기 → 누구·왜·언제를 하나씩 고르기 → 보내기 → 답장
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
  'sudden-rain': { reason: '갑자기 비', minutes: 0 }, // 지붕 아래에서 기다려도 버스는 제시간 — 늦으면 게임 시계(clockLate)로
};
export function lateFromIncidents(incidents = []) {
  const hit = incidents.map((id) => INCIDENT_LATE[id]).filter((x) => x && x.minutes > 0); // 늦게 만들지 않는 사건(전광판 고장 등)은 이유가 아님 (M8 결과 검토 1-9)
  if (!hit.length) return { reason: '버스 지연', minutes: 0 };
  return hit.reduce((a, b) => (b.minutes > a.minutes ? b : a));
}

const ASK = { who: '누구에게 보내요?', reason: '왜 늦어요?', eta: '언제 도착해요?' };
// 엔진의 말 조각 → 그림 (글자를 못 읽어도 고를 수 있게)
const WHY = [[/늦잠/, '늦잠', { item: 'pillow' }], [/충전|잔액/, '카드 충전', { item: 'transit-card' }], [/만원/, '만원 버스', { img: 'queue' }], [/공사/, '길 공사', { icon: 'work' }], [/정류장/, '정류장 이동', { img: 'stop' }], [/버스 시간|전광판/, '버스 시간', { icon: 'clock' }], [/비/, '비', { img: 'weather' }], [/버스/, '버스 늦음', { img: 'late' }]];
const whyOf = (label) => WHY.find(([re]) => re.test(label)) ?? WHY[7];
const whyPic = (label) => whyOf(label)[2];
const shortOf = (slot, label, co = '') => (slot === 'who' ? label.replace(co, '').replace('미래상사', '').trim() : slot === 'reason' ? whyOf(label)[1] : slot === 'eta' ? label.replace('쯤 늦게', ' 늦게') : label);
const etaPic = (label) => { const n = Number(/(\d+)분/.exec(label)?.[1] ?? 0); return n ? { node: minutesPic(n) } : { img: 'company' }; };
const WHO = [[/엄마/, 'c_mom'], [/민수/, 'c_friend'], [/박선생/, 'c_teacher'], [/이과장/, 'c_other'], [/최대리/, 'c_center']];
// 얼굴 옆의 작은 그림 = 그 사람이 있는 곳 (우리 회사 사람을 얼굴이 아니라 회사 그림으로 알아보게)
const AT = { c_mom: 'images/cards/place-home', c_center: 'images/cards/place-job-center', c_friend: 'town/map/park', c_teacher: 'town/map/public', c_other: 'town/map/bank' };
const URL0 = import.meta.env?.BASE_URL ?? '/';
const facePic = (id, at) => <span className="card-pic is-face"><img src={personUrl(id)} alt="" draggable="false" />{(at ?? AT[id]) && <i><img src={`${URL0}${at ?? AT[id]}.webp`} alt="" draggable="false" /></i>}</span>;
const pictureOf = ({ node, ...rest }) => node ?? <CardPic {...rest} />;

// clockLate: 게임 시계로 계산한 예상 지각(분, 앞 장면에서 버스를 놓치거나 잘못 탄 시간 포함). 사건 표 값과 큰 쪽을 5분 단위로 올림
export function ContactScene({ company, person, incidents, clockLate = null, level, seed, hintSignal, onFinish, onSceneState }) {
  const base = lateFromIncidents(incidents);
  // 게임 시계가 있으면(정류장·버스를 실제로 겪은 판) 시계 기준 — 늦잠·지연·만원·잔액 부족은 이미 시계에 들어 있음.
  // 여유 시간 덕분에 제시간이면 '연락 안 해도 돼요'가 정답 (M8 통합 확인: 시계는 제시간인데 '15분 늦어요'로 나오던 문제)
  const worst = clockLate != null ? clockLate : base.minutes;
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
  const sayNow = (text) => speech.say(text, { force: true });
  useEffect(() => { onSceneState?.(s); }, [s]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // 가 수준은 지각 이유·시간을 알려 주지 않음 — 스스로 떠올려 고르기 (선생님 결정 2026-12-06)
    speech.say(level === 'ga' ? '회사에 연락해야 할까요?' : s.needsContact ? `${late.minutes}분쯤 늦어요. 누구에게 알릴까요?` : '오늘은 안 늦어요. 연락해야 할까요?', { id: 'contact.start' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // 늦지 않은 날의 정답은 '연락 안 해도 돼요' — 엔진의 정답 보여 주기는 연락처를 가리키므로 화면에서 바로잡음 (M8 결과 검토 1-5)
  const revealSkip = !s.needsContact && s.phase === 'pickContact' && s.revealedTarget != null;
  const noNeed = !s.needsContact && s.phase === 'pickContact' && s.activeHint; // 안 늦는 날에는 연락할 사람을 찾으라고 하지 않음
  const msg = revealSkip ? '반짝이는 그림을 눌러요.' : noNeed ? (level === 'ga' && s.hints <= 1 ? '시계를 봐요. 늦을까요?' : '안 늦어요. 연락해야 할까요?') : (s.activeHint?.message ?? s.feedback?.message);
  useEffect(() => { if (msg) sayNow(msg); }, [msg, s.wrongTarget, s.wrongReason, s.wrongEta, s.hints]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // 답장도 읽어 줌
    if (!s.replyMessage) return undefined;
    const t = setTimeout(() => sayNow(s.replyMessage), 1300);
    return () => clearTimeout(t);
  }, [s.replyMessage]); // eslint-disable-line react-hooks/exhaustive-deps
  // 도움 버튼: 1·2번째는 힌트, 3번째부터 정답 보여 주기
  const lastHint = useRef(hintSignal);
  useEffect(() => {
    if (hintSignal === lastHint.current) return;
    lastHint.current = hintSignal;
    // 지금 묻는 것에 맞는 도움. 이미 맞게 고른 칸이면 아직 안 된 칸을, 다 됐으면 '보내기'를 (빨리 여러 번 눌러도 같은 것만 되풀이하지 않게)
    const left = composing ? ['who', 'reason', 'eta'].filter((k) => s.slots[k] !== s.answer[k]) : null;
    if (left && !left.length) { setAsk(null); sayNow("'보내기'를 눌러요."); return; }
    const target = left ? (left.includes(ask) ? ask : left[0]) : undefined;
    if (target && target !== ask) setAsk(target);
    dispatch({ type: s.hints >= 2 ? 'REVEAL' : 'REQUEST_HINT', target });
  }, [hintSignal]); // eslint-disable-line react-hooks/exhaustive-deps
  const finished = useRef(false);
  useEffect(() => {
    if (!s.done || finished.current) return undefined;
    const t = setTimeout(() => { finished.current = true; onFinish?.(contactSummary(s)); }, 2400); // 마지막 안내가 끝까지 들리게
    return () => clearTimeout(t);
  }, [s.done]); // eslint-disable-line react-hooks/exhaustive-deps

  const whoId = (label) => WHO.find(([re]) => re.test(label))?.[1] ?? person?.id;
  const mine = company?.id ? `images/cards/place-${company.id}` : undefined; // 우리 회사 그림
  const partPic = { who: (label) => ({ node: facePic(whoId(label), whoId(label) === person?.id ? mine : undefined) }), reason: whyPic, eta: etaPic };
  const chosen = (slot) => s.choices?.[slot].find((c) => c.id === s.slots[slot])?.label;

  // 누구 → 왜 → 언제를 하나씩. 틀리게 보냈으면 나 수준은 틀린 것만 다시 물음, 가 수준은 스스로 눌러 바꿈
  const composing = s.phase === 'compose' && s.mode !== 'sentence';
  const [ask, setAsk] = useState('who');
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
    const nextSlot = ['who', 'reason', 'eta'].find((k) => k !== slot && s.slots[k] == null) ?? null;
    sayNow(s.choices[slot].find((c) => c.id === id)?.label);
    setTimeout(() => setAsk(nextSlot), 900);
    return true;
  };
  const full = s.mode === 'sentence' ? s.selectedSentenceId != null : ['who', 'reason', 'eta'].every((k) => s.slots?.[k] != null);
  // 다: 완성 문장 두 개 — 문장마다 누구·왜·언제 그림을 붙임
  const partsOf = (text) => {
    const who = text.split(',')[0];
    const rest = text.split('안녕하세요. ')[1] ?? '';
    const eta = /(\d+분쯤 늦게|제시간에)/.exec(rest)?.[1] ?? '';
    return { who, reason: rest.split(eta)[0].trim(), eta };
  };

  const big = `chat__now ${s.phase === 'pickContact' || s.phase === 'skipped' ? 'is-big' : ''}`; // 고르기 전에는 지금 일을 크게
  return (
    <Room bg="stop-empty" label="회사에 연락하기" className="room--split">
      <section className="handy handy--chat" aria-label="휴대폰 메시지">
        {level === 'ga' ? <p className={big}><CardPic img="phone" /><b>{company?.name}</b></p>
          : s.needsContact ? <p className={big}><CardPic {...whyPic(s.reason)} />{minutesPic(late.minutes)}<b>{late.minutes}분 늦어요</b></p>
            : <p className={big}><CardPic img="ok" /><b>안 늦어요</b></p>}
        {s.phase !== 'pickContact' && s.phase !== 'skipped' && (
          <div className="chat__thread">
            <p className="chat__to">{facePic(person?.id)}<b>{s.person}님</b></p>
            {s.sentMessage ? <p className="bubble bubble--me">{s.sentMessage}</p>
              : composing && (
                <div className="chat__parts">{['who', 'reason', 'eta'].map((k) => (
                  <button key={k} type="button" className={ask === k ? 'is-now' : ''} aria-label={`${ASK[k]} ${chosen(k) ?? '아직 안 골랐어요'}`} onClick={() => setAsk(k)}>
                    {chosen(k) ? pictureOf(partPic[k](chosen(k))) : <span className="card-pic is-hole">?</span>}
                  </button>
                ))}</div>
              )}
            {s.replyMessage && <p className="bubble bubble--them">{s.replyMessage}</p>}
          </div>
        )}
      </section>

      {s.phase === 'pickContact' && (
        <>
          <TurnCards className="is-side" label="연락할 사람 고르기" data-spot="contact-list" glow={revealSkip ? 'skip' : s.needsContact ? s.revealedTarget : null}
            cards={[...s.contacts.map((c) => ({ id: c.id, node: c.id === 'target' ? facePic(person?.id, mine) : facePic(c.id), label: c.id === 'target' ? `${c.name}님` : c.name, aria: `${c.name}, ${c.role}`, say: `${c.name}, ${c.role}` })), { id: 'skip', node: <CardPic img="phone" className="is-not" />, label: '안 알려요', aria: '연락하지 않기', say: '회사에 연락하지 않아요.' }]}
            onPick={(id) => { dispatch(id === 'skip' ? { type: 'SKIP' } : { type: 'SELECT_CONTACT', contactId: id }); return id === 'skip' || id === 'target'; }} />
        </>
      )}
      {composing && ask && (
        <>
          <TurnCards key={`${ask}-${tries}`} className="is-side" label={ASK[ask]} onPick={choose(ask)}
            cards={s.choices[ask].map((c) => ({ id: c.id, ...partPic[ask](c.label), label: shortOf(ask, c.label, company?.name), say: c.label }))} />
        </>
      )}
      {composing && !ask && <div className="room__go is-side"><BigButton ariaLabel="보내기" disabled={!full} reveal={s.revealedTarget != null && ['who', 'reason', 'eta'].every((k) => s.slots[k] === s.answer[k])} onPress={() => dispatch({ type: 'SEND' })}>보내기</BigButton></div>}
      {s.phase === 'compose' && s.mode === 'sentence' && (
        <section className="say-list is-side" aria-label="보낼 문장 고르기">
          {s.sentenceChoices.map((c) => {
            const p = partsOf(c.text);
            return (
              <button key={c.id} type="button" aria-pressed={s.selectedSentenceId === c.id} aria-label={c.text}
                className={`say-line is-pics ${s.selectedSentenceId === c.id ? 'is-on' : ''} ${s.revealedTarget === c.id ? 'is-glow' : ''}`}
                onClick={() => { sayNow(c.text); dispatch({ type: 'SELECT_SENTENCE', sentenceId: c.id }); }}>
                {['who', 'reason', 'eta'].map((k) => <span key={k}>{pictureOf(partPic[k](p[k]))}<b>{shortOf(k, p[k], company?.name)}</b></span>)}
              </button>
            );
          })}
          <div className="room__go is-inline"><BigButton ariaLabel="보내기" disabled={!full} reveal={s.revealedTarget != null && full} onPress={() => dispatch({ type: 'SEND' })}>보내기</BigButton></div>
        </section>
      )}
      {s.phase === 'reply' && <div className="room__go is-side"><BigButton ariaLabel="답장 확인" onPress={() => dispatch({ type: 'ACK' })}>읽었어요</BigButton></div>}
    </Room>
  );
}
