import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  imageAssets,
  studentCharacterImages,
  studentVisualRegistry,
} from '../src/data/imageAssets.js';

function collectPaths(value) {
  if (typeof value === 'string') {
    return value.startsWith('/images/') ? [value] : [];
  }
  if (!value || typeof value !== 'object') return [];
  return Object.values(value).flatMap(collectPaths);
}

test('등록된 모든 화면·마스코트·학생 이미지가 public에 존재한다', () => {
  const paths = new Set([
    ...collectPaths(imageAssets.scenes),
    ...collectPaths(imageAssets.mascot),
    ...collectPaths(studentCharacterImages),
    ...collectPaths(studentVisualRegistry),
  ]);

  paths.forEach((assetPath) => {
    const filePath = join(process.cwd(), 'public', assetPath.replace(/^\//, ''));
    assert.ok(existsSync(filePath), `존재하지 않는 이미지: ${assetPath}`);
  });
});

test('public 이미지는 JSX용 /images 절대 경로만 사용한다', () => {
  collectPaths({
    scenes: imageAssets.scenes,
    mascot: imageAssets.mascot,
    students: studentVisualRegistry,
  }).forEach((assetPath) => {
    assert.match(assetPath, /^\/images\//);
    assert.doesNotMatch(assetPath, /^public\//);
  });
});

test('등록된 PNG와 SVG가 손상되지 않은 기본 파일 형식을 갖는다', () => {
  const paths = new Set([
    ...collectPaths(imageAssets.scenes),
    ...collectPaths(imageAssets.mascot),
    ...collectPaths(studentCharacterImages),
    ...collectPaths(studentVisualRegistry),
  ]);

  paths.forEach((assetPath) => {
    const filePath = join(process.cwd(), 'public', assetPath.replace(/^\//, ''));
    const bytes = readFileSync(filePath);

    if (assetPath.endsWith('.png')) {
      assert.deepEqual(
        [...bytes.subarray(0, 8)],
        [137, 80, 78, 71, 13, 10, 26, 10],
        `PNG 서명이 올바르지 않습니다: ${assetPath}`,
      );
    }

    if (assetPath.endsWith('.svg')) {
      assert.match(
        bytes.toString('utf8', 0, Math.min(bytes.length, 1024)),
        /<svg[\s>]/,
        `SVG 루트가 없습니다: ${assetPath}`,
      );
    }
  });
});
