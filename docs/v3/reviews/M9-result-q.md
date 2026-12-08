# M9 결과 검토 요청 (출근 시뮬레이터 v3) — 마일스톤 끝

M9(선생님 기능) 세 항목을 끝냈습니다. 엔진(cbm.js·customData.js)은 당신이 썼고, Claude가 화면을 만들고 앱에 연결했습니다. 전체 테스트 334개 통과, 빌드 정상.
1. CBM 주 그래프 + 하위 환경 숙달 맵 + CSV (CbmChart.jsx — 이미 지난번에 검토받은 계산 위)
2. 선생님 편집 화면 (Editor.jsx): 정류장 이름·ARS·방면, 버스 번호, 회사 이름·직무·출근 시간, 담당자 이름, 하위 환경 E1~E8에 4~9단계 추가. state.custom에 저장 → data/index.js의 applyWorldCustom이 world 객체에 합침(같은 custom이면 다시 안 함). 저장하면 모든 이어하기 삭제.
   Claude가 당신 엔진에서 고친 것: 추가 레벨 order를 레벨 번호로 덮던 것 → 바탕 레벨 order 유지(사건 수>0인데 풀을 안 고르면 4 이상), easy를 제목으로.
3. 학생 '내가 고르기': 교실 공통(device.studentChoice) + 학생별(student.choice: class/on/off). 학생 홈 [내가 고르기] → 연습 카드 → 단계 → 시작(지원 수준 그대로, CBM 아님, 기록에 chosen:true).

브라우저 확인: 이름 바꾸기가 정류장 표지·도착 안내·회사 지도 간판에 반영, 버스 번호 겹침 오류로 저장 막힘, 추가 단계 E4-4 실행, 내가 고르기 학생별 켜기/끄기와 시작.

아래 코드를 보고 **전공과 학생(지적·발달장애 성인)과 특수교사가 태블릿으로 쓸 때** 기준으로 검토해 주세요.
1. 꼭 고쳐야 할 것(버그·데이터 손상·학생/선생님이 막히는 곳) — 파일·줄 근거와 고치는 방법
2. 고치면 좋은 것 (최대 6개)
3. M10(PWA·현실감 체크리스트 전체 확인·전 단계×가나다 플레이·사용 안내서·그림 업그레이드) 시작 전에 정리할 것
4. 선생님께 여쭤봐야 할 결정 (있으면)

짧고 구체적으로, 한국어 Markdown으로. 코드 전체를 다시 쓰지 말고 바꿀 부분만.

