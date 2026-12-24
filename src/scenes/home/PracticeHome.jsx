import { useEffect, useRef, useState } from 'react';
import { world } from '../../data/index.js';
import { PRACTICE_LEARN, PRACTICE_PIC, PRACTICE_SHORT, PRACTICE_TITLE, SCENE_BRIEF_NAME, SCENE_PIC, placeOf } from '../../data/briefing.js';
import { IMPLEMENTED_SCENES, IMPLEMENTED_FEATURES, unlockRule } from '../../data/practice.js';
import { canEnterOpenWorld } from '../../engine/openWorld.js';
import { josa } from '../../engine/korean.js';
import { resolvePractice, stageIdOf, stageStatus, targetsOf } from '../../engine/practice.js';
import { useAppState } from '../../storage/useAppState.jsx';
import AvatarEditor from '../../ui/AvatarEditor.jsx';
import { avatarUrl } from '../../ui/avatarArt.js';
import BigButton from '../../ui/BigButton.jsx';
import { BotHand, CardPic } from '../../ui/Haebot.jsx';
import { MiniCard } from '../../ui/MyCard.jsx';
import OpenWorldStamps from '../../ui/OpenWorldStamps.jsx';
import { useSpeech } from '../../ui/useSpeech.jsx';
import './practiceHome.css';

// 학생 첫 화면 (M5 → 선생님 2026-12-24 '글씨 줄이고 그림으로'):
// - 왼쪽: 우리 집 앞에 선 나 (꾸미기·학생 바꾸기) / 오른쪽: 오늘 할 일을 그림으로 이어 보여 주고 큰 시작 버튼 하나
// - 들어오면 '오늘은 ○○'(last = 방금 끝낸 판이 있고 다음 연습이 나왔으면 '이번에는 ○○')라고 배울 것을 말함. 처음 배우기는 첫 할 일('내 카드' 확인)부터 손으로 가리키고, 보고 나면 시작 버튼 (선생님 QA 2026-12-24)
// - 아래 그림 버튼: 내 출근 카드 · 내가 고르기(선생님이 허용하면. 준비 중 항목은 아예 숨김) · 오픈월드
const impl = { implementedScenes: IMPLEMENTED_SCENES, implementedFeatures: IMPLEMENTED_FEATURES };
const readyLevel = (t, preferred) => {
  const ok = (lv) => { const st = world.stages.find((s) => s.id === stageIdOf(t.id, lv)); return st && stageStatus(st, impl) === 'ready'; };
  if (ok(preferred)) return preferred;
  return [1, 2, 3].find(ok) ?? null;
};
const readyLevels = (t) => Object.keys(t.levels).map(Number).filter((lv) => readyLevel(t, lv) === lv);
const picOf = (t) => PRACTICE_PIC[t.id] ?? 'work';

