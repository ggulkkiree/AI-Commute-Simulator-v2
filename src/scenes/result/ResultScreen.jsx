import { useEffect } from 'react';
import { world } from '../../data/index.js';
import { feedbackFor, rewardPresets } from '../../data/feedback.js';
import { targetsOf } from '../../engine/practice.js';
import BigButton from '../../ui/BigButton.jsx';
import { useSpeech } from '../../ui/useSpeech.jsx';
import './result.css';

// 학생 결과 화면 (M5 계획·검토): 영역별 별(보상 표현은 데이터로: 별·출근 도장·배지), 잘한 점 1개·다음에 볼 점 1개, 마무리 한마디
// 숫자 점수는 크게 보여 주지 않음 (선생님 화면에서 봄)
export default function ResultScreen({ record, onAgain, onHome }) {
  const speech = useSpeech();
  const reward = rewardPresets[world.rubric.reward?.kind] ?? rewardPresets.stars;
  const max = world.rubric.reward?.max ?? 3;
  const target = targetsOf(world.practice).find((t) => t.id === record.targetId);
  const fb = feedbackFor(record);
  const areas = world.rubric.areas.filter((a) => record.areaScores[a.id] !== undefined);

  useEffect(() => {
    speech.say([fb.good, fb.next, fb.closing].filter(Boolean).join(' '), { id: 'result.feedback' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="result" data-testid="result-screen">
      <p className="result__kicker">{target?.icon} {target?.name}{record.targetId === 'ORI' ? '' : ` · ${record.level}단계`}</p>
      <h1 className="result__title">{record.errorFree ? '실수 없이 해냈어요!' : fb.closing}</h1>

      {areas.length > 0 && (
        <ul className="result__areas" aria-label={`영역별 ${reward.label}`}>
          {areas.map((a) => {
            const n = record.areaScores[a.id];
            return (
              <li key={a.id} aria-label={`${a.name} ${reward.label} ${n}개 중 ${max}개`}>
                <span className="result__area">{a.name}</span>
                <span className="result__marks" aria-hidden="true">
                  {Array.from({ length: max }, (_, i) => <span key={i} className={i < n ? 'is-on' : ''}>{i < n ? reward.on : reward.off}</span>)}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <div className="result__notes">
        {fb.good && <p className="result__good">👍 {fb.good}</p>}
        {fb.next && <p className="result__next">👀 {fb.next}</p>}
      </div>

      <div className="result__actions">
        <BigButton variant="ghost" ariaLabel="한 번 더 하기" onPress={onAgain}>한 번 더</BigButton>
        <BigButton ariaLabel="홈으로" onPress={onHome}>홈으로</BigButton>
      </div>
    </main>
  );
}
