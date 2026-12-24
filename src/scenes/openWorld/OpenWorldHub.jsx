import { josa } from '../../engine/korean.js';
import { avatarUrl } from '../../ui/avatarArt.js';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import BigButton from '../../ui/BigButton.jsx';
import { CardPic } from '../../ui/Haebot.jsx';
import { personUrl } from '../../ui/personPic.js';
import { JOB_TYPES, WAGE_YEAR, MIN_WAGE, TRAINING_JOBS, AFTERNOON_FROM, SETTLE_QUESTS, WORK_RULES, RANKS, CARD_RULES, BADGES } from '../../data/openWorld.js';
import { timeWords, hoursText, withTraining, nextSkillGoal } from '../../engine/openWorld.js';
import { interviewMode } from '../../engine/interview.js';
import { canDepart } from '../../engine/workLife.js';
import { TOWN_PLACES, standPoint } from '../../engine/town.js';
import CityWorld from './CityWorld.jsx';
import { CITY_PLACES } from '../../engine/cityWorld.js';
import { OwPage, Fact, PlacePic, TimePic, Hearts, Stars, accStars, Money, Icon, IconPic, Medal, won } from './OwKit.jsx';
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
// - 2026-12-24 (선생님 '글씨 줄이고 그림으로'): 화면마다 그림 칸 몇 개와 한두 낱말만. 칸을 누르면 뜻을 읽어 줌 (OwKit.jsx)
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
const BADGE_PIC = {
  first_job: <CardPic img="company" />, interview_perfect: <IconPic name="mic" />, first_pay: <Money bills={3} coins={2} />, clean_week: <CardPic img="alarm" />, week_great: <CardPic img="medal" />,
  card_charge: <CardPic img="buscard" />, save_goal: <IconPic name="piggy" />, rank_2: <CardPic img="idcard" />, rank_3: <CardPic img="work" />, job_change: <PlacePic id="job-center" />, commute_home: <PlacePic id="home" />,
};
const QUEST_PIC = { first_work: <CardPic img="company" />, clean_week: <CardPic img="alarm" />, first_pay: <Money bills={3} coins={2} />, save_goal: <IconPic name="piggy" />, card_charge: <CardPic img="buscard" />, commute_home: <PlacePic id="home" /> };

