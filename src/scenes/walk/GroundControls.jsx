import { useEffect, useRef } from 'react';

// '땅에서 보기' 시험 (?walk3d=ground): 화면 아래 큰 화살표 버튼 + '하늘에서 보기' 바꾸기
// 화살표는 WalkScene의 누르기 지점(이웃 교차점)과 같음 — 규칙(신호·도착)은 WalkScene이 그대로 판단
// 키보드: ↑ = 앞, ← = 왼쪽, → = 오른쪽 (버튼도 Tab으로 갈 수 있음)
const KEY_DIR = { ArrowUp: 'front', ArrowLeft: 'left', ArrowRight: 'right' };
const SLOTS = ['left', 'front', 'right', 'back'];

function isTyping(el) {
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

export default function GroundControls({ arrows, onPress, sky, onToggleSky }) {
  const latest = useRef({ arrows, onPress });
  latest.current = { arrows, onPress };
  useEffect(() => {
    const onKey = (e) => {
      const dir = KEY_DIR[e.key];
      if (!dir || e.repeat || e.altKey || e.ctrlKey || e.metaKey || isTyping(e.target)) return;
      const hit = latest.current.arrows.find((a) => a.dir === dir);
      if (!hit) return;
      e.preventDefault();
      latest.current.onPress(hit.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="ground-controls">
      <button
        type="button"
        className="ground-controls__sky"
        aria-pressed={sky}
        aria-label={sky ? '땅에서 보기로 바꾸기' : '하늘에서 보기로 바꾸기'}
        onClick={onToggleSky}
      >
        {sky ? '🚶 땅에서 보기' : '🗺️ 하늘에서 보기'}
      </button>
      {arrows.length > 0 && (
        <div className="ground-controls__arrows" data-spot="walk-taps" role="group" aria-label="걷는 방향">
          {SLOTS.map((slot) => (
            <div key={slot} className={`ground-controls__slot is-${slot}`}>
              {arrows.filter((a) => a.dir === slot).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className={`ground-arrow ground-arrow--${slot}${a.crosswalk ? ' is-cross' : ''}${a.wait ? ' is-wait' : ''}`}
                  aria-label={a.wait ? `${a.label}. 빨간불이에요. 기다려요.` : a.label}
                  onClick={() => onPress(a.id)}
                >
                  <span className="ground-arrow__glyph" aria-hidden="true">{a.glyph}</span>
                  <span className="ground-arrow__text" aria-hidden="true">{a.short}</span>
                  {a.wait && <span className="ground-arrow__wait" aria-hidden="true">✋ 기다려요</span>}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
