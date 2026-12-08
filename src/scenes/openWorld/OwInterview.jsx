import { useEffect, useReducer, useState } from 'react';
import BigButton from '../../ui/BigButton.jsx';
import { WorkScene } from '../work/WorkplaceScenes.jsx';
import { JOB_TYPES } from '../../data/openWorld.js';
import { timeWords } from '../../engine/openWorld.js';
import { createOralInterview, interviewReducer, interviewSummary, workAccuracy, SAMPLE_PASS } from '../../engine/interview.js';
import './openWorld.css';

// 오픈월드 면접 (OW5) — 가=구두 면접, 나=직무 수행 평가(작업표본). 다는 면접 없이 바로 (허브에서 처리)
// 구두 면접 한 문항: 면접관 질문 듣기 → 🎤 소리 내어 대답하기 → 내가 한 말과 가장 비슷한 카드 고르기
// 아닌 답이면 면접관이 부드럽게 알려 주고 한 번 더 → 두 번째도 아니면 좋은 대답을 보여 주고 따라 말하기
// 떨어져도 제안은 그대로: "한 번 더 연습하고 다시 도전해요"
export default function OwInterview({ student, offer, company, person, mode, seed, say, hintSignal, paused, onRecord, onExit }) {
  const [try_, setTry] = useState(1);
  const [stage, setStage] = useState('intro'); // intro → run → end
  const [sample, setSample] = useState(null); // 작업표본 결과 { acc, passed }
  const jt = JOB_TYPES[offer.jobType];
  const who = person?.name ?? '면접관님';

  useEffect(() => {
    if (stage === 'intro') {
      say?.(mode === 'oral'
        ? `${company?.name} 면접이에요. ${who}이 질문해요. 잘 듣고, 소리 내어 대답한 다음, 내가 한 말과 가장 비슷한 카드를 골라요.`
        : `${company?.name} 직무 수행 평가예요. ${jt?.name} 일을 직접 해서 보여 줘요.`, { force: true });
    }
  }, [stage]); // eslint-disable-line react-hooks/exhaustive-deps

  if (stage === 'intro') {
    return (
      <main className="ow-offer ow-iv" aria-label="면접 안내" data-testid="ow-iv-intro">
        <p className="ow-quest__kicker">📝 {mode === 'oral' ? '면접' : '직무 수행 평가'}{try_ > 1 ? ` · ${try_}번째 도전` : ''}</p>
        <h1 className="ow-quest__place">🏢 {company?.name} <small>{jt?.icon} {jt?.name}</small></h1>
        {mode === 'oral' ? (
          <ol className="ow-iv__steps" aria-label="면접 순서">
            <li><span aria-hidden="true">👂</span> 질문을 잘 들어요</li>
            <li><span aria-hidden="true">🎤</span> 소리 내어 대답해요</li>
            <li><span aria-hidden="true">👆</span> 내가 한 말과 비슷한 카드를 골라요</li>
          </ol>
        ) : (
          <p className="ow-result__detail">{who}이 보는 앞에서 <b>{jt?.name}</b> 일을 해 봐요. 취업센터에서 배운 대로 하면 돼요.</p>
        )}
        <div className="ow-quest__actions">
          <BigButton size="sub" variant="ghost" ariaLabel="면접 그만두고 동네로" onPress={() => onExit?.(false, { cancelled: true })}>← 나중에</BigButton>
          <BigButton ariaLabel="면접 시작하기" data-testid="ow-iv-start" onPress={() => setStage('run')}>시작해요 ▶</BigButton>
        </div>
      </main>
    );
  }

  if (stage === 'run' && mode === 'oral') {
    return (
      <OralRun key={try_} student={student} offer={offer} company={company} person={person} seed={`${seed}:t${try_}`} say={say}
        onEnd={(s, again) => { onRecord?.(interviewSummary(s)); if (again) { setTry((n) => n + 1); setStage('intro'); } else onExit?.(s.passed); }} />
    );
  }

  if (stage === 'run' && mode === 'sample') {
    return (
      <WorkScene key={try_} company={company} level={student.level} seed={`${seed}:sample:t${try_}`} rounds={2} hintSignal={hintSignal} paused={paused}
        onFinish={(sm) => { const acc = workAccuracy(sm); const passed = acc >= SAMPLE_PASS; setSample({ acc, passed }); onRecord?.({ mode: 'sample', passed, total: acc }); setStage('end'); }} />
    );
  }

  // 작업표본 끝
  return (
    <SampleEnd offer={offer} company={company} sample={sample} say={say}
      onRetry={() => { setTry((n) => n + 1); setSample(null); setStage('intro'); }}
      onDone={() => onExit?.(sample.passed)} />
  );
}

