import { type Entity, type Row, type Workspace } from './model';

export type Operation = {
  queuedAt: number;
  key: string;
  table: Entity;
  id: string;
  expected: number | null;
  row: Row<Entity> | null;
};
export function applyOperations(base: Workspace, operations: Operation[]): Workspace {
  const result = { ...base };
  for (const operation of operations) {
    const rows = [...result[operation.table]];
    const index = rows.findIndex((row) => row.id === operation.id);
    if (operation.row && index >= 0) rows[index] = operation.row;
    else if (operation.row) rows.push(operation.row);
    else if (index >= 0) rows.splice(index, 1);
    Object.assign(result, { [operation.table]: rows });
    if (!operation.row && operation.table === 'financial_goals')
      result.financial_contributions = result.financial_contributions.filter(
        (row) => row.goal_id !== operation.id,
      );
    if (!operation.row && operation.table === 'routine_activities')
      result.routine_completions = result.routine_completions.filter(
        (row) => row.activity_id !== operation.id,
      );
    if (!operation.row && operation.table === 'routine_templates') {
      result.routine_assignments = result.routine_assignments.filter(
        (row) => row.template_id !== operation.id,
      );
      result.routine_activities = result.routine_activities.map((row) =>
        row.template_id === operation.id ? { ...row, template_id: null } : row,
      );
    }
    if (!operation.row && operation.table === 'financial_categories') {
      result.category_budgets = result.category_budgets.filter(
        (row) => row.category_id !== operation.id,
      );
      result.daily_spending_limits = result.daily_spending_limits.filter(
        (row) => row.category_id !== operation.id,
      );
      result.transactions = result.transactions.map((row) =>
        row.category_id === operation.id ? { ...row, category_id: null } : row,
      );
    }
  }
  return result;
}
let previousTimestamp = 0;
export function makeOperation<K extends Entity>(
  table: K,
  id: string,
  expected: number | null,
  row: Row<K> | null,
): Operation {
  previousTimestamp = Math.max(Date.now(), previousTimestamp + 1);
  return { queuedAt: previousTimestamp, key: crypto.randomUUID(), table, id, expected, row };
}
export type Delivery = 'applied' | 'conflict' | 'rejected' | 'retry';
export async function flushOperations(
  read: () => Operation[],
  deliver: (item: Operation) => Promise<Delivery>,
  remove: (key: string) => void,
) {
  while (read().length) {
    const current = read()[0];
    const outcome = await deliver(current);
    if (outcome !== 'applied') return outcome;
    remove(current.key);
  }
  return 'applied';
}
