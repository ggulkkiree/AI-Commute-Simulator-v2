import { useEffect } from 'react';
import { world } from '../../data/index.js';
import { feedbackFor, rewardPresets } from '../../data/feedback.js';
import { AREA_PIC, ownPic } from '../../data/briefing.js';
import { TURN_PIC } from '../../data/orientationCoach.js';
import { targetsOf } from '../../engine/practice.js';
import BigButton from '../../ui/BigButton.jsx';
import OpenWorldStamps from '../../ui/OpenWorldStamps.jsx';
import { BotSprite, CardPic } from '../../ui/Haebot.jsx';
import { useSpeech } from '../../ui/useSpeech.jsx';
import { avatarUrl } from '../../ui/avatarArt.js';
import { sfx } from '../../ui/sfx.js';
import './result.css';

// 학생 결과 화면 (선생님 2026-12-24 '글씨 줄이고 그림으로'): 오늘 해낸 일을 그림으로 돌아봄
// - 처음 배우기 = 내 차례마다 그림 한 장: 혼자 한 것 ★, 해봇과 같이 한 것 = 해봇 얼굴. 누르면 무엇이었는지 읽어 줌
// - 다른 연습 = 영역마다 그림 + 별(보상 표현은 데이터로). 글은 제목 한 줄, 잘한 점·다음에 볼 점은 말로 (다시 듣기는 상단 바)
// - 숫자 점수는 보여 주지 않음 (선생님 화면에서 봄). 종이 가루는 처음 배우기를 마쳤을 때와 실수 없이 해냈을 때만
const BITS = Array.from({ length: 28 }, (_, i) => ({
  '--x': `${(i * 37) % 100}%`, '--d': `${((i * 7) % 11) * .12}s`, '--r': `${(i * 83) % 360}deg`,
  '--c': ['#ff9d3a', '#2f7de1', '#27a35d', '#f2c230', '#e85d75'][i % 5], '--s': 0.8 + (i % 4) * 0.2,
}));

export default function ResultScreen({ record, history = [], avatar, onAgain, onHome, reveal = false }) {
  const speech = useSpeech();
  const reward = rewardPresets[world.rubric.reward?.kind] ?? rewardPresets.stars;
  const max = world.rubric.reward?.max ?? 3;
  const target = targetsOf(world.practice).find((t) => t.id === record.targetId);
  const maxLevel = target ? Math.max(...Object.keys(target.levels).map(Number)) : 3;
  const fb = feedbackFor({ ...record, maxLevel });
  const areas = world.rubric.areas.filter((a) => record.areaScores[a.id] !== undefined);
  const turns = record.targetId === 'ORI' ? (record.turns ?? []).filter((t) => TURN_PIC[t.id]) : [];
  const party = record.targetId === 'ORI' || record.errorFree || record.total === 100;
  const say = (text) => speech.say(text, { force: true });

  useEffect(() => { const t = setTimeout(() => sfx.play(party ? 'party' : 'star'), 180); return () => clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    speech.say([fb.title, fb.good, fb.next].filter(Boolean).map((x) => (/[.!?]$/.test(x) ? x : `${x}.`)).join('\n'));
    return () => speech.hush?.(); // 버튼을 빨리 눌러도 다음 화면까지 음성·자막이 남지 않게
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="result" data-testid="result-screen">
      {party && <div className="result__bits" aria-hidden="true">{BITS.map((style, i) => <i key={i} style={style} />)}</div>}
      <div className="result__bot"><BotSprite pose="cheer" /></div>
      {avatar && <img className="result__me" src={avatarUrl(avatar, 'work')} alt="" draggable="false" />}

      <div className="result__panel">
        <h1 className="result__title">{party && <CardPic img="medal" />}{fb.title}</h1>

        {turns.length > 0 && (
          <ul className={`result__turns ${turns.length > 8 ? 'is-many' : ''}`} aria-label="오늘 해낸 일">
            {turns.map((t, i) => {
              const alone = (t.help === 'alone' || t.help === 'cued') && !t.wrong;
              const text = `${t.skill}. ${!alone ? '같이 했어요.' : t.help === 'alone' ? '혼자 했어요!' : '해냈어요!'}`; // 볼 곳을 짚어 준 것은 '혼자'라고 하지 않음
              return (
                <li key={`${t.id}-${i}`} style={{ '--i': i }}>
                  <button type="button" className={alone ? 'is-alone' : ''} aria-label={text} onClick={() => say(text)}>
                    <CardPic img={TURN_PIC[t.id]} />
                    {alone ? <i className="result__star" aria-hidden="true">★</i> : <i className="result__with" aria-hidden="true"><BotSprite /></i>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {areas.length > 0 && (
          <ul className={`result__areas ${areas.length > 6 ? 'is-many is-7' : areas.length > 4 ? 'is-many' : ''}`} aria-label={`영역별 ${reward.label}`}>
            {areas.map((a, i) => {
              const n = record.areaScores[a.id];
              const [pic, short] = AREA_PIC[a.id] ?? ['ok', a.name];
              const text = `${a.name} ${reward.label} ${max}개 중 ${n}개`;
              return (
                <li key={a.id} style={{ '--i': i }}>
                  <button type="button" aria-label={text} onClick={() => say(`${short}, ${reward.label} ${n}개.`)}>
                    <CardPic img={ownPic(pic, record.companyId)} /><b>{short}</b>
                    <span className="result__marks" aria-hidden="true">
                      {Array.from({ length: max }, (_, k) => <span key={k} className={k < n ? 'is-on' : ''} style={{ '--k': k }}>{reward.on === '★' ? '★' : k < n ? reward.on : reward.off}</span>)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {record.roundScores?.length > 1 && (
          <ol className="result__rounds" aria-label={`라운드별: ${record.roundScores.map((r) => `${r.round}번째 ${r.errorFree ? '실수 없음' : '다시 볼 점 있음'}`).join(', ')}`}>
            {record.roundScores.map((r) => <li key={r.round} className={r.errorFree ? 'is-ok' : 'is-retry'}>{r.round}<i aria-hidden="true">{r.errorFree ? '✓' : '↻'}</i></li>)}
          </ol>
        )}

        {record.targetId === 'INT' && <OpenWorldStamps history={history} support={record.support} onSay={say} />}

        <div className="result__actions">
          <BigButton variant="ghost" ariaLabel="한 번 더 하기" onPress={onAgain}><Again />한 번 더</BigButton>
          <BigButton ariaLabel="홈으로" onPress={onHome} reveal={reveal}><House />홈으로</BigButton>
        </div>
      </div>
    </main>
  );
}

const Again = () => <svg className="result__icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.500-5.800M20 3v4.500h-4.500" fill="none" stroke="currentColor" strokeWidth="2.800" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const House = () => <svg className="result__icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.500 12 4l9 7.500M6 10v9.500h4.500V14h3v5.500H18V10" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" /></svg>;
