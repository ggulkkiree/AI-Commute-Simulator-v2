import { useState } from 'react';
import Stage from './ui/Stage.jsx';
import Hud from './ui/Hud.jsx';
import PauseOverlay from './ui/PauseOverlay.jsx';
import BigButton from './ui/BigButton.jsx';
import Subtitle from './ui/Subtitle.jsx';
import { SpeechProvider, useSpeech } from './ui/useSpeech.jsx';
import { guardInput } from './ui/inputGuard.js';
import CutScene from './ui/CutScene.jsx';
import Spotlight from './ui/Spotlight.jsx';
import Modal from './ui/Modal.jsx';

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
  const [cardOpen, setCardOpen] = useState(false);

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
          onCard={() => setCardOpen(true)}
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
            <BigButton ariaLabel="잘 들려요" onPress={() => { go('cut'); speech.say('좋아요. 정류장에 도착했어요.'); }}>
              잘 들려요
            </BigButton>
          </div>
        </main>
      )}

      {screen === 'cut' && (
        <CutScene
          bg="/images/scenes/bus-stop-clean-v1.png"
          bgPosition="8% 60%"
          character="/images/characters/poses/student01-standing-workwear-v2.png"
          tag="M2 부품 확인 · 캐릭터 컷"
          title="정류장에 도착했어요"
          body="다음 화면에서 눌러야 할 곳만 밝게 보여 줄게요."
          actionLabel="다음"
          onAction={() => { go('spot'); speech.say('밝게 보이는 버튼을 눌러 보세요.'); }}
        />
      )}

      {screen === 'spot' && (
        <>
          <main className="title-screen">
            <p className="title-screen__kicker">M2 부품 확인 · 스포트라이트</p>
            <div style={{ display: 'flex', gap: '1.25em', marginTop: '1em' }}>
              <BigButton variant="ghost" ariaLabel="보내요" onPress={() => speech.say('지금은 밝은 버튼만 누를 수 있어요.', { force: true })}>✋ 보내요</BigButton>
              <BigButton ariaLabel="타요" data-spot="board" onPress={() => { go('demo'); speech.say('잘했어요. 스포트라이트 확인 끝.'); }}>🚌 타요</BigButton>
            </div>
          </main>
          <Spotlight
            target='[data-spot="board"]'
            message="이 버튼을 눌러 버스를 타요."
            onOutsidePress={() => speech.say('밝게 보이는 버튼을 눌러 보세요.', { force: true })}
          />
        </>
      )}

      <Modal open={cardOpen} label="나의 출근 카드" onClose={() => setCardOpen(false)}>
        <p style={{ margin: 0, color: 'var(--brand-deep)', fontWeight: 800 }}>나의 출근 카드</p>
        <h2 style={{ margin: '.3em 0 .8em', fontSize: '2em' }}>햇살 베이커리</h2>
        <p style={{ fontSize: '1.25em', margin: 0 }}>200번 · 햇살마을 방향 / 우리 집 앞 정류장: 햇살아파트</p>
      </Modal>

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
