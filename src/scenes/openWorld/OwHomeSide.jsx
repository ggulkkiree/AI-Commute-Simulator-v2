import { useEffect, useMemo, useRef, useState } from 'react';
import BigButton from '../../ui/BigButton.jsx';
import { josa } from '../../engine/korean.js';
import { createRng } from '../../engine/random.js';
import { markOf } from '../../engine/busView.js';
import { OwPage } from './OwKit.jsx';
import { CardPic } from '../../ui/Haebot.jsx';
import './openWorld.css';

const URL0 = import.meta.env?.BASE_URL ?? '/';
const Mark = ({ id }) => <img src={`${URL0}town/map/${markOf(id)}.webp`} alt="" draggable="false" />;

// 퇴근길 첫 장면 (OW8): 집에 가는 버스는 어느 쪽 정류장에서 탈까?
// 아침에 내린 곳(회사 쪽)과 길 건너편 정류장의 표지판(방면 + 노선도)을 보고 고름.
// 실제 정류장 표지판처럼 '이 정류장 다음에 서는 곳'을 보여 줌 → 노선도에서 우리 집 정류장 찾기
// 다 수준: 노선도에서 우리 집 정류장을 강조. 두 번 틀리면 맞는 쪽을 강조 (가·나도)
export default function OwHomeSide({ world, run, level, say, hintSignal = 0, onFinish }) {
  const trip = run.trip;
  const route = world.routes.find((r) => r.id === trip.routeId);
  const stopName = (id) => world.stops.find((s) => s.id === id)?.name ?? '';
  const homeName = stopName(trip.alightStopId);
  const sides = useMemo(() => {
    const mk = (stopId, direction, label, correct) => {
      const st = world.stops.find((s) => s.id === stopId);
      const ids = route.directions[direction].stopIds;
      const next = ids.slice(ids.indexOf(stopId) + 1);
      return { stopId, label, correct, name: st?.name ?? '', toward: st?.toward ?? '종점', headsign: route.directions[direction].headsign, next };
    };
    const morningDir = trip.direction === 'inbound' ? 'outbound' : 'inbound';
    // 학생 검토(2026-12-09): 정답이 늘 오른쪽이고 '길 건너편' 글이 답을 알려 줬음 → 날마다 자리를 섞고, 위치 이름만 붙임
    const pair = [
      mk(trip.morningStopId, morningDir, '', false),
      mk(trip.boardStopId, trip.direction, '', true),
    ];
    const order = createRng(`${run.seed ?? ''}:homeSide`)() < 0.5 ? pair : [pair[1], pair[0]];
    return order.map((sd, i) => ({ ...sd, label: i === 0 ? '왼쪽 정류장' : '오른쪽 정류장' }));
  }, [world, route, trip, run.seed]);
  const [wrong, setWrong] = useState(0);
  const [picked, setPicked] = useState(null);
  const done = picked?.correct;
  const reveal = wrong >= 2;
  const easy = level === 'da';

  // 설명 틀: ① 여기 ② 할 일 ③ 누를 것
  const ask = `집에 갈 시간이에요. 집 가는 정류장을 찾아요. 표지판에서 ${josa(homeName, '을/를')} 찾아요. 그 표지판을 눌러요.`;
  useEffect(() => { say?.(ask, { force: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const lastHint = useRef(hintSignal);
  useEffect(() => {
    if (hintSignal === lastHint.current) return;
    lastHint.current = hintSignal;
    say?.(`표지판 아래 정류장 이름을 봐요. ${josa(homeName, '이/가')} 있는 표지판을 눌러요.`, { force: true });
  }, [hintSignal]); // eslint-disable-line react-hooks/exhaustive-deps

  function pick(side) {
    if (done) return;
    setPicked(side);
    if (side.correct) {
      say?.(`맞아요! 이 표지판에 ${josa(homeName, '이/가')} 있어요. '정류장으로 가기'를 눌러요.`, { force: true });
    } else {
      setWrong((w) => w + 1);
      say?.(`이 표지판에는 ${josa(homeName, '이/가')} 없어요. 다른 표지판을 눌러요.`, { force: true });
    }
  }

  return (
    <OwPage title="집에 가요" pic={<CardPic img="place-home" />} aria-label="퇴근길 정류장 고르기" data-testid="ow-home-side"
      foot={done && <BigButton ariaLabel="정류장으로 가기" data-testid="ow-side-ok" onPress={() => onFinish?.({ wrongPicks: wrong, pickedSide: true })}>정류장으로 ▶</BigButton>}>
      <p className="owp__find"><Mark id={trip.alightStopId} />{homeName}<span>찾기</span></p>
      <div className="owp__signs" role="group" aria-label="정류장 두 곳">
        {sides.map((sd) => {
          const isPicked = picked?.stopId === sd.stopId;
          const cls = ['owp__sign', isPicked ? (sd.correct ? 'is-right' : 'is-wrong') : '', reveal && sd.correct && !done ? 'is-reveal' : ''].join(' ');
          return (
            <button key={sd.stopId} type="button" className={cls} disabled={done} data-testid={`ow-side-${sd.correct ? 'across' : 'here'}`}
              aria-label={`${sd.label}: ${sd.name} 정류장, ${sd.toward}. 다음 정류장 ${sd.next.map(stopName).join(', ') || '없음, 종점'}`}
              onClick={() => pick(sd)}>
              <header><CardPic num={route.number} /><b>{sd.toward}</b></header>
              <ol>
                {sd.next.length ? sd.next.slice(0, 8).map((id) => (
                  <li key={id} className={(easy || done) && id === trip.alightStopId ? 'is-home' : ''}><Mark id={id} /><b>{stopName(id).replace('동주민센터', '동\u200b주민센터')}</b></li>
                )) : <li><CardPic img="stop" /><b>종점</b></li>}
              </ol>
            </button>
          );
        })}
      </div>
    </OwPage>
  );
}
