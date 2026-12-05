import { addDays, format, parseISO, startOfWeek } from 'date-fns';
export const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
export function clock(zone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (name: string) => parts.find((item) => item.type === name)?.value ?? '';
  return {
    date: [part('year'), part('month'), part('day')].join('-'),
    time: part('hour') + ':' + part('minute'),
    hour: Number(part('hour')),
  };
}
export function dateLabel(date: string, pattern = 'MMM d, yyyy') {
  return format(parseISO(date), pattern);
}
export function dayOffset(date: string, amount: number) {
  return format(addDays(parseISO(date), amount), 'yyyy-MM-dd');
}
export function weekStart(date: string, firstDay: number) {
  return format(
    startOfWeek(parseISO(date), { weekStartsOn: firstDay as 0 | 1 | 2 | 3 | 4 | 5 | 6 }),
    'yyyy-MM-dd',
  );
}
export function timeLabel(value: string, mode: string) {
  const [hour, minute] = value.split(':');
  const numeric = Number(hour);
  return mode === '24'
    ? hour + ':' + minute
    : (numeric % 12 || 12) + ':' + minute + (numeric < 12 ? ' AM' : ' PM');
}
export function calendarWeeks(month: string, firstDay: number) {
  const start = weekStart(month + '-01', firstDay);
  return Array.from({ length: 42 }, (_, index) => dayOffset(start, index));
}