## src/teacher/Editor.jsx
```jsx
import { useMemo, useState } from 'react';
import { BASE_WORLD } from '../data/index.js';
import { normalizeCustom, validateCustom, diffCount, pairBaseOf } from '../engine/customData.js';
import BigButton from '../ui/BigButton.jsx';

// 선생님 편집 화면 (M9): 학교 주변 실제 이름으로 바꾸기(정류장·버스·회사·담당자) + 하위 환경 연습 레벨 추가
// - 고친 것만 저장(custom), 기본 데이터는 그대로 → '기본값으로' 한 번에 되돌릴 수 있음
// - 저장 전에 데이터 검사(validateCustom: 버스 번호·정류장 이름·고유번호 겹침, 노선·단계 연결)
const TABS = [
  { id: 'stops', label: '🚏 정류장' },
  { id: 'routes', label: '🚌 버스' },
  { id: 'companies', label: '🏢 회사·담당자' },
  { id: 'levels', label: '➕ 연습 추가' },
];
const ENV_IDS = ['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8'];

/** custom[group][id][field] 하나 바꾸기 (빈 값이면 지움 = 기본값) */
function setField(custom, group, id, field, value) {
  const cur = { ...(custom[group][id] ?? {}) };
  if (value === '' || value == null) delete cur[field];
  else cur[field] = value;
  const g = { ...custom[group] };
  if (Object.keys(cur).length) g[id] = cur;
  else delete g[id];
  return { ...custom, [group]: g };
}

function Field({ label, value, placeholder, onChange, maxLength = 16, width, inputMode }) {
  return (
    <label className="editor__field" style={width ? { width } : undefined}>
      <span>{label}</span>
      <input value={value ?? ''} placeholder={placeholder} maxLength={maxLength} inputMode={inputMode}
        onChange={(e) => onChange(e.target.value)} aria-label={label} />
    </label>
  );
}

/** 출근 시간: 쓰는 동안은 글자 그대로 두고, 시각 목록으로 바꿔 넘김 ('9:00' → '09:00') */
function TimesField({ initial, placeholder, onChange }) {
  const [text, setText] = useState(() => initial?.join(', ') ?? '');
  return (
    <Field label="출근 시간 (쉼표로)" value={text} placeholder={placeholder} maxLength={30} width="12em"
      onChange={(v) => {
        setText(v);
        onChange(v.split(/[,\s]+/).map((x) => x.trim()).filter(Boolean).map((x) => (/^\d:\d{2}$/.test(x) ? `0${x}` : x)));
      }} />
  );
}

export default function Editor({ custom: saved, onSave, onClose }) {
  const [draft, setDraft] = useState(() => normalizeCustom(saved));
  const [tab, setTab] = useState('stops');
  const [result, setResult] = useState(null); // { ok, errors } | { saved: true }
  const W = BASE_WORLD;
  const dirty = JSON.stringify(normalizeCustom(draft)) !== JSON.stringify(normalizeCustom(saved));
  const edit = (group, id, field, value) => { setDraft((d) => setField(d, group, id, field, value)); setResult(null); };

  // 정류장: 짝(a/b)을 한 줄로
  const stopGroups = useMemo(() => {
    const out = new Map();
    for (const s of W.stops) {
      const key = s.pairStopId ? pairBaseOf(s.id) : s.id;
      if (!out.has(key)) out.set(key, []);
      out.get(key).push(s);
    }
    return [...out.entries()];
  }, [W]);

  const save = () => {
    const clean = normalizeCustom(draft);
    const r = validateCustom(W, clean);
    if (!r.ok) { setResult(r); return; }
    onSave(clean);
    setDraft(clean);
    setResult({ saved: true });
  };
  const [gen, setGen] = useState(0); // '모두 기본값으로' 때 입력칸 새로 그리기
  const resetAll = () => { setDraft(normalizeCustom(null)); setResult(null); setGen((n) => n + 1); };

  return (
    <div className="editor" role="dialog" aria-modal="true" aria-label="선생님 편집 화면">
      <div className="editor__panel">
        <header className="settings__head">
          <div>
            <p className="settings__kicker">선생님 편집</p>
            <h2 className="settings__title">우리 동네 이름 바꾸기 · 연습 추가</h2>
          </div>
          <BigButton size="sub" variant="ghost" ariaLabel="편집 닫기" onPress={onClose}>닫기</BigButton>
        </header>
        <p className="settings__help">
          학교 주변 실제 정류장·버스·회사 이름으로 바꿀 수 있어요. 빈칸은 기본 이름(흐린 글씨)을 써요.
          저장하면 하던 연습의 '이어서 하기'는 지워져요.
        </p>

        <div className="editor__tabs" role="tablist" aria-label="편집할 것 고르기">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className="settings__student" onClick={() => setTab(t.id)}>{t.label}</button>
          ))}
        </div>

        <div className="editor__body">
          {tab === 'stops' && (
            <ul className="editor__list">
              {stopGroups.map(([key, list]) => {
                const first = list[0];
                const c0 = draft.stops[first.id] ?? {};
                return (
                  <li key={key} className="editor__row">
                    <Field label="정류장 이름" value={c0.name} placeholder={first.name} maxLength={12}
                      onChange={(v) => { for (const s of list) edit('stops', s.id, 'name', v.trim() ? v : ''); }} />
                    {list.map((s) => {
                      const c = draft.stops[s.id] ?? {};
                      return (
                        <span key={s.id} className="editor__sub">
                          <Field label={s.isTerminal ? '고유번호 (종점)' : `고유번호 (${s.side === 'A' ? '이쪽' : '건너편'})`} value={c.arsId} placeholder={s.arsId} maxLength={5} width="8.5em" inputMode="numeric"
                            onChange={(v) => edit('stops', s.id, 'arsId', v.replace(/\D/g, ''))} />
                          {!s.isTerminal && (
                            <Field label="방면" value={c.toward} placeholder={s.toward} maxLength={16} width="10em"
                              onChange={(v) => edit('stops', s.id, 'toward', v)} />
                          )}
                        </span>
                      );
                    })}
                  </li>
                );
              })}
            </ul>
          )}

          {tab === 'routes' && (
            <ul className="editor__list">
              {W.routes.map((r) => {
                const c = draft.routes[r.id] ?? {};
                return (
                  <li key={r.id} className="editor__row">
                    <Field label="버스 번호" value={c.number} placeholder={r.number} maxLength={6} width="8em" onChange={(v) => edit('routes', r.id, 'number', v)} />
                    <span className="editor__note">
                      {r.directions.outbound.stopIds.map((sid) => draft.stops[sid]?.name ?? W.stops.find((x) => x.id === sid)?.name).filter((_, i, a) => i === 0 || i === a.length - 1).join(' ↔ ')}
                      {r.role === 'commute' ? ' · 출근 버스' : ''}
                    </span>
                  </li>
                );
              })}
              <li className="settings__help">버스 앞 행선판(종점)은 종점 정류장 이름을 따라 자동으로 바뀌어요.</li>
            </ul>
          )}

          {tab === 'companies' && (
            <ul className="editor__list">
              {W.companies.map((co) => {
                const c = draft.companies[co.id] ?? {};
                const person = W.people.find((p) => p.id === co.contactPersonId);
                const pc = draft.people[person?.id] ?? {};
                const inPool = W.companyPool.includes(co.id);
                return (
                  <li key={co.id} className={`editor__row ${inPool ? '' : 'is-off'}`}>
                    <Field label="회사 이름" value={c.name} placeholder={co.name} maxLength={14} onChange={(v) => edit('companies', co.id, 'name', v)} />
                    <Field label="하는 일" value={c.job} placeholder={co.job} maxLength={20} width="12em" onChange={(v) => edit('companies', co.id, 'job', v)} />
                    <TimesField key={`${co.id}:${gen}`} initial={c.startTimes} placeholder={co.startTimes.join(', ')}
                      onChange={(times) => { setDraft((d) => setField(d, 'companies', co.id, 'startTimes', times.length ? times : '')); setResult(null); }} />
                    {person && <Field label="담당자" value={pc.name} placeholder={person.name} maxLength={10} width="8em" onChange={(v) => edit('people', person.id, 'name', v)} />}
                    {!inPool && <span className="editor__note">(회사 동네 지도가 생기면 출근 연습에 나와요)</span>}
                  </li>
                );
              })}
            </ul>
          )}

          {tab === 'levels' && <LevelsTab draft={draft} setDraft={(f) => { setDraft(f); setResult(null); }} W={W} />}
        </div>

        {result?.errors?.length > 0 && (
          <div className="settings__warn" role="alert">
            <p><b>저장하지 못했어요. 아래를 고쳐 주세요.</b></p>
            <ul>{result.errors.slice(0, 8).map((e) => <li key={e}>{e}</li>)}</ul>
          </div>
        )}
        {result?.saved && <p className="editor__ok" role="status">저장했어요. 이제 연습에 새 이름이 나와요.</p>}

        <footer className="editor__foot">
          <span className="editor__note">바꾼 것 {diffCount(normalizeCustom(draft))}개{dirty ? ' · 저장 안 함' : ''}</span>
          <BigButton size="sub" variant="ghost" ariaLabel="모두 기본값으로" onPress={resetAll}>모두 기본값으로</BigButton>
          <BigButton size="sub" ariaLabel="편집 저장" onPress={save}>저장</BigButton>
        </footer>
      </div>
    </div>
  );
}

function LevelsTab({ draft, setDraft, W }) {
  const companyName = (id) => draft.companies[id]?.name ?? W.companies.find((c) => c.id === id)?.name ?? id; // 바꾼 이름이 있으면 그것
  const envs = W.practice.environments.filter((e) => ENV_IDS.includes(e.id));
  const [form, setForm] = useState({ targetId: 'E4', baseLevel: 1, title: '', companyId: 'random', weather: ['sunny'], incidents: 0, incidentPool: [], busCount: '' });
  const env = envs.find((e) => e.id === form.targetId);
  const baseL = env?.levels[form.baseLevel];
  const hasBus = baseL?.sequence.some((x) => x.scene === 'busStop');
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const toggle = (key, id) => set({ [key]: form[key].includes(id) ? form[key].filter((x) => x !== id) : [...form[key], id] });
  const canAdd = form.title.trim() && form.weather.length && draft.levels.length < 12;
  const add = () => {
    const lv = { targetId: form.targetId, baseLevel: form.baseLevel, title: form.title.trim(), companyId: form.companyId, weather: form.weather, incidents: form.incidents };
    if (form.incidents > 0 && form.incidentPool.length) lv.incidentPool = form.incidentPool;
    if (hasBus && form.busCount) lv.busCount = Number(form.busCount);
    setDraft((d) => ({ ...d, levels: [...d.levels, lv] }));
    set({ title: '' });
  };
  // 같은 환경에서 몇 단계가 될지 (기본 1~3 다음 번호)
  const numberOf = (i) => 4 + draft.levels.slice(0, i).filter((x) => x.targetId === draft.levels[i].targetId).length;

  return (
    <div className="editor__levels">
      <p className="settings__help">기본 레벨 하나를 바탕으로 회사·날씨·돌발 사건·버스 수를 바꾼 연습을 만들어요. 만든 연습은 '오늘 연습'에서 4단계부터 골라요. (실전 출근은 오픈월드 기준이라 바꾸지 않아요)</p>
      {draft.levels.length > 0 && (
        <ul className="editor__list">
          {draft.levels.map((l, i) => (
            <li key={i} className="editor__row">
              <b>{l.targetId} {numberOf(i)}단계 · {l.title}</b>
              <span className="editor__note">바탕 {l.baseLevel}단계 · {l.companyId === 'random' || !l.companyId ? '회사 랜덤' : companyName(l.companyId)} · 날씨 {(l.weather ?? []).map((w) => W.weather.find((x) => x.id === w)?.name).join('·')}{l.incidents ? ` · 사건 ${l.incidents}개` : ''}{l.busCount ? ` · 버스 ${l.busCount}대` : ''}</span>
              <BigButton size="sub" variant="ghost" ariaLabel={`${l.title} 지우기`} onPress={() => setDraft((d) => ({ ...d, levels: d.levels.filter((_, j) => j !== i) }))}>지우기</BigButton>
            </li>
          ))}
        </ul>
      )}
      <div className="editor__form">
        <label className="editor__field"><span>연습</span>
          <select value={form.targetId} onChange={(e) => set({ targetId: e.target.value, baseLevel: 1 })} aria-label="연습 고르기">
            {envs.map((e) => <option key={e.id} value={e.id}>{e.id} {e.name}</option>)}
          </select>
        </label>
        <label className="editor__field"><span>바탕 레벨</span>
          <select value={form.baseLevel} onChange={(e) => set({ baseLevel: Number(e.target.value) })} aria-label="바탕 레벨">
            {[1, 2, 3].map((n) => <option key={n} value={n}>{n}단계 · {env?.levels[n]?.title}</option>)}
          </select>
        </label>
        <Field label="새 연습 이름" value={form.title} placeholder="예: 우리 학교 앞 정류장" maxLength={16} onChange={(v) => set({ title: v })} />
        <label className="editor__field"><span>회사</span>
          <select value={form.companyId} onChange={(e) => set({ companyId: e.target.value })} aria-label="회사">
            <option value="random">랜덤</option>
            {W.companyPool.map((id) => <option key={id} value={id}>{companyName(id)}</option>)}
          </select>
        </label>
        {hasBus && (
          <label className="editor__field"><span>정류장 버스 수</span>
            <select value={form.busCount} onChange={(e) => set({ busCount: e.target.value })} aria-label="버스 수">
              <option value="">바탕 그대로</option>
              {[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}대</option>)}
            </select>
          </label>
        )}
        <fieldset className="editor__checks"><legend>날씨 (매번 이 중에서)</legend>
          {W.weather.map((w) => <label key={w.id}><input type="checkbox" checked={form.weather.includes(w.id)} onChange={() => toggle('weather', w.id)} /> {w.name}</label>)}
        </fieldset>
        <fieldset className="editor__checks"><legend>돌발 사건</legend>
          {[0, 1, 2].map((n) => <label key={n}><input type="radio" name="inc" checked={form.incidents === n} onChange={() => set({ incidents: n })} /> {n ? `${n}개` : '없음'}</label>)}
          {form.incidents > 0 && W.incidents.filter((x) => x.stageMin <= 4).map((x) => /* stageMin 5('오늘은 30분 일찍')는 아직 화면이 없음 */ <label key={x.id}><input type="checkbox" checked={form.incidentPool.includes(x.id)} onChange={() => toggle('incidentPool', x.id)} /> {x.name}</label>)}
          {form.incidents > 0 && !form.incidentPool.length && <small>사건 종류를 안 고르면 바탕 레벨에 맞는 사건 중에서 뽑아요.</small>}
        </fieldset>
        <BigButton size="sub" ariaLabel="연습 추가" disabled={!canAdd} onPress={add}>연습 추가</BigButton>
      </div>
      <p className="settings__help">사건이 나오는 장면(정류장·걷기 등)이 바탕 레벨에 없으면 그 사건은 화면에 드러나지 않을 수 있어요. 추가한 뒤 '저장'을 눌러야 적용돼요.</p>
    </div>
  );
}

```

## src/scenes/home/PracticeHome.jsx
```jsx
import { useState } from 'react';
import { world } from '../../data/index.js';
import { IMPLEMENTED_SCENES, IMPLEMENTED_FEATURES } from '../../data/practice.js';
import { resolvePractice, stageIdOf, stageStatus, targetsOf } from '../../engine/practice.js';
import BigButton from '../../ui/BigButton.jsx';
import { josa } from '../../engine/korean.js';
import './practiceHome.css';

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

export default function PracticeHome({ student, history = [], seed, studentChoice, onStart, onSwitchStudent, onCard, devButtons }) {
  const a = student.assignment;
  const targets = targetsOf(world.practice);
  const target = targets.find((t) => t.id === a.targetId) ?? targets[0];
  // 선생님이 만든 연습(4단계~)을 지웠으면 1단계로 (M9 편집)
  const level = target.id === 'ORI' || !target.levels[a.level] ? 1 : a.level;
  const L = target.levels[level];
  const runnable = readyLevel(target, level) === level;
  const { companyId } = runnable ? resolvePractice(world, a, seed) : { companyId: null };
  const company = world.companies.find((c) => c.id === companyId);
  // 내가 고르기 (재구성안 4-3): 버튼을 누르면 E1~E8·통합 카드 → 단계 → 시작. 지원 수준은 선생님이 정한 그대로, CBM 아님
  const choices = studentChoice ? targets.filter((t) => t.id !== 'ORI' && readyLevels(t).length > 0) : [];
  const [chooseOpen, setChooseOpen] = useState(false);
  const [pickedId, setPickedId] = useState(null);
  const picked = choices.find((t) => t.id === pickedId) ?? null;
  const start = (t, lv) => onStart({ ...a, targetId: t.id, level: lv, cbm: false, chosen: true }, null);

  return (
    <main className="practice-home">
      <header className="practice-home__me">
        <img src={`/images/characters/poses/${student.characterId}-portrait-v2.png`} alt="" className="practice-home__face" />
        <div>
          <b>{student.nickname}</b>
          <small>오늘도 출근 연습을 해요</small>
        </div>
        <BigButton size="sub" variant="ghost" ariaLabel="학생 바꾸기" onPress={onSwitchStudent}>학생 바꾸기</BigButton>
      </header>

      <section className="practice-home__today">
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
      </section>

      <div className="practice-home__actions">
        <BigButton size="sub" variant="ghost" ariaLabel="내 출근 카드 보기" onPress={onCard}>내 카드 보기</BigButton>
      </div>

      {choices.length > 0 && !chooseOpen && (
        <button type="button" className="practice-home__open" onClick={() => setChooseOpen(true)} aria-label="내가 고르기 열기" data-testid="choose-open">
          ✋ 내가 고르기
        </button>
      )}
      {choices.length > 0 && chooseOpen && (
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
    </main>
  );
}

```

