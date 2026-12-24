import { useEffect } from 'react';
import { avatarUrl } from './avatarArt.js';
import { CardPic } from './Haebot.jsx';
import CutScene from './CutScene.jsx';
import './brief.css';

// 장면 시작 전 안내 (선생님 요청 2026-12-08 → 2026-12-24 '글씨 대신 그림과 플레이로')
// 그림 가득한 화면 + 이번에 할 일을 그림 2~4장으로 순서대로 + [시작하기]. 글 설명 대신 한 문장만 말로 들려줌
// 그림을 누르면 그 할 일을 읽어 줌. 할 일은 장면에 들어가면 왼쪽 타임라인으로 그대로 옮겨 감 (data/missions.js)
export default function BriefScene({ brief, steps = [], avatar, say, onStart, map = null, over = null, sky = null, reveal = false }) {
  useEffect(() => { say?.(`지금부터 ${brief.lead}`); }, [brief.name]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <CutScene
      className="brief" bg={brief.bg} bgPosition={brief.bgPosition} backdrop={map} over={over} sky={sky}
      character={map ? null : avatarUrl(avatar, 'work')}
      ariaLabel={`지금부터 ${brief.name}`} title={brief.name} actionLabel="시작하기" onAction={onStart} reveal={reveal}
    >
      <ol className="brief__steps" aria-label="이번에 할 일">
        {steps.map((m) => (
          <li key={m.id}>
            <button type="button" onClick={() => say?.(m.text)} aria-label={m.text}><CardPic img={m.pic} /><b>{m.short}</b></button>
          </li>
        ))}
      </ol>
    </CutScene>
  );
}
