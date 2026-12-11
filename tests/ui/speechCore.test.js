import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { splitSubtitle, chunkMs } from '../../src/ui/speechCore.js';

const expect = (a) => ({ toEqual: (b) => assert.deepEqual(a, b), toBe: (b) => assert.equal(a, b) });

describe('splitSubtitle', () => {
  it('짧은 문장은 합치고 긴 문장은 그대로 둔다', () => {
    expect(splitSubtitle('오늘은 3가지를 차례로 연습해요. 첫 번째는 걷기예요. 지금부터 집에서 "햇살아파트" 정류장까지 걸어가는 연습을 해요.')).toEqual([
      '오늘은 3가지를 차례로 연습해요. 첫 번째는 걷기예요.',
      '지금부터 집에서 "햇살아파트" 정류장까지 걸어가는 연습을 해요.',
    ]);
    const sentence = '아주 긴 문장도 단어를 자르지 않고 학생이 끝까지 읽을 수 있게 그대로 보여 줘요.';
    expect(splitSubtitle(sentence, 10)).toEqual([sentence]);
  });

  it('시각과 소수점은 나누지 않는다', () => {
    expect(splitSubtitle('8:20에 나가요.', 4)).toEqual(['8:20에 나가요.']);
    expect(splitSubtitle('거리는 8.5킬로미터예요. 도착했어요.', 5)).toEqual([
      '거리는 8.5킬로미터예요.', '도착했어요.',
    ]);
  });

  it('물음표와 느낌표 뒤에서 나누고 닫는 따옴표를 유지한다', () => {
    expect(splitSubtitle('갈까요? 출발해요! "도착했어요." 다음이에요.', 8)).toEqual([
      '갈까요?', '출발해요!', '"도착했어요."', '다음이에요.',
    ]);
    expect(splitSubtitle('“가요!” ‘좋아요.’ 다음이에요.', 6)).toEqual([
      '“가요!”', '‘좋아요.’', '다음이에요.',
    ]);
  });

  it('공백을 포함한 길이 한도까지 합친다', () => {
    expect(splitSubtitle('가요. 와요.', 7)).toEqual(['가요. 와요.']);
    expect(splitSubtitle('가요. 와요.', 6)).toEqual(['가요.', '와요.']);
  });

  it('앞뒤 공백과 빈 문장을 제거하고 마지막 문장도 유지한다', () => {
    expect(splitSubtitle('  가요.  다음 안내  ', 4)).toEqual(['가요.', '다음 안내']);
    expect(splitSubtitle('')).toEqual([]);
    expect(splitSubtitle(' \n\t ')).toEqual([]);
    expect(splitSubtitle(null)).toEqual([]);
    expect(splitSubtitle(undefined)).toEqual([]);
  });
});

describe('chunkMs', () => {
  it('초당 다섯 글자에 700ms 여유를 더한다', () => {
    expect(chunkMs('가'.repeat(20))).toBe(4700);
    expect(chunkMs('가'.repeat(20), 0.8)).toBe(5700);
  });

  it('공백을 제외하고 최소 1500ms를 보장한다', () => {
    expect(chunkMs('가 나 다 라 마')).toBe(1700);
    expect(chunkMs('가')).toBe(1500);
    expect(chunkMs('')).toBe(1500);
  });
});
