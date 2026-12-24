import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createOralInterview, QUESTION_POOLS } from '../../src/engine/interview.js';
import { answerImg } from '../../src/data/interviewPics.js';
import { JOB_TYPES } from '../../src/data/openWorld.js';

const c = { companyName: '푸른 도서관', jobName: '도서 정리', personName: '이 주무관님', otherJobs: ['빵 포장', '음료 만들기'] };
const has = (img) => existsSync(new URL(`../../public/images/cards/${img}.webp`, import.meta.url));

test('면접: 모든 대답에 그림이 있고, 한 질문 안에서 같은 그림이 없다', () => {
  const [greet] = createOralInterview({ offer: { id: 'o', jobType: 'library', startTime: '09:00', companyId: 'blue-library' }, seed: 1 }).questions;
  for (const companyId of ['sunshine-bakery', 'blue-library', 'byeolbit-cafe', 'green-logistics', 'haessal-mart', 'pogeun-laundry', 'banjjak-clean']) {
    for (const q of [greet, ...Object.values(QUESTION_POOLS).flat().map((f) => f(c))]) {
      const imgs = q.options.map((o) => answerImg(q.id, o.id, companyId));
      q.options.forEach((o, i) => {
        if (q.id === 'job' && o.id !== 'dunno') return; // 하는 일 = 그 회사 건물 그림 (화면에서)
        assert.ok(imgs[i] && has(imgs[i]), `${q.id}/${o.id} ${imgs[i]}`);
      });
      const seen = imgs.filter(Boolean);
      assert.equal(new Set(seen).size, seen.length, `${q.id} ${companyId}: ${seen}`);
    }
  }
  assert.ok(Object.values(JOB_TYPES).every((t) => has(`place-${t.companyId}`)));
});
