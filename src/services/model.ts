import { z } from 'zod';
import { localZone } from '../lib/dates';

export const currencies = ['USD', 'BRL', 'EUR', 'GBP'] as const;
export const reminderKinds = [
  'Routine',
  'Workout',
  'Meal',
  'Financial limit',
  'Financial goal',
  'Recurring bill',
  'Personal',
] as const;
export const metricTypes = [
  'Body weight',
  'Muscle mass',
  'Body fat',
  'Running distance',
  'Workout frequency',
] as const;
export const widgetKeys = [
  'finances',
  'routine',
  'workouts',
  'nutrition',
  'goals',
  'reminders',
] as const;
export const transactionTypes = ['expense', 'income', 'transfer', 'savings'] as const;
export const recurrences = ['none', 'weekly', 'monthly', 'yearly'] as const;
export const colors = ['#739cff', '#64d8e5', '#70d6aa', '#a78bfa', '#f0c580', '#f2a6c7'];
export const icons = [
  'wallet',
  'food',
  'car',
  'home',
  'heart',
  'book',
  'coffee',
  'briefcase',
  'dumbbell',
  'moon',
  'target',
  'plane',
  'shopping',
  'clock',
] as const;

const date = z.iso.date();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const label = z.string().trim().min(1).max(100);
const notes = z.string().max(1000);
const minor = z.int().min(0).max(100_000_000_000);
const quantity = z.number().finite().min(0).max(1_000_000);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const icon = z.enum(icons);
const uuid = z.uuid();
const weekday = z.int().min(0).max(6);
const currency = z.enum(currencies);
const recurrence = z.enum(recurrences);
const timezone = z
  .string()
  .max(80)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: value });
      return true;
    } catch {
      return false;
    }
  });
const schema = {
  profiles: z.object({ display_name: label, onboarded: z.boolean() }),
  user_preferences: z.object({
    currency,
    time_zone: timezone,
    units: z.enum(['metric', 'imperial']),
    time_format: z.enum(['12', '24']),
    first_day: weekday,
    workout_days: z.array(weekday),
    metrics: z.array(z.enum(metricTypes)),
  }),
  dashboard_preferences: z.object({ hidden: z.array(z.enum(widgetKeys)) }),
  financial_categories: z.object({
    name: label,
    color,
    icon,
    type: z.enum(transactionTypes),
    budget_minor: minor.nullable(),
    budget_currency: currency.nullable(),
    archived: z.boolean(),
  }),
  transactions: z.object({
    amount_minor: minor.positive(),
    currency,
    type: z.enum(transactionTypes),
    category_id: uuid.nullable(),
    description: label,
    entry_date: date,
    payment_method: notes.nullable(),
    recurrence,
  }),
  monthly_budgets: z.object({
    month: date.refine((d) => d.endsWith('-01')),
    currency,
    income_minor: minor.nullable(),
    budget_minor: minor.nullable(),
    savings_minor: minor.nullable(),
  }),
  category_budgets: z.object({
    month: date.refine((d) => d.endsWith('-01')),
    currency,
    category_id: uuid,
    amount_minor: minor,
  }),
  daily_spending_limits: z.object({
    weekday,
    category_id: uuid.nullable(),
    currency,
    amount_minor: minor,
  }),
  financial_goals: z.object({
    name: label,
    currency,
    target_minor: minor.positive(),
    initial_minor: minor,
    target_date: date.nullable(),
    icon,
    color,
  }),
  financial_contributions: z.object({
    goal_id: uuid,
    amount_minor: minor.positive(),
    entry_date: date,
    note: notes.nullable(),
  }),
  workout_checkins: z.object({ entry_date: date }),
  nutrition_goals: z.object({
    calories: quantity.positive().nullable(),
    protein: quantity.positive().nullable(),
    carbohydrates: quantity.positive().nullable(),
    fat: quantity.positive().nullable(),
    fiber: quantity.positive().nullable(),
    track_carbohydrates: z.boolean(),
    track_fat: z.boolean(),
    track_fiber: z.boolean(),
  }),
  meals: z.object({
    name: label,
    entry_date: date,
    entry_time: time.nullable(),
    calories: quantity,
    protein: quantity,
    carbohydrates: quantity.nullable(),
    fat: quantity.nullable(),
    fiber: quantity.nullable(),
  }),
  health_metrics: z.object({ metric: z.enum(metricTypes), value: quantity, entry_date: date }),
  health_goals: z.object({ metric: z.enum(metricTypes), target: quantity.positive() }),
  routine_templates: z.object({ name: label }),
  routine_activities: z
    .object({
      title: label,
      description: notes.nullable(),
      start_time: time,
      end_time: time,
      weekdays: z.array(weekday),
      category: label,
      color,
      icon,
      recurrence: z.enum(['weekly', 'once']),
      entry_date: date.nullable(),
      template_id: uuid.nullable(),
      reminder_minutes: z.int().min(0).max(120).nullable(),
      alternatives: z.array(z.string().max(100)).max(12),
      position: z.int().min(0).max(10000),
    })
    .refine(
      (item) =>
        item.end_time !== item.start_time &&
        (item.recurrence === 'weekly' ? item.weekdays.length > 0 : Boolean(item.entry_date)),
      { message: 'Choose when the activity occurs and use different start and end times.' },
    ),
  routine_assignments: z.object({ template_id: uuid, entry_date: date }),
  routine_completions: z.object({
    activity_id: uuid,
    entry_date: date,
    alternative: z.string().max(100).nullable(),
  }),
  reminders: z.object({
    title: label,
    kind: z.enum(reminderKinds),
    entry_date: date,
    entry_time: time,
    recurrence,
    enabled: z.boolean(),
  }),
  notification_preferences: z.object({
    enabled: z.boolean(),
    quiet_start: time.nullable(),
    quiet_end: time.nullable(),
    kinds: z.array(z.enum(reminderKinds)),
  }),
};
export const entitySchemas = schema;
export const tables = Object.keys(schema) as Entity[];
export type Entity = keyof typeof schema;
export type Payload<K extends Entity> = z.output<(typeof schema)[K]>;
export type Row<K extends Entity> = Payload<K> & { id: string; revision: number };
export type Workspace = { [K in Entity]: Row<K>[] };
export type AnyRow = Workspace[Entity][number];
export type Currency = (typeof currencies)[number];
export const defaultPreferences: Payload<'user_preferences'> = {
  currency: 'USD',
  time_zone: localZone,
  units: 'imperial',
  time_format: '12',
  first_day: 1,
  workout_days: [],
  metrics: [],
};
export const defaultNutrition: Payload<'nutrition_goals'> = {
  calories: null,
  protein: null,
  carbohydrates: null,
  fat: null,
  fiber: null,
  track_carbohydrates: false,
  track_fat: false,
  track_fiber: false,
};
export const defaultNotifications: Payload<'notification_preferences'> = {
  enabled: false,
  quiet_start: null,
  quiet_end: null,
  kinds: [...reminderKinds],
};
export function emptyWorkspace(): Workspace {
  return Object.fromEntries(tables.map((name) => [name, []])) as unknown as Workspace;
}
export function records<K extends Entity>(workspace: Workspace, name: K): Row<K>[] {
  return workspace[name] as Row<K>[];
}
export function validateRow<K extends Entity>(table: K, input: unknown): Row<K> {
  const identity = z.object({ id: uuid, revision: z.int().nonnegative() }).parse(input);
  return { ...entitySchemas[table].parse(input), ...identity } as unknown as Row<K>;
}
