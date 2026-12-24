// JSON 전체 백업·복원 (부수효과: 파일 저장·열기)
import { makeBackup, readBackup, backupFileName } from '../engine/records.js';

export const MAX_BACKUP_BYTES = 20 * 1024 * 1024; // 저장소가 가득 차도(약 500만 자, 한글은 한 자에 3바이트) 이 앱이 만든 백업은 꼭 열리게

export function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** 브라우저에서 백업 파일 내려받기 */
export function downloadBackup(state) {
  const data = JSON.stringify(makeBackup(state, Date.now()));
  downloadBlob(new Blob([data], { type: 'application/json' }), backupFileName(new Date()));
}

/** 망가진 저장 원본 파일 이름: haessal-v3-corrupt-YYYYMMDD-HHMM.txt (JSON이 아닐 수 있어 .txt) */
export function corruptFileName(savedAt) {
  const d = new Date(Number.isFinite(savedAt) ? savedAt : Date.now());
  const p = (n) => String(n).padStart(2, '0');
  return `haessal-v3-corrupt-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.txt`;
}

/** 망가진 저장 원본을 글자 그대로 파일로 내려받기 (나중에 고치거나 살펴보게) */
export function downloadCorruptCopy(raw, savedAt) {
  downloadBlob(new Blob([raw], { type: 'text/plain;charset=utf-8' }), corruptFileName(savedAt));
}

/** 고른 파일을 읽어 검사 결과를 돌려줌 (바로 덮어쓰지 않음: 화면에서 한 번 더 확인) */
export async function readBackupFile(file) {
  if (file?.size > MAX_BACKUP_BYTES) return { ok: false, reason: '백업 파일은 20 MB 이하만 열 수 있어요.' };
  try {
    const text = await file.text();
    return readBackup(JSON.parse(text), Date.now());
  } catch {
    return { ok: false, reason: '파일을 읽을 수 없어요. 백업 파일이 맞는지 확인해 주세요.' };
  }
}