## src/teacher/TodayPractice.jsx
```jsx
import { world } from '../data/index.js';
import { IMPLEMENTED_SCENES, IMPLEMENTED_FEATURES, unlockRule } from '../data/practice.js';
import { stageIdOf, stageStatus, targetsOf } from '../engine/practice.js';
import { unlockProgress } from '../engine/scoring.js';
import { supportLevels } from '../data/supportLevels.js';

// 선생님 '오늘 연습' 배정 카드 (M5 계획·검토: 3번 눌러 10초 안에)
// 연습 대상 → 레벨 → (회사) → 끝. 준비 중인 레벨은 흐리게, 못 누름. 통합 단계에서만 CBM 측정 체크.
const impl = { implementedScenes: IMPLEMENTED_SCENES, implementedFeatures: IMPLEMENTED_FEATURES };
const stageOf = (targetId, level) => world.stages.find((s) => s.id === stageIdOf(targetId, level));
const ready = (targetId, level) => { const st = stageOf(targetId, level); return st && stageStatus(st, impl) === 'ready'; };
const anyReady = (t) => Object.keys(t.levels).some((lv) => ready(t.id, Number(lv)));

const CHOICE_LABELS = [['class', '교실 설정 따르기'], ['on', '이 학생만 켜기'], ['off', '이 학생만 끄기']];

export default function TodayPractice({ student, records = [], onAssign, onNextStudent, studentChoice, onStudentChoice, onChoice }) {
  const a = student.assignment;
  const targets = targetsOf(world.practice);
  const target = targets.find((t) => t.id === a.targetId) ?? targets[0];
  const history = records.filter((r) => r.studentId === student.id);
  const progress = unlockProgress(history, unlockRule);
  const companyName = (id) => world.companies.find((c) => c.id === id)?.name ?? id;
  const set = (patch) => onAssign({ ...a, ...patch });

  const pickTarget = (t) => {
    // 그 대상에서 지금 레벨이 준비 중이면 실행 가능한 가장 낮은 레벨로
    const lv = ready(t.id, a.level) ? a.level : Number(Object.keys(t.levels).find((l) => ready(t.id, Number(l))) ?? 1);
    set({ targetId: t.id, level: t.id === 'ORI' ? 1 : lv, cbm: t.id === 'INT' ? a.cbm : false });
  };

  return (
    <section className="today" aria-label="오늘 연습">
      <div className="today__head">
        <h3>오늘 연습 · {student.nickname}</h3>
        <p className="today__meta">
          지원 수준 <b>{supportLevels[student.level]?.name}</b>
          {' · '}오픈월드 입장 {Math.min(progress.passes, unlockRule.passes)}/{unlockRule.passes}
          {progress.companies.length ? ` (${progress.companies.map(companyName).join(', ')})` : ''}
          {progress.unlocked ? ' · 입장 가능' : ''}
        </p>
        {onNextStudent && <button type="button" className="today__next" onClick={onNextStudent}>다음 학생 →</button>}
      </div>

      <div className="today__targets" role="radiogroup" aria-label="연습 고르기">
        {targets.map((t) => {
          const ok = anyReady(t);
          return (
            <button key={t.id} type="button" role="radio" aria-checked={t.id === a.targetId} disabled={!ok}
              className={`today__target ${t.id === a.targetId ? 'is-on' : ''}`} onClick={() => pickTarget(t)}
              title={ok ? t.name : `${t.name} (준비 중)`}>
              <span className="today__icon">{t.icon}</span>
              <span className="today__name">{t.id !== 'ORI' && t.id !== 'INT' ? `${t.id} ` : ''}{t.name}</span>
              {!ok && <small>준비 중</small>}
            </button>
          );
        })}
      </div>

      {target.id !== 'ORI' && (
        <div className="today__levels" role="radiogroup" aria-label="레벨 고르기">
          {Object.keys(target.levels).map(Number).map((lv) => {
            const L = target.levels[lv];
            const ok = ready(target.id, lv);
            return (
              <button key={lv} type="button" role="radio" aria-checked={a.level === lv} disabled={!ok}
                className={`today__level ${a.level === lv ? 'is-on' : ''}`} onClick={() => set({ level: lv })}>
                <b>{lv}단계</b> · {L.custom ? `✏️ ${L.title}` : L.easy}{!ok && <small> (준비 중)</small>}
              </button>
            );
          })}
        </div>
      )}

      <div className="today__row">
        <label className="today__company">
          회사
          <select value={a.companyId} onChange={(e) => set({ companyId: e.target.value })} aria-label="회사 고르기">
            <option value="random">랜덤 (매번 바뀜)</option>
            {world.companyPool.map((id) => <option key={id} value={id}>{companyName(id)}</option>)}
          </select>
        </label>
        {target.id === 'INT' && (
          <label className="today__check">
            <input type="checkbox" checked={a.cbm} onChange={(e) => set({ cbm: e.target.checked })} />
            CBM 측정 판
            {a.cbm && student.level !== 'ga' && <small className="today__warn"> 지금 {supportLevels[student.level]?.name} 수준이에요. CBM은 같은 지원 수준으로 계속 재야 그래프가 의미 있어요.</small>}
          </label>
        )}
      </div>
      <div className="today__common">
        <label className="today__check">
          <input type="checkbox" checked={Boolean(studentChoice)} onChange={(e) => onStudentChoice?.(e.target.checked)} />
          <b>교실 공통 설정</b> · 모든 학생이 홈에서 '내가 고르기'로 다른 연습도 고를 수 있어요
        </label>
        <div className="today__choice" role="radiogroup" aria-label={`${student.nickname} 내가 고르기`}>
          <span>{student.nickname}:</span>
          {CHOICE_LABELS.map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={(student.choice ?? 'class') === k}
              className={`today__level ${(student.choice ?? 'class') === k ? 'is-on' : ''}`} onClick={() => onChoice?.(k)}>
              {k === 'class' ? `${label} (${studentChoice ? '켜짐' : '꺼짐'})` : label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

```

