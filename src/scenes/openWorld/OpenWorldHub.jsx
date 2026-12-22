import { josa } from '../../engine/korean.js';
import { avatarUrl } from '../../ui/avatarArt.js';
import { lazy, Suspense, useEffect, useState } from 'react';
import BigButton from '../../ui/BigButton.jsx';
import { JOB_TYPES, WAGE_YEAR, MIN_WAGE, TRAINING_JOBS, AFTERNOON_FROM, SETTLE_QUESTS, WORK_RULES, RANKS, CARD_RULES, BADGES } from '../../data/openWorld.js';
import { timeWords, withTraining, nextSkillGoal } from '../../engine/openWorld.js';
import { interviewMode } from '../../engine/interview.js';
import { canDepart } from '../../engine/workLife.js';
import { TOWN_PLACES, standPoint } from '../../engine/town.js';
import CityWorld from './CityWorld.jsx';
import { CITY_PLACES } from '../../engine/cityWorld.js';
import './openWorld.css';

// 도시 (2026-12-22): 떨어진 동네 5곳을 버스로 오감(CityWorld). 주소에 ?town3d = 블렌더 모형 마을(three.js는 그때만 불러옴), ?town2d 또는 그림을 못 읽으면 간단한 지도
const Town3D = lazy(() => import('./Town3D.jsx'));
const TOWN_3D = typeof location !== 'undefined' && new URLSearchParams(location.search).has('town3d');
const FLAT_TOWN = typeof location !== 'undefined' && new URLSearchParams(location.search).has('town2d');
let town3dFailed = false; // 한 번 안 되면 이번에는 그림 지도로

// 오픈월드 허브(동네 지도) + 오늘의 출근 퀘스트 카드 (OW2) + 우편함 취업 제안(OW3)
// - 지도에 오늘 갈 곳이 반짝임. 큰 버튼 = 오늘의 퀘스트 보기 → 확인하면 [출발 준비]
// - 퀘스트 카드: 어디로·몇 시·할 일. 오후 출근이면 주황 + 🌇 + "평소랑 달라요!" (선생님 확정: 학생이 스스로 확인)
// - 제안 카드 = 쉬운 근로 조건 카드(회사·하는 일·출근 시간·하루 근무·시급). 면접은 OW5에서 이 앞에
const PLACES = [
  { id: 'home', icon: '🏠', name: '우리 집', x: 14, y: 62 },
  { id: 'job-center', icon: '🏫', name: '햇살 취업센터', x: 42, y: 30 },
  { id: 'sunshine-bakery', icon: '🥐', name: '햇살 베이커리', x: 74, y: 22 },
  { id: 'blue-library', icon: '📚', name: '푸른 도서관', x: 62, y: 64 },
  { id: 'byeolbit-cafe', icon: '☕', name: '별빛 카페', x: 86, y: 56 },
  { id: 'green-logistics', icon: '🚚', name: '초록 물류', x: 30, y: 80 },
  { id: 'haessal-mart', icon: '🛒', name: '햇살 마트', x: 58, y: 16 },
  { id: 'pogeun-laundry', icon: '🧺', name: '포근 세탁소', x: 46, y: 80 },
  { id: 'banjjak-clean', icon: '🧹', name: '반짝 청소', x: 78, y: 84 },
];
const won = (n) => `${Number(n).toLocaleString('ko-KR')}원`;

