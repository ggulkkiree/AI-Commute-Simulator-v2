import { avatarUrl } from '../ui/avatarArt.js';
import { useAppState } from '../storage/useAppState.jsx';
import { useSpeech } from '../ui/useSpeech.jsx';
import { guardInput } from '../ui/inputGuard.js';
import { createPressGate } from '../ui/inputGuard.js';
import './studentSelect.css';

// 학생 선택: PIN 없이 누구나 (M2 검토: 학생 선택은 교사 잠금과 분리)
const gate = createPressGate(700);

export default function StudentSelect({ onSelected }) {
  const { state, selectStudent, storageProblem, persistent } = useAppState();
  const speech = useSpeech();
  if (!state) return null;
  return (
    <section className="student-select" aria-label="내 이름 고르기">
      {/* 선생님용 작은 안내: 소리·막기 없음, 학생 버튼을 가리지 않는 왼쪽 위 구석 */}
      {storageProblem && (
        <p className="student-select__storage" role="note">
          ⚠ {persistent ? '저장에 문제가 있었어요' : '기록이 저장되지 않고 있어요'} · 선생님 확인
        </p>
      )}
      <p className="student-select__kicker">출근 연습</p>
      <h1 className="student-select__title">내 이름을 골라요</h1>
      <ul className="student-select__list">
        {state.students.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              className="student-select__card"
              aria-label={`${s.nickname} 고르기`}
              onClick={() => {
                if (!gate()) return;
                selectStudent(s.id);
                guardInput(400);
                speech.say(`${s.nickname}, 반가워요. '오늘의 연습' 아래 큰 버튼을 눌러 시작해요.`); // 연습 홈에서 처음 누를 것 (학생 검토 2026-12-09)
                onSelected?.(s);
              }}
            >
              <img src={avatarUrl(s.avatar, 'portrait')} alt="" draggable="false" />
              <span className="student-select__name">{s.nickname}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
