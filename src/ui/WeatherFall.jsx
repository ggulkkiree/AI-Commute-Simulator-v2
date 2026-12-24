import './weatherFall.css';

// 바깥 날씨가 화면에 보이게 (2026-12-24): 비·눈은 내리고, 미세먼지는 뿌옇게. 맑음·더움·추움은 그리지 않음
// - 놓는 자리는 부르는 쪽이 정함: 정류장·걷는 지도·횡단보도 앞 = 화면 가득 / 버스 안 = 창밖에만 / 내리는 문 = 문밖에만
// - 두 겹: 'tint' = 하늘빛(뒤, 파란 하늘을 흐리게) / 'lines' = 내리는 것(앞). 정류장은 버스 번호가 또렷하게 버스 뒤와 앞에 나눠 놓음
// - glass: 버스 유리창에 맺힌 빗방울
const URL0 = import.meta.env?.BASE_URL ?? '/';
const FALLS = ['rain', 'snow', 'dust'];
export default function WeatherFall({ id, part = '', glass = false }) {
  if (!FALLS.includes(id)) return null;
  return (
    <>
      {part !== 'lines' && <span className={`fall is-${id} is-tint`} aria-hidden="true" />}
      {part !== 'tint' && id !== 'dust' && <span className={`fall is-${id} is-lines`} aria-hidden="true" />}
      {glass && id === 'rain' && <span className="fall is-drops" aria-hidden="true" />}
    </>
  );
}

/** 버스 안 그림: 창문 자리(<그림 이름>-glass.webp, scripts/avatar/cut_windows.py)에만 날씨를 놓고 안은 조금 어둡게 */
export function GlassSky({ art, id }) {
  if (!FALLS.includes(id)) return null;
  return (
    <span className={`fall-in is-${id}`} style={{ '--glass': `url(${URL0}images/scenes/v4/${art}-glass.webp)` }} aria-hidden="true">
      <i className="fall-in__grey" />
      <span className="fall-in__glass"><WeatherFall id={id} glass /></span>
    </span>
  );
}

const IN_BUS = ['bus-aisle', 'bus-front', 'bus-rear'];
const INDOORS = /^(room|home|office|work|do-)/;
/** 장면 사이 그림(배경 주소)에 맞는 날씨: 집·회사 안이면 없음, 버스 안이면 창밖에만, 바깥이면 화면 가득 */
export function PictureSky({ bg, id }) {
  const art = /([\w-]+)\.\w+$/.exec(bg ?? '')?.[1] ?? '';
  if (!art || INDOORS.test(art)) return null;
  return IN_BUS.includes(art) ? <GlassSky art={art} id={id} /> : <WeatherFall id={id} />;
}
