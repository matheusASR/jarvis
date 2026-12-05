import { endOfMonth, parseISO } from 'date-fns';
import { dayOffset } from '../lib/dates';
import type { Workspace, Row } from './model';

export function occurs(anchor: string, date: string, frequency: string): boolean {
  if (date < anchor) return false;
  if (frequency === 'none') return anchor === date;
  if (frequency === 'weekly') return (Date.parse(date) - Date.parse(anchor)) % 604800000 === 0;
  if (frequency === 'yearly' && anchor.slice(5, 7) !== date.slice(5, 7)) return false;
  return (
    Number(date.slice(8)) === Math.min(Number(anchor.slice(8)), endOfMonth(parseISO(date)).getDate())
  );
}
export function nextReminder(row: Row<'reminders'>, today: string, time: string) {
  if (!row.enabled) return null;
  const first = row.entry_date >= today ? row.entry_date : today;
  const maxOffset =
    row.recurrence === 'none'
      ? 1
      : row.recurrence === 'weekly'
        ? 7
        : row.recurrence === 'monthly'
          ? 31
          : 366;
  for (let index = 0; index <= maxOffset; index++) {
    const date = dayOffset(first, index);
    if (date === today && row.entry_time < time) continue;
    if (occurs(row.entry_date, date, row.recurrence)) return { ...row, nextDate: date };
  }
  return null;
}
export function upcomingReminders(rows: Row<'reminders'>[], today: string, time: string) {
  return rows
    .flatMap((row) => {
      const next = nextReminder(row, today, time);
      return next ? [next] : [];
    })
    .sort((a, b) => (a.nextDate + a.entry_time).localeCompare(b.nextDate + b.entry_time));
}
export function materializeLocalTransactions(
  workspace: Workspace,
  today: string,
  receipts: Set<string>,
) {
  const additions: Row<'transactions'>[] = [];
  for (const row of workspace.transactions.filter((row) => row.recurrence !== 'none')) {
    const next = dayOffset(row.entry_date, 1);
    const earliest = dayOffset(today, -364);
    for (let date = next > earliest ? next : earliest; date <= today; date = dayOffset(date, 1)) {
      if (!occurs(row.entry_date, date, row.recurrence)) continue;
      const key = row.id + date;
      if (receipts.has(key)) continue;
      additions.push({
        ...row,
        id: crypto.randomUUID(),
        revision: 0,
        entry_date: date,
        recurrence: 'none',
      });
      receipts.add(key);
    }
  }
  return additions.length
    ? { ...workspace, transactions: [...workspace.transactions, ...additions] }
    : workspace;
}
