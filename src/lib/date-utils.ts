/**
 * Converts an ISO timestamp (or current date) into a `datetime-local` input string (`YYYY-MM-DDTHH:mm`).
 */
export function toLocalDatetimeInput(iso?: string | null): string {
  if (iso === null) return '';
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

/**
 * Formats an ISO timestamp for compact display across trip timelines, members, and expenses.
 */
export function formatDateTimeShort(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Formats a duration in minutes into human-readable days/hours/minutes (e.g. "1d 4h").
 */
export function formatDuration(minutes: number | null): string {
  if (minutes === null || minutes === undefined || minutes <= 0) return '';
  const days = Math.floor(minutes / (60 * 24));
  const hours = Math.floor((minutes % (60 * 24)) / 60);
  const mins = minutes % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0) parts.push(`${mins}m`);
  return parts.join(' ');
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function plusDaysIso(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Extracts a normalized uppercase join code from either a raw code or full `/join/CODE` URL.
 */
export function extractJoinCode(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/join\/([A-Za-z0-9-]+)/i);
  if (match?.[1]) return match[1].toUpperCase();
  return trimmed.toUpperCase();
}