export default function OpenWorldHub({ student, ow, quest: baseQuest, companies, say, onBack, onDepart, onAcceptOffer, onDeclineOffer, onChargeCard, onInterview, onTry, startPlaceId = null, reduceMotion = false, paused = false, initialNotice = null }) {
  const [view, setView] = useState('hub'); // 'hub' | 'quest' | 'mail' | 'offer' | 'card' | 'badges'
  const [checked, setChecked] = useState(false);
  const [notice, setNotice] = useState(initialNotice); // 허브로 돌아올 때 대신 읽을 말 (취업 축하·면접 결과)
  const ivMode = interviewMode(student.level); // 가=구두 면접, 나=직무 수행 평가, 다=면접 없이 (OW5)
  const [training, setTraining] = useState(baseQuest.trainingJobType ?? null); // 취업센터에서 오늘 배울 일 (학생이 고름, OW4)
  const [offerId, setOfferId] = useState(null);
  const [flat, setFlat] = useState(FLAT_TOWN || town3dFailed);
  const [nearId, setNearId] = useState(null); // 3D 마을에서 지금 앞에 서 있는 곳
  const [townAt, setTownAt] = useState(startPlaceId); // 다른 화면(퀘스트·우편함)을 보고 돌아오면 있던 곳에서
  const quest = training ? withTraining(baseQuest, training) : baseQuest;
  const placeName = (id, fallback) => companies.find((c) => c.id === id)?.name ?? fallback; // 선생님이 고친 회사 이름
  const myCompanyId = ow.job?.companyId ?? null;
  const offer = ow.offers.find((x) => x.id === offerId) ?? null;
  // 다 수준은 취업센터(훈련)까지만 — 우편함(취업 제안)을 보여 주지 않음 (선생님 결정 2026-12-09)
  const centerOnly = student.level === 'da';
  const hasMail = !centerOnly && ow.offers.length > 0;
  const transferMail = hasMail && ow.offers.every((x) => x.transfer);
  const rankName = ow.job ? RANKS.find((r) => r.rank === ow.job.rank)?.name ?? '' : '';
  const lowCard = ow.job && ow.cardBalance < CARD_RULES.fare * 2;

  function tryDepart() {
    const c = canDepart(ow, quest);
    if (!c.ok) { setNotice(`교통카드 잔액이 ${ow.cardBalance}원이에요. 출근하고 퇴근하려면 버스 요금 ${c.need}원이 있어야 해요. 저축으로 충전해요.`); setView('card'); return; }
    onDepart?.(quest);
  }
  function charge(amount) {
    const r = onChargeCard?.(amount);
    if (r?.ok) say?.(`${amount}원을 충전했어요. 교통카드 잔액은 ${ow.cardBalance + amount}원이에요.${r.questDone ? ' 퀘스트 완료! 교통카드 충전하기.' : ''}`, { force: true });
    else say?.('저축이 모자라서 충전할 수 없어요.', { force: true });
  }

  useEffect(() => {
    if (view === 'hub') {
      if (notice) { say?.(notice, { force: true }); setNotice(null); }
      else if (hasMail && !checked) say?.(transferMail ? '우편함에 다른 회사의 이직 제안이 왔어요. 궁금하면 우편함을 눌러 봐요.' : '우편함에 취업 제안이 왔어요! 우편함을 눌러 봐요.');
      else say?.(checked ? '오늘의 퀘스트를 확인했어요. 출발 준비를 눌러요.' : `오늘은 ${quest.day}일째예요. 오늘의 출근 퀘스트를 확인해요.`);
    }
    if (view === 'quest') sayQuest();
    if (view === 'card') { say?.(notice ?? `교통카드 잔액은 ${ow.cardBalance}원이에요. 회사 가는 날마다 버스 요금 ${CARD_RULES.fare}원이 빠져요. 저축은 ${ow.savings}원이에요.`, { force: true }); setNotice(null); }
    if (view === 'badges') say?.(`배지 ${ow.badges.filter((b) => BADGES.some((x) => x.id === b)).length}개를 모았어요. 모두 ${BADGES.length}개예요.`, { force: true });
    if (view === 'mail') say?.(ow.offers.length > 1 ? `취업 제안이 ${ow.offers.length}개 있어요. 하나씩 눌러서 조건을 비교해 봐요.` : '취업 제안이 1개 있어요. 눌러서 조건을 봐요.', { force: true });
    if (view === 'offer' && offer) {
      const co = companies.find((c) => c.id === offer.companyId);
      say?.(`${offer.transfer ? '이직 제안이에요. ' : ''}${co?.name ?? ''}에서 같이 일하자는 제안이 왔어요. ${co?.job ?? ''} 일이에요. 출근은 ${timeWords(offer.startTime)}, 시급은 ${offer.wage}원이에요.`, { force: true });
    }
  }, [view, offerId]); // eslint-disable-line react-hooks/exhaustive-deps

  function sayQuest() {
    const parts = [`오늘의 출근 퀘스트. ${quest.placeName}에 ${quest.timeText}까지 가요.`];
    if (quest.afternoon) parts.push('오늘은 오후 출근이에요. 시간을 꼭 확인해요.');
    if (quest.firstDay && quest.kind === 'work') parts.push('새 회사 첫 출근이에요.');
    if (quest.kind === 'center' && quest.trainingJobType) parts.push(`오늘 배울 일은 ${JOB_TYPES[quest.trainingJobType].name}. 다른 일을 배우고 싶으면 골라요.`);
    say?.(parts.join(' '), { force: true });
  }

  // 3D 마을에서 건물 앞에 섰을 때: 어떤 곳인지 말하고 카드 보여 주기 (집은 아래 큰 버튼으로 충분해서 카드 없음)
  function arriveAt(id) {
    setNearId(id);
    if (!id) return;
    const seen = townAt === id; // 돌아와서 같은 자리면 다시 읽지 않음
    setTownAt(id);
    if (seen || id === 'home') return;
    const co = companies.find((c) => c.id === id);
    const jt = Object.values(JOB_TYPES).find((x) => x.companyId === id);
    say?.(`${josa(co?.name, '이에요/예요')}. ${jt ? `${jt.name} 일을 해요.` : '여기서 일을 배워요.'}`, { force: true });
  }
  function learnHere(jobType) { setTraining(jobType); setView('quest'); }

  function pickTraining(k) {
    setTraining(k);
    const sk = ow.skills[k];
    const goal = nextSkillGoal(sk);
    say?.(`${JOB_TYPES[k].name}. 지금 레벨 ${sk?.level ?? 0}.${goal ? ` 레벨 ${goal.level}까지 ${goal.more ? `앞으로 ${goal.more}번` : '정확도를 조금 더 올려요'}.` : ' 최고 레벨이에요.'}`, { force: true });
  }

  if (view === 'quest') {
    const t = quest.kind === 'center' && quest.trainingJobType ? JOB_TYPES[quest.trainingJobType] : null;
    return (
      <main className={`ow-quest ${quest.afternoon ? 'is-pm' : 'is-am'}`} aria-label="오늘의 출근 퀘스트" data-testid="ow-quest">
        <p className="ow-quest__kicker">오늘의 출근 퀘스트 · {quest.day}일째</p>
        <h1 className="ow-quest__place">{quest.kind === 'center' ? '🏫' : '🏢'} {quest.placeName} <small>{t ? `오늘 배울 일: ${t.icon} ${t.name}` : quest.job}</small></h1>
        <div className="ow-quest__time" aria-label={`출근 시간 ${quest.timeText}`}>
          <span className="ow-quest__sun" aria-hidden="true">{quest.afternoon ? '🌇' : '☀️'}</span>
          <span>
            <b>{quest.timeText}</b>
            <small>{quest.startTime}까지</small>
          </span>
          {quest.afternoon && <span className="ow-quest__badge" data-testid="ow-pm-badge">오후 출근! 평소랑 달라요</span>}
        </div>
        {quest.firstDay && quest.kind === 'work' && <p className="ow-quest__note">🎉 새 회사 첫 출근이에요</p>}
        {quest.kind === 'center' && (
          <div className="ow-train" role="radiogroup" aria-label="오늘 배울 일 고르기" data-testid="ow-train">
            {TRAINING_JOBS.map((k) => {
              const jt = JOB_TYPES[k];
              const sk = ow.skills[k];
              const goal = nextSkillGoal(sk);
              const on = k === quest.trainingJobType;
              return (
                <button key={k} type="button" role="radio" aria-checked={on} className={`ow-train__opt ${on ? 'is-on' : ''}`}
                  aria-label={`${jt.name}, 레벨 ${sk?.level ?? 0}`} data-testid={`ow-train-${k}`} onClick={() => pickTraining(k)}>
                  <span className="ow-train__icon" aria-hidden="true">{jt.icon}</span>
                  <b>{jt.name}</b>
                  <small>Lv.{sk?.level ?? 0}{goal ? ` · Lv.${goal.level}까지 ${goal.more ? `${goal.more}번` : '정확도↑'}` : ' · 최고'}</small>
                </button>
              );
            })}
          </div>
        )}
        <ol className="ow-quest__todo" aria-label="오늘 할 일">
          {quest.todo.map((x) => <li key={x}>{x}</li>)}
        </ol>
        <div className="ow-quest__actions">
          <BigButton size="sub" variant="ghost" ariaLabel="퀘스트 다시 듣기" onPress={sayQuest}>🔊 다시 듣기</BigButton>
          <BigButton ariaLabel="퀘스트 확인했어요" data-testid="ow-quest-ok" onPress={() => { setChecked(true); setView('hub'); }}>확인했어요 ✓</BigButton>
        </div>
      </main>
    );
  }

  if (view === 'card') {
    return (
      <main className="ow-offer" aria-label="교통카드 충전" data-testid="ow-card">
        <p className="ow-quest__kicker">💳 교통카드</p>
        <h1 className="ow-quest__place">잔액 {won(ow.cardBalance)} <small>버스 요금 {won(CARD_RULES.fare)} · 회사 가는 날 출근·퇴근 두 번 빠져요</small></h1>
        <dl className="ow-offer__terms" aria-label="내 돈">
          <dt>🐷 저축</dt><dd><b>{won(ow.savings)}</b></dd>
          <dt>🚌 남은 버스</dt><dd>{Math.floor(ow.cardBalance / CARD_RULES.fare)}번 탈 수 있어요</dd>
        </dl>
        <div className="ow-card__units" role="group" aria-label="충전할 금액">
          {CARD_RULES.chargeUnits.map((a) => (
            <button key={a} type="button" className="ow-card__unit" disabled={ow.savings < a} data-testid={`ow-charge-${a}`}
              aria-label={`${a}원 충전하기${ow.savings < a ? ', 저축이 모자라요' : ''}`} onClick={() => charge(a)}>
              💳 {won(a)} 충전
            </button>
          ))}
        </div>
        {ow.savings < Math.min(...CARD_RULES.chargeUnits) && <p className="ow-quest__note">저축이 모이면 충전할 수 있어요. 취업센터 가는 날은 교통비를 지원해 줘요.</p>}
        <div className="ow-quest__actions">
          <BigButton size="sub" variant="ghost" ariaLabel="동네 지도로" onPress={() => setView('hub')}>← 지도</BigButton>
        </div>
      </main>
    );
  }

  if (view === 'badges') {
    return (
      <main className="ow-offer" aria-label="배지 도감" data-testid="ow-badges">
        <p className="ow-quest__kicker">🏅 배지 도감 · {ow.badges.filter((b) => BADGES.some((x) => x.id === b)).length} / {BADGES.length}</p>
        <h1 className="ow-quest__place">내가 모은 배지 <small>회사 생활을 하면 모여요</small></h1>
        <ul className="ow-badges">
          {BADGES.map((b) => {
            const got = ow.badges.includes(b.id);
            return (
              <li key={b.id} className={`ow-badge ${got ? 'is-got' : ''}`} aria-label={`${b.name}${got ? '' : ', 아직 못 받았어요'}: ${b.desc}`} data-testid={`ow-badge-${b.id}`}>
                <span className="ow-badge__icon" aria-hidden="true">{got ? b.icon : '❔'}</span>
                <b>{b.name}</b>
                <small>{b.desc}</small>
              </li>
            );
          })}
        </ul>
        <div className="ow-quest__actions">
          <BigButton size="sub" variant="ghost" ariaLabel="동네 지도로" onPress={() => setView('hub')}>← 지도</BigButton>
        </div>
      </main>
    );
  }

  if (view === 'mail' || (view === 'offer' && !offer)) {
    return (
      <main className="ow-offer" aria-label="우편함" data-testid="ow-mailbox">
        <p className="ow-quest__kicker">📮 우편함 · 취업 제안 {ow.offers.length}개</p>
        <h1 className="ow-quest__place">어디서 일할까요? <small>눌러서 조건을 봐요</small></h1>
        <ul className="ow-mail">
          {ow.offers.map((o) => {
            const jt = JOB_TYPES[o.jobType];
            const pm = o.startTime >= AFTERNOON_FROM;
            return (
              <li key={o.id}>
                <button type="button" className={`ow-mail__item ${pm ? 'is-pm' : ''}`} data-testid={`ow-mail-${o.companyId}`}
                  aria-label={`${placeName(o.companyId, '')}, ${jt?.name}, ${timeWords(o.startTime)} 출근, 시급 ${o.wage}원`}
                  onClick={() => { setOfferId(o.id); setView('offer'); }}>
                  <span className="ow-mail__icon" aria-hidden="true">{jt?.icon}</span>
                  <span className="ow-mail__main"><b>{placeName(o.companyId, '')}</b><small>{o.transfer ? '🔁 이직 제안 · ' : ''}{jt?.name}</small></span>
                  <span className="ow-mail__time">{pm ? '🌇' : '☀️'} {timeWords(o.startTime)}</span>
                  <span className="ow-mail__wage">{won(o.wage)}{o.wage > MIN_WAGE[WAGE_YEAR] && <small> +{won(o.wage - MIN_WAGE[WAGE_YEAR])}</small>}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="ow-quest__actions">
          <BigButton size="sub" variant="ghost" ariaLabel="동네 지도로" onPress={() => setView('hub')}>← 지도</BigButton>
        </div>
      </main>
    );
  }

  if (view === 'offer' && offer) {
    const co = companies.find((c) => c.id === offer.companyId);
    const jt = JOB_TYPES[offer.jobType];
    const pm = offer.startTime >= '12:00';
    return (
      <main className="ow-offer" aria-label="취업 제안" data-testid="ow-offer">
        <p className="ow-quest__kicker">{offer.transfer ? '🔁 이직 제안이 왔어요' : '📮 취업 제안이 왔어요'}</p>
        <h1 className="ow-quest__place">🏢 {co?.name} <small>{co?.job}</small></h1>
        {offer.transfer && ow.job && (
          <p className="ow-quest__note" data-testid="ow-transfer-note">
            지금: {placeName(ow.job.companyId, '')} {rankName} · 시급 {won(ow.job.wage)}. 옮기면 지금 회사를 그만두고 <b>수습</b>부터 다시 시작해요.
          </p>
        )}
        <dl className="ow-offer__terms" aria-label="근로 조건">
          <dt>하는 일</dt><dd>{jt?.icon} {jt?.name}</dd>
          <dt>출근 시간</dt><dd>{pm ? '🌇' : '☀️'} 날마다 <b>{timeWords(offer.startTime)}</b> ({offer.startTime})</dd>
          <dt>하루 일하는 시간</dt><dd>4시간</dd>
          <dt>시급</dt><dd><b>{won(offer.wage)}</b> <small>{WAGE_YEAR}년 최저임금 {won(MIN_WAGE[WAGE_YEAR])}</small></dd>
          <dt>받는 날</dt><dd>5일 일할 때마다 (주급)</dd>
        </dl>
        <div className="ow-quest__actions">
          <BigButton size="sub" variant="ghost" ariaLabel="다른 제안 보기" onPress={() => setView('mail')}>← 우편함</BigButton>
          {offer.transfer && (
            <BigButton size="sub" variant="ghost" ariaLabel="지금 회사에 있을래요" data-testid="ow-offer-decline" onPress={() => {
              onDeclineOffer?.(offer.id);
              setOfferId(null);
              setNotice('좋아요. 지금 회사에서 계속 일해요.');
              setView('hub');
            }}>지금 회사에 있을래요</BigButton>
          )}
          {ivMode === 'skip' ? (
            <BigButton ariaLabel="이 회사에서 일하기로 해요" data-testid="ow-offer-accept" onPress={() => {
              onAcceptOffer?.(offer.id);
              setNotice(`${offer.transfer ? '이직 배지를 받았어요. ' : ''}축하해요! 이제 ${co?.name}에서 일해요. 내일부터 ${timeWords(offer.startTime)}까지 출근해요. 오늘의 출근 퀘스트를 확인해요.`);
              setView('hub');
            }}>일하기로 해요 ✓</BigButton>
          ) : (
            <BigButton ariaLabel={ivMode === 'oral' ? '면접 보러 가기' : '직무 수행 평가 보러 가기'} data-testid="ow-offer-interview" onPress={() => onInterview?.(offer.id)}>
              📝 {ivMode === 'oral' ? '면접 보러 가기' : '일 해 보이러 가기'} ▶
            </BigButton>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="ow-hub" aria-label="오픈월드 동네 지도">
      <header className="ow-hub__top">
        <img src={avatarUrl(student.avatar, 'portrait')} alt="" className="ow-hub__face" />
        <div className="ow-hub__who">
          <b>{student.nickname}</b>
          <small data-testid="ow-who-job">{ow.job ? `${placeName(ow.job.companyId, '')} ${rankName}` : '일자리를 찾는 중'}</small>
        </div>
        <ul className="ow-hub__stats" aria-label="내 상태">
          <li>📅 {quest.day}일째</li>
          <li>🤝 신뢰도 {ow.trust}</li>
          <li>💰 저축 {won(ow.savings)}</li>
          {ow.job && <li>🧾 시급 {won(ow.job.wage)}</li>}
          <li className={lowCard ? 'ow-hub__strike is-warn' : ''} data-testid="ow-card-balance">💳 {won(ow.cardBalance)}</li>
          {ow.job && ow.strikes > 0 && <li className={`ow-hub__strike ${ow.strikes >= WORK_RULES.warnAt ? 'is-warn' : ''}`} data-testid="ow-strikes">⚠️ 지각 경고 {ow.strikes}/{WORK_RULES.fireAt}</li>}
        </ul>
        <BigButton size="sub" variant="ghost" ariaLabel="연습 화면으로" onPress={onBack}>← 연습</BigButton>
      </header>

      <section className={`ow-hub__map ${flat ? '' : 'is-3d'}`} aria-label="햇살시 지도">
        {!flat && !TOWN_3D && (
          <CityWorld avatar={student.avatar} level={student.level} targetId={quest.placeId} startId={townAt} reduceMotion={reduceMotion} paused={paused} say={say}
            places={TOWN_PLACES.map((p) => ({ id: p.id, icon: p.icon, name: placeName(p.id, p.name), mine: p.id === myCompanyId }))}
            onNear={arriveAt} onFail={() => { town3dFailed = true; setFlat(true); setNearId(null); }} />
        )}
        {!flat && TOWN_3D && (
          <Suspense fallback={<p className="ow-town__wait">마을을 불러와요…</p>}>
            <Town3D avatar={student.avatar} targetId={quest.placeId} reduceMotion={reduceMotion} paused={paused}
              startAt={standPoint(TOWN_PLACES.find((p) => p.id === townAt) ?? TOWN_PLACES[0])}
              places={TOWN_PLACES.map((p) => ({ id: p.id, icon: p.icon, name: placeName(p.id, p.name), mine: p.id === myCompanyId }))}
              onNear={arriveAt} onFail={() => { town3dFailed = true; setFlat(true); setNearId(null); }} />
          </Suspense>
        )}
        {!flat && nearId && nearId !== 'home' && (() => {
          const co = companies.find((c) => c.id === nearId);
          const [jobType, jt] = Object.entries(JOB_TYPES).find(([, x]) => x.companyId === nearId) ?? [];
          const here = centerOnly ? null : ow.offers.find((o) => o.companyId === nearId);
          return (
            <aside className={`ow-place-card ${!TOWN_3D && CITY_PLACES.find((p) => p.id === nearId)?.x < 330 ? 'is-aside' : ''}`} aria-label={co?.name} data-testid="ow-place-card">
              <b>{jt?.icon ?? '🏫'} {co?.name}</b>
              <span>{nearId === myCompanyId ? '내가 일하는 곳이에요' : jt ? `하는 일: ${jt.name}` : '일을 배우는 곳이에요'}</span>
              {here && <button type="button" className="is-main" data-testid="ow-place-offer" onClick={() => { setOfferId(here.id); setView('offer'); }}>📮 취업 제안 보기</button>}
              {jt && <button type="button" className={here ? '' : 'is-main'} data-testid="ow-place-try" onClick={() => onTry?.(nearId)}>🖐 일 해 보기</button>}
              {quest.kind === 'center' && !here && <button type="button" className={jt ? '' : 'is-main'} data-testid="ow-place-learn" onClick={() => learnHere(jobType ?? training)}>🏫 {jt ? '이 일 배우기' : '배울 일 고르기'}</button>}
            </aside>
          );
        })()}
        {flat && <svg className="ow-hub__roads" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M14 62 L42 30 L74 22 M42 30 L62 64 L86 56 M14 62 L30 80 L46 80 L62 64 L78 84" />
        </svg>}
        {flat && PLACES.map((p) => {
          const target = p.id === quest.placeId;
          const mine = p.id === myCompanyId;
          return (
            <div key={p.id} className={`ow-place ${target ? 'is-target' : ''} ${mine ? 'is-mine' : ''}`} style={{ left: `${p.x}%`, top: `${p.y}%` }}
              aria-label={`${placeName(p.id, p.name)}${target ? ' (오늘 갈 곳)' : ''}`}>
              <span className="ow-place__icon" aria-hidden="true">{p.icon}</span>
              <span className="ow-place__name">{placeName(p.id, p.name)}</span>
              {target && <span className="ow-place__flag">오늘 갈 곳</span>}
            </div>
          );
        })}
        {Object.keys(ow.quests).length > 0 && (() => {
          const active = SETTLE_QUESTS.find((s) => ow.quests[s.id] === 'active');
          const done = SETTLE_QUESTS.filter((s) => ow.quests[s.id] === 'done').length;
          const week = ow.job?.week?.length ?? 0;
          return (
            <aside className="ow-hub__quests" aria-label="정착 퀘스트" data-testid="ow-settle">
              <span className="ow-hub__qdone" aria-label={`정착 퀘스트 ${done}개 끝냄, 모두 ${SETTLE_QUESTS.length}개`}>
                {SETTLE_QUESTS.map((s) => <span key={s.id} aria-hidden="true" className={`is-${ow.quests[s.id] ?? 'pending'}`}>{s.icon}</span>)}
              </span>
              {active && <span className="ow-hub__qnow">지금 퀘스트: <b>{active.icon} {active.title}</b>{active.goal ? ` (${won(ow.savings)} / ${won(active.goal)})` : ''}</span>}
              {ow.job && <span className="ow-hub__qweek">💰 주급까지 {WORK_RULES.payEveryDays - week}일</span>}
            </aside>
          );
        })()}
      </section>



      <div className="ow-hub__actions">
        {hasMail && (
          <button type="button" className="ow-hub__mail" onClick={() => setView('mail')} aria-label={`우편함: 취업 제안 ${ow.offers.length}개`} data-testid="ow-mail">
            📮 우편함 <b>{ow.offers.length}</b>
          </button>
        )}
        <button type="button" className="ow-hub__mail ow-hub__mini" onClick={() => setView('card')} aria-label={`교통카드 충전, 잔액 ${ow.cardBalance}원`} data-testid="ow-card-open">💳 충전</button>
        <button type="button" className="ow-hub__mail ow-hub__mini" onClick={() => setView('badges')} aria-label="배지 도감" data-testid="ow-badges-open">🏅 배지</button>
        <BigButton size={checked ? 'sub' : undefined} variant={checked ? 'ghost' : undefined} ariaLabel={checked ? '오늘의 퀘스트 다시 보기' : '오늘의 출근 퀘스트 보기'} data-testid="ow-quest-open" onPress={() => setView('quest')}>
          {checked ? '📜 퀘스트 다시 보기' : '📜 오늘의 출근 퀘스트'}
        </BigButton>
        {checked && (
          <BigButton ariaLabel="출발 준비하기" data-testid="ow-depart" onPress={tryDepart}>🏠 출발 준비 ▶</BigButton>
        )}
      </div>
    </main>
  );
}

/** 하루 끝 정산 카드 (OW3): 도착 시각·조건 지켰는지·배운 것·신뢰도·새 제안 */
export function OwDayResult({ quest, result, offers = [], levelUp, trustBefore, trustAfter, payday = null, warning = null, fired = null, questsDone = [], newBadges = [], cardBalance = null, companies = [], say, onHub }) {
  // 하루 카드 → (주급날) 주급 카드 → (해고) 그만두게 된 카드 — 한 화면에 하나씩 (OW6)
  const steps = ['day', payday && 'pay', fired && 'fired'].filter(Boolean);
  const [step, setStep] = useState(0);
  const next = () => (step + 1 < steps.length ? setStep(step + 1) : onHub?.());
  const lastLabel = step + 1 < steps.length ? (steps[step + 1] === 'pay' ? '💰 주급 받으러 가기 ▶' : '다음 ▶') : '동네로 돌아가기 ▶';
  const hm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const t = quest.kind === 'center' && quest.trainingJobType ? JOB_TYPES[quest.trainingJobType] : null;
  const lt = levelUp ? JOB_TYPES[levelUp.jobType] : null;
  const offer = offers.length > 0;
  const offerText = offers.length > 1 ? `우편함에 취업 제안이 ${offers.length}개 왔어요!` : '우편함에 취업 제안이 왔어요!';
  const head = result.status === 'onTime' ? '✅ 시간에 맞게 도착했어요'
    : result.status === 'early' ? '⏰ 너무 일찍 도착했어요'
      : `⏰ ${result.lateMin}분 늦었어요`;
  const detail = result.status === 'early'
    ? `오늘은 ${quest.timeText}까지였어요. 아직 문이 열리지 않아 ${Math.floor(result.earlyMin / 60) ? `${Math.floor(result.earlyMin / 60)}시간 ` : ''}${result.earlyMin % 60 ? `${result.earlyMin % 60}분 ` : ''}기다렸어요. 다음에는 퀘스트 시간을 꼭 확인해요.`
    : result.status === 'late'
      ? (quest.kind === 'work' ? `늦은 만큼 일한 시간이 줄었어요. 오늘 일한 시간: ${result.workedHours}시간` : '다음에는 조금 더 일찍 나와요.')
      : '약속 시간을 잘 지켰어요.';
  const dTrust = trustAfter - trustBefore;
  const warnText = warning ? `지각 경고가 ${warning.strikes}번이에요. 한 번 더 늦으면 일을 그만두게 돼요.` : '';
  const dayQuests = payday ? [] : questsDone; // 주급날 끝난 퀘스트는 주급 카드에서
  // 퇴근길 (OW8): 탓하지 않고 무엇을 다음에 볼지
  const home = result.home ?? null;
  const homeText = !home ? ''
    : home.ok ? `🏠 퇴근길: 집 앞 정류장에서 잘 내렸어요${home.wrongSide ? ' (정류장은 한 번 더 골랐어요)' : ''}`
      : !home.rode ? '🏠 퇴근길: 버스를 타지 못했어요. 다음에는 내 버스 번호를 봐요'
        : home.wrongBoards ? '🏠 퇴근길: 다른 버스를 탔었어요. 다음에는 번호를 꼭 봐요'
          : (home.stopsFromTarget ?? 0) < 0 ? '🏠 퇴근길: 집 앞보다 먼저 내렸어요. 전광판의 이번 정류장을 봐요'
            : '🏠 퇴근길: 집 앞 정류장을 지나쳤어요. 전광판을 보고 하차벨을 눌러요';
  useEffect(() => {
    if (steps[step] !== 'day') return;
    say?.(`${head.replace(/^[^\s]+\s/, '')}. ${detail}${homeText ? ` ${homeText.replace(/^🏠 /, '')}.` : ''}${warnText ? ` ${warnText}` : ''}${levelUp ? ` ${lt?.name} 기술이 ${josa(`레벨 ${levelUp.level}`, '이/가')} 되었어요.` : ''}${offer ? ` ${offerText}` : ''}`, { force: true });
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps
  if (steps[step] === 'pay') return <PaydayCard payday={payday} questsDone={questsDone} newBadges={newBadges} say={say} onNext={next} nextLabel={lastLabel} />;
  if (steps[step] === 'fired') return <FiredCard fired={fired} companies={companies} say={say} onNext={next} />;
  return (
    <main className={`ow-quest ow-result is-${result.status}`} aria-label="오늘 하루 정산" data-testid="ow-result">
      <p className="ow-quest__kicker">{quest.day}일째 · {quest.placeName}</p>
      <h1 className="ow-quest__place">{head}</h1>
      <p className="ow-result__times">도착 <b>{hm(result.arrival)}</b> · 약속 <b>{quest.startTime}</b></p>
      <p className="ow-result__detail">{detail}</p>
      <ul className="ow-result__list">
        {t && <li>{t.icon} {t.name} 배우기 완료{result.workAcc != null ? ` · 정확도 ${result.workAcc}점` : ''}</li>}
        {quest.kind === 'work' && <li>🧾 오늘 일한 시간 {result.workedHours}시간{result.workAcc != null ? ` · 일 정확도 ${result.workAcc}점` : ''}</li>}
        {home && <li className={home.ok ? 'is-good' : 'is-warn'} data-testid="ow-result-home">{homeText}</li>}
        {quest.kind === 'work' && cardBalance != null && <li className={cardBalance < CARD_RULES.fare * 2 ? 'is-warn' : ''}>💳 버스 요금 {won(CARD_RULES.fare * (home?.rode ? 2 : 1))}{home?.rode ? ' (출근·퇴근)' : ''} · 카드 잔액 {won(cardBalance)}{cardBalance < CARD_RULES.fare * 2 ? ' — 충전해요!' : ''}</li>}
        {!payday && newBadges.map((id) => { const b = BADGES.find((x) => x.id === id); return b ? <li key={id} className="is-good">🏅 새 배지: {b.icon} {b.name}</li> : null; })}
        {levelUp && <li className="is-good">⭐ {lt?.icon} {lt?.name} 기술 Lv.{levelUp.level}!</li>}
        <li>🤝 신뢰도 {trustBefore} → <b>{trustAfter}</b> {dTrust > 0 ? `(+${dTrust})` : dTrust < 0 ? `(${dTrust})` : ''}</li>
        {offer && <li className="is-good" data-testid="ow-result-offers">📮 {offerText}</li>}
        {dayQuests.map((id) => { const s = SETTLE_QUESTS.find((x) => x.id === id); return s ? <li key={id} className="is-good">✅ 퀘스트 완료: {s.icon} {s.title}</li> : null; })}
      </ul>
      {warning && <p className="ow-result__warn" role="alert" data-testid="ow-result-warn">⚠️ 지각 경고 {warning.strikes}번 · 한 번 더 늦으면 일을 그만두게 돼요</p>}
      <BigButton ariaLabel={lastLabel.replace(/[▶💰]/g, '').trim()} data-testid="ow-result-ok" onPress={next}>{lastLabel}</BigButton>
    </main>
  );
}

/** 주급 카드 (OW6): 이번 주 일한 시간 × 시급 = 주급, 주간 평가, 다음 주 시급, 저축 */
function PaydayCard({ payday, questsDone, newBadges = [], say, onNext, nextLabel }) {
  const g = payday.grade;
  const dw = payday.wageAfter - payday.wageBefore;
  const wageLine = dw > 0 ? `다음 주부터 시급이 ${dw}원 올라요.` : dw < 0 ? `다음 주부터 시급이 ${-dw}원 내려가요.` : '다음 주 시급은 그대로예요.';
  const done = questsDone.map((id) => SETTLE_QUESTS.find((x) => x.id === id)).filter(Boolean);
  const got = newBadges.map((id) => BADGES.find((x) => x.id === id)).filter(Boolean);
  const promo = payday.promoted ? `축하해요! ${josa(payday.promoted.name, '이/가')} 되었어요. ` : '';
  useEffect(() => {
    say?.(`주급날이에요! 이번 주 ${payday.hours}시간 일해서 ${payday.pay}원을 받았어요. 주간 평가는 ${g.name}. ${promo}${wageLine}${done.length ? ` 퀘스트 완료: ${done.map((s) => s.title).join(', ')}.` : ''}`, { force: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <main className="ow-quest ow-result ow-pay is-onTime" aria-label="주급날" data-testid="ow-payday">
      <p className="ow-quest__kicker">💰 {payday.week}번째 주급날</p>
      <h1 className="ow-quest__place">{won(payday.pay)} <small>받았어요</small></h1>
      <p className="ow-pay__calc" aria-label={`${payday.hours}시간 곱하기 시급 ${payday.wageBefore}원`}>{payday.hours}시간 × {won(payday.wageBefore)}</p>
      <p className={`ow-pay__grade is-${g.id}`} data-testid="ow-pay-grade">{g.icon} 주간 평가 <b>{g.name}</b> <small>정시 {g.onTime}/{g.days}일 · 정확도 평균 {g.acc}점</small></p>
      {payday.promoted && <p className="ow-pay__promo" data-testid="ow-pay-promo">🎊 <b>{payday.promoted.name}</b>이 되었어요! <small>시급 +{won(RANKS.find((r) => r.rank === payday.promoted.rank)?.wageUp ?? 0)} (최저임금+1,000원까지)</small></p>}
      <ul className="ow-result__list">
        <li>{dw > 0 ? '📈' : dw < 0 ? '📉' : '➖'} {wageLine} <small>({won(payday.wageAfter)}, {WAGE_YEAR}년 최저임금 {won(MIN_WAGE[WAGE_YEAR])})</small></li>
        <li>🐷 저축 <b>{won(payday.savings)}</b></li>
        {payday.clean && <li className="is-good">⏰ 이번 주 지각 없음!</li>}
        {done.map((s) => <li key={s.id} className="is-good">✅ 퀘스트 완료: {s.icon} {s.title}</li>)}
        {got.map((b) => <li key={b.id} className="is-good">🏅 새 배지: {b.icon} {b.name}</li>)}
      </ul>
      <BigButton ariaLabel={nextLabel.replace(/[▶💰]/g, '').trim()} data-testid="ow-pay-ok" onPress={onNext}>{nextLabel}</BigButton>
    </main>
  );
}

/** 해고 카드 (OW6): 탓하지 않고, 왜 그랬는지와 다음에 할 일 (취업센터에서 다시 도전, 기술·저축은 그대로) */
function FiredCard({ fired, companies, say, onNext }) {
  const name = companies.find((c) => c.id === fired.companyId)?.name ?? '회사';
  useEffect(() => {
    say?.(`${name}에서 일을 그만두게 됐어요. 지각이 ${fired.strikes}번 있었어요. 괜찮아요. 배운 기술과 저축은 그대로예요. 내일부터 취업센터에서 다시 도전해요.`, { force: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <main className="ow-quest ow-result is-retry" aria-label="일을 그만두게 됐어요" data-testid="ow-fired">
      <p className="ow-quest__kicker">📄 {name}</p>
      <h1 className="ow-quest__place">일을 그만두게 됐어요</h1>
      <p className="ow-result__detail">지각이 <b>{fired.strikes}번</b> 있었어요. 회사는 약속한 시간에 오는 사람과 함께 일하고 싶어 해요.</p>
      <ul className="ow-result__list">
        <li>⭐ 배운 기술은 그대로예요</li>
        <li>🐷 모은 저축도 그대로예요</li>
        <li>🏫 내일부터 취업센터에서 다시 도전해요</li>
        <li>⏰ 다음에는 알람과 출발 시간을 꼭 확인해요</li>
      </ul>
      <BigButton ariaLabel="동네로 돌아가기" data-testid="ow-fired-ok" onPress={onNext}>동네로 돌아가기 ▶</BigButton>
    </main>
  );
}