## src/teacher/CbmChart.jsx
```jsx
import { useMemo, useState } from 'react';
import { world } from '../data/index.js';
import { targetsOf } from '../engine/practice.js';
import { cbmSeries, masteryMap, weakAreas, recordsToCsv } from '../engine/cbm.js';
import { supportLevels } from '../data/supportLevels.js';

// 선생님 CBM 그래프 (M9): 통합 단계 CBM 점수 + 기초선·목표선·추세선·위상 변경선 + 4점 규칙 도움말
// 아래에 하위 환경 숙달 맵(E1~E8 × 1~3단계)과 영역별 약점, CSV 내려받기.
const W = 640; const H = 260; const PAD = { l: 40, r: 16, t: 16, b: 34 };
const STATE_LABEL = { none: '기록 없음', practicing: '연습 중', mastered: '숙달' };
const PHASE_PRESETS = ['지원 수준 바꿈', '교수 전략 바꿈', '목표 바꿈'];

function downloadCsv(text, name) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function CbmChart({ student, records, onPlan }) {
  const plan = student.cbmPlan ?? { goal: null, phases: [] };
  const [phaseLabel, setPhaseLabel] = useState(PHASE_PRESETS[0]);
  const series = useMemo(() => cbmSeries(records, { goal: plan.goal, phaseChanges: plan.phases }), [records, plan.goal, plan.phases]);
  const mastery = useMemo(() => masteryMap(records), [records]);
  const weak = useMemo(() => weakAreas(records, { lastN: 5 }), [records]);
  const targets = targetsOf(world.practice).filter((t) => /^E[1-8]$/.test(t.id));
  const areaName = (id) => world.rubric.areas.find((a) => a.id === id)?.name ?? id;

  const { points, baseline, aimLine, trend, phases, decision } = series;
  const maxI = Math.max(10, points.length + 1, aimLine?.to.i ?? 0);
  const x = (i) => PAD.l + ((i - 0.5) / maxI) * (W - PAD.l - PAD.r);
  const y = (v) => PAD.t + (1 - v / 100) * (H - PAD.t - PAD.b);
  const goal = plan.goal ?? { total: 80, byIndex: 12 };
  const setGoal = (patch) => onPlan({ ...plan, goal: { ...goal, ...patch } });

  return (
    <div className="cbm">
      <div className="cbm__chartwrap">
        <svg className="cbm__chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`통합 단계 CBM 그래프, 측정 ${points.length}번`}>
          {[0, 25, 50, 75, 100].map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="#eadfcd" />
              <text x={PAD.l - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#8a7a66">{v}</text>
            </g>
          ))}
          {Array.from({ length: maxI }, (_, k) => k + 1).map((i) => (
            <text key={i} x={x(i)} y={H - PAD.b + 16} textAnchor="middle" fontSize="10" fill="#8a7a66">{i}</text>
          ))}
          <text x={(W + PAD.l) / 2} y={H - 4} textAnchor="middle" fontSize="11" fill="#8a7a66">측정 회차</text>
          {phases.map((p) => (
            <g key={`${p.startI}-${p.label}`} className="cbm__phase">
              <line x1={x(p.startI - 0.5)} x2={x(p.startI - 0.5)} y1={PAD.t} y2={H - PAD.b} stroke="#5b6476" strokeDasharray="5 4" />
              <text x={x(p.startI - 0.5) + 4} y={PAD.t + 11} fontSize="11" fill="#5b6476">{p.label}</text>
            </g>
          ))}
          {baseline.median != null && (
            <line className="cbm__baseline" x1={x(1) - 8} x2={x(Math.max(1, baseline.count)) + 8} y1={y(baseline.median)} y2={y(baseline.median)} stroke="#8a7a66" strokeWidth="3" opacity=".6" />
          )}
          {aimLine && (
            <line className="cbm__aim" x1={x(aimLine.from.i)} y1={y(aimLine.from.y)} x2={x(aimLine.to.i)} y2={y(aimLine.to.y)} stroke="#2fae6a" strokeWidth="2.5" strokeDasharray="8 5" />
          )}
          {trend && (
            <line className="cbm__trend" x1={x(trend.from.i)} y1={y(Math.max(0, Math.min(100, trend.from.y)))} x2={x(trend.to.i)} y2={y(Math.max(0, Math.min(100, trend.to.y)))} stroke="#e56f00" strokeWidth="2.5" />
          )}
          {points.length > 1 && (
            <polyline fill="none" stroke="#2356c4" strokeWidth="2" points={points.map((p) => `${x(p.i)},${y(p.total)}`).join(' ')} />
          )}
          {points.map((p) => (
            <circle key={p.i} className="cbm__pt" cx={x(p.i)} cy={y(p.total)} r="5.5" fill={p.i <= baseline.count ? '#fff' : '#2356c4'} stroke="#2356c4" strokeWidth="2.5">
              <title>{`${p.i}회 · ${p.total}점 · ${supportLevels[p.support]?.name ?? ''} 수준`}</title>
            </circle>
          ))}
        </svg>
        <ul className="cbm__legend">
          <li><i className="lg-pt" />측정 점수 (빈 점 = 기초선)</li>
          <li><i className="lg-aim" />목표선</li>
          <li><i className="lg-trend" />추세선</li>
          <li><i className="lg-phase" />위상 변경</li>
        </ul>
      </div>

      <p className={`cbm__decision is-${decision.code}`} role="status">
        <b>판단 도움말</b> {decision.text}
        {baseline.median != null && <small> · 기초선 중앙값 {baseline.median}점{baseline.complete ? '' : ` (기초선 측정 ${baseline.count}/3)`}</small>}
      </p>

      <div className="cbm__controls">
        <div className="cbm__goal">
          <span>목표</span>
          <button type="button" aria-label="목표 회차 줄이기" onClick={() => setGoal({ byIndex: Math.max(4, goal.byIndex - 1) })}>−</button>
          <b>{goal.byIndex}번째 측정까지</b>
          <button type="button" aria-label="목표 회차 늘리기" onClick={() => setGoal({ byIndex: Math.min(60, goal.byIndex + 1) })}>+</button>
          <button type="button" aria-label="목표 점수 줄이기" onClick={() => setGoal({ total: Math.max(0, goal.total - 5) })}>−</button>
          <b>{goal.total}점</b>
          <button type="button" aria-label="목표 점수 늘리기" onClick={() => setGoal({ total: Math.min(100, goal.total + 5) })}>+</button>
          {!plan.goal && <small>(아직 저장 안 됨 — 버튼을 누르면 저장돼요)</small>}
        </div>
        <div className="cbm__phasectl">
          <select aria-label="위상 변경 이름" value={phaseLabel} onChange={(e) => setPhaseLabel(e.target.value)}>
            {PHASE_PRESETS.map((p) => <option key={p}>{p}</option>)}
          </select>
          <button type="button" onClick={() => onPlan({ ...plan, phases: [...plan.phases, { at: Date.now(), label: phaseLabel }] })}>지금부터 위상 바꾸기</button>
          {plan.phases.length > 0 && !points.some((p) => p.at >= plan.phases[plan.phases.length - 1].at) && <small>새 위상은 다음 측정부터 그래프에 보여요.</small>}
          {plan.phases.length > 0 && (
            <button type="button" className="cbm__undo" onClick={() => onPlan({ ...plan, phases: plan.phases.slice(0, -1) })}>마지막 위상 지우기</button>
          )}
        </div>
      </div>

      <div className="cbm__grid">
        <section>
          <h4>하위 환경 숙달 맵 <small>(최근 3번 모두 80점 이상 + 무오류 1번 = 숙달)</small></h4>
          <table className="cbm__mastery">
            <thead><tr><th>연습</th><th>1단계</th><th>2단계</th><th>3단계</th></tr></thead>
            <tbody>
              {targets.map((t) => (
                <tr key={t.id}>
                  <th>{t.icon} {t.name}</th>
                  {[1, 2, 3].map((lv) => {
                    const c = mastery[t.id]?.[lv];
                    return (
                      <td key={lv} className={`is-${c?.state ?? 'none'}`} title={STATE_LABEL[c?.state ?? 'none']}>
                        {c && c.state !== 'none' ? <>{STATE_LABEL[c.state]}<small>{c.tries}번 · 최근 {c.recentAvg}점</small></> : '—'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section>
          <h4>영역별 약점 <small>(최근 5판 평균, 0~3)</small></h4>
          {weak.length ? (
            <ul className="cbm__weak">
              {weak.map((w) => (
                <li key={w.area}><span>{areaName(w.area)}</span><i style={{ width: `${(w.avg / 3) * 100}%` }} className={w.avg < 1.5 ? 'is-low' : w.avg < 2.5 ? 'is-mid' : ''} /><em>{w.avg}</em></li>
              ))}
            </ul>
          ) : <p className="settings__help">아직 채점된 기록이 없어요.</p>}
          <button type="button" className="cbm__csv" disabled={!records.length}
            onClick={() => downloadCsv(recordsToCsv(records, { studentName: student.nickname }), `연습기록_${student.nickname}.csv`)}>
            기록 CSV 내려받기 (엑셀)
          </button>
        </section>
      </div>
    </div>
  );
}

```

