import './weatherFall.css';

// 바깥 날씨가 화면에 보이게 (2026-12-24): 비·눈은 내리고, 미세먼지는 뿌옇게. 맑음·더움·추움은 그리지 않음
// - 놓는 자리는 부르는 쪽이 정함: 정류장·걷는 지도·횡단보도 앞 = 화면 가득 / 버스 안 = 창밖에만 / 내리는 문 = 문밖에만
// - part: 'tint' = 하늘빛만(뒤) / 'lines' = 내리는 것만(앞). 정류장은 버스 번호가 또렷하게 둘로 나눠 버스 뒤와 앞에 놓음
// - glass: 버스 유리창에 맺힌 빗방울
const FALLS = ['rain', 'snow', 'dust'];
export default function WeatherFall({ id, part = '', glass = false }) {
  if (!FALLS.includes(id)) return null;
  return <><span className={`fall is-${id} ${part && `is-${part}`}`} aria-hidden="true" />{glass && id === 'rain' && <span className="fall is-drops" aria-hidden="true" />}</>;
}
