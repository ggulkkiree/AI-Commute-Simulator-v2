import { useEffect, useRef, useState } from 'react';
import TurnCards from '../../ui/TurnCards.jsx';
import { useSpeech } from '../../ui/useSpeech.jsx';
import BusCabin from './BusCabin.jsx';
import { GlassSky } from '../../ui/WeatherFall.jsx';
import { roadAt } from '../../engine/busView.js';
import './busRide.css';

// 버스에 막 탔을 때: 어디로 갈까요? (빈자리 · 손잡이 · 안 잡고 그냥 서기)
// 버스 안 장면과 '버스에서 회사에 연락하기'가 함께 씀 — 서서 휴대폰부터 보지 않게, 자리부터 (2026-12-24)
const URL0 = import.meta.env.BASE_URL;
const SIT_DOWN_MS = 800;
const PLACES = {
  seat: { id: 'seat', img: 'seat', label: '앉아요', aria: '빈자리에 앉기', spot: 'place-seat' },
  strap: { id: 'strap', img: 'strap', label: '손잡이', aria: '손잡이 잡고 서기', spot: 'place-strap' },
  aisle: { id: 'aisle', img: 'nohold', label: '그냥 서요', aria: '안 잡고 그냥 서기' },
};

/** guided = 처음 배우기(해봇이 말함), onUnsafe = 안 잡고 서기를 고름, onPicked = 고른 순간, onPlaced(자리) = 앉거나 잡음 */
export default function PlaceChoice({ level, paused = false, guided = false, hintSignal = 0, sky = null, onUnsafe, onPicked, onPlaced }) {
  const speech = useSpeech();
  const [going, setGoing] = useState(null); // 고른 자리로 다가가는 중
  const asked = useRef(false);
  useEffect(() => {
    if (paused || guided || asked.current) return;
    asked.current = true;
    speech.say('버스를 탔어요. 어디로 갈까요?', { force: true });
  }, [paused]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastHint = useRef(hintSignal);
  const [asks, setAsks] = useState(0); // 두 번째 힌트부터는 빈자리가 반짝
  useEffect(() => { // 자리 고르기는 채점하지 않는 차례 → 힌트 횟수에 넣지 않음
    if (hintSignal === lastHint.current) return;
    lastHint.current = hintSignal;
    setAsks(asks + 1);
    speech.say(asks ? '반짝이는 그림을 눌러요.' : '앉거나, 손잡이를 꼭 잡아요.', { force: true });
  }, [hintSignal]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!going || paused) return undefined;
    const t = setTimeout(() => onPlaced?.(going), SIT_DOWN_MS);
    return () => clearTimeout(t);
  }, [going, paused]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (id) => {
    if (id === 'aisle') {
      onUnsafe?.();
      if (!guided) speech.say('버스가 움직이면 넘어져요. 다시 골라요.', { force: true });
      return false;
    }
    onPicked?.(); setGoing(id);
    return true;
  };
  return (
    <>
      <div className={`bus-ride__aisle ${going ? `is-to-${going}` : ''}`}>
        <div className="bus-ride__aisle-view">
          <img src={`${URL0}images/scenes/v4/bus-aisle.webp`} alt="버스 안 통로. 빈자리와 손잡이가 있어요" draggable="false" />
          <GlassSky art="bus-aisle" id={sky} />
        </div>
      </div>
      {!going && !paused && <TurnCards label="어디로 갈까요?" glow={asks >= 2 ? 'seat' : null} cards={(level === 'da' ? ['seat', 'strap'] : ['aisle', 'seat', 'strap']).map((k) => PLACES[k])} onPick={pick} />}
    </>
  );
}

/** 자리를 잡고 본 버스 안 (버스는 아직 정류장에 서 있음): 휴대폰으로 연락하는 동안의 뒤 그림 */
export function StillCabin({ place, stop, sky = null }) {
  const view = useRef(null);
  useEffect(() => {
    view.current?.draw(0, roadAt(stop?.id, stop?.name).items);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className={`bus-ride is-${place}`}><BusCabin viewRef={view} seat={place === 'strap' ? 'stand' : 'sit'} sky={sky} /></div>;
}
