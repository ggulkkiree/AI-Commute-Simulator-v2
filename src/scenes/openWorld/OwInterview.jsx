import { josa } from '../../engine/korean.js';
import { useEffect, useReducer, useRef, useState } from 'react';
import BigButton from '../../ui/BigButton.jsx';
import { WorkScene } from '../work/WorkplaceScenes.jsx';
import { JOB_TYPES } from '../../data/openWorld.js';
import { timeWords } from '../../engine/openWorld.js';
import { createOralInterview, interviewReducer, interviewSummary, workAccuracy, SAMPLE_PASS, REPEAT_WAIT_SEC, ORAL_MAX, ORAL_PASS } from '../../engine/interview.js';
import './openWorld.css';

// 오픈월드 면접 (OW5) — 가=구두 면접, 나=직무 수행 평가(작업표본). 다는 면접 없이 바로 (허브에서 처리)
// 구두 면접 한 문항 (선생님 확정 2026-12-08): 면접관 질문 듣기 → 4개 보기 중 고르기 → 🎤 따라서 말해요(고른 대답을 크게 보여 줌) → 10초 뒤 [넘어가기]
// 아닌 답이면 면접관이 부드럽게 알려 주고 한 번 더 → 두 번째도 아니면 좋은 대답을 보여 주고 따라서 말해요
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
        ? `${company?.name} 면접이에요. ${josa(who, '이/가')} 질문해요. 잘 듣고, 알맞은 대답을 고른 다음, 소리 내어 따라서 말해요. 준비되면 '시작해요'를 눌러요.`
        : `${company?.name} 직무 수행 평가예요. ${jt?.name} 일을 직접 해서 보여 줘요. 준비되면 '시작해요'를 눌러요.`, { force: true });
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
            <li><span aria-hidden="true">👆</span> 알맞은 대답을 골라요</li>
            <li><span aria-hidden="true">🎤</span> 소리 내어 따라서 말해요</li>
          </ol>
        ) : (
          <p className="ow-result__detail">{josa(who, '이/가')} 보는 앞에서 <b>{jt?.name}</b> 일을 해 봐요. 취업센터에서 배운 대로 하면 돼요.</p>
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
      <OralRun key={try_} student={student} offer={offer} company={company} person={person} seed={`${seed}:t${try_}`} say={say} hintSignal={hintSignal} paused={paused}
        onEnd={(s, again) => { onRecord?.(interviewSummary(s)); if (again) { setTry((n) => n + 1); setStage('intro'); } else onExit?.(s.passed); }} />
    );
  }

  if (stage === 'run' && mode === 'sample') {
    return (
      <WorkScene key={try_} company={company} level={student.level} seed={`${seed}:sample:t${try_}`} rounds={2} hintSignal={hintSignal} paused={paused}
        onFinish={(sm) => { const acc = workAccuracy(sm); const passed = acc >= SAMPLE_PASS; setSample({ acc, passed }); onRecord?.({ mode: 'sample', passed, total: acc, work: sm }); setStage('end'); }} />
    );
  }

  // 작업표본 끝
  return (
    <SampleEnd offer={offer} company={company} sample={sample} say={say}
      onRetry={() => { setTry((n) => n + 1); setSample(null); setStage('intro'); }}
      onDone={() => onExit?.(sample.passed)} />
  );
}

