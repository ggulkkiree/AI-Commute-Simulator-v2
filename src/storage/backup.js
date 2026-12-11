// JSON 전체 백업·복원 (부수효과: 파일 저장·열기)
import { makeBackup, readBackup, backupFileName } from '../engine/records.js';

export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

/** 브라우저에서 백업 파일 내려받기 */
export function downloadBackup(state) {
  const data = JSON.stringify(makeBackup(state, Date.now()), null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = backupFileName(new Date());
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** 고른 파일을 읽어 검사 결과를 돌려줌 (바로 덮어쓰지 않음: 화면에서 한 번 더 확인) */
export async function readBackupFile(file) {
  if (file?.size > MAX_BACKUP_BYTES) return { ok: false, reason: '백업 파일은 5 MB 이하만 열 수 있어요.' };
  try {
    const text = await file.text();
    return readBackup(JSON.parse(text), Date.now());
  } catch {
    return { ok: false, reason: '파일을 읽을 수 없어요. 백업 파일이 맞는지 확인해 주세요.' };
  }
}
