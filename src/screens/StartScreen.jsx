import AIHintCharacter from '../components/AIHintCharacter.jsx';
import IllustrationIcon from '../components/IllustrationIcon.jsx';
import SceneFrame from '../components/SceneFrame.jsx';
import { useGame } from '../context/GameContext.jsx';
import { imageAssets } from '../data/imageAssets.js';
import { getScreenHint } from '../data/hints.js';
import { SCREEN_IDS } from '../data/screenIds.js';

export default function StartScreen() {
  const { goToScreen } = useGame();

  return (
    <SceneFrame
      background={imageAssets.scenes.start}
      tone="sky"
      className="start-hero"
      testId="start-screen"
    >
      <button
        type="button"
        className="start-hero__teacher"
        onClick={() => goToScreen(SCREEN_IDS.teacherSettings)}
      >
        <IllustrationIcon
          name="gear"
          size="sm"
          decorative
          className="!border-0 !bg-transparent !p-0 !text-slate-700 !shadow-none"
        />
        <span>교사용</span>
      </button>

      <div className="start-hero__copy">
        <div className="start-hero__eyebrow">
          <IllustrationIcon
            name="sparkles"
            size="sm"
            decorative
            className="!border-0 !bg-transparent !p-0 !text-blue-600 !shadow-none"
          />
          <span>시간에 맞춰 출근하는 연습</span>
        </div>
        <h1>
          <span className="start-hero__title-ai">AI</span>{' '}
          <span className="start-hero__title-commute">출근</span>
          <strong>시뮬레이터</strong>
        </h1>
        <p>
          출근 계획을 세우고 준비해서
          <br />
          버스를 타고 본앤하이리까지 가 봐요!
        </p>
        <button
          type="button"
          className="start-hero__cta"
          onClick={() => goToScreen(SCREEN_IDS.studentSelect)}
        >
          <span className="start-hero__play" aria-hidden="true">
            ▶
          </span>
          출근 연습 시작하기
        </button>
      </div>

      <AIHintCharacter
        className="start-hero__ai-hotspot"
        message={getScreenHint('start')}
        tts
        imageVisible={false}
      />
    </SceneFrame>
  );
}