## src/data/index.js
```jsx
// 데이터 묶음 + 무결성 검사 (GOAL M1: 없는 id를 가리키면 실패)
// validateWorld는 순수 함수라 테스트와 (M9) 편집 화면 저장 전 검사에 함께 쓴다.
import { city } from './world/city.js';
import { stops } from './world/stops.js';
import { routes } from './world/routes.js';
import { companies, items } from './world/companies.js';
import { people } from './world/people.js';
import { weather, incidents, EFFECT_TYPES, recoveries } from './world/events.js';
import * as practiceModule from './practice.js';

const practice = { ...practiceModule }; // 모듈 객체는 복사(structuredClone)가 안 되므로 보통 객체로
import { expandPractice, targetsOf } from '../engine/practice.js';
import { rubric } from './rubric.js';
import { supportLevels } from './supportLevels.js';
import { applyCustom, diffCount } from '../engine/customData.js';

// stages = 연습 과정(오리엔테이션·E1~E8·통합)을 레벨별로 펼친 판 설계 목록 (id: 'ORI'·'E4-L1'·'INT-L2')
const stages = expandPractice(practice);
export const world = { city, stops, routes, companies, items, people, weather, incidents, recoveries, stages, practice, busPools: practice.busPools, companyPool: practice.COMPANY_POOL, rubric, supportLevels };

// 선생님 편집(M9): 기본 데이터는 BASE_WORLD로 그대로 두고, 고친 것(custom)을 합친 결과로 world를 바꿔 끼운다.
// 화면·엔진은 모두 같은 world 객체를 보므로, 저장 상태가 바뀌면(useAppState) 다음 그리기부터 새 이름이 나온다.
export const BASE_WORLD = Object.freeze({ ...world });
let appliedKey = 'null';
export function applyWorldCustom(custom) {
  const key = JSON.stringify(custom ?? null);
  if (key === appliedKey) return false;
  appliedKey = key;
  const empty = !custom || diffCount(custom) === 0;
  Object.assign(world, empty ? BASE_WORLD : applyCustom(BASE_WORLD, custom));
  if (empty) delete world.customApplied;
  return true;
}

const BUS_TYPES = ['trunk', 'branch', 'express', 'circular', 'village'];
// 장면 종류 (만들어진 것은 practice.IMPLEMENTED_SCENES)
const SCENES = ['card', 'alarm', 'bag', 'mapApp', 'morning', 'weatherApp', 'entryItems', 'walk', 'busStop', 'busRide', 'contact', 'clockIn', 'work', 'clockOut', 'result'];

export function validateWorld(w = world) {
  const errors = [];
  const err = (msg) => errors.push(msg);
  const byId = (list) => new Map(list.map((x) => [x.id, x]));

  // 1) id 중복
  for (const [label, list] of Object.entries({ stops: w.stops, routes: w.routes, companies: w.companies, items: w.items, people: w.people, stages: w.stages, weather: w.weather, incidents: w.incidents })) {
    const seen = new Set();
    for (const x of list) {
      if (!x.id) err(`${label}: id가 없는 항목`);
      else if (seen.has(x.id)) err(`${label}: id 중복 '${x.id}'`);
      seen.add(x.id);
    }
  }
  const stopMap = byId(w.stops);
  const routeMap = byId(w.routes);
  const itemMap = byId(w.items);
  const peopleMap = byId(w.people);
  const companyMap = byId(w.companies);
  const weatherMap = byId(w.weather);
  const areaIds = new Set(w.rubric.areas.map((a) => a.id));

  // 2) 정류장: 짝 정류장은 서로를 가리킨다, arsId는 5자리이고 겹치지 않는다
  const ars = new Set();
  for (const s of w.stops) {
    if (!/^\d{5}$/.test(s.arsId)) err(`정류장 '${s.id}': arsId는 5자리 숫자여야 함`);
    if (ars.has(s.arsId)) err(`정류장 '${s.id}': arsId 중복 ${s.arsId}`);
    ars.add(s.arsId);
    if (s.pairStopId) {
      const p = stopMap.get(s.pairStopId);
      if (!p) err(`정류장 '${s.id}': 짝 정류장 '${s.pairStopId}' 없음`);
      else if (p.pairStopId !== s.id) err(`정류장 '${s.id}': 짝 정류장 '${p.id}'이 되돌아 가리키지 않음`);
    }
    if (s.isTerminal && s.toward) err(`정류장 '${s.id}': 기·종점은 toward를 비워 둠`);
    if (!s.isTerminal && !s.toward) err(`정류장 '${s.id}': 방면(toward)이 없음`);
  }

  // 3) 노선: 정류장 존재, 구간 시간 개수, 행선판 = 마지막 정류장 이름, 버스 종류
  for (const r of w.routes) {
    if (!BUS_TYPES.includes(r.busType)) err(`노선 '${r.id}': busType '${r.busType}' 잘못됨`);
    for (const dirName of ['outbound', 'inbound']) {
      const d = r.directions?.[dirName];
      if (!d) { err(`노선 '${r.id}': ${dirName} 없음`); continue; }
      for (const sid of d.stopIds) if (!stopMap.has(sid)) err(`노선 '${r.id}' ${dirName}: 정류장 '${sid}' 없음`);
      // 엔진 전제: 한 방향에 같은 정류장이 두 번 나오지 않는다 (순환·회차 노선 미지원)
      if (new Set(d.stopIds).size !== d.stopIds.length) err(`노선 '${r.id}' ${dirName}: 같은 정류장이 두 번 나옴`);
      if (d.segmentMinutes.length !== d.stopIds.length - 1) err(`노선 '${r.id}' ${dirName}: 구간 시간 개수가 정류장 수 - 1과 다름`);
      if (d.segmentMinutes.some((m) => !(m > 0))) err(`노선 '${r.id}' ${dirName}: 구간 시간은 0보다 커야 함`);
      const last = stopMap.get(d.stopIds.at(-1));
      if (last && last.name !== d.headsign) err(`노선 '${r.id}' ${dirName}: 행선판 '${d.headsign}'이 마지막 정류장 이름 '${last.name}'과 다름`);
      // 한 방향 안에서는 같은 길가(a 또는 b)만 지난다
      const sides = new Set(d.stopIds.map((sid) => stopMap.get(sid)?.side).filter((x) => x && x !== 'T'));
      if (sides.size > 1) err(`노선 '${r.id}' ${dirName}: 한 방향에 a·b 길가가 섞여 있음`);
    }
  }

  // 4) 회사: 노선이 타는 정류장 → 내리는 정류장 순서로 지나간다
  for (const c of w.companies) {
    const r = routeMap.get(c.routeId);
    if (!r) { err(`회사 '${c.id}': 노선 '${c.routeId}' 없음`); continue; }
    const ids = r.directions[c.direction]?.stopIds ?? [];
    const bi = ids.indexOf(c.boardStopId);
    const ai = ids.indexOf(c.alightStopId);
    if (bi < 0) err(`회사 '${c.id}': 노선 ${r.number} ${c.direction}이 타는 정류장 '${c.boardStopId}'에 서지 않음`);
    if (ai < 0) err(`회사 '${c.id}': 노선 ${r.number} ${c.direction}이 내리는 정류장 '${c.alightStopId}'에 서지 않음`);
    if (bi >= 0 && ai >= 0 && bi >= ai) err(`회사 '${c.id}': 내리는 정류장이 타는 정류장보다 앞에 있음`);
    if (!peopleMap.has(c.contactPersonId)) err(`회사 '${c.id}': 담당자 '${c.contactPersonId}' 없음`);
    for (const it of [...c.requiredItems, ...c.extraItems]) if (!itemMap.has(it)) err(`회사 '${c.id}': 물건 '${it}' 없음`);
    if (!c.startTimes?.length || c.startTimes.some((t) => !/^\d{2}:\d{2}$/.test(t))) err(`회사 '${c.id}': 출근 시간 형식 오류`);
  }
  for (const p of w.people) if (p.companyId && !companyMap.has(p.companyId)) err(`사람 '${p.id}': 회사 '${p.companyId}' 없음`);

  // 5) 사건: 효과 종류, 물건, 정류장 이동 가능 여부
  const allEffects = [...w.weather.flatMap((x) => x.effects.map((e) => [x.id, e])), ...w.incidents.flatMap((x) => x.effects.map((e) => [x.id, e]))];
  for (const [owner, e] of allEffects) {
    if (!EFFECT_TYPES.includes(e.type)) err(`사건 '${owner}': 효과 '${e.type}'은 정해진 종류가 아님`);
    if (e.type === 'requireItem') for (const it of e.itemIds) if (!itemMap.has(it)) err(`사건 '${owner}': 물건 '${it}' 없음`);
    if (e.type === 'relocateStop') {
      if (!stopMap.has(e.stopId) || !stopMap.has(e.toStopId)) err(`사건 '${owner}': 정류장 없음`);
      // 그 정류장에 서는 출근 노선은 옮겨 간 정류장에도 서야 한다
      for (const c of w.companies) {
        if (c.boardStopId !== e.stopId) continue;
        const ids = routeMap.get(c.routeId)?.directions[c.direction]?.stopIds ?? [];
        if (!ids.includes(e.toStopId)) err(`사건 '${owner}': 회사 '${c.id}'의 노선이 임시 정류장 '${e.toStopId}'에 서지 않음`);
      }
    }
  }

  // 6) 연습 단계(레벨): 연결과 기획 정합성
  for (const pid of w.companyPool ?? []) if (!companyMap.has(pid)) err(`연습: 출근 가능 회사 '${pid}' 없음`);
  for (const t of targetsOf(w.practice ?? { orientation: { levels: {} }, environments: [], integration: { levels: {} } })) {
    if (t.id !== 'ORI') for (const lv of [1, 2, 3]) if (!t.levels[lv]) err(`연습 '${t.id}': 레벨 ${lv} 없음`);
    for (const a of t.rubricAreas ?? []) if (!areaIds.has(a)) err(`연습 '${t.id}': 루브릭 영역 '${a}' 없음`);
    if (!t.taskAnalysis?.length) err(`연습 '${t.id}': 과제분석 목록 없음`);
  }
  const incidentIds = new Set(w.incidents.map((x) => x.id));
  for (const s of w.stages) {
    const companies = s.companyId === 'random' ? (w.companyPool ?? []).map((id) => companyMap.get(id)).filter(Boolean) : [companyMap.get(s.companyId)];
    if (!companies[0]) { err(`단계 '${s.id}': 회사 '${s.companyId}' 없음`); continue; }
    const c = companies[0];
    for (const wid of s.random.weather) if (!weatherMap.has(wid)) err(`단계 '${s.id}': 날씨 '${wid}' 없음`);
    for (const iid of s.random.incidentPool ?? []) if (!incidentIds.has(iid)) err(`단계 '${s.id}': 사건 '${iid}' 없음`);
    const pool = w.busPools[s.random.busPool];
    if (!pool) err(`단계 '${s.id}': 버스 묶음 '${s.random.busPool}' 없음`);
    for (const co of companies) for (const rid of pool ?? []) {
      const r = routeMap.get(rid);
      if (!r) { err(`단계 '${s.id}': 버스 묶음의 노선 '${rid}' 없음`); continue; }
      const servesBoard = Object.values(r.directions).some((d) => d.stopIds.includes(co.boardStopId));
      if (!servesBoard) err(`단계 '${s.id}': 섞는 버스 ${r.number}이 타는 정류장에 서지 않음`);
    }
    const scenes = s.sequence.map((x) => x.scene);
    for (const x of s.sequence) {
      if (!SCENES.includes(x.scene)) err(`단계 '${s.id}': 장면 '${x.scene}' 모름`);
      if (x.rubricArea && !areaIds.has(x.rubricArea)) err(`단계 '${s.id}': 루브릭 영역 '${x.rubricArea}' 없음`);
    }
    if (scenes.at(-1) !== 'result') err(`단계 '${s.id}': 마지막 장면은 result여야 함`);
    // 물건이 필요한 날씨가 나올 수 있으면 날씨 준비물 장면이 있어야 한다
    const needsItems = s.random.weather.some((wid) => weatherMap.get(wid)?.effects.some((e) => e.type === 'requireItem'));
    const hasWeatherItems = s.sequence.some((x) => x.scene === 'entryItems' && x.params?.itemsMode === 'weather');
    const playsHome = s.sequence.some((x) => ['card', 'morning', 'entryItems', 'walk'].includes(x.scene) && (x.scene !== 'walk' || x.params?.from === 'home'));
    if (needsItems && playsHome && !hasWeatherItems) err(`단계 '${s.id}': 물건이 필요한 날씨가 나오는데 날씨 준비물 장면이 없음`);
    if (hasWeatherItems && !scenes.includes('weatherApp')) err(`단계 '${s.id}': 날씨 준비물 장면 앞에 날씨 확인 장면이 없음`);
    if (s.random.incidents > 0 && s.contactRule !== 'whenLate') err(`단계 '${s.id}': 사건이 있는데 회사 연락 규칙이 없음`);
    if (s.random.oppositeDirection && !s.sequence.some((x) => x.scene === 'walk' && x.params?.chooseSide)) err(`단계 '${s.id}': 반대 방향 함정이 있는데 길 건너편 고르기가 없음`);
    if (s.random.trapStopId) {
      // 함정 정류장은 (그 판에 나올 수 있는 회사 중 적어도 하나에서) 타는 곳과 내리는 곳 사이
      const ok = companies.some((co) => {
        const ids = routeMap.get(co.routeId).directions[co.direction].stopIds;
        const ti = ids.indexOf(s.random.trapStopId);
        return ti > ids.indexOf(co.boardStopId) && ti < ids.indexOf(co.alightStopId);
      });
      if (!ok) err(`단계 '${s.id}': 함정 정류장은 타는 곳과 내리는 곳 사이에 있어야 함`);
    }
  }
  return errors;
}

```

