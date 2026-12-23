import { useState } from 'react';
import { world } from '../../data/index.js';
import { IMPLEMENTED_SCENES, IMPLEMENTED_FEATURES } from '../../data/practice.js';
import { resolvePractice, stageIdOf, stageStatus, targetsOf } from '../../engine/practice.js';
import BigButton from '../../ui/BigButton.jsx';
import { josa } from '../../engine/korean.js';
import './practiceHome.css';
import AvatarEditor from '../../ui/AvatarEditor.jsx';
import { avatarUrl } from '../../ui/avatarArt.js';
import { useAppState } from '../../storage/useAppState.jsx';
import { useSpeech } from '../../ui/useSpeech.jsx';

// 학생 첫 화면 (M5 계획·검토): 지금 학생 이름·캐릭터 + 학생 바꾸기, 오늘의 연습 큰 버튼, 오늘 출근할 회사 예고,
// 선생님이 허용하면 '내가 고르기'(준비 중 항목은 아예 숨김)
const impl = { implementedScenes: IMPLEMENTED_SCENES, implementedFeatures: IMPLEMENTED_FEATURES };
const readyLevel = (t, preferred) => {
  const ok = (lv) => { const st = world.stages.find((s) => s.id === stageIdOf(t.id, lv)); return st && stageStatus(st, impl) === 'ready'; };
  if (ok(preferred)) return preferred;
  return [1, 2, 3].find(ok) ?? null;
};
const readyLevels = (t) => Object.keys(t.levels).map(Number).filter((lv) => readyLevel(t, lv) === lv);

import OpenWorldStamps from '../../ui/OpenWorldStamps.jsx';
import { unlockRule } from '../../data/practice.js';
import { canEnterOpenWorld } from '../../engine/openWorld.js';
import '../openWorld/openWorld.css';

