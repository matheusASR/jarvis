import { z } from 'zod';
import {
  tables,
  entitySchemas,
  emptyWorkspace,
  type Workspace,
  type Entity,
  type Payload,
  type Row,
} from './model';

export function parseBackup(raw: string) {
  const parsed = z.record(z.string(), z.unknown()).parse(JSON.parse(raw));
  if (parsed.version !== undefined && parsed.version !== 1)
    throw new Error('This backup version is unsupported.');
  const records = z.record(z.string(), z.unknown()).parse(parsed.records ?? parsed);
  if (!tables.some((table) => Array.isArray(records[table])))
    throw new Error('This file has no Jarvis records.');
  const backup = emptyWorkspace();
  for (const table of tables) {
    const items = z
      .array(z.unknown())
      .max(10000)
      .parse(records[table] ?? []);
    for (const input of items) {
      const identity = z.object({ id: z.uuid() }).parse(input);
      const legacyCategory =
        table === 'financial_categories'
          ? z
              .looseObject({
                budget_currency: z.unknown().optional(),
                budget_minor: z.unknown().optional(),
              })
              .safeParse(input)
          : null;
      const record =
        legacyCategory?.success && legacyCategory.data.budget_currency === undefined
          ? {
              ...legacyCategory.data,
              budget_currency: legacyCategory.data.budget_minor == null ? null : 'USD',
            }
          : input;
      const data = entitySchemas[table].parse(record);
      (backup[table] as Row<Entity>[]).push({ ...data, id: identity.id, revision: 0 } as Row<Entity>);
    }
  }
  return backup;
}
async function importId(owner: string, old: string) {
  const hash = new Uint8Array(
    await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode('jarvis-backup-v1:' + owner + ':' + old),
    ),
  );
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = [...hash.slice(0, 16)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join(
    '-',
  );
}
const uniqueFields: Partial<Record<Entity, string[]>> = {
  profiles: [],
  user_preferences: [],
  dashboard_preferences: [],
  nutrition_goals: [],
  notification_preferences: [],
  monthly_budgets: ['month', 'currency'],
  category_budgets: ['month', 'currency', 'category_id'],
  daily_spending_limits: ['weekday', 'category_id', 'currency'],
  workout_checkins: ['entry_date'],
  health_metrics: ['metric', 'entry_date'],
  health_goals: ['metric'],
  routine_assignments: ['entry_date'],
  routine_completions: ['activity_id', 'entry_date'],
};
const foreign: Partial<Record<Entity, Record<string, Entity>>> = {
  transactions: { category_id: 'financial_categories' },
  category_budgets: { category_id: 'financial_categories' },
  daily_spending_limits: { category_id: 'financial_categories' },
  financial_contributions: { goal_id: 'financial_goals' },
  routine_activities: { template_id: 'routine_templates' },
  routine_assignments: { template_id: 'routine_templates' },
  routine_completions: { activity_id: 'routine_activities' },
};
export async function planImport(backup: Workspace, current: Workspace, owner: string) {
  const mapping = new Map<string, string>();
  const changes: { table: Entity; id: string; data: Payload<Entity> }[] = [];
  for (const table of tables) {
    const known = [...current[table]] as Row<Entity>[];
    for (const source of backup[table]) {
      const data = { ...source } as unknown as Record<string, unknown>;
      delete data.id;
      delete data.revision;
      for (const [field, parent] of Object.entries(foreign[table] ?? {})) {
        const previous = data[field];
        if (typeof previous === 'string')
          data[field] =
            mapping.get(parent + previous) ??
            current[parent].find((item) => item.id === previous)?.id ??
            null;
      }
      const id = await importId(owner, source.id);
      const fields = uniqueFields[table];
      const match = known.find(
        (row) =>
          row.id === id ||
          row.id === source.id ||
          (fields &&
            fields.every((field) => (row as unknown as Record<string, unknown>)[field] === data[field])),
      );
      if (match) {
        mapping.set(table + source.id, match.id);
        continue;
      }
      const payload = entitySchemas[table].parse(data);
      mapping.set(table + source.id, id);
      known.push({ ...payload, id, revision: 0 } as Row<Entity>);
      changes.push({ table, id, data: payload });
    }
  }
  return changes;
}
