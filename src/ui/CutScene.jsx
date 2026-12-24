import BigButton from './BigButton.jsx';
import { PictureSky } from './WeatherFall.jsx';
import './cutscene.css';

const URL0 = import.meta.env?.BASE_URL ?? '/';
const at = (path) => path.replace(/^\//, URL0); // 앱이 하위 주소에 놓여도 그림이 나오게

// 장면 사이 그림 (기획서 9장 절충안 → 2026-12-24 밝게 다시): 화면 가득한 그림 앞에 내가 서고, 아래 흰 판에 그림과 큰 버튼 하나
// - 글은 제목 한 줄(판 위 이름표)이면 충분하게. body는 꼭 필요할 때만
// - 자막 자리(아래 13%)는 비워 둠. 장면이 바뀔 때는 짧은 페이드(움직임 줄이기면 바로)
// - sky: 오늘 날씨 (비·눈이면 바깥 그림에 내리고, 버스 안 그림은 창밖에만)
// - over: 그림 위에 얹을 것 (방 창밖의 날씨)
// - backdrop: 그림 대신 화면 가득 보여 줄 것 (걷기 = 실제 지도, 잘못 탄 버스 = 낯선 버스 안)
export default function CutScene({
  bg, bgPosition = 'center', over = null, backdrop = null, character, characterAlt = '나', characterStyle,
  title, body, actionLabel, onAction, children, ariaLabel, className = '', sky = null, reveal = false,
}) {
  const atStop = !backdrop && bg?.includes('/stop-'); // 정류장 그림: 찻길이 아니라 왼쪽 인도에 섬
  return (
    <section className={`cut ${atStop ? 'is-stop' : ''} ${className}`} aria-label={ariaLabel ?? (typeof title === 'string' ? title : undefined)}>
      <div className="cut__bg">
        {!backdrop && bg && <img className="cut__pic" src={at(bg)} alt="" draggable="false" decoding="sync" style={{ objectPosition: bgPosition }} />}
        {backdrop ?? over ?? <PictureSky bg={bg} id={sky} />}
      </div>
      {character && <img className="cut__who" src={character} alt={characterAlt} style={characterStyle} draggable="false" />}
      <div className="cut__dock">
        <h1 className="cut__title">{title}</h1>
        {body && <p className="cut__body">{body}</p>}
        {children}
        {actionLabel && <BigButton className="cut__go" ariaLabel={actionLabel} reveal={reveal} onPress={onAction}>{actionLabel}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.500v17L20 12z" fill="currentColor" /></svg></BigButton>}
      </div>
    </section>
  );
}