function OralRun({ student, offer, company, person, seed, say, hintSignal = 0, paused = false, onEnd }) {
  const [s, dispatch] = useReducer(interviewReducer, null, () => createOralInterview({ offer, company, person, nickname: student.nickname, seed }));
  const [wrong, setWrong] = useState([]); // 이번 질문에서 고른 아닌 답 (흐리게)
  const q = s.questions[s.index];
  const who = person?.name ?? '면접관님';

  // "따라서 말해요" 뒤 [넘어가기]까지 남은 초 (잠깐 쉬기 중에는 멈추지 않아도 됨 — 학생이 말할 시간을 주는 것)
  const [wait, setWait] = useState(0);
  const timer = useRef(null);
  const [hints, setHints] = useState(0); // 이번 질문에서 힌트 누른 횟수 (2번째부터 맞는 대답 강조)
  useEffect(() => { setWrong([]); setHints(0); }, [s.index]);
  useEffect(() => { if (s.phase === 'repeat') setWait(REPEAT_WAIT_SEC); }, [s.phase, s.index]);
  // 잠시 쉬기 중에는 기다리는 시간도 멈춤 (학생 검토 2026-12-09)
  useEffect(() => {
    clearInterval(timer.current);
    if (s.phase !== 'repeat' || paused) return undefined;
    timer.current = setInterval(() => setWait((w) => (w <= 1 ? (clearInterval(timer.current), 0) : w - 1)), 1000);
    return () => clearInterval(timer.current);
  }, [s.phase, s.index, paused]);
  // 상단 [힌트]: 지금 단계에서 누를 것을 말함 (학생 검토 2026-12-09: 면접 중 힌트가 아무 일도 안 하던 문제)
  const lastHint = useRef(hintSignal);
  useEffect(() => {
    if (hintSignal === lastHint.current) return;
    lastHint.current = hintSignal;
    if (s.done) return;
    if (s.phase === 'listen') say?.("질문을 다 들으면 '다 들었어요'를 눌러요.", { force: true });
    else if (s.phase === 'pick' || s.phase === 'coach') {
      setHints((n) => n + 1);
      say?.(hints >= 1 ? '밝게 빛나는 대답을 눌러요.' : `${who}의 질문을 다시 봐요. 질문에 맞는 대답 하나를 눌러요.`, { force: true });
    } else if (s.phase === 'repeat') say?.(`화면의 대답을 소리 내어 말해요. ${s.said}`, { force: true });
  }, [hintSignal]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (s.done) {
      say?.(s.passed ? `면접이 끝났어요. ${who}: 함께 일해요! 합격이에요.` : '면접이 끝났어요. 아쉬워요. 한 번 더 연습하고 다시 도전해요.', { force: true });
      return;
    }
    if (s.phase === 'listen') say?.(`${q.prompt} 다 들으면 '다 들었어요'를 눌러요.`, { force: true });
    if (s.phase === 'pick') say?.('알맞은 대답을 골라요.', { force: true });
    if (s.phase === 'coach') say?.(`${s.coach} 한 번 더 골라 봐요.`, { force: true });
    if (s.phase === 'repeat') say?.(`${s.reveal ? `${s.coach} 좋은 대답은, ` : ''}${s.said} 따라서 말해요.`, { force: true });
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
        <p className="ow-result__times">면접 점수 <b>{s.total}점</b> / {ORAL_MAX}점 · 합격 {ORAL_PASS}점</p>
        <p className="ow-result__detail">
          {s.passed
            ? `${who}: "같이 일해요! ${timeWords(offer.startTime)}까지 출근해요."`
            : '떨어진 게 아니에요. 제안은 우편함에 그대로 있어요. 대답을 연습하고 다시 도전해요.'}
        </p>
        <p className="ow-iv__said is-bye" data-testid="ow-iv-bye"><small>👋 나가기 전에 따라서 말해요</small>“감사합니다. 안녕히 계세요.”</p>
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

      {(s.phase === 'pick' || s.phase === 'coach') && (
        <>
          <p className="ow-iv__hint">{s.phase === 'coach' ? '한 번 더 골라 봐요' : '알맞은 대답을 골라요'}</p>
          <ul className="ow-iv__opts">
            {q.options.map((o) => {
              const off = wrong.includes(o.id);
              return (
                <li key={o.id}>
                  <button type="button" className={`ow-iv__opt ${off ? 'is-off' : ''} ${hints >= 2 && o.ok ? 'is-reveal' : ''}`} disabled={off}
                    data-testid={`ow-iv-opt-${o.id}`} aria-label={o.text}
                    onClick={() => { if (!o.ok) setWrong((w) => [...w, o.id]); dispatch({ type: 'pick', optionId: o.id }); }}>
                    {o.text}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {s.phase === 'repeat' && (
        <div className="ow-iv__speak" data-testid="ow-iv-repeat">
          <p className="ow-iv__mic"><span aria-hidden="true">🎤</span> 소리 내어 <b>따라서 말해요</b></p>
          <p className={`ow-iv__said ${s.reveal ? 'is-reveal' : ''}`} data-testid="ow-iv-said">{s.reveal && <small>좋은 대답은</small>}“{s.said}”</p>
          <div className="ow-quest__actions">
            <BigButton size="sub" variant="ghost" ariaLabel="대답 다시 듣기" onPress={() => say?.(s.said, { force: true })}>🔊 다시 듣기</BigButton>
            {wait > 0
              ? <p className="ow-iv__wait" aria-live="polite" data-testid="ow-iv-wait">⏳ {wait}초 동안 따라 말해요</p>
              : <BigButton ariaLabel="다음으로 넘어가기" data-testid="ow-iv-next" onPress={() => dispatch({ type: 'next' })}>넘어가기 ▶</BigButton>}
          </div>
        </div>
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
      <p className="ow-result__times">정확도 <b>{sample.acc}점</b> / 100점 · 합격 {SAMPLE_PASS}점</p>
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
