import { describe, expect, it } from 'vitest';
import { breakdown, financialTotals, goalProgress, spendingLimit, toMinor } from '../../src/lib/finance';
import {
  activitiesFor,
  activityInProgress,
  canCheckIn,
  nutrientStatus,
  nutrientTotal,
  weekCount,
} from '../../src/lib/wellness';
import { clock } from '../../src/lib/dates';
import { emptyWorkspace, type Row } from '../../src/services/model';
import { occurs } from '../../src/services/recurrence';
import { calendarFile } from '../../src/services/calendar-export';

const identity = { id: '5af90131-dfa1-41bc-a17c-de0e819db71d', revision: 0 };
const date = '2026-03-02';
const transaction: Row<'transactions'> = {
  ...identity,
  amount_minor: 1099,
  currency: 'USD',
  type: 'expense',
  description: 'Supplies',
  category_id: null,
  entry_date: date,
  payment_method: null,
  recurrence: 'none',
};

describe('money', () => {
  it('uses integer minor units and rejects ambiguous amounts', () => {
    expect(toMinor('120.09')).toBe(12009);
    expect(toMinor('0')).toBe(0);
    expect(() => toMinor('1.001')).toThrow();
    expect(() => toMinor('1e3')).toThrow();
  });
  it('keeps savings and transfers separate from expenses and adds only expense categories to the donut', () => {
    const rows = [
      transaction,
      { ...transaction, type: 'savings' as const },
      { ...transaction, type: 'transfer' as const },
    ];
    expect(financialTotals(rows)).toEqual({ expense: 1099, savings: 1099, transfer: 1099, income: 0 });
    expect(breakdown(rows, [])).toEqual([
      { id: '', name: 'Uncategorized', color: '#8393b0', amount: 1099 },
    ]);
  });
  it('distinguishes zero and unconfigured limits', () => {
    expect(spendingLimit(0, 501)).toEqual({ limit: 0, spent: 501, remaining: 0, above: 501 });
    expect(spendingLimit(null, 501)).toEqual({ limit: null, spent: 501, remaining: null, above: null });
  });
  it('recalculates a goal with current contributions and deadline', () => {
    const goal: Row<'financial_goals'> = {
      ...identity,
      name: 'Moving fund',
      target_minor: 100000,
      initial_minor: 10000,
      currency: 'USD',
      target_date: '2026-05-01',
      color: '#739cff',
      icon: 'target',
    };
    expect(
      goalProgress(
        goal,
        [{ ...identity, goal_id: goal.id, amount_minor: 20000, entry_date: date, note: null }],
        date,
      ),
    ).toEqual({ saved: 30000, remaining: 70000, percent: 30, monthly: 23334 });
  });
});
describe('dates, nutrition, and routine', () => {
  it('uses the preferred time zone and supports a retrospective workout', () => {
    expect(clock('America/Sao_Paulo', new Date('2026-03-02T01:00:00Z')).date).toBe('2026-03-01');
    expect(canCheckIn('2026-03-01', date, [])).toBe(true);
    expect(canCheckIn(date, date, [{ ...identity, entry_date: date }])).toBe(false);
    expect(canCheckIn('2026-03-03', date, [])).toBe(false);
    expect(weekCount([{ entry_date: '2026-03-01' }, { entry_date: date }], date, 1)).toBe(1);
  });
  it('totals nutrients and describes progress with neutral status text', () => {
    const meal: Row<'meals'> = {
      ...identity,
      name: 'Bowl',
      entry_date: date,
      entry_time: null,
      calories: 500,
      protein: 25,
      carbohydrates: null,
      fat: null,
      fiber: null,
    };
    expect(nutrientTotal([meal, { ...meal, protein: 10 }], 'protein')).toBe(35);
    expect(nutrientStatus(35, 30, 'g')).toBe('5 g above your goal');
    expect(nutrientStatus(35, null, 'g')).toBe('No goal configured');
  });
  it('applies assigned templates and sorts overlapping blocks by their order', () => {
    const workspace = emptyWorkspace();
    const activity: Row<'routine_activities'> = {
      ...identity,
      title: 'Work',
      description: null,
      category: 'Work',
      start_time: '10:00',
      end_time: '11:30',
      weekdays: [1],
      entry_date: null,
      icon: 'briefcase',
      color: '#739cff',
      template_id: identity.id,
      recurrence: 'weekly',
      reminder_minutes: null,
      alternatives: [],
      position: 9,
    };
    workspace.routine_activities = [
      activity,
      { ...activity, id: 'other', template_id: null, title: 'Planning', position: 0 },
    ];
    expect(activitiesFor(workspace, date).map((row) => row.title)).toEqual(['Planning']);
    workspace.routine_assignments = [{ ...identity, template_id: identity.id, entry_date: date }];
    expect(activitiesFor(workspace, date).map((row) => row.title)).toEqual(['Planning', 'Work']);
  });
  it('keeps an overnight activity in progress through its next-day end time', () => {
    const item = { occurrenceDate: '2026-03-02', start_time: '22:30', end_time: '06:30' };
    expect(activityInProgress(item, '2026-03-02', '23:59')).toBe(true);
    expect(activityInProgress(item, '2026-03-03', '00:30')).toBe(true);
    expect(activityInProgress(item, '2026-03-03', '06:30')).toBe(false);
  });
  it('handles short months and leap years consistently', () => {
    expect(occurs('2024-02-29', '2025-02-28', 'yearly')).toBe(true);
    expect(occurs('2026-01-31', '2026-02-28', 'monthly')).toBe(true);
    expect(occurs('2026-01-31', '2026-02-27', 'monthly')).toBe(false);
  });
  it('exports RFC-style escaped and folded calendar content', () => {
    const result = calendarFile('UTC', [
      {
        uid: 'test',
        title: 'Lunch, planning; review',
        date,
        time: '08:00',
        reminder: 15,
        recurrence: 'weekly',
      },
    ]);
    expect(result).toContain('SUMMARY:Lunch\\, planning\\; review\r\n');
    expect(result).toContain('RRULE:FREQ=WEEKLY\r\n');
    expect(result).toContain('TRIGGER:-PT15M\r\n');
  });
});