## src/engine/customData.js
```jsx
import { expandPractice, stageIdOf } from './practice.js';
import { validateWorld } from '../data/index.js';

const VERSION = 1;
const MAX_LEVELS = 12;
const MAX_START_TIMES = 4;
const MAX_WEATHER = 5;

const ARS_RE = /^\d{5}$/;
const BUS_NUMBER_RE = /^[0-9A-Za-z가-힣-]{1,6}$/;
const START_TIME_RE = /^(0[5-9]|1[0-2]):[0-5]\d$/;
const TARGET_ID_RE = /^E[1-8]$/;

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function cleanString(value, maxLen) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const cut = maxLen ? trimmed.slice(0, maxLen).trim() : trimmed;
  return cut || undefined;
}

function cleanStringArray(value, maxLen) {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set();
  const out = [];
  for (const item of value) {
    const s = cleanString(item);
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (maxLen && out.length >= maxLen) break;
  }
  return out.length > 0 ? out : undefined;
}

function cleanStartTimes(value) {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set();
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const s = item.trim();
    if (START_TIME_RE.test(s)) seen.add(s);
  }
  const sorted = [...seen].sort().slice(0, MAX_START_TIMES);
  return sorted.length > 0 ? sorted : undefined;
}

function normalizeMap(rawMap, cleanEntry) {
  const out = {};
  if (!isPlainObject(rawMap)) return out;
  for (const [key, val] of Object.entries(rawMap)) {
    if (typeof key !== 'string' || !key.trim() || !isPlainObject(val)) continue;
    const cleaned = cleanEntry(val);
    if (Object.keys(cleaned).length > 0) out[key] = cleaned;
  }
  return out;
}

function deepClone(value) {
  if (Array.isArray(value)) return value.map(deepClone);
  if (isPlainObject(value)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = deepClone(v);
    return out;
  }
  return value;
}

function toList(col) {
  if (Array.isArray(col)) return col;
  if (isPlainObject(col)) return Object.values(col);
  return [];
}

function hasId(col, id) {
  if (Array.isArray(col)) {
    return col.some((item) => (typeof item === 'string' ? item === id : item?.id === id));
  }
  if (isPlainObject(col)) return Object.prototype.hasOwnProperty.call(col, id);
  return false;
}

function mapCollection(col, fn) {
  if (Array.isArray(col)) {
    let changed = false;
    const next = col.map((item) => {
      const updated = fn(item, item?.id);
      if (updated !== item) changed = true;
      return updated;
    });
    return changed ? next : col;
  }
  if (isPlainObject(col)) {
    let changed = false;
    const next = {};
    for (const [key, item] of Object.entries(col)) {
      const updated = fn(item, key);
      if (updated !== item) changed = true;
      next[key] = updated;
    }
    return changed ? next : col;
  }
  return col;
}

export function pairBaseOf(stopId) {
  if (typeof stopId !== 'string') return stopId;
  if (stopId.length > 2 && (stopId.endsWith('-a') || stopId.endsWith('-b'))) {
    return stopId.slice(0, -2);
  }
  return stopId;
}

export function normalizeCustom(raw) {
  const empty = {
    version: VERSION,
    stops: {},
    routes: {},
    companies: {},
    people: {},
    levels: [],
  };
  if (!isPlainObject(raw)) return empty;

  const stops = normalizeMap(raw.stops, (v) => {
    const entry = {};
    const name = cleanString(v.name, 12);
    if (name) entry.name = name;
    if (typeof v.arsId === 'string') {
      const ars = v.arsId.trim();
      if (ARS_RE.test(ars)) entry.arsId = ars;
    }
    const toward = cleanString(v.toward, 16);
    if (toward) entry.toward = toward;
    return entry;
  });

  const routes = normalizeMap(raw.routes, (v) => {
    const entry = {};
    if (typeof v.number === 'string') {
      const num = v.number.trim();
      if (BUS_NUMBER_RE.test(num)) entry.number = num;
    }
    return entry;
  });

  const companies = normalizeMap(raw.companies, (v) => {
    const entry = {};
    const name = cleanString(v.name, 14);
    if (name) entry.name = name;
    const job = cleanString(v.job, 20);
    if (job) entry.job = job;
    const startTimes = cleanStartTimes(v.startTimes);
    if (startTimes) entry.startTimes = startTimes;
    return entry;
  });

  const people = normalizeMap(raw.people, (v) => {
    const entry = {};
    const name = cleanString(v.name, 10);
    if (name) entry.name = name;
    return entry;
  });

  const levels = [];
  if (Array.isArray(raw.levels)) {
    for (const item of raw.levels) {
      if (levels.length >= MAX_LEVELS) break;
      if (!isPlainObject(item)) continue;

      const targetId = typeof item.targetId === 'string' ? item.targetId.trim() : '';
      if (!TARGET_ID_RE.test(targetId)) continue;

      if (!Number.isInteger(item.baseLevel) || item.baseLevel < 1 || item.baseLevel > 3) continue;

      const title = cleanString(item.title, 16);
      if (!title) continue;

      const lv = { targetId, baseLevel: item.baseLevel, title };

      const easy = cleanString(item.easy, 20);
      if (easy) lv.easy = easy;

      const companyId = cleanString(item.companyId);
      if (companyId) lv.companyId = companyId;

      const weather = cleanStringArray(item.weather, MAX_WEATHER);
      if (weather) lv.weather = weather;

      if (Number.isInteger(item.incidents) && item.incidents >= 0 && item.incidents <= 2) {
        lv.incidents = item.incidents;
      }

      if (item.incidentPool === null) {
        lv.incidentPool = null;
      } else {
        const pool = cleanStringArray(item.incidentPool);
        if (pool) lv.incidentPool = pool;
      }

      if (Number.isInteger(item.busCount) && item.busCount >= 2 && item.busCount <= 5) {
        lv.busCount = item.busCount;
      }

      levels.push(lv);
    }
  }

  return { version: VERSION, stops, routes, companies, people, levels };
}

export function applyCustom(world, custom) {
  const c = normalizeCustom(custom);

  // 1. 정류장 이름 변경 추적 및 덮어쓰기 (+ 다른 정류장 toward 자동 갱신)
  const renamedNames = new Map();
  for (const stop of toList(world.stops)) {
    const patch = c.stops[stop.id];
    if (patch?.name && patch.name !== stop.name) {
      const existing = renamedNames.get(stop.name);
      if (existing) {
        existing.ids.add(stop.id);
      } else {
        renamedNames.set(stop.name, { newName: patch.name, ids: new Set([stop.id]) });
      }
    }
  }

  const nextStops = mapCollection(world.stops, (stop) => {
    const patch = c.stops[stop.id];
    const nextName = patch?.name !== undefined ? patch.name : stop.name;
    const nextArsId = patch?.arsId !== undefined ? patch.arsId : stop.arsId;

    let nextToward = stop.toward;
    if (patch?.toward !== undefined) {
      nextToward = patch.toward;
    } else if (typeof stop.toward === 'string' && stop.toward.endsWith(' 방면')) {
      const refName = stop.toward.slice(0, -' 방면'.length);
      const renamed = renamedNames.get(refName);
      if (renamed && (renamed.ids.size > 1 || !renamed.ids.has(stop.id))) {
        nextToward = `${renamed.newName} 방면`;
      }
    }

    if (nextName === stop.name && nextArsId === stop.arsId && nextToward === stop.toward) {
      return stop;
    }
    return { ...stop, name: nextName, arsId: nextArsId, toward: nextToward };
  });

  const stopNameById = new Map();
  for (const stop of toList(nextStops)) {
    stopNameById.set(stop.id, stop.name);
  }

  // 2. 노선 번호·안내 덮어쓰기 및 행선판(headsign) 재계산
  const nextRoutes = mapCollection(world.routes, (route) => {
    const patch = c.routes[route.id];
    let nextNumber = route.number;
    let nextAnnounce = route.announce;
    if (patch?.number !== undefined) {
      nextNumber = patch.number;
      nextAnnounce = `${patch.number}번`;
    }

    let nextDirections = route.directions;
    if (isPlainObject(route.directions)) {
      let dirChanged = false;
      const builtDirs = {};
      for (const [dirKey, dir] of Object.entries(route.directions)) {
        const lastStopId = Array.isArray(dir?.stopIds) ? dir.stopIds[dir.stopIds.length - 1] : undefined;
        const lastStopName = lastStopId !== undefined ? stopNameById.get(lastStopId) : undefined;
        if (lastStopName !== undefined && lastStopName !== dir.headsign) {
          builtDirs[dirKey] = { ...dir, headsign: lastStopName };
          dirChanged = true;
        } else {
          builtDirs[dirKey] = dir;
        }
      }
      if (dirChanged) nextDirections = builtDirs;
    }

    if (
      nextNumber === route.number &&
      nextAnnounce === route.announce &&
      nextDirections === route.directions
    ) {
      return route;
    }
    return { ...route, number: nextNumber, announce: nextAnnounce, directions: nextDirections };
  });

  // 3. 회사 덮어쓰기
  const nextCompanies = mapCollection(world.companies, (company) => {
    const patch = c.companies[company.id];
    if (!patch) return company;
    const next = { ...company };
    if (patch.name !== undefined) next.name = patch.name;
    if (patch.job !== undefined) next.job = patch.job;
    if (patch.startTimes !== undefined) next.startTimes = [...patch.startTimes];
    return next;
  });

  // 4. 사람 덮어쓰기
  const nextPeople = mapCollection(world.people, (person) => {
    const patch = c.people[person.id];
    if (!patch || patch.name === undefined || patch.name === person.name) return person;
    return { ...person, name: patch.name };
  });

  // 5. 연습 레벨 추가 및 stages 재확장
  let nextPractice = world.practice;
  let nextStages = world.stages;

  if (c.levels.length > 0 && Array.isArray(world.practice?.environments)) {
    const nextEnvs = [...world.practice.environments];
    const clonedEnvIndices = new Set();
    const customStageIds = new Set();
    let practiceChanged = false;

    for (const lvSpec of c.levels) {
      const envIdx = nextEnvs.findIndex((e) => e.id === lvSpec.targetId);
      if (envIdx === -1) continue;

      const origEnv = nextEnvs[envIdx];
      const base = origEnv.levels?.[lvSpec.baseLevel];
      if (!base) continue;

      let nextLvNum = null;
      for (let n = 4; n <= 9; n += 1) {
        if (!Object.prototype.hasOwnProperty.call(origEnv.levels, n)) {
          nextLvNum = n;
          break;
        }
      }
      if (nextLvNum === null) continue;

      if (!clonedEnvIndices.has(envIdx)) {
        nextEnvs[envIdx] = { ...origEnv, levels: { ...origEnv.levels } };
        clonedEnvIndices.add(envIdx);
      }

      const cloned = deepClone(base);
      cloned.title = lvSpec.title;
      cloned.easy = lvSpec.easy ?? lvSpec.title; // 학생 홈 버튼에 선생님이 붙인 이름이 보이게 (브라우저 확인)
      cloned.custom = true;

      if (lvSpec.companyId !== undefined) {
        cloned.companyId = lvSpec.companyId;
      }

      cloned.random = isPlainObject(cloned.random) ? cloned.random : {};
      if (lvSpec.weather !== undefined) {
        cloned.random.weather = [...lvSpec.weather];
      }
      if (lvSpec.incidents !== undefined) {
        cloned.random.incidents = lvSpec.incidents;
      }
      if (lvSpec.incidentPool === null) {
        delete cloned.random.incidentPool;
      } else if (lvSpec.incidentPool !== undefined) {
        cloned.random.incidentPool = [...lvSpec.incidentPool];
      }

      if (lvSpec.busCount !== undefined && Array.isArray(cloned.sequence)) {
        for (const step of cloned.sequence) {
          if (step && step.scene === 'busStop') {
            step.params = { ...(isPlainObject(step.params) ? step.params : {}), busCount: lvSpec.busCount };
          }
        }
      }

      if ((cloned.random.incidents ?? 0) > 0 && !cloned.contactRule) {
        cloned.contactRule = 'whenLate';
      }
      // order(난이도)는 바탕 레벨 그대로. 다만 사건을 넣었는데 종류를 안 골랐으면 사건 데이터의 stageMin(4)을 넘게 해서
      // 기본 사건들(늦잠·지연·만원 등) 중에서 뽑히게 (Claude 검토: 레벨 번호를 난이도로 쓰면 9단계가 모든 사건을 엶)
      if ((cloned.random.incidents ?? 0) > 0 && !cloned.random.incidentPool) {
        cloned.order = Math.max(cloned.order ?? 0, 4);
      }

      nextEnvs[envIdx].levels[nextLvNum] = cloned;
      customStageIds.add(stageIdOf(lvSpec.targetId, nextLvNum));
      practiceChanged = true;
    }

    if (practiceChanged) {
      nextPractice = { ...world.practice, environments: nextEnvs };
      nextStages = expandPractice(nextPractice).map((stage) =>
        customStageIds.has(stage.id) ? { ...stage, custom: true } : stage,
      );
    }
  }

  return {
    ...world,
    stops: nextStops,
    routes: nextRoutes,
    companies: nextCompanies,
    people: nextPeople,
    practice: nextPractice,
    stages: nextStages,
    customApplied: true,
  };
}

function findNonPairNameCollisions(stops) {
  const byName = new Map();
  for (const s of toList(stops)) {
    if (!s?.name) continue;
    let list = byName.get(s.name);
    if (!list) {
      list = [];
      byName.set(s.name, list);
    }
    list.push(s);
  }

  const collisions = new Map();
  for (const [name, group] of byName.entries()) {
    if (group.length < 2) continue;
    for (let i = 0; i < group.length; i += 1) {
      for (let j = i + 1; j < group.length; j += 1) {
        const a = group[i];
        const b = group[j];
        if (a.pairStopId === b.id || b.pairStopId === a.id) continue;
        const pairKey = a.id < b.id ? `${a.id}\0${b.id}` : `${b.id}\0${a.id}`;
        collisions.set(pairKey, name);
      }
    }
  }
  return collisions;
}

export function validateCustom(world, custom) {
  const norm = normalizeCustom(custom);
  const nextWorld = applyCustom(world, norm);
  const errors = [];

  // 1. 기본 world 무결성 검사 (arsId 중복 포함)
  const worldErrors = validateWorld(nextWorld);
  if (Array.isArray(worldErrors)) {
    errors.push(...worldErrors);
  }

  // 2. 버스 번호 중복 검사
  const routeCountByNumber = new Map();
  for (const route of toList(nextWorld.routes)) {
    if (!route?.number) continue;
    routeCountByNumber.set(route.number, (routeCountByNumber.get(route.number) ?? 0) + 1);
  }
  for (const [num, count] of routeCountByNumber.entries()) {
    if (count === 2) {
      errors.push(`버스 번호 '${num}'이 두 노선에 있어요`);
    } else if (count > 2) {
      errors.push(`버스 번호 '${num}'이 ${count}개 노선에 있어요`);
    }
  }

  // 3. 정류장 이름 중복 검사 (짝 정류장 및 원본에 이미 있던 중복은 무시)
  const baseCollisions = findNonPairNameCollisions(world.stops);
  const nextCollisions = findNonPairNameCollisions(nextWorld.stops);
  const newDupNames = new Set();
  for (const [pairKey, name] of nextCollisions.entries()) {
    if (!baseCollisions.has(pairKey)) newDupNames.add(name);
  }
  for (const name of newDupNames) {
    errors.push(`정류장 이름 '${name}'이 겹쳐요`);
  }

  // 4. 커스텀 레벨 참조(weather, incidentPool, companyId) 검사
  const companyPool = world.companyPool ?? world.companies;
  for (const lv of norm.levels) {
    if (Array.isArray(lv.weather)) {
      for (const wId of lv.weather) {
        if (!hasId(world.weather, wId)) {
          errors.push(`레벨 '${lv.title}'에 없는 날씨 '${wId}'가 있어요`);
        }
      }
    }
    if (Array.isArray(lv.incidentPool)) {
      for (const incId of lv.incidentPool) {
        if (!hasId(world.incidents, incId)) {
          errors.push(`레벨 '${lv.title}'에 없는 사건 '${incId}'이 있어요`);
        }
      }
    }
    if (lv.companyId !== undefined && lv.companyId !== 'random' && !hasId(companyPool, lv.companyId)) {
      errors.push(`레벨 '${lv.title}'의 회사 '${lv.companyId}'를 찾을 수 없어요`);
    }
  }

  const uniqueErrors = [...new Set(errors)];
  return { ok: uniqueErrors.length === 0, errors: uniqueErrors };
}

export function diffCount(custom) {
  const c = normalizeCustom(custom);
  return (
    Object.keys(c.stops).length +
    Object.keys(c.routes).length +
    Object.keys(c.companies).length +
    Object.keys(c.people).length +
    c.levels.length
  );
}

```