export default function OpenWorldHub({ student, ow, quest: baseQuest, companies, say, onBack, onDepart, onAcceptOffer, onDeclineOffer, onChargeCard, onInterview, onTry, startPlaceId = null, reduceMotion = false, paused = false, initialNotice = null, hintSignal = 0 }) {
  const [view, setView] = useState('hub'); // 'hub' | 'quest' | 'mail' | 'offer' | 'card' | 'badges'
  const [checked, setChecked] = useState(false);
  const [notice, setNotice] = useState(initialNotice); // 허브로 돌아올 때 대신 읽을 말 (취업 축하·면접 결과)
  const ivMode = interviewMode(student.level); // 가=구두 면접, 나=직무 수행 평가, 다=면접 없이 (OW5)
  const [training, setTraining] = useState(baseQuest.trainingJobType ?? null); // 취업센터에서 오늘 배울 일 (학생이 고름, OW4)
  const [offerId, setOfferId] = useState(null);
  const [flat, setFlat] = useState(FLAT_TOWN || town3dFailed);
  const [nearId, setNearId] = useState(null); // 3D 마을에서 지금 앞에 서 있는 곳
  const [townAt, setTownAt] = useState(startPlaceId); // 다른 화면(퀘스트·우편함)을 보고 돌아오면 있던 곳에서
  const [rodeTo, setRodeTo] = useState(null); // 버스를 타고 와서 정류장에 내린 동네 (아직 가게 앞까지 걷지 않음)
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
  const canCharge = ow.savings >= Math.min(...CARD_RULES.chargeUnits);

  // 힌트: 지금 누를 것을 말하고 그것이 반짝임. 정답이 따로 없는 고르기에서는 고를 수 있는 것이 모두 반짝임
  const [mailSeen, setMailSeen] = useState(false); // 편지를 열어 보고 왔으면 다음 할 일로
  const nextPress = hasMail && !checked && !mailSeen ? 'mail' : lowCard && canCharge ? 'card' : checked ? 'depart' : 'quest';
  const goLabel = ivMode === 'skip' ? '일할래요' : ivMode === 'oral' ? '면접 보러 가요' : '일 해 보러 가요';
  const spot = `${view}:${offerId}:${nextPress}`;
  const [lit, setLit] = useState(null);
  const glow = lit === spot;
  const lastHint = useRef(hintSignal);
  useEffect(() => {
    if (hintSignal === lastHint.current) return;
    lastHint.current = hintSignal;
    setLit(spot);
    const goBack = '화살표를 눌러서 돌아가요.';
    say?.({
      hub: { mail: "'우편함'을 눌러요.", card: "교통카드에 돈이 모자라요.\n'충전'을 눌러요.", quest: "'오늘 갈 곳'을 눌러요.", depart: "'출발해요'를 눌러요." }[nextPress],
      quest: quest.kind === 'center' ? "배울 일을 고르고 '좋아요'를 눌러요." : "'좋아요'를 눌러요.",
      mail: ow.offers.length > 1 ? '가고 싶은 곳을 하나 눌러요.' : '그림을 눌러 봐요.',
      offer: offer?.transfer ? '둘 중에 하나를 골라요.' : `'${goLabel}'를 눌러요.`,
      card: lowCard && canCharge ? '돈 그림을 눌러요.' : goBack,
      badges: goBack,
    }[view === 'offer' && !offer ? 'mail' : view], { force: true });
  }, [hintSignal]); // eslint-disable-line react-hooks/exhaustive-deps

  function tryDepart() {
    const c = canDepart(ow, quest);
    if (!c.ok) { setNotice('교통카드에 돈이 모자라요. 충전해요.'); setView('card'); return; }
    onDepart?.(quest);
  }
  function charge(amount) {
    const r = onChargeCard?.(amount);
    if (r?.ok) say?.(`${amount}원을 충전했어요.${r.questDone ? '\n퀘스트를 끝냈어요!' : ''}`, { force: true });
    else say?.('저축이 모자라서 충전할 수 없어요.', { force: true });
  }

  useEffect(() => {
    if (view === 'hub') {
      if (notice) { say?.(notice, { force: true }); setNotice(null); }
      else if (nextPress === 'mail') say?.(transferMail ? '다른 회사에서 편지가 왔어요. 우편함을 눌러 봐요.' : '우편함에 취업 제안이 왔어요! 우편함을 눌러 봐요.');
      else say?.(checked ? "이제 '출발해요'를 눌러요." : "'오늘 갈 곳'을 눌러 봐요.");
    }
    if (view === 'quest') sayQuest();
    if (view === 'card') { say?.(notice ?? `교통카드에 ${ow.cardBalance}원 있어요.${lowCard && canCharge ? '\n충전해요.' : ''}`, { force: true }); setNotice(null); }
    if (view === 'badges') say?.(`배지 ${ow.badges.filter((b) => BADGES.some((x) => x.id === b)).length}개를 모았어요. 모두 ${BADGES.length}개예요.`, { force: true });
    if (view === 'mail') setMailSeen(true);
    if (view === 'mail') say?.(ow.offers.length > 1 ? `제안이 ${ow.offers.length}개 있어요. 하나씩 눌러 비교해 봐요.` : '제안이 왔어요. 눌러 봐요.', { force: true });
    if (view === 'offer' && offer) {
      const co = companies.find((c) => c.id === offer.companyId);
      say?.(`${co?.name ?? ''}에서 같이 일하자고 해요.\n그림을 하나씩 눌러 봐요.`, { force: true });
    }
  }, [view, offerId]); // eslint-disable-line react-hooks/exhaustive-deps

  function sayQuest() {
    const parts = [`오늘은 ${quest.placeName}에 가요.`, `${quest.timeText}까지 가요.`];
    if (quest.afternoon) parts.push('오늘은 오후 출근이에요. 시간을 꼭 확인해요.');
    if (quest.firstDay && quest.kind === 'work') parts.push('새 회사 첫 출근이에요.');
    if (quest.kind === 'center' && quest.trainingJobType) parts.push(`오늘 배울 일은 ${josa(JOB_TYPES[quest.trainingJobType].name, '이에요/예요')}.`);
    say?.(parts.join('\n'), { force: true });
  }

  // 3D 마을에서 건물 앞에 섰을 때: 어떤 곳인지 말하고 카드 보여 주기 (집은 아래 큰 버튼으로 충분해서 카드 없음)
  function arriveAt(id) {
    setNearId(id);
    if (!id) return;
    const seen = townAt === id; // 돌아와서 같은 자리면 다시 읽지 않음
    setTownAt(id); setRodeTo(null);
    if (seen || id === 'home') return;
    const co = companies.find((c) => c.id === id);
    const jt = Object.values(JOB_TYPES).find((x) => x.companyId === id);
    say?.(`${josa(co?.name, '이에요/예요')}.\n${jt ? `${jt.name} 일을 해요.` : '여기서 일을 배워요.'}`, { force: true });
  }
  function learnHere(jobType) { setTraining(jobType); setView('quest'); }

  function pickTraining(k) {
    setTraining(k);
    const sk = ow.skills[k];
    const goal = nextSkillGoal(sk);
    say?.(`${JOB_TYPES[k].name}. 별 ${sk?.level ?? 0}개예요.${goal ? (goal.more ? `\n${goal.more}번 더 하면 별을 받아요.` : '\n조금 더 정확하게 하면 별을 받아요.') : ''}`, { force: true });
  }

  const toMap = () => setView('hub');

  if (view === 'quest') {
    const center = quest.kind === 'center';
    return (
      <OwPage at={quest.placeId} title="오늘 갈 곳" className={center ? 'owp--train' : 'owp--quest'} aria-label="오늘의 출근 퀘스트" data-testid="ow-quest" back={toMap}
        foot={<BigButton ariaLabel="퀘스트 확인했어요" data-testid="ow-quest-ok" reveal={glow} onPress={() => { setChecked(true); setView('hub'); }}>좋아요 ✓</BigButton>}>
        <div className="owp__row">
          <Fact pic={<PlacePic id={quest.placeId} />} label={quest.placeName} mark={quest.firstDay && !center ? 'star' : null} say={say} text={`오늘은 ${quest.placeName}에 가요.${quest.firstDay && !center ? ' 첫 출근이에요!' : ''}`} />
          <Fact pic={<TimePic time={quest.startTime} />} label={quest.timeText} tone={quest.afternoon ? 'pm' : ''} sub={quest.afternoon ? <em className="owp__pm" data-testid="ow-pm-badge">오후!</em> : null}
            say={say} text={`${quest.timeText}까지 가요.${quest.afternoon ? ' 오늘은 오후 출근이에요.' : ''}`} />
          {!center && <Fact pic={<CardPic img="work" />} label={quest.job} say={say} text={`${quest.job} 일을 해요.`} />}
        </div>
        {center && (
          <div className="owp__jobs" role="radiogroup" aria-label="오늘 배울 일 고르기" data-testid="ow-train">
            {TRAINING_JOBS.map((k) => {
              const jt = JOB_TYPES[k];
              const lv = ow.skills[k]?.level ?? 0;
              const on = k === quest.trainingJobType;
              return (
                <button key={k} type="button" role="radio" aria-checked={on} className={`owp__job ${on ? 'is-on' : ''}`}
                  aria-label={`${jt.name}, 별 ${lv}개`} data-testid={`ow-train-${k}`} onClick={() => pickTraining(k)}>
                  <PlacePic id={jt.companyId} /><b>{jt.name}</b><Stars n={lv} />
                  {on && <i className="owp__mark is-ok" aria-hidden="true">✓</i>}
                </button>
              );
            })}
          </div>
        )}
      </OwPage>
    );
  }

  if (view === 'card') {
    const rides = Math.floor(ow.cardBalance / CARD_RULES.fare);
    return (
      <OwPage title="교통카드" pic={<CardPic img="buscard" />} aria-label="교통카드 충전" data-testid="ow-card" back={toMap} backGlow={glow && !(lowCard && canCharge)}>
        <div className="owp__row is-top">
          <Fact pic={<CardPic img="buscard" />} label={won(ow.cardBalance)} tone={lowCard ? 'bad' : ''} say={say} text={`교통카드에 ${ow.cardBalance}원 있어요.`} />
          <Fact className="owp__rides" label={`${rides}번 타요`} pic={<span className="owp__buses" aria-hidden="true">{Array.from({ length: Math.min(8, rides) }, (_, i) => <CardPic key={i} img="bus" />)}{!rides && <CardPic img="bus" className="is-off" />}</span>}
            say={say} text={`버스를 ${rides}번 탈 수 있어요. 한 번에 ${CARD_RULES.fare}원이에요.`} />
          <Fact pic={<IconPic name="piggy" />} label={won(ow.savings)} say={say} text={`저축은 ${ow.savings}원이에요.`} />
        </div>
        <div className="owp__row" role="group" aria-label="충전할 금액">
          {CARD_RULES.chargeUnits.map((a) => (
            <button key={a} type="button" className={`owp__pay ${glow && lowCard && ow.savings >= a ? 'is-press' : ''}`} disabled={ow.savings < a} data-testid={`ow-charge-${a}`}
              aria-label={`${a}원 충전하기${ow.savings < a ? ', 저축이 모자라요' : ''}`} onClick={() => charge(a)}>
              <Money bills={a / 10000} /><Icon name="up" /><b>{a / 10000}만 원</b>
            </button>
          ))}
        </div>
      </OwPage>
    );
  }

  if (view === 'badges') {
    const n = ow.badges.filter((b) => BADGES.some((x) => x.id === b)).length;
    return (
      <OwPage title={`내 배지 ${n}개`} pic={<CardPic img="medal" />} aria-label="배지 도감" data-testid="ow-badges" back={toMap} backGlow={glow}>
        <ul className="owp__badges">
          {BADGES.map((b) => {
            const got = ow.badges.includes(b.id);
            return (
              <li key={b.id}>
                <button type="button" className={got ? 'is-got' : ''} aria-label={`${b.name}${got ? '' : ', 아직 못 받았어요'}: ${b.desc}`} data-testid={`ow-badge-${b.id}`}
                  onClick={() => say?.(got ? `${b.name}. ${b.desc}.` : `${b.name}. 아직이에요.`, { force: true })}>
                  <Medal got={got}>{BADGE_PIC[b.id]}</Medal><b>{b.name}</b>
                </button>
              </li>
            );
          })}
        </ul>
      </OwPage>
    );
  }

  if (view === 'mail' || (view === 'offer' && !offer)) {
    return (
      <OwPage title="어디서 일할까요?" pic={<IconPic name="mail" />} aria-label="우편함" data-testid="ow-mailbox" back={toMap}>
        <ul className="owp__row">
          {ow.offers.map((o) => {
            const jt = JOB_TYPES[o.jobType];
            const pm = o.startTime >= AFTERNOON_FROM;
            const more = o.wage - MIN_WAGE[WAGE_YEAR];
            return (
              <li key={o.id}>
                <button type="button" className={`owp__offer ${pm ? 'is-pm' : ''} ${glow ? 'is-press' : ''}`} data-testid={`ow-mail-${o.companyId}`}
                  aria-label={`${placeName(o.companyId, '')}, ${jt?.name}, ${timeWords(o.startTime)} 출근, 시급 ${o.wage}원`}
                  onClick={() => { setOfferId(o.id); setView('offer'); }}>
                  <PlacePic id={o.companyId} /><b>{placeName(o.companyId, '')}</b>
                  <span><TimePic time={o.startTime} />{timeWords(o.startTime)}</span>
                  <span><Money bills={1} coins={more > 0 ? 3 : 2} />{won(o.wage)}{more > 0 && <Icon name="up" />}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </OwPage>
    );
  }

  if (view === 'offer' && offer) {
    const co = companies.find((c) => c.id === offer.companyId);
    const jt = JOB_TYPES[offer.jobType];
    const pm = offer.startTime >= AFTERNOON_FROM;
    return (
      <OwPage at={offer.companyId} title={co?.name} aria-label="취업 제안" data-testid="ow-offer" back={() => setView('mail')} backLabel="다른 제안 보기"
        foot={<>
          {offer.transfer && (
            <BigButton size="sub" variant="ghost" ariaLabel="지금 회사에 있을래요" data-testid="ow-offer-decline" reveal={glow} onPress={() => {
              onDeclineOffer?.(offer.id);
              setOfferId(null);
              setNotice('좋아요. 지금 회사에서 계속 일해요.');
              setView('hub');
            }}>{ow.job && <PlacePic id={ow.job.companyId} />}그대로 있을래요</BigButton>
          )}
          {ivMode === 'skip' ? (
            <BigButton ariaLabel="이 회사에서 일하기로 해요" data-testid="ow-offer-accept" reveal={glow} onPress={() => {
              onAcceptOffer?.(offer.id);
              setNotice(`${offer.transfer ? '이직 배지를 받았어요. ' : ''}축하해요! 이제 ${co?.name}에서 일해요. 내일부터 ${timeWords(offer.startTime)}까지 출근해요. 오늘의 출근 퀘스트를 확인해요.`);
              setView('hub');
            }}>일할래요 ✓</BigButton>
          ) : (
            <BigButton ariaLabel={ivMode === 'oral' ? '면접 보러 가기' : '직무 수행 평가 보러 가기'} data-testid="ow-offer-interview" reveal={glow} onPress={() => onInterview?.(offer.id)}>
              <img className="owp__face" src={personUrl(co?.contactPersonId)} alt="" />{goLabel}
            </BigButton>
          )}
        </>}>
        {offer.transfer && ow.job && (
          <p className="owp__move" data-testid="ow-transfer-note" aria-label={`지금 ${placeName(ow.job.companyId, '')} ${rankName}, 시급 ${won(ow.job.wage)}. 옮기면 지금 회사를 그만두고 수습부터 다시 시작해요.`}>
            <PlacePic id={ow.job.companyId} /><Icon name="again" /><PlacePic id={offer.companyId} /> 옮기면 <b>처음부터</b> 다시 해요
          </p>
        )}
        <div className="owp__row" aria-label="근로 조건">
          <Fact pic={<PlacePic id={offer.companyId} />} label={jt?.name} say={say} text={`${jt?.name} 일을 해요.`} />
          <Fact pic={<TimePic time={offer.startTime} />} label={timeWords(offer.startTime)} tone={pm ? 'pm' : ''} say={say} text={`날마다 ${timeWords(offer.startTime)}까지 가요.`} />
          <Fact pic={<TimePic time={0} wedge={20} />} label="4시간" say={say} text="하루에 4시간 일해요." />
          <Fact pic={<Money bills={1} coins={2} />} label={won(offer.wage)} say={say} text={`한 시간에 ${offer.wage}원 받아요.`} />
          <Fact pic={<IconPic name="payday" />} label="5일마다" say={say} text="5일 일하면 돈을 받아요." />
        </div>
      </OwPage>
    );
  }

  return (
    <main className="ow-hub" aria-label="오픈월드 동네 지도">
      <header className="ow-hub__top">
        <BigButton size="sub" variant="ghost" ariaLabel="연습 화면으로" onPress={onBack}><Icon name="back" /></BigButton>
        <div className="ow-hub__who">
          <img src={avatarUrl(student.avatar, 'portrait')} alt="" className="ow-hub__face" />
          <span><b>{student.nickname}</b><small data-testid="ow-who-job">{ow.job ? `${placeName(ow.job.companyId, '')} ${rankName}` : '일자리 찾는 중'}</small></span>
        </div>
        <ul className="ow-hub__stats" aria-label="내 상태">
          <Stat say={say} text={`오늘은 ${quest.day}일째예요.`}><Icon name="calendar" /><b>{quest.day}일</b></Stat>
          <Stat say={say} text={`신뢰도는 하트 ${Math.round(ow.trust / 20)}개예요. 시간을 지키면 올라가요.`}><Hearts value={ow.trust} /></Stat>
          <Stat say={say} text={`저축은 ${ow.savings}원이에요.`}><Icon name="piggy" /><b>{won(ow.savings)}</b></Stat>
          <Stat say={say} text={`교통카드에 ${ow.cardBalance}원 있어요.${lowCard ? ' 충전해요.' : ''}`} warn={lowCard} data-testid="ow-card-balance"><CardPic img="buscard" /><b>{won(ow.cardBalance)}</b></Stat>
          {ow.job && ow.strikes > 0 && <Stat say={say} text={`지각 경고가 ${ow.strikes}번 있어요. ${WORK_RULES.fireAt}번이면 일을 그만두게 돼요.`} warn={ow.strikes >= WORK_RULES.warnAt} data-testid="ow-strikes"><Icon name="warn" /><Dots n={ow.strikes} max={WORK_RULES.fireAt} /></Stat>}
        </ul>
      </header>

      <section className={`ow-hub__map ${flat ? '' : 'is-3d'}`} aria-label="햇살시 지도">
        {!flat && !TOWN_3D && (
          <CityWorld avatar={student.avatar} level={student.level} targetId={quest.placeId} startId={townAt} rodeTo={rodeTo} onRide={setRodeTo} reduceMotion={reduceMotion} paused={paused} say={say}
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
              <b>{co?.name}</b>
              <span>{nearId === myCompanyId ? '내 회사' : jt ? jt.name : '일 배우는 곳'}</span>
              {here && <button type="button" className="is-main" data-testid="ow-place-offer" onClick={() => { setOfferId(here.id); setView('offer'); }}><IconPic name="mail" />편지 보기</button>}
              {jt && <button type="button" className={here ? '' : 'is-main'} data-testid="ow-place-try" onClick={() => onTry?.(nearId)}><CardPic img="work" />일 해 보기</button>}
              {quest.kind === 'center' && !here && <button type="button" className={jt ? '' : 'is-main'} data-testid="ow-place-learn" onClick={() => learnHere(jobType ?? training)}><PlacePic id="job-center" />{jt ? '이 일 배우기' : '배울 일 고르기'}</button>}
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
                {SETTLE_QUESTS.map((s) => <span key={s.id} aria-hidden="true" className={`is-${ow.quests[s.id] ?? 'pending'}`}>{QUEST_PIC[s.id]}</span>)}
              </span>
              {active && <button type="button" className="ow-hub__qnow" onClick={() => say?.(`지금 할 퀘스트예요. ${active.title}. ${active.desc}.`, { force: true })}><b>{active.title}</b>{active.goal ? <progress max={active.goal} value={Math.min(ow.savings, active.goal)} aria-label={`${won(ow.savings)} / ${won(active.goal)}`} /> : null}</button>}
              {ow.job && <span className="ow-hub__qweek" role="img" aria-label={`주급까지 ${WORK_RULES.payEveryDays - week}일`}><Money bills={2} /><Dots n={week} max={WORK_RULES.payEveryDays} good /></span>}
            </aside>
          );
        })()}
      </section>



      <div className="ow-hub__actions">
        {hasMail && (
          <button type="button" className={`ow-hub__pic ${nextPress === 'mail' ? 'is-call' : ''} ${glow && nextPress === 'mail' ? 'is-press' : ''}`} onClick={() => setView('mail')} aria-label={`우편함: 취업 제안 ${ow.offers.length}개`} data-testid="ow-mail"><IconPic name="mail" /><b>우편함</b><i>{ow.offers.length}</i></button>
        )}
        <button type="button" className={`ow-hub__pic ${lowCard && canCharge ? 'is-call' : ''} ${glow && nextPress === 'card' ? 'is-press' : ''}`} onClick={() => setView('card')} aria-label={`교통카드 충전, 잔액 ${ow.cardBalance}원`} data-testid="ow-card-open"><CardPic img="buscard" /><b>충전</b></button>
        <button type="button" className="ow-hub__pic" onClick={() => setView('badges')} aria-label="배지 도감" data-testid="ow-badges-open"><CardPic img="medal" /><b>배지</b></button>
        <BigButton size={checked ? 'sub' : undefined} variant={checked ? 'ghost' : undefined} ariaLabel={checked ? '오늘의 퀘스트 다시 보기' : '오늘의 출근 퀘스트 보기'} data-testid="ow-quest-open" reveal={glow && nextPress === 'quest'} onPress={() => setView('quest')}>
          <PlacePic id={quest.placeId} />{checked ? '다시 보기' : '오늘 갈 곳'}
        </BigButton>
        {checked && (
          <BigButton ariaLabel="출발 준비하기" data-testid="ow-depart" reveal={glow && nextPress === 'depart'} onPress={tryDepart}>출발해요 ▶</BigButton>
        )}
      </div>
    </main>
  );
}

/** 위쪽 상태 한 칸: 그림 + 숫자 (누르면 읽어 줌) */
const Stat = ({ say, text, warn = false, children, ...rest }) => <li><button type="button" className={warn ? 'is-warn' : ''} aria-label={text} onClick={() => say?.(text, { force: true })} {...rest}>{children}</button></li>;
const Dots = ({ n, max, good = false }) => <span className={`owp__dots ${good ? 'is-good' : ''}`} aria-hidden="true">{Array.from({ length: max }, (_, i) => <i key={i} className={i < n ? 'is-on' : ''} />)}</span>;
/** 새 소식 한 칸: 작은 그림 + 짧은 말 (누르면 읽어 줌) */
const News = ({ pic, children, text, say, ...rest }) => <li><button type="button" aria-label={text} onClick={() => say?.(text, { force: true })} {...rest}>{pic}<b>{children}</b></button></li>;

/** 하루 끝 정산 카드 (OW3): 도착 시각·조건 지켰는지·배운 것·신뢰도·새 제안 */
export function OwDayResult({ avatar, quest, result, offers = [], levelUp, trustBefore, trustAfter, payday = null, warning = null, fired = null, questsDone = [], newBadges = [], cardBalance = null, companies = [], say, onHub, hintSignal = 0 }) {
  // 하루 카드 → (그만두게 됨) 까닭 카드 → (주급날·마지막 날) 주급 카드 — 한 화면에 하나씩 (OW6)
  const steps = ['day', fired && 'fired', payday && 'pay'].filter(Boolean);
  const [step, setStep] = useState(0);
  const [lit, setLit] = useState(-1); // 힌트를 누름 → 이 카드의 큰 단추가 반짝
  const lastHint = useRef(hintSignal);
  useEffect(() => {
    if (hintSignal === lastHint.current) return;
    lastHint.current = hintSignal;
    setLit(step);
    say?.('반짝이는 단추를 눌러요.', { force: true });
  }, [hintSignal]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = () => (step + 1 < steps.length ? setStep(step + 1) : onHub?.());
  const lastLabel = step + 1 < steps.length ? (steps[step + 1] === 'pay' ? '주급 받으러 가기 ▶' : '다음 ▶') : '동네로 ▶';
  const hm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const t = quest.kind === 'center' && quest.trainingJobType ? JOB_TYPES[quest.trainingJobType] : null;
  const lt = levelUp ? JOB_TYPES[levelUp.jobType] : null;
  const offer = offers.length > 0;
  const offerText = offers.length > 1 ? `우편함에 취업 제안이 ${offers.length}개 왔어요!` : '우편함에 취업 제안이 왔어요!';
  const head = result.status === 'onTime' ? '시간에 맞게 도착했어요.'
    : result.status === 'early' ? '너무 일찍 도착했어요.'
      : `${result.lateMin}분 늦었어요.`;
  const detail = result.status === 'early'
    ? `오늘은 ${quest.timeText}까지였어요. 다음에는 시간을 꼭 확인해요.`
    : result.status === 'late'
      ? (quest.kind === 'work' && result.workedHours < (quest.workHours ?? 4) ? '늦은 만큼 일한 시간이 줄었어요.' : '다음에는 조금 더 일찍 나와요.')
      : '';
  const dTrust = trustAfter - trustBefore;
  const warnText = warning ? `지각이 ${warning.strikes}번이에요. 한 번 더 늦으면 일을 그만두게 돼요.\n내일은 일찍 나가요.` : '';
  const dayQuests = payday ? [] : questsDone; // 주급날 끝난 퀘스트는 주급 카드에서
  // 퇴근길 (OW8): 탓하지 않고 무엇을 다음에 볼지
  const home = result.home ?? null;
  const homeText = !home ? ''
    : home.ok ? `집 앞 정류장에서 잘 내렸어요.${home.wrongSide ? ' 정류장은 한 번 더 골랐어요.' : ''}`
      : !home.rode ? '버스를 타지 못했어요. 다음에는 내 버스 번호를 봐요.'
        : home.wrongBoards ? '다른 버스를 탔었어요. 다음에는 번호를 꼭 봐요.'
          : (home.stopsFromTarget ?? 0) < 0 ? '집 앞보다 먼저 내렸어요. 전광판의 이번 정류장을 봐요.'
            : '집 앞 정류장을 지나쳤어요. 전광판을 보고 하차벨을 눌러요.';
  useEffect(() => {
    if (steps[step] !== 'day') return;
    // 한 문장씩, 화면의 그림 칸을 누르면 들을 수 있는 것은 줄임
    say?.([head, detail, homeText, warnText, levelUp && `${lt?.name} 기술이 늘었어요!`, offer && offerText].filter(Boolean).join('\n'), { force: true });
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps
  if (steps[step] === 'pay') return <PaydayCard avatar={avatar} payday={payday} questsDone={questsDone} newBadges={newBadges} say={say} onNext={next} nextLabel={lastLabel} reveal={lit === step} />;
  if (steps[step] === 'fired') return <FiredCard fired={fired} companies={companies} say={say} onNext={next} nextLabel={lastLabel} reveal={lit === step} />;
  const low = cardBalance != null && cardBalance < CARD_RULES.fare * 2;
  const stars = result.workAcc != null && !(quest.kind === 'work' && !result.workedHours) ? accStars(result.workAcc) : null; // 너무 늦어서 일을 못 한 날에는 별 없음
  const news = [
    levelUp && <News key="lv" pic={<PlacePic id={lt?.companyId} />} say={say} text={`${lt?.name} 기술이 늘었어요! 이제 별 ${levelUp.level}개예요.`}>{lt?.name}<Icon name="up" /></News>, // 오늘 일한 별과 헷갈리지 않게 화살표로
    offer && <News key="offer" pic={<IconPic name="mail" />} say={say} text={offerText} data-testid="ow-result-offers">편지 {offers.length}개</News>,
    ...(payday ? [] : newBadges).map((id) => { const b = BADGES.find((x) => x.id === id); return b && <News key={id} pic={<Medal>{BADGE_PIC[id]}</Medal>} say={say} text={`새 배지를 받았어요. ${b.name}. ${b.desc}.`}>{b.name}</News>; }),
    ...dayQuests.map((id) => { const s = SETTLE_QUESTS.find((x) => x.id === id); return s && <News key={`q-${id}`} pic={QUEST_PIC[id]} say={say} text={`퀘스트를 끝냈어요. ${s.title}.`}>{s.title} ✓</News>; }),
  ].filter(Boolean);
  return (
    <OwPage at={quest.placeId} side tone={result.status} title={result.status === 'onTime' ? '딱 맞게 왔어요!' : result.status === 'early' ? '너무 일찍 왔어요' : result.lateMin >= 60 ? '많이 늦었어요' : '조금 늦었어요'} aria-label="오늘 하루 정산" data-testid="ow-result"
      before={avatar && <img className="owp__me" src={avatarUrl(avatar, 'work')} alt="" draggable="false" />}
      foot={<BigButton ariaLabel={lastLabel.replace(/[▶💰]/g, '').trim()} data-testid="ow-result-ok" reveal={lit === step} onPress={next}>{lastLabel}</BigButton>}>
      <div className="owp__row">
        <Fact pic={<TimePic time={result.arrival} />} label={hm(result.arrival)} mark={result.status === 'onTime' ? 'ok' : 'bad'} say={say} text={`${head} 약속은 ${quest.timeText}까지예요.`} />
        {t && <Fact pic={<PlacePic id={t.companyId} />} label={t.name} sub={stars && <Stars n={stars} />} say={say} text={`${t.name} 일을 배웠어요.${stars ? ` 별 ${stars}개예요.` : ''}`} />}
        {quest.kind === 'work' && <Fact pic={<PlacePic id={quest.placeId} />} label={hoursText(result.workedHours)} sub={stars && <Stars n={stars} />} say={say} text={`오늘 ${hoursText(result.workedHours)} 일했어요.${stars ? ` 별 ${stars}개예요.` : ''}`} />}
        {home && <Fact pic={<PlacePic id="home" />} label="집에 오기" mark={home.ok ? 'ok' : null} say={say} text={homeText} data-testid="ow-result-home" />}
        {quest.kind === 'work' && cardBalance != null && <Fact pic={<CardPic img="buscard" />} label={won(cardBalance)} tone={low ? 'bad' : ''} say={say} text={`교통카드에 ${cardBalance}원 있어요.${low ? ' 충전해요.' : ''}`} />}
        <Fact pic={<span className={`card-pic is-icon is-heart ${dTrust < 0 ? 'is-down' : ''}`}><Icon name="heart" />{dTrust !== 0 && <Icon name={dTrust > 0 ? 'up' : 'down'} className="owp__way" />}</span>} label={dTrust > 0 ? '올랐어요' : dTrust < 0 ? '내려갔어요' : '그대로'} sub={<Hearts value={trustAfter} />} say={say}
          text={dTrust > 0 ? '약속을 지켜서 신뢰도가 올랐어요.' : dTrust < 0 ? '늦어서 신뢰도가 내려갔어요.' : '신뢰도는 그대로예요.'} />
      </div>
      {news.length > 0 && <ul className="owp__news" aria-label="새 소식">{news}</ul>}
      {warning && <button type="button" className="owp__warn" aria-label={warnText} data-testid="ow-result-warn" onClick={() => say?.(warnText, { force: true })}><Dots n={warning.strikes} max={WORK_RULES.fireAt} /><b>내일은 일찍 나가요</b></button>}
    </OwPage>
  );
}

/** 주급 카드 (OW6): 이번 주 일한 시간 × 시급 = 주급, 주간 평가, 다음 주 시급, 저축 */
function PaydayCard({ avatar, payday, questsDone, newBadges = [], say, onNext, nextLabel, reveal = false }) {
  const g = payday.grade;
  const dw = payday.wageAfter - payday.wageBefore;
  const last = Boolean(payday.last); // 그만두는 날: 일한 만큼만 받고 다음 주 시급은 없음
  const title = last ? '마지막 주급이에요' : '주급날이에요!';
  const wageLine = last ? '' : dw > 0 ? `다음 주부터 시급이 ${dw}원 올라요.` : dw < 0 ? `다음 주부터 시급이 ${-dw}원 내려가요.` : '다음 주 시급은 그대로예요.';
  const done = questsDone.map((id) => SETTLE_QUESTS.find((x) => x.id === id)).filter(Boolean);
  const got = newBadges.map((id) => BADGES.find((x) => x.id === id)).filter(Boolean);
  const promo = payday.promoted ? `축하해요! ${josa(payday.promoted.name, '이/가')} 되었어요. ` : '';
  useEffect(() => {
    say?.([/[!?]$/.test(title) ? title : `${title}.`, `이번 주에 ${hoursText(payday.hours)} 일했어요.`, `모두 ${payday.pay}원을 받았어요.`, promo.trim(), wageLine].filter(Boolean).join('\n'), { force: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const gStars = { great: 3, good: 2, effort: 1 }[g.id] ?? 1;
  return (
    <OwPage side tone="onTime" title={title} pic={<Money bills={3} coins={2} />} aria-label="주급날" data-testid="ow-payday"
      before={avatar && <img className="owp__me" src={avatarUrl(avatar, 'work')} alt="" draggable="false" />}
      foot={<BigButton ariaLabel={nextLabel.replace(/[▶💰]/g, '').trim()} data-testid="ow-pay-ok" reveal={reveal} onPress={onNext}>{nextLabel}</BigButton>}>
      <div className="owp__row owp__sum" aria-label={`${hoursText(payday.hours)} 곱하기 시급 ${payday.wageBefore}원`}>
        <Fact pic={<CardPic img="work" />} className="is-calc" label={hoursText(payday.hours)} sub={<Dots n={g.days} max={g.days} good />} say={say} text={`이번 주에 ${hoursText(payday.hours)} 일했어요.`} />
        <b className="owp__op" aria-hidden="true">×</b>
        <Fact className="is-calc" pic={<Money bills={1} coins={2} />} label={won(payday.wageBefore)} say={say} text={`한 시간에 ${payday.wageBefore}원 받아요.`} />
        <b className="owp__op" aria-hidden="true">=</b>
        <Fact className="is-total" pic={<Money bills={6} coins={3} />} label={won(payday.pay)} say={say} text={`모두 ${payday.pay}원을 받았어요.`} />
      </div>
      <ul className="owp__news" aria-label="이번 주">
        <News pic={<Stars n={gStars} />} say={say} text={`주간 평가는 ${g.name}. ${g.days}일 가운데 ${g.onTime}일 제시간에 왔어요.`} data-testid="ow-pay-grade">{g.name}</News>
        {!last && <News pic={<Icon name={dw > 0 ? 'up' : dw < 0 ? 'down' : 'same'} />} say={say} text={wageLine}>{won(payday.wageAfter)}</News>}
        <News pic={<Icon name="piggy" />} say={say} text={`저축은 모두 ${payday.savings}원이에요.`}>{won(payday.savings)}</News>
        {payday.promoted && <News pic={<CardPic img="idcard" />} say={say} text={`${josa(payday.promoted.name, '이/가')} 되었어요!`} data-testid="ow-pay-promo">{payday.promoted.name}!</News>}
        {done.map((s) => <News key={s.id} pic={QUEST_PIC[s.id]} say={say} text={`퀘스트를 끝냈어요. ${s.title}.`}>{s.title} ✓</News>)}
        {got.map((b) => <News key={b.id} pic={<Medal>{BADGE_PIC[b.id]}</Medal>} say={say} text={`새 배지를 받았어요. ${b.name}. ${b.desc}.`}>{b.name}</News>)}
      </ul>
    </OwPage>
  );
}

/** 해고 카드 (OW6): 탓하지 않고, 왜 그랬는지와 다음에 할 일 (취업센터에서 다시 도전, 기술·저축은 그대로) */
function FiredCard({ fired, companies, say, onNext, nextLabel = '동네로 ▶', reveal = false }) {
  const name = companies.find((c) => c.id === fired.companyId)?.name ?? '회사';
  useEffect(() => {
    say?.(`${name} 일을 그만두게 됐어요.\n괜찮아요. 배운 기술과 저축은 그대로예요.\n내일부터 취업센터에서 다시 도전해요.`, { force: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <OwPage at={fired.companyId} tone="calm" title="일을 그만두게 됐어요" aria-label="일을 그만두게 됐어요" data-testid="ow-fired"
      foot={<BigButton ariaLabel={nextLabel.replace('▶', '').trim()} data-testid="ow-fired-ok" reveal={reveal} onPress={onNext}>{nextLabel}</BigButton>}>
      <div className="owp__row">
        <Fact pic={<CardPic img="alarm" />} label={`지각 ${fired.strikes}번`} sub={<Dots n={fired.strikes} max={WORK_RULES.fireAt} />} mark="bad" say={say} text={`지각이 ${fired.strikes}번 있었어요. 회사는 약속한 시간에 오는 사람과 일하고 싶어 해요.`} />
        <Fact pic={<CardPic img="medal" />} label="기술 그대로" mark="ok" say={say} text="배운 기술은 그대로예요." />
        <Fact pic={<IconPic name="piggy" />} label="저축 그대로" mark="ok" say={say} text="모은 저축도 그대로예요." />
        <Fact pic={<PlacePic id="job-center" />} label="다시 도전!" say={say} text="내일부터 취업센터에서 다시 도전해요." />
      </div>
    </OwPage>
  );
}
