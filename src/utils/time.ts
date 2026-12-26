export const DHAKA_TZ = 'Asia/Dhaka';

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getDhakaParts(date: Date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: DHAKA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    weekday: 'long',
  });
  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }
  const hour24 = Number(map.hour === '24' ? '0' : map.hour);
  const year = map.year;
  const month = map.month;
  const day = map.day;
  const minute = map.minute;
  const second = map.second;
  const weekday = map.weekday;
  const dateKey = `${year}-${month}-${day}`;
  return {
    year: Number(year),
    month: Number(month),
    day: Number(day),
    hour24,
    minute: Number(minute),
    second: Number(second),
    weekday,
    dateKey,
    padHour: String(hour24).padStart(2, '0'),
    padMinute: minute,
    padSecond: second,
  };
}

export function getDhakaDateKey(date: Date | string = new Date()): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return getDhakaParts(d).dateKey;
}

export function getDhakaGreeting(date: Date = new Date()): string {
  const { hour24 } = getDhakaParts(date);
  if (hour24 >= 5 && hour24 < 12) return 'Good Morning';
  if (hour24 >= 12 && hour24 < 17) return 'Good Afternoon';
  if (hour24 >= 17 && hour24 < 21) return 'Good Evening';
  return 'Good Night';
}

export function formatDhakaClock(date: Date = new Date()): string {
  const { hour24, padMinute, padSecond } = getDhakaParts(date);
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(hour12).padStart(2, '0')}:${padMinute}:${padSecond} ${period}`;
}

export function formatDhakaFullDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: DHAKA_TZ,
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

export function formatDateKeyReadable(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const utc = new Date(Date.UTC(y, m - 1, d, 6, 0, 0));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: DHAKA_TZ,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(utc);
}

export function formatIsoShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    timeZone: DHAKA_TZ,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

export function formatIsoDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    timeZone: DHAKA_TZ,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffDaysBetweenDateKeys(startDateKey: string, endDateKey: string): number {
  const [y1, m1, d1] = startDateKey.split('-').map(Number);
  const [y2, m2, d2] = endDateKey.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

export function formatHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatHmsMs(totalMs: number): string {
  const safeMs = Math.max(0, Math.floor(totalMs));
  const hrs = Math.floor(safeMs / 3600000);
  const mins = Math.floor((safeMs % 3600000) / 60000);
  const secs = Math.floor((safeMs % 60000) / 1000);
  const ms = safeMs % 1000;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDurationCompact(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hrs === 0 && mins === 0) {
    return `${safe}s`;
  }
  if (hrs === 0) {
    return `${mins}m`;
  }
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export function formatHoursDecimal(totalSeconds: number): string {
  return (Math.max(0, totalSeconds) / 3600).toFixed(1);
}

export function computeExamCountdown(examDateIso: string | null, now: Date = new Date()) {
  if (!examDateIso) return null;
  // Interpret YYYY-MM-DDTHH:mm as Asia/Dhaka (+06:00) if no offset is specified
  const normalized = examDateIso.includes('+') || examDateIso.endsWith('Z')
    ? examDateIso
    : `${examDateIso.length === 10 ? `${examDateIso}T09:00:00` : examDateIso.length === 16 ? `${examDateIso}:00` : examDateIso}+06:00`;
  const targetMs = new Date(normalized).getTime();
  if (Number.isNaN(targetMs)) return null;
  const diffMs = targetMs - now.getTime();
  const isPast = diffMs <= 0;
  const absSec = Math.max(0, Math.floor(diffMs / 1000));
  const days = Math.floor(absSec / 86400);
  const hours = Math.floor((absSec % 86400) / 3600);
  const minutes = Math.floor((absSec % 3600) / 60);
  const seconds = absSec % 60;
  return { isPast, days, hours, minutes, seconds, targetMs };
}
