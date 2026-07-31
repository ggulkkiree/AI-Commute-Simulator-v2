export function parseTimeToMinutes(value, fallback = 0) {
  const match = String(value ?? '').match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallback;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return fallback;
  }

  return hours * 60 + minutes;
}

export function formatMinutesAsTime(value) {
  const safeValue = Number.isFinite(Number(value)) ? Number(value) : 0;
  const normalized = ((safeValue % 1440) + 1440) % 1440;
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function addMinutesToTime(value, minutes) {
  return formatMinutesAsTime(
    parseTimeToMinutes(value) + Number(minutes ?? 0),
  );
}

export function subtractMinutesFromTime(value, minutes) {
  return formatMinutesAsTime(
    parseTimeToMinutes(value) - Number(minutes ?? 0),
  );
}