## src/storage/useAppState.jsx
```jsx
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { loadState, saveState } from './localStore.js';
import { applyWorldCustom } from '../data/index.js';
import { updateStudent as upd, addStudent as add, saveCheckpoint as saveCp, clearCheckpoint as clearCp, setAssignment as setAsg, addRecord as addRec, setRecordExcluded as setExcl } from '../engine/records.js';

// 앱 전체 상태 (학생 목록·설정·기록). 바뀔 때마다 저장.
const AppStateContext = createContext(null);

export function AppStateProvider({ children }) {
  const [state, setState] = useState(null);
  const [persistent, setPersistent] = useState(true);
  const [problems, setProblems] = useState([]);
  const loaded = useRef(false);

  useEffect(() => {
    loadState().then((r) => { setState(r.state); setPersistent(r.persistent); setProblems(r.problems); loaded.current = true; });
  }, []);

  useEffect(() => {
    if (!loaded.current || !state) return;
    saveState(state).then((r) => setPersistent(r.persistent));
  }, [state]);

  const selectStudent = useCallback((id) => setState((s) => ({ ...s, activeStudentId: id })), []);
  const updateStudent = useCallback((id, patch) => setState((s) => upd(s, id, patch)), []);
  const addStudent = useCallback((nickname) => setState((s) => add(s, nickname, Date.now())), []);
  const setDevice = useCallback((patch) => setState((s) => ({ ...s, device: { ...s.device, ...patch } })), []);
  /** 백업 복원: 기기 PIN은 지금 기기 것을 유지 (백업 파일로 잠금이 풀리거나 바뀌지 않게) */
  const replaceState = useCallback((next) => setState((s) => ({ ...next, device: { ...next.device, pinHash: s.device.pinHash, recoveryHash: s.device.recoveryHash }, activeStudentId: null })), []);

  const saveCheckpoint = useCallback((studentId, cp) => setState((s) => saveCp(s, studentId, { ...cp, savedAt: Date.now() })), []);
  const clearCheckpoint = useCallback((studentId) => setState((s) => clearCp(s, studentId)), []);
  const setAssignment = useCallback((studentId, a) => setState((s) => setAsg(s, studentId, a)), []);
  const addRecord = useCallback((record) => setState((s) => addRec(s, record)), []);
  const setRecordExcluded = useCallback((studentId, at, v) => setState((s) => setExcl(s, studentId, at, v)), []);

  // 선생님 편집(M9): 고친 이름·추가한 연습을 world에 합침 (그리기 전에, 바뀔 때만)
  const setCustom = useCallback((custom) => setState((s) => ({ ...s, custom, checkpoints: {} })), []); // 데이터가 바뀌면 이어하기는 맞지 않으므로 지움

  const value = useMemo(() => {
    applyWorldCustom(state?.custom);
    const active = state?.students.find((s) => s.id === state.activeStudentId) ?? null;
    return { state, active, persistent, problems, selectStudent, updateStudent, addStudent, setDevice, replaceState, saveCheckpoint, clearCheckpoint, setAssignment, addRecord, setRecordExcluded, setCustom };
  }, [state, persistent, problems, selectStudent, updateStudent, addStudent, setDevice, replaceState, saveCheckpoint, clearCheckpoint, setAssignment, addRecord, setRecordExcluded, setCustom]);

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState는 AppStateProvider 안에서 써야 해요');
  return ctx;
}

```

