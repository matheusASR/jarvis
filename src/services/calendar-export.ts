import { dayOffset } from '../lib/dates';

type CalendarEvent = {
  uid: string;
  title: string;
  date: string;
  time: string;
  end?: string;
  description?: string | null;
  reminder?: number | null;
  recurrence?: string;
};
const escape = (value: string) =>
  value.replaceAll('\\', '\\\\').replace(/\r?\n/g, '\\n').replaceAll(';', '\\;').replaceAll(',', '\\,');
const timestamp = (date: string, time: string) =>
  date.replaceAll('-', '') + 'T' + time.replaceAll(':', '') + '00';
export function download(filename: string, contents: string, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function calendarFile(zone: string, events: CalendarEvent[]) {
  const rows = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Jarvis//Personal Calendar//EN',
    'CALSCALE:GREGORIAN',
    'X-WR-TIMEZONE:' + zone,
  ];
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z/, 'Z');
  for (const row of events) {
    rows.push(
      'BEGIN:VEVENT',
      'UID:' + escape(row.uid) + '@jarvis',
      'DTSTAMP:' + stamp,
      'DTSTART;TZID=' + zone + ':' + timestamp(row.date, row.time),
      'SUMMARY:' + escape(row.title),
    );
    if (row.end) {
      const endDate = row.end < row.time ? dayOffset(row.date, 1) : row.date;
      rows.push('DTEND;TZID=' + zone + ':' + timestamp(endDate, row.end));
    }
    if (row.description) rows.push('DESCRIPTION:' + escape(row.description));
    if (row.recurrence && row.recurrence !== 'none')
      rows.push('RRULE:FREQ=' + row.recurrence.toUpperCase());
    if (row.reminder != null)
      rows.push(
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        'DESCRIPTION:Jarvis reminder',
        'TRIGGER:-PT' + row.reminder + 'M',
        'END:VALARM',
      );
    rows.push('END:VEVENT');
  }
  rows.push('END:VCALENDAR');
  const encoder = new TextEncoder();
  return (
    rows
      .map((row) => {
        let folded = '';
        let bytes = 0;
        for (const character of row) {
          const size = encoder.encode(character).length;
          if (bytes + size > 75) {
            folded += '\r\n ';
            bytes = 1;
          }
          folded += character;
          bytes += size;
        }
        return folded;
      })
      .join('\r\n') + '\r\n'
  );
}
export function downloadCalendar(filename: string, zone: string, events: CalendarEvent[]) {
  download(filename + '.ics', calendarFile(zone, events), 'text/calendar;charset=utf-8');
}
