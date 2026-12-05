import { differenceInCalendarMonths, parseISO } from 'date-fns';
import type { Currency, Row } from '../services/model';

export function toMinor(raw: string) {
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(raw))
    throw new Error('Enter an amount with up to two decimal places.');
  const [integer, decimal = ''] = raw.split('.');
  const amount = Number(integer) * 100 + Number(decimal.padEnd(2, '0'));
  if (amount > 100_000_000_000) throw new Error('Enter an amount of 1,000,000,000 or less.');
  return amount;
}
export function money(amount: number, currency: Currency, decimals = true) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  }).format(amount / 100);
}
export function financialTotals(items: Row<'transactions'>[]) {
  const totals = { expense: 0, income: 0, savings: 0, transfer: 0 };
  for (const item of items) totals[item.type] += item.amount_minor;
  return totals;
}
export function spendingLimit(limit: number | null | undefined, spent: number) {
  return {
    limit: limit ?? null,
    spent,
    remaining: limit == null ? null : Math.max(0, limit - spent),
    above: limit == null ? null : Math.max(0, spent - limit),
  };
}
export function breakdown(items: Row<'transactions'>[], categories: Row<'financial_categories'>[]) {
  const index = new Map<string, number>();
  for (const item of items) {
    if (item.type !== 'expense' || item.amount_minor <= 0) continue;
    const key = item.category_id ?? '';
    index.set(key, (index.get(key) ?? 0) + item.amount_minor);
  }
  return [...index.entries()]
    .map(([id, amount]) => {
      const category = categories.find((item) => item.id === id);
      return {
        id,
        name: category?.name ?? 'Uncategorized',
        color: category?.color ?? '#8393b0',
        amount,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}
export function goalProgress(
  goal: Row<'financial_goals'>,
  contributions: Row<'financial_contributions'>[],
  today: string,
) {
  const saved =
    goal.initial_minor +
    contributions
      .filter((item) => item.goal_id === goal.id)
      .reduce((sum, item) => sum + item.amount_minor, 0);
  const remaining = Math.max(0, goal.target_minor - saved);
  const months =
    goal.target_date && goal.target_date >= today
      ? Math.max(1, differenceInCalendarMonths(parseISO(goal.target_date), parseISO(today)) + 1)
      : null;
  return {
    saved,
    remaining,
    percent: Math.min(100, (saved / goal.target_minor) * 100),
    monthly: months ? Math.ceil(remaining / months) : null,
  };
}
