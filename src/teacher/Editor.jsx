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
