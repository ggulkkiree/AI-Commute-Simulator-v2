import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AVATAR_PARTS, normalizeAvatar } from '../engine/avatar.js';
import { avatarUrl } from './avatarArt.js';
import BigButton from './BigButton.jsx';
import './avatarEditor.css';

// 내 모습 꾸미기 (2026-12-11): 큰 버튼으로 5가지(피부·머리 모양·머리색·옷 색·안경)를 고르고, 미리보기를 보고, 저장
// 학생(연습 홈)과 선생님(설정) 화면이 같이 씀. 저장 전에는 아무것도 바뀌지 않음
const COLOR_PARTS = new Set(['skin', 'hairColor', 'top']);

export default function AvatarEditor({ value, name, say, onSave, onCancel, teacher = false }) {
  const [a, setA] = useState(() => normalizeAvatar(value));
  useEffect(() => {
    say?.("내 모습을 골라요. 다 고르면 '저장하기'를 눌러요.");
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (partId, optionId) => setA((x) => ({ ...x, [partId]: optionId }));
  // 무대(.stage) 위에 바로 띄움: 스크롤되는 화면·설정 창 안에서도 무대 전체를 덮게
  const host = typeof document !== 'undefined' ? document.querySelector('.stage') : null;
  const ui = (
    <section className={`avatar-edit ${teacher ? 'avatar-edit--teacher' : ''}`} aria-label="내 모습 꾸미기" data-testid="avatar-editor">
      <div className="avatar-edit__left">
        <h1 className="avatar-edit__title">{name ? `${name}의 모습` : '내 모습 꾸미기'}</h1>
        <div className="avatar-edit__preview">
          <img src={avatarUrl(a, 'work')} alt="미리보기" draggable="false" data-testid="avatar-preview" />
        </div>
        <div className="avatar-edit__buttons">
          <BigButton ariaLabel="저장하기" onPress={() => onSave?.(a)} data-testid="avatar-save">저장하기</BigButton>
          <BigButton size="sub" variant="ghost" ariaLabel="그만두기" onPress={() => onCancel?.()}>그만두기</BigButton>
        </div>
      </div>
      <div className="avatar-edit__parts">
        {AVATAR_PARTS.map((part) => (
          <fieldset key={part.id} className="avatar-edit__part">
            <legend>{part.label}</legend>
            <div className="avatar-edit__options" role="radiogroup" aria-label={part.label}>
              {part.options.map((o) => {
                const on = a[part.id] === o.id;
                const color = COLOR_PARTS.has(part.id);
                return (
                  <button
                    key={o.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={`${part.label} ${o.label}`}
                    title={o.label}
                    className={`avatar-edit__opt ${color ? 'is-color' : 'is-face'} ${on ? 'is-on' : ''}`}
                    style={color ? { background: o.color } : undefined}
                    onClick={() => pick(part.id, o.id)}
                    data-testid={`avatar-${part.id}-${o.id}`}
                  >
                    {!color && <img src={avatarUrl({ ...a, [part.id]: o.id }, 'portrait')} alt="" draggable="false" />}
                    {!color && <span>{o.label}</span>}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>
    </section>
  );
  return host ? createPortal(ui, host) : ui;
}
