import { useEffect, useState } from 'react';
import BigButton from '../../ui/BigButton.jsx';
import './openWorld.css';

// 오픈월드 허브(동네 지도) + 오늘의 출근 퀘스트 카드 (OW2)
// - 지도에 오늘 갈 곳이 반짝임. 큰 버튼 = 오늘의 퀘스트 보기
// - 퀘스트 카드: 어디로·몇 시·할 일. 오후 출근이면 주황 + 🌇 + "평소랑 달라요!" (선생님 확정: 학생이 스스로 확인)
// - 출발(집 준비 → 출근)은 OW3에서 연결
const PLACES = [
  { id: 'home', icon: '🏠', name: '우리 집', x: 14, y: 62 },
  { id: 'job-center', icon: '🏫', name: '햇살 취업센터', x: 42, y: 30 },
  { id: 'sunshine-bakery', icon: '🥐', name: '햇살 베이커리', x: 74, y: 22 },
  { id: 'blue-library', icon: '📚', name: '푸른 도서관', x: 62, y: 64 },
  { id: 'byeolbit-cafe', icon: '☕', name: '별빛 카페', x: 86, y: 56 },
  { id: 'green-logistics', icon: '🚚', name: '초록 물류', x: 34, y: 78 },
];

export default function OpenWorldHub({ student, ow, quest, companies, say, onBack }) {
  const [view, setView] = useState('hub'); // 'hub' | 'quest'
  const [checked, setChecked] = useState(false);
  const placeName = (p) => companies.find((c) => c.id === p.id)?.name ?? p.name; // 선생님이 고친 회사 이름
  const myCompanyId = ow.job?.companyId ?? null;

  useEffect(() => {
    if (view === 'hub') say?.(checked ? '오늘의 퀘스트를 확인했어요.' : `${ow.day > 0 ? `${ow.day}일째` : '첫날'}이에요. 오늘의 출근 퀘스트를 확인해요.`);
    if (view === 'quest') sayQuest();
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  function sayQuest() {
    const parts = [`오늘의 출근 퀘스트. ${quest.placeName}에 ${quest.timeText}까지 가요.`];
    if (quest.afternoon) parts.push('오늘은 오후 출근이에요. 시간을 꼭 확인해요.');
    if (quest.firstDay && quest.kind === 'work') parts.push('새 회사 첫 출근이에요.');
    say?.(parts.join(' '), { force: true });
  }

  if (view === 'quest') {
    return (
      <main className={`ow-quest ${quest.afternoon ? 'is-pm' : 'is-am'}`} aria-label="오늘의 출근 퀘스트" data-testid="ow-quest">
        <p className="ow-quest__kicker">오늘의 출근 퀘스트 · {quest.day}일째</p>
        <h1 className="ow-quest__place">{quest.kind === 'center' ? '🏫' : '🏢'} {quest.placeName} <small>{quest.job}</small></h1>
        <div className="ow-quest__time" aria-label={`출근 시간 ${quest.timeText}`}>
          <span className="ow-quest__sun" aria-hidden="true">{quest.afternoon ? '🌇' : '☀️'}</span>
          <span>
            <b>{quest.timeText}</b>
            <small>{quest.startTime}까지</small>
          </span>
          {quest.afternoon && <span className="ow-quest__badge" data-testid="ow-pm-badge">오후 출근! 평소랑 달라요</span>}
        </div>
        {quest.firstDay && quest.kind === 'work' && <p className="ow-quest__note">🎉 새 회사 첫 출근이에요</p>}
        <ol className="ow-quest__todo" aria-label="오늘 할 일">
          {quest.todo.map((t) => <li key={t}>{t}</li>)}
        </ol>
        <div className="ow-quest__actions">
          <BigButton size="sub" variant="ghost" ariaLabel="퀘스트 다시 듣기" onPress={sayQuest}>🔊 다시 듣기</BigButton>
          <BigButton ariaLabel="퀘스트 확인했어요" data-testid="ow-quest-ok" onPress={() => { setChecked(true); setView('hub'); }}>확인했어요 ✓</BigButton>
        </div>
      </main>
    );
  }

  return (
    <main className="ow-hub" aria-label="오픈월드 동네 지도">
      <header className="ow-hub__top">
        <img src={`/images/characters/poses/${student.characterId}-portrait-v2.png`} alt="" className="ow-hub__face" />
        <div className="ow-hub__who">
          <b>{student.nickname}</b>
          <small>{ow.job ? `${placeName({ id: ow.job.companyId, name: ow.job.companyId })} 직원` : '일자리를 찾는 중'}</small>
        </div>
        <ul className="ow-hub__stats" aria-label="내 상태">
          <li>📅 {Math.max(1, ow.day)}일째</li>
          <li>🤝 신뢰도 {ow.trust}</li>
          <li>💰 저축 {ow.savings.toLocaleString('ko-KR')}원</li>
        </ul>
        <BigButton size="sub" variant="ghost" ariaLabel="연습 화면으로" onPress={onBack}>← 연습</BigButton>
      </header>

      <section className="ow-hub__map" aria-label="햇살시 지도">
        <svg className="ow-hub__roads" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M14 62 L42 30 L74 22 M42 30 L62 64 L86 56 M14 62 L34 78 L62 64" />
        </svg>
        {PLACES.map((p) => {
          const target = p.id === quest.placeId;
          const mine = p.id === myCompanyId;
          return (
            <div key={p.id} className={`ow-place ${target ? 'is-target' : ''} ${mine ? 'is-mine' : ''}`} style={{ left: `${p.x}%`, top: `${p.y}%` }}
              aria-label={`${placeName(p)}${target ? ' (오늘 갈 곳)' : ''}`}>
              <span className="ow-place__icon" aria-hidden="true">{p.icon}</span>
              <span className="ow-place__name">{placeName(p)}</span>
              {target && <span className="ow-place__flag">오늘 갈 곳</span>}
            </div>
          );
        })}
      </section>

      <div className="ow-hub__actions">
        <BigButton ariaLabel={checked ? '오늘의 퀘스트 다시 보기' : '오늘의 출근 퀘스트 보기'} data-testid="ow-quest-open" onPress={() => setView('quest')}>
          {checked ? '✓ 오늘의 퀘스트 다시 보기' : '📜 오늘의 출근 퀘스트'}
        </BigButton>
        {checked && <p className="ow-hub__soon">출발하기는 준비 중이에요.</p>}
      </div>
    </main>
  );
}
