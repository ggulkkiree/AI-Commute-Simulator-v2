import { useEffect } from 'react';
import { world } from '../../data/index.js';
import { feedbackFor, rewardPresets } from '../../data/feedback.js';
import { targetsOf } from '../../engine/practice.js';
import BigButton from '../../ui/BigButton.jsx';
import OpenWorldStamps from '../../ui/OpenWorldStamps.jsx';
import { useSpeech } from '../../ui/useSpeech.jsx';
import { avatarUrl } from '../../ui/avatarArt.js';
import './result.css';

// 학생 결과 화면 (M5 계획·결과 검토): 영역별 별(보상 표현은 데이터로: 별·출근 도장·배지), 잘한 점·다음에 볼 점
// - 화면 제목과 음성이 같은 문장 (다시 듣기는 상단 바)
// - 출근한 회사 이름으로 '출근 이야기'를 마무리
// - 숫자 점수는 보여 주지 않음 (선생님 화면에서 봄)
export default function ResultScreen({ record, history = [], avatar, onAgain, onHome }) {
  const speech = useSpeech();
  const reward = rewardPresets[world.rubric.reward?.kind] ?? rewardPresets.stars;
  const max = world.rubric.reward?.max ?? 3;
  const target = targetsOf(world.practice).find((t) => t.id === record.targetId);
  const maxLevel = target ? Math.max(...Object.keys(target.levels).map(Number)) : 3;
  const fb = feedbackFor({ ...record, maxLevel });
  const areas = world.rubric.areas.filter((a) => record.areaScores[a.id] !== undefined);
  const company = world.companies.find((c) => c.id === record.companyId);

  useEffect(() => {
    speech.say([fb.title, fb.good, fb.next].filter(Boolean).join(' '), { id: 'result.feedback' });
    return () => speech.stop?.(); // 버튼을 빨리 눌러도 다음 화면까지 음성이 겹치지 않게
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="result" data-testid="result-screen">
      {avatar && <img className="result__me" src={avatarUrl(avatar, 'work')} alt="" draggable="false" />}
      <div className="result__card">
      <p className="result__kicker">
        {target?.icon} {target?.name}{record.targetId === 'ORI' ? '' : ` · ${record.level}단계`}
        {company && record.targetId !== 'ORI' ? ` · 🏢 ${company.name}` : ''}
      </p>
      <h1 className="result__title">{fb.title}</h1>

      {areas.length > 0 && (
        <ul className="result__areas" aria-label={`영역별 ${reward.label}`}>
          {areas.map((a) => {
            const n = record.areaScores[a.id];
            return (
              <li key={a.id} aria-label={`${a.name} ${reward.label} ${max}개 중 ${n}개`}>
                <span className="result__area">{a.name}</span>
                <span className="result__marks" aria-hidden="true">
                  {Array.from({ length: max }, (_, i) => <span key={i} className={i < n ? 'is-on' : ''}>{i < n ? reward.on : reward.off}</span>)}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {record.roundScores?.length > 1 && (
        <p className="result__rounds" aria-label={`라운드별: ${record.roundScores.map((r) => `${r.round}번째 ${r.errorFree ? '실수 없음' : '다시 볼 점 있음'}`).join(', ')}`}>
          {record.roundScores.map((r) => <span key={r.round} className={r.errorFree ? 'is-ok' : 'is-retry'}>{r.round}번째 {r.errorFree ? '○' : '△'}</span>)}
        </p>
      )}

      {record.targetId === 'INT' && <OpenWorldStamps history={history} support={record.support} />}

      <div className="result__notes">
        {fb.good && <p className="result__good">👍 {fb.good}</p>}
        {fb.next && <p className="result__next">👀 {fb.next}</p>}
      </div>

      <div className="result__actions">
        <BigButton variant="ghost" ariaLabel="한 번 더 하기" onPress={onAgain}>한 번 더</BigButton>
        <BigButton ariaLabel="홈으로" onPress={onHome}>홈으로</BigButton>
      </div>
      </div>
    </main>
  );
}
