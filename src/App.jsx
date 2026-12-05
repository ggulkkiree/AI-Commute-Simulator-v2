import { useState } from 'react';
import Stage from './ui/Stage.jsx';
import Hud from './ui/Hud.jsx';
import PauseOverlay from './ui/PauseOverlay.jsx';
import BigButton from './ui/BigButton.jsx';
import Subtitle from './ui/Subtitle.jsx';
import { SpeechProvider, useSpeech } from './ui/useSpeech.jsx';
import { guardInput } from './ui/inputGuard.js';

// v3 뼈대: 화면 전환은 라우터 없이 상태로 한다 (ARCHITECTURE.md).
// M2 진행 중: 무대·상단 바·잠시 쉬기·큰 버튼·음성/자막. 장면들은 이후 마일스톤에서 붙는다.
export default function App() {
  return (
    <SpeechProvider rate={1} volume={1} auto>
      <Shell />
    </SpeechProvider>
  );
}

function Shell() {
  const speech = useSpeech();
  const [screen, setScreen] = useState('start');
  const [paused, setPaused] = useState(false);

  const go = (next) => { guardInput(400); setScreen(next); };

  return (
    <Stage>
      {screen !== 'start' && (
        <Hud
          clock={8 * 60 + 40}
          startTime={8 * 60 + 30}
          targetTime={9 * 60 + 30}
          speaking={speech.speaking}
          onRepeat={speech.repeat}
          onHint={() => speech.say('힌트는 장면이 생기면 연결돼요.', { force: true })}
          onCard={() => speech.say('내 출근 카드는 다음 작업에서 연결돼요.', { force: true })}
          onPause={() => { speech.stop(); setPaused(true); }}
        />
      )}

      {screen === 'start' && (
        <main className="title-screen">
          <p className="title-screen__kicker">햇살시 출근 시뮬레이터</p>
          <h1 className="title-screen__title">출근 연습을 시작해요</h1>
          <p className="title-screen__body" style={{ marginBottom: '1.6em' }}>버튼을 누르면 소리가 함께 나와요.</p>
          <BigButton
            ariaLabel="시작하기"
            onPress={() => {
              // iOS: 이 동기 핸들러 안에서 음성·오디오 잠금 해제
              speech.unlock();
              go('demo');
              speech.say('안녕하세요. 오늘도 햇살 베이커리로 출근해요. 소리가 잘 들리는지 확인해 주세요.');
            }}
          >
            시작하기
          </BigButton>
        </main>
      )}

      {screen === 'demo' && (
        <main className="title-screen">
          <p className="title-screen__kicker">M2 공통 부품 확인</p>
          <h1 className="title-screen__title">소리가 들리나요?</h1>
          <div style={{ display: 'flex', gap: '1.25em', marginTop: '1.2em' }}>
            <BigButton variant="ghost" ariaLabel="안 들려요" onPress={() => speech.say('자막으로도 안내가 나와요. 선생님께 소리 설정을 확인해 달라고 말해요.', { force: true })}>
              안 들려요
            </BigButton>
            <BigButton ariaLabel="잘 들려요" onPress={() => speech.say('좋아요. 다음 작업에서 학생 선택 화면이 이어져요.')}>
              잘 들려요
            </BigButton>
          </div>
        </main>
      )}

      <Subtitle text={speech.lastText} speaking={speech.speaking} />

      <PauseOverlay
        open={paused}
        onResume={() => { guardInput(400); setPaused(false); }}
        onSwitchStudent={() => { setPaused(false); go('start'); }}
        onTeacher={() => { setPaused(false); speech.say('선생님 설정은 교사 잠금 작업에서 연결돼요.', { force: true }); }}
      />
    </Stage>
  );
}