export default function PracticeHome({ student, history = [], seed, studentChoice, onStart, onSwitchStudent, onCard, cardOpen = false, last = null, onOpenWorld, hintSignal = 0 }) {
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
  const steps = (L.sequence ?? []).filter((s) => SCENE_PIC[s.scene] && !(s.optional && s.scene === 'contact')) /* 연락은 늦을 때만 나옴 */;
  // 내가 고르기 (재구성안 4-3): 버튼을 누르면 E1~E8·통합 카드 → 단계 → 시작. 지원 수준은 선생님이 정한 그대로, CBM 아님
  const choices = studentChoice ? targets.filter((t) => t.id !== 'ORI' && readyLevels(t).length > 0) : [];
  const [chooseOpen, setChooseOpen] = useState(false);
  const [pickedId, setPickedId] = useState(null);
  const choosing = choices.length > 0 && chooseOpen;
  const picked = choices.find((t) => t.id === pickedId) ?? null;
  const [editing, setEditing] = useState(false); // 내 모습 꾸미기 (2026-12-11)
  const { updateStudent } = useAppState();
  const speech = useSpeech();
  const say = (text) => speech.say(text, { force: true });
  const start = (t, lv) => onStart({ ...a, targetId: t.id, level: lv, cbm: false, chosen: true }, null);
  const [lit, setLit] = useState(false); // 힌트를 누름 → '시작하기'가 반짝
  const lesson = Boolean(target.guided && runnable);
  const [checked, setChecked] = useState(false); // 처음 배우기: 내 카드를 열어 보고 닫았나 → 다음 할 일은 시작
  const cardFirst = lesson && !checked;
  const sawCard = useRef(false);
  useEffect(() => {
    if (cardOpen) { sawCard.current = true; return; }
    if (!sawCard.current) return;
    sawCard.current = false; setChecked(true);
    if (lesson) say("이제 '시작하기'를 눌러요.");
  }, [cardOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastHint = useRef(hintSignal);
  useEffect(() => {
    if (hintSignal === lastHint.current) return;
    lastHint.current = hintSignal;
    if (editing) say("다 고르면 '저장하기'를 눌러요.");
    else if (choosing) say('하고 싶은 것을 하나 눌러요.');
    else if (!runnable) say('이 연습은 준비 중이에요. 선생님께 말해 주세요.');
    else if (cardFirst) say("'내 카드'를 눌러요.");
    else { setLit(true); say("'시작하기'를 눌러요."); }
  }, [hintSignal]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // 글 대신 말로: 오늘 무엇을 배우고, 먼저 무엇을 하는지
    const moved = last && (last.targetId !== target.id || last.level !== level);
    speech.say(runnable ? `${moved ? PRACTICE_LEARN[target.id].replace('오늘은', '이번에는') : PRACTICE_LEARN[target.id]}${lesson ? '\n먼저 내 카드를 확인해요!' : ''}` : '이 연습은 준비 중이에요. 선생님께 말해 주세요.', { id: `home.${target.id}` });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <main className="practice-home">
      {/* 왼쪽: 우리 집 앞에 선 내 캐릭터 (2026-12-23) */}
      <header className="practice-home__me">
        <p className="practice-home__hello">{student.nickname}</p>
        <img src={avatarUrl(student.avatar, 'work')} alt="" className="practice-home__who" draggable="false" />
        <div className="practice-home__me-btns">
          <BigButton size="sub" variant="ghost" ariaLabel="내 모습 꾸미기" onPress={() => setEditing(true)} data-testid="avatar-open"><Icon d="M8.500 4 4 6.500l1.500 4.500L8 10.500V20h8v-9.500l2.500.500L20 6.500 15.500 4a3.600 3.600 0 0 1-7 0z" />꾸미기</BigButton>
          <BigButton size="sub" variant="ghost" ariaLabel="학생 바꾸기" onPress={onSwitchStudent}><Icon d="M4 8h13m-4-4 4 4-4 4M20 16H7m4 4-4-4 4-4" />바꾸기</BigButton>
        </div>
      </header>

      {!choosing && (
        <section className="practice-home__panel" aria-label="오늘의 연습">
          <h1 className="practice-home__title">{PRACTICE_TITLE[target.id] ?? target.name}{target.id !== 'ORI' && <i aria-label={`${level}단계`}>{level}</i>}</h1>
          {runnable
            ? (
              <ol className={`practice-home__steps is-${Math.min(9, steps.length)}`} aria-label="오늘 할 일 순서">
                {steps.map((s, i) => (
                  <li key={`${s.scene}-${i}`} style={{ '--i': i }}>
                    <button type="button" onClick={() => say(SCENE_BRIEF_NAME[s.scene])} aria-label={SCENE_BRIEF_NAME[s.scene]}><CardPic img={SCENE_PIC[s.scene]} /></button>
                  </li>
                ))}
              </ol>
            )
            : <p className="practice-home__wait"><CardPic img="wait" />준비 중이에요</p>}
          <div className="practice-home__go">
            {company && target.id !== 'ORI' && (
              <button type="button" className="practice-home__company" onClick={() => say(`오늘은 ${josa(company.name, '으로/로')} 출근해요.`)} aria-label={`오늘은 ${josa(company.name, '으로/로')} 출근해요. ${company.job}`}>
                <CardPic img={placeOf(company.id)} /><b>{company.name}</b>
              </button>
            )}
            <BigButton
              ariaLabel={`오늘의 연습 시작: ${PRACTICE_TITLE[target.id] ?? target.name} ${target.id === 'ORI' ? '' : `${level}단계`} ${L.easy}`}
              disabled={!runnable} reveal={runnable && (lit || (lesson && checked))} onPress={() => onStart({ ...a, targetId: target.id, level }, companyId)} data-testid="start-today"
            >
              시작하기<svg className="practice-home__play" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.500v17L20 12z" fill="currentColor" /></svg>
            </BigButton>
          </div>
          {target.id === 'INT' && <OpenWorldStamps history={history} support={student.level} compact onSay={say} />}
        </section>
      )}

      {!choosing && (
        <nav className="practice-home__more" aria-label="다른 것">
          <button type="button" className={cardFirst ? 'is-glow' : ''} onClick={onCard} aria-label="내 출근 카드 보기">
            {company ? <MiniCard number={world.routes.find((r) => r.id === company.routeId)?.number} companyId={company.id} /> : <CardPic img="plan" />}<b>내 카드</b>{cardFirst && <BotHand x={82} y={74} className="is-point" />}
          </button>
          {choices.length > 0 && <button type="button" onClick={() => { setChooseOpen(true); say('어떤 연습을 할까요?'); }} aria-label="내가 고르기 열기" data-testid="choose-open"><CardPic img="pick" /><b>내가 고르기</b></button>}
          {owEntry.allowed && onOpenWorld && (
            <button type="button" className="is-ow" onClick={onOpenWorld} aria-label="오픈월드 가기" data-testid="ow-open">
              <span className="card-pic"><img src={`${import.meta.env.BASE_URL}town/haessal-dong.webp`} alt="" draggable="false" /></span><b>오픈월드</b>
            </button>
          )}
          </nav>
      )}

      {choosing && (
        <section className="practice-home__panel is-choose" aria-label="내가 고르기">
          <h1 className="practice-home__title">{picked ? picked.name : '내가 고르기'}</h1>
          <div className={`practice-home__cards ${picked ? 'is-levels' : ''}`}>
            {!picked && choices.map((t, i) => (
              <button key={t.id} type="button" className="practice-home__card" style={{ '--i': i }} aria-label={`${t.name} 고르기`} onClick={() => {
                const lvs = readyLevels(t);
                if (lvs.length === 1) start(t, lvs[0]); else { setPickedId(t.id); say(`${t.name}. 몇 단계를 할까요?`); }
              }}>
                <CardPic img={picOf(t)} /><b>{PRACTICE_SHORT[t.id] ?? t.name}</b>
              </button>
            ))}
            {picked && readyLevels(picked).map((lv, i) => (
              <button key={lv} type="button" className="practice-home__card is-level" style={{ '--i': i }} onClick={() => start(picked, lv)}
                aria-label={`${picked.name} ${lv}단계 시작. ${picked.levels[lv].custom ? picked.levels[lv].title : picked.levels[lv].easy}`}>
                <CardPic img={picOf(picked)} /><i>{lv}</i><b>{picked.levels[lv].custom ? picked.levels[lv].title : '★'.repeat(Math.min(3, lv))}</b>
              </button>
            ))}
          </div>
          <BigButton size="sub" variant="ghost" ariaLabel={picked ? '다른 연습 고르기' : '내가 고르기 닫기'}
            onPress={() => (picked ? setPickedId(null) : setChooseOpen(false))}>
            <Icon d="M19 12H5m6-7-7 7 7 7" />돌아가기
          </BigButton>
        </section>
      )}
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

function Icon({ d }) {
  return <svg className="practice-home__icon" viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
