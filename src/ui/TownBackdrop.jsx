import './townBackdrop.css';

// 처음 화면들(시작·이름 고르기·이어서 하기·연습 홈·결과)의 배경: 우리 동네 그림 한 장 (2026-12-23)
// 화면이 바뀌면 카메라가 움직이듯 그림 자리만 옮김. view = start | select | resume | home | result
export default function TownBackdrop({ view }) {
  return (
    <div className={`town-back town-back--${view}`} aria-hidden="true">
      <img src={`${import.meta.env.BASE_URL}town/haessal-dong.webp`} alt="" draggable="false" decoding="sync" />
      <i />
    </div>
  );
}
