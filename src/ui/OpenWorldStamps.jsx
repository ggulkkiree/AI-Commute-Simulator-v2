import { unlockRule } from '../data/practice.js';
import { unlockProgress } from '../engine/scoring.js';
import './openWorldStamps.css';

// 오픈월드 입장 도장 (M8): 통합 단계를 실수 없이 통과한 횟수(누적)를 도장 칸으로
// - 규칙(횟수·회사 수·지원 수준)은 practice.unlockRule 데이터에서
// - 규칙 대상이 아닌 지원 수준이면 안 보임 (다 수준 입장 여부는 선생님 확인 필요)
export default function OpenWorldStamps({ history = [], support, compact = false }) {
  if (support && !unlockRule.support.includes(support)) return null;
  const p = unlockProgress(history, unlockRule);
  const n = Math.min(p.passes, unlockRule.passes);
  const needCompanies = unlockRule.distinctCompanies ?? 1;
  const moreCompanies = n >= unlockRule.passes && !p.unlocked ? needCompanies - p.companies.length : 0;
  const label = p.unlocked
    ? '🌏 오픈월드가 열렸어요!'
    : moreCompanies > 0
      ? `다른 회사로 ${moreCompanies}번 더 하면 오픈월드가 열려요`
      : `실전 출근을 실수 없이 ${unlockRule.passes - n}번 더 하면 오픈월드가 열려요`;
  return (
    <div className={`ow-stamps ${compact ? 'ow-stamps--compact' : ''} ${p.unlocked ? 'is-open' : ''}`}
      role="status" aria-label={`오픈월드 도장 ${unlockRule.passes}개 중 ${n}개. ${label}`}>
      <span className="ow-stamps__row" aria-hidden="true">
        {Array.from({ length: unlockRule.passes }, (_, i) => (
          <span key={i} className={`ow-stamps__cell ${i < n ? 'is-on' : ''}`}>{i < n ? '⭐' : ''}</span>
        ))}
      </span>
      <span className="ow-stamps__label">{label}</span>
    </div>
  );
}
