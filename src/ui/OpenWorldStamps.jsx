import { unlockRule } from '../data/practice.js';
import { unlockProgress } from '../engine/scoring.js';
import './openWorldStamps.css';

// 오픈월드 입장 도장 (M8 → 2026-12-24 글 대신 그림): 별 칸 → 우리 동네 그림(잠김). 누르면 몇 번 남았는지 말로 알려 줌
// - 규칙(횟수·회사 수·지원 수준)은 practice.unlockRule 데이터에서
// - 규칙 대상이 아닌 지원 수준이면 안 보임 (다 수준 입장 여부는 선생님 확인 필요)
const TOWN = `${import.meta.env?.BASE_URL ?? '/'}town/haessal-dong.webp`;
export default function OpenWorldStamps({ history = [], support, compact = false, onSay }) {
  if (support && !unlockRule.support.includes(support)) return null;
  const p = unlockProgress(history, unlockRule);
  const n = Math.min(p.passes, unlockRule.passes);
  const needCompanies = unlockRule.distinctCompanies ?? 1;
  const moreCompanies = n >= unlockRule.passes && !p.unlocked ? needCompanies - p.companies.length : 0;
  const label = p.unlocked
    ? '오픈월드가 열렸어요!'
    : moreCompanies > 0
      ? `다른 회사로 ${moreCompanies}번 더 하면 오픈월드가 열려요.`
      : `실전 출근을 실수 없이 ${unlockRule.passes - n}번 더 하면 오픈월드가 열려요.`;
  return (
    <button type="button" className={`ow-stamps ${compact ? 'ow-stamps--compact' : ''} ${p.unlocked ? 'is-open' : ''}`}
      aria-label={`오픈월드 도장 ${unlockRule.passes}개 중 ${n}개. ${label}`} onClick={() => onSay?.(label)}>
      <span className="ow-stamps__row" aria-hidden="true">
        {Array.from({ length: unlockRule.passes }, (_, i) => (
          <span key={i} className={`ow-stamps__cell ${i < n ? 'is-on' : ''}`}>{i < n ? '★' : i + 1}</span>
        ))}
      </span>
      <svg className="ow-stamps__arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4l14 8-14 8z" fill="currentColor" /></svg>
      <span className="ow-stamps__town" aria-hidden="true">
        <img src={TOWN} alt="" draggable="false" />
        {!p.unlocked && <svg viewBox="0 0 24 24"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="#fff" strokeWidth="2.600" /><rect x="4.500" y="10.500" width="15" height="10.500" rx="2.400" fill="#fff" /><circle cx="12" cy="15.500" r="1.900" fill="#5b4a2a" /></svg>}
      </span>
    </button>
  );
}
