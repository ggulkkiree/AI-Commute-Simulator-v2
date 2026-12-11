import { useEffect, useRef } from 'react';
import './stage.css';

// 16:9 무대 (M2 계획 + 검토 반영)
// - 100dvh + safe-area로 Safari 주소창·노치에 잘리지 않게
// - 무대 너비의 1.25% = 1em → 기준 무대 1280×720에서 1em = 16px. 모든 크기를 em으로 잡아 어떤 화면에서도 같은 비율
//   (.stage-host가 크기 컨테이너, .stage 글자는 그 안쪽 크기로 무대 너비를 다시 계산 — 자세한 이유는 stage.css .stage 주석)
// - 움직임 줄이기: reduceMotion(학생 설정) 또는 기기의 prefers-reduced-motion — 둘 다 stage.css에서 같은 규칙
// - 핀치 줌·더블탭 확대·길게 눌러 메뉴·이미지 끌기 막기
// - 세로 모드면 "가로로 돌려 주세요" 안내
export default function Stage({ children, reduceMotion = false, highContrast = false, textSize = 'normal' }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const stop = (e) => e.preventDefault();
    // iOS 사파리 핀치 제스처
    document.addEventListener('gesturestart', stop, { passive: false });
    // 두 손가락 이상 터치 이동(확대) 막기
    const multi = (e) => { if (e.touches && e.touches.length > 1) e.preventDefault(); };
    document.addEventListener('touchmove', multi, { passive: false });
    el.addEventListener('contextmenu', stop);
    el.addEventListener('dragstart', stop);
    return () => {
      document.removeEventListener('gesturestart', stop);
      document.removeEventListener('touchmove', multi);
      el.removeEventListener('contextmenu', stop);
      el.removeEventListener('dragstart', stop);
    };
  }, []);

  const cls = ['stage', reduceMotion && 'stage--reduce-motion', highContrast && 'stage--high-contrast',
    textSize === 'large' && 'stage--text-large', textSize === 'xlarge' && 'stage--text-xlarge'].filter(Boolean).join(' ');
  return (
    <div className="stage-host">
      <div ref={ref} className={cls} role="application" aria-label="햇살시 출근 시뮬레이터">
        {children}
      </div>
      <div className="stage-host__rotate" role="alert">
        <div className="stage-host__rotate-icon" aria-hidden="true">⟳</div>
        <p>태블릿을 가로로 돌려 주세요</p>
      </div>
    </div>
  );
}
