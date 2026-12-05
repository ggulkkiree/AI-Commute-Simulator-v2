import './subtitle.css';

// 자막 (M2 검토 반영): 무대 하단 고정 슬롯, 최대 2줄, 말하는 중 표시
// 장면 내용은 이 영역(무대 아래 약 13%)을 침범하지 않게 배치한다.
export default function Subtitle({ text, speaking = false }) {
  return (
    <div className="subtitle" aria-live="polite" aria-atomic="true">
      {text ? (
        <p className="subtitle__box">
          <span className={`subtitle__wave ${speaking ? 'subtitle__wave--on' : ''}`} aria-hidden="true">
            <i /><i /><i />
          </span>
          <span className="subtitle__text">{text}</span>
        </p>
      ) : null}
    </div>
  );
}
