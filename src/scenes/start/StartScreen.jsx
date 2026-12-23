import BigButton from '../../ui/BigButton.jsx';
import Logo from '../../ui/Logo.jsx';
import { avatarUrl } from '../../ui/avatarArt.js';
import { paintVersion } from '../../ui/avatarPaint.js';
import { AVATAR_PRESETS } from '../../engine/avatar.js';
import './startScreen.css';

// 시그니처 첫 화면 (2026-12-23, 선생님 '진짜 앱처럼'): 햇살색 화면 → 로고가 톡톡 → 동네에 우리 반 캐릭터들이 모임
// - 움직임은 처음 한 번만. 버튼은 나오는 동안에도 누를 수 있음
// - 이름은 보여 주지 않고 꾸민 모습만
export default function StartScreen({ students, onStart }) {
  const looks = (students?.length ? students.map((s) => s.avatar) : AVATAR_PRESETS).slice(0, 6);
  return (
    <main className="start-sig">
      <div className="start-sig__sun" aria-hidden="true" />
      <div className="start-sig__people" aria-hidden="true">
        {paintVersion() > 0 && looks.map((a, i) => (
          <img key={i} src={avatarUrl(a, 'work')} alt="" draggable="false" style={{ '--i': i }} />
        ))}
      </div>
      <div className="start-sig__veil" aria-hidden="true" />
      <h1 className="start-sig__logo"><Logo /></h1>
      <div className="start-sig__go">
        <BigButton ariaLabel="시작하기" pressOn="click" disabled={!students} onPress={onStart}>시작하기</BigButton>
        <p>버튼을 누르면 소리가 함께 나와요.</p>
      </div>
    </main>
  );
}
