import { useState } from 'react';
import Stage from './ui/Stage.jsx';
import Hud from './ui/Hud.jsx';
import PauseOverlay from './ui/PauseOverlay.jsx';

// v3 뼈대: 화면 전환은 라우터 없이 상태로 한다 (ARCHITECTURE.md).
// M2 진행 중: 무대·상단 바·잠시 쉬기 화면까지. 장면들은 이후 마일스톤에서 붙는다.
export default function App() {
  const [paused, setPaused] = useState(false);
  const [notice, setNotice] = useState('');

  return (
    <Stage>
      <Hud
        clock={8 * 60 + 40}
        startTime={8 * 60 + 30}
        targetTime={9 * 60 + 30}
        onRepeat={() => setNotice('다시 듣기 (M2 음성 안내에서 연결)')}
        onHint={() => setNotice('힌트 (장면에서 연결)')}
        onCard={() => setNotice('내 카드 (M2 모달에서 연결)')}
        onPause={() => setPaused(true)}
      />
      <main className="title-screen">
        <p className="title-screen__kicker">햇살시 출근 시뮬레이터</p>
        <h1 className="title-screen__title">v3 준비 중</h1>
        <p className="title-screen__body">{notice || '기획서와 GOAL.md의 마일스톤 순서대로 만들고 있어요.'}</p>
      </main>
      <PauseOverlay
        open={paused}
        onResume={() => setPaused(false)}
        onSwitchStudent={() => { setPaused(false); setNotice('학생 바꾸기 (M2 학생 선택에서 연결)'); }}
        onTeacher={() => { setPaused(false); setNotice('선생님 설정 열림 (M2 교사 잠금에서 PIN 연결)'); }}
      />
    </Stage>
  );
}
