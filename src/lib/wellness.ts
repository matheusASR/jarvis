import { parseISO } from 'date-fns';
import type { Workspace, Row } from '../services/model';
import { dayOffset, weekStart } from './dates';

export function nutrientTotal(
  meals: Row<'meals'>[],
  nutrient: 'calories' | 'protein' | 'carbohydrates' | 'fat' | 'fiber',
) {
  return meals.reduce((total, meal) => total + (meal[nutrient] ?? 0), 0);
}
export function nutrientStatus(value: number, goal: number | null, unit: string) {
  if (!goal) return 'No goal configured';
  const difference = Math.round((goal - value) * 10) / 10;
  if (!difference) return 'Daily goal reached';
  return difference > 0
    ? difference + ' ' + unit + ' remaining'
    : -difference + ' ' + unit + ' above your goal';
}
export function weekCount(dates: { entry_date: string }[], date: string, first: number) {
  const start = weekStart(date, first);
  const end = dayOffset(start, 7);
  return dates.filter((row) => row.entry_date >= start && row.entry_date < end).length;
}
export function activitiesFor(workspace: Workspace, date: string) {
  const weekday = parseISO(date).getDay();
  const template = workspace.routine_assignments.find((row) => row.entry_date === date)?.template_id;
  return workspace.routine_activities
    .filter(
      (row) =>
        (!row.template_id || row.template_id === template) &&
        (row.recurrence === 'once' ? row.entry_date === date : row.weekdays.includes(weekday)),
    )
    .sort(
      (a, b) =>
        a.start_time.localeCompare(b.start_time) ||
        a.position - b.position ||
        a.title.localeCompare(b.title),
    );
}
export function routineTimeline(workspace: Workspace, date: string) {
  const previous = dayOffset(date, -1);
  return [
    ...activitiesFor(workspace, previous)
      .filter((row) => row.end_time < row.start_time && row.end_time !== '00:00')
      .map((row) => ({ ...row, occurrenceDate: previous })),
    ...activitiesFor(workspace, date).map((row) => ({ ...row, occurrenceDate: date })),
  ];
}
export function activityInProgress(
  row: { occurrenceDate: string; start_time: string; end_time: string },
  date: string,
  time: string,
) {
  if (row.occurrenceDate < date) return time < row.end_time;
  return row.start_time <= time && (row.end_time < row.start_time || row.end_time > time);
}
export function canCheckIn(requested: string, today: string, rows: Row<'workout_checkins'>[]) {
  return requested <= today && !rows.some((row) => row.entry_date === requested);
}
