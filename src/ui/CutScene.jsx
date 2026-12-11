import BigButton from './BigButton.jsx';
import './cutscene.css';

// 캐릭터 컷 (기획서 9장 절충안: 전환·결과는 캐릭터가 보이는 그림 한 장)
// - 왼쪽: 만화 컷 패널(배경 + 캐릭터), 오른쪽: 짧은 제목·설명·다음 버튼
// - 성인 학습자 톤(해요체), 자막 영역(하단 13%)은 비워 둔다
// - 1인칭 장면과 바뀔 때는 짧은 페이드(reduce-motion이면 즉시)
export default function CutScene({
  bg, bgPosition = 'center', character, characterAlt = '나', characterStyle,
  tag, title, body, actionLabel, onAction, children, ariaLabel,
  panel = null, // 그림 대신 보여 줄 것 (예: 걷기 안내 카드의 실제 지도 미리보기)
}) {
  return (
    <section className="cut" aria-label={ariaLabel ?? (typeof title === 'string' ? title : undefined)}>
      <div className={`cut__panel ${panel ? 'cut__panel--custom' : ''}`}>
        {panel ?? <>
        <div className="cut__bg" style={{ backgroundImage: bg ? `url('${bg}')` : undefined, backgroundPosition: bgPosition }} />
        {character && <img className="cut__who" src={character} alt={characterAlt} style={characterStyle} draggable="false" />}
        </>}
      </div>
      <div className="cut__text">
        {tag && <span className="cut__tag">{tag}</span>}
        <h1 className="cut__title">{title}</h1>
        {body && <p className="cut__body">{body}</p>}
        {children}
        {actionLabel && (
          <div className="cut__action"><BigButton ariaLabel={actionLabel} onPress={onAction}>{actionLabel}</BigButton></div>
        )}
      </div>
    </section>
  );
}
