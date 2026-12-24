import { useState } from 'react';
import { world } from '../../data/index.js';
import { newSeed } from '../../engine/random.js';
import { createDailyQuest, acceptOffer, declineOffer, recordInterview, timeWords, normalizeOpenWorld } from '../../engine/openWorld.js';
import { chargeCard } from '../../engine/workLife.js';
import { interviewMode, workAccuracy, ORAL_MAX } from '../../engine/interview.js';
import OpenWorldHub, { OwDayResult } from './OpenWorldHub.jsx';
import OwInterview from './OwInterview.jsx';
import OwTry from './OwTry.jsx';

const companyOf = (id) => world.companies.find((c) => c.id === id);

/**
 * 오픈월드 화면: 마을(openWorld) · 일 해 보기(owTry) · 면접(owInterview) · 하루 정산(owResult)
 * go(화면) = 화면 바꾸기, change(고치는 함수) = 이 학생의 오픈월드 저장, logWork = 선생님이 보는 일 기록
 */
export default function WorldScreens({ screen, student, result, hintSignal, frozen, say, go, change, logWork, onHome, onDepart, onDayDone }) {
  const ow = student.openWorld;
  const [visit, setVisit] = useState(null);   // 면접 { offerId, seed } 또는 일 해 보기 { companyId, seed }
  const [at, setAt] = useState(null);         // 갔다 돌아오면 그 일터 앞에서
  const [notice, setNotice] = useState(null); // 마을로 돌아올 때 읽을 말 (면접 결과)
  const leave = (place) => { setNotice(null); setAt(place); };
  const back = (words) => { setNotice(words); setVisit(null); go('openWorld'); };

  if (screen === 'openWorld') {
    return (
      <OpenWorldHub
        key={student.id} student={student} ow={ow} hintSignal={hintSignal} companies={world.companies} say={say} startPlaceId={at} initialNotice={notice} paused={frozen}
        quest={createDailyQuest({ studentId: student.id, ow, companies: world.companies })}
        reduceMotion={Boolean(student.sensory.reduceMotion) || matchMedia('(prefers-reduced-motion: reduce)').matches}
        onBack={() => { leave(null); onHome(); }}
        onDepart={(quest) => { leave(null); onDepart(quest); }}
        onTry={(companyId) => { leave(companyId); setVisit({ companyId, seed: `${newSeed()}:try` }); go('owTry'); }}
        onInterview={(offerId) => { leave(ow.offers.find((x) => x.id === offerId)?.companyId ?? null); setVisit({ offerId, seed: `ow-${student.id}-d${ow.day}-iv-${offerId}` }); go('owInterview'); }}
        onAcceptOffer={(id) => change((o) => acceptOffer(o, id))}
        onDeclineOffer={(id) => change((o) => declineOffer(o, id))}
        onChargeCard={(amount) => { const r = chargeCard(normalizeOpenWorld(ow), amount); if (r.ok) change(() => r.ow); return r; }}
      />
    );
  }

  if (screen === 'owTry' && visit?.companyId) {
    const log = (summary, extra) => logWork({ where: 'try', companyId: visit.companyId, summary, ...extra });
    return (
      <OwTry student={student} company={companyOf(visit.companyId)} seed={visit.seed} hintSignal={hintSignal} paused={frozen}
        onDone={(sm) => { log(sm, { acc: workAccuracy(sm) }); back('잘했어요! 다른 일도 해 볼 수 있어요.'); }}
        onQuit={(sm) => { if (sm) log(sm, { done: false }); back('마을로 돌아왔어요.'); }} />
    );
  }

  if (screen === 'owInterview' && visit?.offerId) {
    const offer = ow.offers.find((x) => x.id === visit.offerId);
    if (!offer) return null;
    const company = companyOf(offer.companyId);
    return (
      <OwInterview student={student} offer={offer} company={company} person={world.people.find((x) => x.id === company?.contactPersonId)}
        mode={interviewMode(student.level)} seed={visit.seed} say={say} hintSignal={hintSignal} paused={frozen}
        onRecord={(r) => {
          change((o) => recordInterview(o, { companyId: offer.companyId, mode: r.mode, passed: r.passed, total: r.total }));
          logWork({ where: 'interview', companyId: offer.companyId, summary: r.work, acc: r.mode === 'oral' ? Math.round((r.total / ORAL_MAX) * 100) : r.total });
        }}
        onExit={(passed, opt) => {
          if (passed) {
            change((o) => acceptOffer(o, offer.id));
            back(`${offer.transfer ? '이직 배지를 받았어요. ' : ''}축하해요! 이제 ${company?.name}에서 일해요. 내일부터 ${timeWords(offer.startTime)}까지 출근해요. 오늘의 출근 퀘스트를 확인해요.`);
          } else back(opt?.cancelled ? null : '제안은 우편함에 그대로 있어요. 연습하고 다시 도전해요. 오늘의 출근 퀘스트를 확인해요.');
        }} />
    );
  }

  if (screen === 'owResult' && result) {
    return <OwDayResult {...result} avatar={student.avatar} companies={world.companies} say={say} hintSignal={hintSignal} onHub={() => { leave(null); onDayDone(); }} />;
  }
  return null;
}
