import TurnCards from '../../ui/TurnCards.jsx';
import { Standing, Walking } from './SignalWidget.jsx';
import WeatherFall from '../../ui/WeatherFall.jsx';
import './crossingView.css';

// 횡단보도 앞에 선 1인칭 화면 (선생님 2026-12-24: '한 장면 한 장면에 녹여내서', '턴제 느낌으로')
// 지도에서 횡단보도에 닿으면 이 화면으로 바뀌어 [기다려요] / [건너요]를 고름. 판단·기록은 WalkScene
// - 빨간불에는 차가 지나가고, 초록불에는 차가 정지선에 서 있음 → 왜 기다리는지 눈으로 봄
// - 건너면 앞으로 걸어 나감
const URL0 = import.meta.env.BASE_URL;
const CARS = [['near', 0, 0], ['far', .7, 1], ['near', 1.9, 2], ['far', 2.6, 0]]; // [차선, 늦게 오는 초, 색]

export default function CrossingView({ phase = 'red', remain = null, ask = false, askKey = '', walking = false, still = false, colored = false, sky = null, help = 0, onPick }) {
  const go = phase !== 'red';
  return (
    <section className={`crossing is-${phase} ${walking ? 'is-walking' : ''} ${still ? 'is-still' : ''}`} aria-label="횡단보도 앞">
      <div className="crossing__view">
        <img className="crossing__bg" src={`${URL0}images/scenes/v4/crossing.webp`} alt="" draggable="false" />
        <WeatherFall id={sky} part="tint" />
        <span className="crossing__light" role="status" aria-label={go ? (phase === 'flash' ? '초록불이 깜빡여요' : '초록불') : '빨간불'} data-spot="walk-signal">
          <span className={`crossing__lamp is-red ${go ? '' : 'is-on'}`}><Standing /></span>
          <span className={`crossing__lamp is-green ${go ? 'is-on' : ''}`}><Walking />{go && remain != null && <b>{remain}</b>}</span>
        </span>
        {!go && CARS.map(([lane, late, tint], i) => (
          <img key={i} className={`crossing__car is-${lane}`} style={{ animationDelay: `${late}s` }} src={`${URL0}images/scenes/v4/car-${tint}.webp`} alt="" draggable="false" />
        ))}
        {go && <img className="crossing__car is-near is-stopped" src={`${URL0}images/scenes/v4/car-1.webp`} alt="" draggable="false" />}
      </div>
      <WeatherFall id={sky} part="lines" /> {/* 신호등 불빛은 또렷하게: 어두운 하늘빛은 신호등 뒤에 */}
      {ask && (
        <TurnCards
          key={askKey} className="is-wide" label="기다릴까요, 건널까요?" onPick={onPick} glow={help >= 2 ? (phase === 'green' ? 'go' : 'wait') : null}
          // 손바닥 = 기다려요, 화살표 = 가요. 처음 배우기·다 수준은 신호등과 같은 색으로 (짝 맞추기 단서)
          cards={[{ id: 'wait', img: 'wait', label: '기다려요', spot: 'cross-wait', mark: 'wait', tone: colored ? 'red' : '' }, { id: 'go', img: 'cross', label: '건너요', spot: 'cross-go', mark: 'go', tone: colored ? 'green' : '' }]}
        />
      )}
    </section>
  );
}