export default function PracticeHome({ student, history = [], seed, studentChoice, onStart, onSwitchStudent, onCard, onOpenWorld, devButtons }) {
  // 오픈월드 입장 (OW2): 통합 무오류 3판 또는 선생님이 열어 줌
  const owEntry = canEnterOpenWorld({ history, support: student.level, override: student.openWorld?.override, rule: unlockRule });
  const a = student.assignment;
  const targets = targetsOf(world.practice);
  const target = targets.find((t) => t.id === a.targetId) ?? targets[0];
  // 선생님이 만든 연습(4단계~)을 지웠으면 1단계로 (M9 편집)
  const level = target.id === 'ORI' || !target.levels[a.level] ? 1 : a.level;
  const L = target.levels[level];
  const runnable = readyLevel(target, level) === level;
  const { companyId } = runnable ? resolvePractice(world, { ...a, targetId: target.id, level }, seed) : { companyId: null };
  const company = world.companies.find((c) => c.id === companyId);
  // 내가 고르기 (재구성안 4-3): 버튼을 누르면 E1~E8·통합 카드 → 단계 → 시작. 지원 수준은 선생님이 정한 그대로, CBM 아님
  const choices = studentChoice ? targets.filter((t) => t.id !== 'ORI' && readyLevels(t).length > 0) : [];
  const [chooseOpen, setChooseOpen] = useState(false);
  const [pickedId, setPickedId] = useState(null);
  const choosing = choices.length > 0 && chooseOpen;
  const picked = choices.find((t) => t.id === pickedId) ?? null;
  const [editing, setEditing] = useState(false); // 내 모습 꾸미기 (2026-12-11)
  const { updateStudent } = useAppState();
  const speech = useSpeech();
  const start = (t, lv) => onStart({ ...a, targetId: t.id, level: lv, cbm: false, chosen: true }, null);

  return (
    <main className="practice-home">
      {/* 왼쪽: 우리 집 앞에 선 내 캐릭터 (2026-12-23) */}
      <header className="practice-home__me">
        <p className="practice-home__hello">
          <b>{student.nickname}</b>
          <small>오늘도 출근 연습을 해요</small>
        </p>
        <img src={avatarUrl(student.avatar, 'work')} alt="" className="practice-home__who" draggable="false" />
        <div className="practice-home__me-btns">
          <BigButton size="sub" variant="ghost" ariaLabel="내 모습 꾸미기" onPress={() => setEditing(true)} data-testid="avatar-open">✨ 꾸미기</BigButton>
          <BigButton size="sub" variant="ghost" ariaLabel="학생 바꾸기" onPress={onSwitchStudent}>학생 바꾸기</BigButton>
        </div>
      </header>

      <div className="practice-home__panel">
      {/* 내가 고르기를 열면 고르는 카드만 (스크롤 없이 한눈에) */}
      {!choosing && <section className="practice-home__today">
        <p className="practice-home__kicker">오늘의 연습</p>
        <BigButton
          ariaLabel={`오늘의 연습 시작: ${target.name} ${target.id === 'ORI' ? '' : `${level}단계`} ${L.easy}`}
          disabled={!runnable}
          onPress={() => onStart({ ...a, targetId: target.id, level }, companyId)}
          data-testid="start-today"
        >
          <span className="practice-home__big">
            <span className="practice-home__icon">{target.icon}</span>
            <span>
              <b>{target.name}{target.id === 'ORI' ? '' : ` · ${level}단계`}</b>
              <small>{L.easy}</small>
            </span>
          </span>
        </BigButton>
        {company && <p className="practice-home__company">🏢 오늘은 <b>{josa(company.name, '으로/로')}</b> 출근해요 <small>· {company.job}</small></p>}
        {!runnable && <p className="practice-home__company">이 연습은 준비 중이에요. 선생님께 말해 주세요.</p>}
        {target.id === 'INT' && <OpenWorldStamps history={history} support={student.level} compact />}
      </section>}

      {!choosing && <div className="practice-home__actions">
        <BigButton size="sub" variant="ghost" ariaLabel="내 출근 카드 보기" onPress={onCard}>내 카드 보기</BigButton>
        {owEntry.allowed && onOpenWorld && (
          <button type="button" className="practice-home__ow" onClick={onOpenWorld} aria-label="오픈월드 가기" data-testid="ow-open">
            🌏 오픈월드 가기
          </button>
        )}
      </div>}

      {choices.length > 0 && !choosing && (
        <button type="button" className="practice-home__open" onClick={() => setChooseOpen(true)} aria-label="내가 고르기 열기" data-testid="choose-open">
          ✋ 내가 고르기
        </button>
      )}
      {choosing && (
        <section className="practice-home__choose" aria-label="내가 고르기">
          <p className="practice-home__kicker">
            {picked ? `${picked.icon} ${picked.name} · 몇 단계를 할까요?` : '어떤 연습을 할까요?'}
          </p>
          <div className="practice-home__cards">
            {!picked && choices.map((t) => (
              <button key={t.id} type="button" className="practice-home__card" onClick={() => {
                const lvs = readyLevels(t);
                if (lvs.length === 1) start(t, lvs[0]); else setPickedId(t.id);
              }} aria-label={`${t.name} 고르기`}>
                <span className="practice-home__icon">{t.icon}</span>
                <b>{t.name}</b>
              </button>
            ))}
            {picked && readyLevels(picked).map((lv) => (
              <button key={lv} type="button" className="practice-home__card" onClick={() => start(picked, lv)}
                aria-label={`${picked.name} ${lv}단계 시작`}>
                <b>{lv}단계</b>
                <small>{picked.levels[lv].custom ? `✏️ ${picked.levels[lv].title}` : picked.levels[lv].easy}</small>
              </button>
            ))}
          </div>
          <BigButton size="sub" variant="ghost" ariaLabel={picked ? '다른 연습 고르기' : '내가 고르기 닫기'}
            onPress={() => (picked ? setPickedId(null) : setChooseOpen(false))}>
            {picked ? '← 다른 연습' : '닫기'}
          </BigButton>
        </section>
      )}
      {devButtons}
      </div>
      {editing && (
        <AvatarEditor
          value={student.avatar}
          say={speech.say}
          onCancel={() => setEditing(false)}
          onSave={(avatar) => { updateStudent(student.id, { avatar }); setEditing(false); speech.say('저장했어요.'); }}
        />
      )}
    </main>
  );
}