function OralRun({ student, offer, company, person, seed, say, onEnd }) {
  const [s, dispatch] = useReducer(interviewReducer, null, () => createOralInterview({ offer, company, person, nickname: student.nickname, seed }));
  const [wrong, setWrong] = useState([]); // 이번 질문에서 고른 아닌 답 (흐리게)
  const q = s.questions[s.index];
  const who = person?.name ?? '면접관님';
  const goodOpt = q.options.find((o) => o.ok);

  useEffect(() => { setWrong([]); }, [s.index]);
  useEffect(() => {
    if (s.done) {
      say?.(s.passed ? `면접이 끝났어요. ${who}: 함께 일해요! 합격이에요.` : '면접이 끝났어요. 아쉬워요. 한 번 더 연습하고 다시 도전해요.', { force: true });
      return;
    }
    if (s.phase === 'listen') say?.(q.prompt, { force: true });
    if (s.phase === 'speak') say?.('이제 소리 내어 대답해요. 다 말하면 다 말했어요를 눌러요.', { force: true });
    if (s.phase === 'pick') say?.('내가 한 말과 가장 비슷한 것을 골라요.', { force: true });
    if (s.phase === 'coach') say?.(s.reveal ? `${s.coach} 좋은 대답은, ${goodOpt.text} 따라 말해 봐요.` : `${s.coach} 한 번 더 골라 봐요.`, { force: true });
  }, [s.index, s.phase, s.tries, s.done]); // eslint-disable-line react-hooks/exhaustive-deps

  if (s.done) {
    const firstTry = s.scores.filter((x) => x === 2).length;
    return (
      <main className={`ow-quest ow-result ${s.passed ? 'is-onTime' : 'is-retry'}`} aria-label="면접 결과" data-testid="ow-iv-end">
        <p className="ow-quest__kicker">📝 {company?.name} 면접</p>
        <h1 className="ow-quest__place">{s.passed ? '🎉 합격이에요!' : '🌱 한 번 더 연습해요'}</h1>
        <p className="ow-iv__stars" aria-label={`처음에 잘 대답한 질문 ${firstTry}개, 모두 ${s.questions.length}개`}>
          {s.scores.map((x, i) => <span key={i} aria-hidden="true">{x === 2 ? '⭐' : x === 1 ? '✨' : '▫️'}</span>)}
        </p>
        <p className="ow-result__detail">
          {s.passed
            ? `${who}: "같이 일해요! ${timeWords(offer.startTime)}까지 출근해요."`
            : '떨어진 게 아니에요. 제안은 우편함에 그대로 있어요. 대답을 연습하고 다시 도전해요.'}
        </p>
        <div className="ow-quest__actions">
          {!s.passed && <BigButton size="sub" variant="ghost" ariaLabel="지금 다시 도전하기" data-testid="ow-iv-retry" onPress={() => onEnd(s, true)}>🔁 다시 도전</BigButton>}
          <BigButton ariaLabel={s.passed ? '이 회사에서 일하기로 해요' : '동네로 돌아가기'} data-testid="ow-iv-done" onPress={() => onEnd(s, false)}>
            {s.passed ? '일하기로 해요 ✓' : '동네로 돌아가기 ▶'}
          </BigButton>
        </div>
      </main>
    );
  }

  return (
    <main className="ow-offer ow-iv" aria-label="구두 면접" data-testid="ow-iv">
      <p className="ow-quest__kicker">📝 {company?.name} 면접 · {s.index + 1}/{s.questions.length}</p>
      <div className="ow-iv__ask">
        <span className="ow-iv__face" aria-hidden="true">🧑‍💼</span>
        <p className="ow-iv__bubble" data-testid="ow-iv-q"><small>{who}</small>{s.phase === 'coach' ? s.coach : q.prompt}</p>
      </div>

      {s.phase === 'listen' && (
        <div className="ow-quest__actions">
          <BigButton size="sub" variant="ghost" ariaLabel="질문 다시 듣기" onPress={() => say?.(q.prompt, { force: true })}>🔊 다시 듣기</BigButton>
          <BigButton ariaLabel="질문을 다 들었어요" data-testid="ow-iv-heard" onPress={() => dispatch({ type: 'heard' })}>👂 다 들었어요</BigButton>
        </div>
      )}

      {s.phase === 'speak' && (
        <div className="ow-iv__speak" data-testid="ow-iv-speak">
          <p className="ow-iv__mic"><span aria-hidden="true">🎤</span> 이제 <b>소리 내어</b> 대답해요</p>
          <small>옆에서 들을 수 있게 또박또박 말해요</small>
          <div className="ow-quest__actions">
            <BigButton size="sub" variant="ghost" ariaLabel="질문 다시 듣기" onPress={() => say?.(q.prompt, { force: true })}>🔊 질문 다시</BigButton>
            <BigButton ariaLabel="다 말했어요" data-testid="ow-iv-spoke" onPress={() => dispatch({ type: 'spoke' })}>다 말했어요 ✓</BigButton>
          </div>
        </div>
      )}

      {(s.phase === 'pick' || s.phase === 'coach') && (
        <>
          <p className="ow-iv__hint">{s.reveal ? '좋은 대답을 따라 말해 봐요' : s.phase === 'coach' ? '한 번 더 골라 봐요' : '내가 한 말과 가장 비슷한 것을 골라요'}</p>
          <ul className="ow-iv__opts">
            {q.options.map((o) => {
              const off = wrong.includes(o.id);
              const show = s.reveal && o.ok;
              return (
                <li key={o.id}>
                  <button type="button" className={`ow-iv__opt ${off ? 'is-off' : ''} ${show ? 'is-good' : ''}`} disabled={off || s.reveal}
                    data-testid={`ow-iv-opt-${o.id}`} aria-label={o.text}
                    onClick={() => { if (!o.ok) setWrong((w) => [...w, o.id]); dispatch({ type: 'pick', optionId: o.id }); }}>
                    {show && <span aria-hidden="true">👍 </span>}{o.text}
                  </button>
                </li>
              );
            })}
          </ul>
          {s.reveal && (
            <div className="ow-quest__actions">
              <BigButton size="sub" variant="ghost" ariaLabel="좋은 대답 다시 듣기" onPress={() => say?.(goodOpt.text, { force: true })}>🔊 다시 듣기</BigButton>
              <BigButton ariaLabel="다음 질문으로" data-testid="ow-iv-next" onPress={() => dispatch({ type: 'next' })}>따라 말했어요 ▶</BigButton>
            </div>
          )}
        </>
      )}
    </main>
  );
}

