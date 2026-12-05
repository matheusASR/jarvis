import { addMonths, format, parseISO } from 'date-fns';
import { clock, dayOffset, localZone } from '../../../src/lib/dates';
import {
  colors,
  defaultNutrition,
  defaultPreferences,
  emptyWorkspace,
  type Entity,
  type Payload,
  type Row,
} from '../../../src/services/model';

export function createSampleWorkspace() {
  const workspace = emptyWorkspace();
  const now = clock(localZone);
  const { date } = now;
  const add = <K extends Entity>(table: K, payload: Payload<K>) => {
    const row = { ...payload, id: crypto.randomUUID(), revision: 0 } as Row<K>;
    (workspace[table] as Row<K>[]).push(row);
    return row.id;
  };
  add('profiles', { display_name: 'Alex Morgan', onboarded: true });
  add('user_preferences', { ...defaultPreferences, workout_days: [1, 2, 4, 6] });
  add('nutrition_goals', { ...defaultNutrition, calories: 2200, protein: 140 });
  const makeCategory = (
    name: string,
    icon: 'home' | 'food' | 'car' | 'shopping' | 'coffee',
    index: number,
    budget_minor: number,
  ) =>
    add('financial_categories', {
      name,
      color: colors[index],
      icon,
      budget_minor,
      budget_currency: 'USD',
      archived: false,
      type: 'expense',
    });
  const home = makeCategory('Housing', 'home', 0, 155000);
  const groceries = makeCategory('Groceries', 'food', 1, 70000);
  const transit = makeCategory('Transportation', 'car', 3, 27000);
  const shopping = makeCategory('Shopping', 'shopping', 4, 25000);
  const food = makeCategory('Dining', 'coffee', 2, 27000);
  const month = date.slice(0, 7);
  add('monthly_budgets', {
    month: month + '-01',
    currency: 'USD',
    income_minor: 625000,
    budget_minor: 420000,
    savings_minor: 65000,
  });
  const transaction = (
    description: string,
    amount_minor: number,
    entry_date: string,
    category_id: string | null,
    type: 'expense' | 'income' | 'savings' = 'expense',
  ) =>
    add('transactions', {
      description,
      amount_minor,
      currency: 'USD',
      entry_date,
      category_id,
      type,
      payment_method: type === 'expense' ? 'Card' : 'Bank transfer',
      recurrence: 'none',
    });
  const priorByDay = (offset: number) => dayOffset(date, -Math.min(offset, Number(date.slice(8)) - 1));
  transaction('Monthly rent', 145000, priorByDay(14), home);
  transaction('Market groceries', 24620, priorByDay(7), groceries);
  transaction('Running shoes', 18900, priorByDay(5), shopping);
  transaction('Transit pass', 12205, priorByDay(4), transit);
  transaction('Dinner with friends', 5600, priorByDay(3), food);
  transaction('Coffee and lunch', 6850, date, food);
  transaction('Groceries', 5500, date, groceries);
  transaction('Paycheck', 625000, priorByDay(7), null, 'income');
  transaction('Monthly savings', 65000, priorByDay(3), null, 'savings');
  for (let index = 1; index <= 5; index++) {
    const day = format(addMonths(parseISO(month + '-16'), -index), 'yyyy-MM-dd');
    transaction('Monthly essentials', [230000, 201000, 249000, 181000, 139000][index - 1], day, home);
    transaction('Paycheck', 625000, day, null, 'income');
  }
  const goal = add('financial_goals', {
    name: 'Emergency fund',
    currency: 'USD',
    target_minor: 1000000,
    initial_minor: 600000,
    target_date: dayOffset(date, 150),
    icon: 'target',
    color: colors[0],
  });
  add('financial_contributions', {
    goal_id: goal,
    amount_minor: 50000,
    entry_date: priorByDay(1),
    note: 'Monthly deposit',
  });
  add('financial_goals', {
    name: 'Vacation fund',
    currency: 'USD',
    target_minor: 400000,
    initial_minor: 168000,
    target_date: null,
    icon: 'plane',
    color: colors[3],
  });
  for (const offset of [0, 1, 3, 6, 8, 10, 13, 17, 20, 23])
    add('workout_checkins', { entry_date: dayOffset(date, -offset) });
  add('meals', {
    name: 'Breakfast and coffee',
    entry_date: date,
    entry_time: '08:00',
    calories: 520,
    protein: 29,
    carbohydrates: null,
    fat: null,
    fiber: null,
  });
  add('meals', {
    name: 'Chicken grain bowl',
    entry_date: date,
    entry_time: '12:30',
    calories: 900,
    protein: 59,
    carbohydrates: null,
    fat: null,
    fiber: null,
  });
  const schedule: Array<
    [string, string, string, 'coffee' | 'briefcase' | 'dumbbell' | 'moon', number, string, string[]]
  > = [
    ['Morning reset', '07:30', '08:15', 'coffee', 4, 'Personal', []],
    ['Focus time', '09:00', '12:00', 'briefcase', 0, 'Work', []],
    ['Workout', '17:30', '18:30', 'dumbbell', 2, 'Health', ['Gym', 'Running', 'Rest']],
    ['Evening wind down', '20:30', '22:00', 'moon', 3, 'Personal', []],
  ];
  for (const [title, start_time, end_time, icon, index, category, alternatives] of schedule)
    add('routine_activities', {
      title,
      start_time,
      end_time,
      icon,
      color: colors[index],
      category,
      alternatives,
      description: null,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      recurrence: 'weekly',
      entry_date: null,
      template_id: null,
      reminder_minutes: null,
      position: 0,
    });
  add('reminders', {
    title: 'Review your budget',
    kind: 'Financial limit',
    entry_date: dayOffset(date, 1),
    entry_time: '10:00',
    recurrence: 'weekly',
    enabled: true,
  });
  return workspace;
}
