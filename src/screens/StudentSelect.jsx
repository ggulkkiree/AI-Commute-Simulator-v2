import { useState } from 'react';
import ActionDock from '../components/ActionDock.jsx';
import AIHintCharacter from '../components/AIHintCharacter.jsx';
import MissionBar from '../components/MissionBar.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import SceneFrame from '../components/SceneFrame.jsx';
import StudentVisual from '../components/StudentVisual.jsx';
import { GAME_ACTIONS } from '../context/gameActions.js';
import { useGame } from '../context/GameContext.jsx';
import { imageAssets } from '../data/imageAssets.js';
import { getScreenHint } from '../data/hints.js';
import { SCREEN_IDS } from '../data/screenIds.js';
import { students } from '../data/students.js';
import { saveSelectedStudent } from '../utils/storage.js';

const cardTones = [
  'from-sky-50 to-blue-100',
  'from-rose-50 to-pink-100',
  'from-emerald-50 to-green-100',
  'from-violet-50 to-purple-100',
  'from-amber-50 to-orange-100',
];

export default function StudentSelect() {
  const { state, dispatch, goToScreen } = useGame();
  const list = Array.isArray(state.studentList) ? state.studentList : students;
  const [selected, setSelected] = useState(state.selectedStudent ?? null);

  const start = () => {
    if (!selected) return;
    saveSelectedStudent(selected);
    dispatch({
      type:
        state.selectedStudent?.id === selected.id
          ? GAME_ACTIONS.LOAD_SAVED_STUDENT
          : GAME_ACTIONS.SET_SELECTED_STUDENT,
      payload: selected,
    });
    goToScreen(SCREEN_IDS.commuteInfo);
  };

  return (
    <SceneFrame
      background={imageAssets.scenes.studentSelect}
      tone="commute"
      testId="student-select"
    >
      <MissionBar
        eyebrow="오늘의 주인공"
        title="내 이름을 선택해요"
        description="내 모습을 고르고 출근 준비를 시작해요."
        className="student-select__mission absolute left-[4%] right-[4%] top-[3.3%] z-30"
      />

      <div className="student-select__grid absolute bottom-[15%] left-[5%] right-[5%] top-[22%] z-20 grid grid-cols-5 items-stretch gap-[1.4%] rounded-[2.3rem] border-[3px] border-white/65 bg-white/45 p-[1.6%] shadow-2xl backdrop-blur-[3px]">
        {list.slice(0, 5).map((student, index) => {
          const isSelected = selected?.id === student.id;
          return (
            <button
              key={student.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setSelected(student)}
              className={`student-select__card group relative flex h-full min-w-0 flex-col overflow-hidden rounded-[1.7rem] border-[4px] bg-gradient-to-b p-[5%] shadow-lg transition duration-300 hover:-translate-y-2 focus-visible:outline-none focus-visible:ring-4 ${
                isSelected
                  ? '-translate-y-[7%] scale-[1.07] border-blue-500 ring-4 ring-sky-100'
                  : 'scale-[.94] border-white/90 opacity-90 hover:border-sky-300 hover:opacity-100'
              } ${cardTones[index % cardTones.length]}`}
            >
              <div className="relative min-h-0 flex-1 overflow-hidden rounded-[1.35rem] bg-white/72">
                <StudentVisual
                  student={student}
                  pose="portrait"
                  className="absolute inset-x-0 bottom-0 h-[108%] w-full transition group-hover:scale-[1.02]"
                />
                {isSelected ? (
                  <span className="absolute right-2 top-2 rounded-full bg-blue-600 px-3 py-1.5 text-xs font-black text-white">
                    선택됨
                  </span>
                ) : null}
              </div>
              <div className="mt-[7%] rounded-[1rem] bg-white/90 px-2 py-[6%] text-center shadow-sm">
                <strong className="block text-[clamp(18px,1.7vw,30px)] font-black text-slate-950">
                  {student.name}
                </strong>
              </div>
            </button>
          );
        })}
      </div>

      <ActionDock
        floating
        className="student-select__dock absolute bottom-[3%] left-[24%] right-[24%] z-30"
        align="center"
      >
        <PrimaryButton
          className="w-[46%]"
          disabled={!selected}
          onClick={start}
        >
          {selected ? `${selected.name} 학생으로 시작하기` : '학생을 선택해 주세요'}
        </PrimaryButton>
      </ActionDock>
      <AIHintCharacter
        className="bottom-[2.5%] left-[3%]"
        message={getScreenHint('studentSelect', {
          selectedName: selected?.name,
        })}
        tts={false}
      />
    </SceneFrame>
  );
}
