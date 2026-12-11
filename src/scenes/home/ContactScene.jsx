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
  'sudden-rain': { reason: '갑자기 비', minutes: 0 }, // 지붕 아래에서 기다려도 버스는 제시간 — 늦으면 게임 시계(clockLate)로
};
export function lateFromIncidents(incidents = []) {
  const hit = incidents.map((id) => INCIDENT_LATE[id]).filter((x) => x && x.minutes > 0); // 늦게 만들지 않는 사건(전광판 고장 등)은 이유가 아님 (M8 결과 검토 1-9)
  if (!hit.length) return { reason: '버스 지연', minutes: 0 };
  return hit.reduce((a, b) => (b.minutes > a.minutes ? b : a));
}
const SLOT_Q = { who: '👤 누구에게?', reason: '❓ 왜 늦어요?', eta: '⏱️ 언제 도착해요?' };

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
  useEffect(() => { onSceneState?.(s); }, [s]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    speech.say(level === 'ga'
      ? '오늘 일을 생각해 봐요. 회사에 연락해야 할까요?'
      : s.needsContact
      ? `${late.minutes}분쯤 늦을 것 같아요. 휴대폰으로 회사에 연락해요.`
      : '오늘은 늦지 않아요. 연락이 필요한지 생각해 봐요.', { id: 'contact.start' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // 늦지 않은 날의 정답은 '연락 안 해도 돼요' — 엔진의 정답 보여 주기는 연락처를 가리키므로 화면에서 바로잡음 (M8 결과 검토 1-5)
  const revealSkip = !s.needsContact && s.phase === 'pickContact' && s.revealedTarget != null;
  const msg = revealSkip ? "오늘은 늦지 않았어요. '연락 안 해도 돼요'를 눌러요." : (s.activeHint?.message ?? s.feedback?.message);
  const slotsFull = s.mode === 'sentence' ? s.selectedSentenceId != null : ['who', 'reason', 'eta'].every((k) => s.slots?.[k] != null);
  const revealSend = s.phase === 'compose' && s.revealedTarget != null && slotsFull;
  const sayNow = (text) => speech.say(text, { force: true }); // 고른 조각·문장을 바로 읽어 줌 (M8 결과 검토 1-4)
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
    const t = setTimeout(() => { finished.current = true; onFinish?.(contactSummary(s)); }, 2400); // 마지막 안내가 끝까지 들리게
    return () => clearTimeout(t);
  }, [s.done]); // eslint-disable-line react-hooks/exhaustive-deps

  const tone = s.feedback?.kind === 'error' ? 'is-error' : s.feedback?.kind === 'incomplete' ? 'is-warn' : 'is-success';
  return (
    <main className="home-scene home-scene--contact">
      <p className="home-banner"><span>🏢 {company?.name} · {level === 'ga' ? '📱 회사 연락' : s.needsContact ? `⏰ ${late.minutes}분쯤 늦어요 (${late.reason})` : '✅ 늦지 않았어요'}{/* 가 수준은 지각 이유·시간을 숨김 — 스스로 떠올려 고르기 (선생님 결정 2026-12-06) */}</span></p>
      <section className="phone phone--chat" aria-label="휴대폰 메시지">
        <p className="phone__app">💬 메시지</p>
        {s.phase === 'pickContact' && (
          <div className="contact__list" data-spot="contact-list">
            {s.contacts.map((c) => (
              <button key={c.id} type="button"
                className={`contact__person ${s.needsContact && s.revealedTarget === c.id ? 'is-reveal' : ''} ${s.selectedContactId === c.id && c.id !== 'target' ? 'is-wrong' : ''}`}
                onClick={() => { if (c.id === 'target' && s.needsContact) sayNow(`${c.name}, ${c.role}`); /* 틀린 사람이면 바로 오답 안내가 나오므로 이름은 읽지 않음 (끊김 방지, 학생 검토 2026-12-09) */ dispatch({ type: 'SELECT_CONTACT', contactId: c.id }); }}>
                <b>{c.name}</b><span>{c.role}</span>
              </button>
            ))}
          </div>
        )}
        {s.phase === 'skipped' && <p className="contact__to">{s.needsContact ? '보낸 메시지가 없어요' : '✅ 연락하지 않아도 돼요'}</p>}
        {s.phase !== 'pickContact' && s.phase !== 'skipped' && (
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
            <p className="home-choices__q">📱 회사에 연락해야 할까요? 연락한다면 받을 사람을 골라요</p>
            <BigButton variant="ghost" ariaLabel="연락하지 않기" reveal={revealSkip} onPress={() => dispatch({ type: 'SKIP' })}>연락 안 해도 돼요</BigButton>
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
                      onClick={() => { sayNow(c.label); dispatch({ type: 'SELECT_SLOT', slot, value: c.id }); }}>{c.label}</button>
                  ))}
                </div>
              </div>
            ))}
            <BigButton ariaLabel="보내기" reveal={revealSend} onPress={() => dispatch({ type: 'SEND' })}>📤 보내기</BigButton>
          </>
        )}
        {s.phase === 'compose' && s.mode === 'sentence' && (
          <>
            <p className="home-choices__q">📝 보낼 문장을 골라요</p>
            {s.sentenceChoices.map((c) => (
              <button key={c.id} type="button" aria-pressed={s.selectedSentenceId === c.id}
                className={`contact__sentence ${s.selectedSentenceId === c.id ? 'is-on' : ''} ${s.revealedTarget === c.id ? 'is-reveal' : ''}`}
                onClick={() => { sayNow(c.text); dispatch({ type: 'SELECT_SENTENCE', sentenceId: c.id }); }}>{c.text}</button>
            ))}
            <BigButton ariaLabel="보내기" reveal={revealSend} onPress={() => dispatch({ type: 'SEND' })}>📤 보내기</BigButton>
          </>
        )}
        {s.phase === 'reply' && <BigButton ariaLabel="답장 확인" onPress={() => dispatch({ type: 'ACK' })}>답장 읽었어요</BigButton>}
      </section>
    </main>
  );
}