function SampleEnd({ offer, company, sample, say, onRetry, onDone }) {
  useEffect(() => {
    say?.(sample.passed ? `정확도 ${sample.acc}점. 합격이에요! ${timeWords(offer.startTime)}까지 출근해요.` : `정확도 ${sample.acc}점. 아쉬워요. 취업센터에서 더 연습하고 다시 도전해요.`, { force: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <main className={`ow-quest ow-result ${sample.passed ? 'is-onTime' : 'is-retry'}`} aria-label="직무 수행 평가 결과" data-testid="ow-iv-end">
      <p className="ow-quest__kicker">📝 {company?.name} 직무 수행 평가</p>
      <h1 className="ow-quest__place">{sample.passed ? '🎉 합격이에요!' : '🌱 한 번 더 연습해요'}</h1>
      <p className="ow-result__times">정확도 <b>{sample.acc}점</b> · 합격 {SAMPLE_PASS}점</p>
      <p className="ow-result__detail">{sample.passed ? `${timeWords(offer.startTime)}까지 출근해요.` : '떨어진 게 아니에요. 제안은 우편함에 그대로 있어요.'}</p>
      <div className="ow-quest__actions">
        {!sample.passed && <BigButton size="sub" variant="ghost" ariaLabel="지금 다시 도전하기" data-testid="ow-iv-retry" onPress={onRetry}>🔁 다시 도전</BigButton>}
        <BigButton ariaLabel={sample.passed ? '이 회사에서 일하기로 해요' : '동네로 돌아가기'} data-testid="ow-iv-done" onPress={onDone}>
          {sample.passed ? '일하기로 해요 ✓' : '동네로 돌아가기 ▶'}
        </BigButton>
      </div>
    </main>
  );
}