## src/engine/records.js (발췌: 학생별 내가 고르기)
```js

> src\engine\records.js:51:  ].map((s) => ({ ...s, sensory: { ...DEFAULT_SENSORY }, timing: 'normal', assignment: { ...
DEFAULT_ASSIGNMENT }, choice: 'class', createdAt: now }));
  src\engine\records.js:52:}
  src\engine\records.js:53:
  src\engine\records.js:54:export function createDefaultState(now = 0) {
  src\engine\records.js:55:  return {
  src\engine\records.js:56:    schemaVersion: SCHEMA_VERSION,
> src\engine\records.js:57:    device: { pinHash: null, recoveryHash: null, maxVolume: 1, studentChoice: false },
  src\engine\records.js:58:    students: defaultStudents(now),
  src\engine\records.js:59:    records: [],
  src\engine\records.js:60:    checkpoints: {},
  src\engine\records.js:61:    activeStudentId: null,
  src\engine\records.js:62:    custom: normalizeCustom(null),
> src\engine\records.js:95:export const CHOICE_MODES = ['class', 'on', 'off'];
> src\engine\records.js:96:export function choiceAllowed(student, device) {
  src\engine\records.js:97:  if (student?.choice === 'on') return true;
  src\engine\records.js:98:  if (student?.choice === 'off') return false;
  src\engine\records.js:99:  return Boolean(device?.studentChoice);
  src\engine\records.js:100:}
  src\engine\records.js:101:
> src\engine\records.js:136:    choice: CHOICE_MODES.includes(s?.choice) ? s.choice : 'class', // 학생별 '내가 고르기' (M9)
  src\engine\records.js:137:    cbmPlan: normalizeCbmPlan(s?.cbmPlan),
  src\engine\records.js:138:    createdAt: Number(s?.createdAt) || now,
  src\engine\records.js:139:  };
  src\engine\records.js:140:}
  src\engine\records.js:141:
> src\engine\records.js:187:      studentChoice: Boolean(data.device?.studentChoice),
  src\engine\records.js:188:    },
  src\engine\records.js:189:    students: uniq,
  src\engine\records.js:190:    records: Array.isArray(data.records) ? data.records.filter((r) => r && typeof r === 'ob
ject' && ids.has(r.studentId)) : [],
  src\engine\records.js:191:    checkpoints,
  src\engine\records.js:192:    activeStudentId: ids.has(data.activeStudentId) ? data.activeStudentId : null,



```

## src/App.jsx (발췌)
```jsx

  src\App.jsx:69:import { world } from './data/index.js';
> src\App.jsx:70:import { routineTotal, choiceAllowed } from './engine/records.js';
  src\App.jsx:71:import { tryPlanCommute } from './engine/commutePlan.js';
  src\App.jsx:72:import { formatClock } from './engine/clock.js';
  src\App.jsx:162:  }, [run, practice?.summaries, curStep?.round]); // eslint-disable-line react-hooks/exhaustive-deps
> src\App.jsx:163:  const baseWalkMap = walkToCompany
  src\App.jsx:164:    ? MAPS[world.stops.find((s) => s.id === runCompany?.alightStopId)?.map?.mapId] ?? haessalDong
  src\App.jsx:165:    : relocation && !curStep?.params?.map ? haessalDongRelocated : MAPS[curStep?.params?.map] ?? haes
salDong;
  src\App.jsx:167:  const companySign = walkToCompany ? runCompany?.name : null;
> src\App.jsx:168:  const walkMap = useMemo(() => (companySign && baseWalkMap.buildings?.some((b) => b.company && b.nam
e !== companySign)
> src\App.jsx:169:    ? { ...baseWalkMap, buildings: baseWalkMap.buildings.map((b) => (b.company ? { ...b, name: compan
ySign } : b)) }
> src\App.jsx:170:    : baseWalkMap), [baseWalkMap, companySign]);
  src\App.jsx:171:  const lastRideClock = practice ? [...practice.summaries].reverse().find((x) => x.scene === 'busRide
')?.summary?.clock ?? null : null;
  src\App.jsx:172:
  src\App.jsx:215:      assignedCompanyId: (companyId ?? assignment.companyId) || 'random',
> src\App.jsx:216:      cbm: Boolean(assignment.cbm), chosen: Boolean(assignment.chosen), index: 0, summaries: [], roun
ds: resolved.stage.rounds ?? 1,
  src\App.jsx:217:      // 라운드만큼 장면을 이어 붙임 (환경 판이 너무 짧지 않게 — M6 실측)
  src\App.jsx:218:      scenes: Array.from({ length: resolved.stage.rounds ?? 1 }, (_, k) => seq.executed.filter((x) =>
 x.scene !== 'result').map((x) => ({ ...x, round: k + 1 }))).flat(),
  src\App.jsx:248:      studentId: active.id, at: Date.now(), targetId: p.targetId, level: p.level, support: active.lev
el,
> src\App.jsx:249:      companyId: p.companyId, seed: String(p.seed), dataVersion: run?.dataVersion ?? null, cbm: p.cbm
, ...(p.chosen ? { chosen: true } : {}),
  src\App.jsx:250:      isFullSequence: p.isFullSequence, executedScenes: p.scenes.map((x) => x.scene), skippedScenes: 
p.skipped,
  src\App.jsx:251:      durationSec: Math.round((Date.now() - p.startedAt) / 1000),
  src\App.jsx:256:    if (p.cbm) setAssignment(active.id, { ...active.assignment, cbm: false });
> src\App.jsx:257:    setLastResult({ record, assignment: { targetId: p.targetId, level: p.level, companyId: p.assigned
CompanyId ?? 'random', cbm: false, chosen: p.chosen } });
  src\App.jsx:258:    setPractice(null);
  src\App.jsx:259:    go('result');
  src\App.jsx:364:          seed={homeSeed}
> src\App.jsx:365:          studentChoice={choiceAllowed(active, state.device)}
  src\App.jsx:366:          onStart={(a, companyId) => startPractice(a, companyId)}
  src\App.jsx:367:          onSwitchStudent={() => { selectStudent(null); go('select'); speech.say('내 이름을 골라요.'); }}
  src\App.jsx:442:          key={"scene-walk-" + (practice?.index ?? 0)}
> src\App.jsx:443:          map={walkMap}
  src\App.jsx:444:          companyGoal={walkToCompany ? { name: runCompany.name, job: runCompany.job } : null}
  src\App.jsx:445:          chooseSide={Boolean(sceneStep?.params?.chooseSide)}
  src\App.jsx:454:          hintSignal={hintSignal}
> src\App.jsx:455:          targetStopId={relocation && walkMap === haessalDongRelocated ? relocation.toStopId : world.
companies.find((c) => c.id === run.companyId).boardStopId}
> src\App.jsx:456:          usualStopId={relocation && walkMap === haessalDongRelocated ? relocation.fromStopId : null}
  src\App.jsx:457:          signalMode={DEV_SIGNAL ?? signalModeFor(stageOfRun?.street?.level)}
  src\App.jsx:458:          traffic={Boolean(sceneStep?.params?.vehicles)}
> src\App.jsx:459:          blockedEdgeId={blockedEdgeFor(run, walkMap)}
  src\App.jsx:460:          seed={`${run.seed}:walk${practice?.index ?? 0}`}
  src\App.jsx:461:          onClock={setGameClock}



```
