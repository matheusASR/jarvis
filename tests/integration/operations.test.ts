import { expect, it } from 'vitest';
import { emptyWorkspace, type Row } from '../../src/services/model';
import { applyOperations, flushOperations, makeOperation } from '../../src/services/operations';
import { parseBackup, planImport } from '../../src/services/backup';

const id = '5af90131-dfa1-41bc-a17c-de0e819db71d';
const row: Row<'transactions'> = {
  id,
  revision: 0,
  description: 'Groceries',
  type: 'expense',
  amount_minor: 3500,
  currency: 'USD',
  category_id: null,
  entry_date: '2026-02-01',
  payment_method: null,
  recurrence: 'none',
};
it('replays the same serialized addition, edit, and deletion after restart', () => {
  const add = makeOperation('transactions', id, null, row);
  const edit = makeOperation('transactions', id, 0, { ...row, revision: 1, amount_minor: 4800 });
  const remove = makeOperation('transactions', id, 1, null);
  const restored = JSON.parse(JSON.stringify([add, edit, remove]));
  expect(applyOperations(emptyWorkspace(), restored.slice(0, 2)).transactions[0].amount_minor).toBe(
    4800,
  );
  expect(applyOperations(emptyWorkspace(), restored).transactions).toEqual([]);
});
it('holds later mutations on conflict and retries transient failures', async () => {
  const queue = [
    makeOperation('transactions', id, null, row),
    makeOperation('transactions', id, 0, null),
  ];
  const remove = (key: string) => {
    if (queue[0]?.key === key) queue.shift();
  };
  expect(
    await flushOperations(
      () => queue,
      async () => 'retry',
      remove,
    ),
  ).toBe('retry');
  expect(queue).toHaveLength(2);
  expect(
    await flushOperations(
      () => queue,
      async (op) => (op.row ? 'applied' : 'conflict'),
      remove,
    ),
  ).toBe('conflict');
  expect(queue).toHaveLength(1);
});
it('can import a backup twice without adding duplicate rows', async () => {
  const source = parseBackup(JSON.stringify({ version: 1, records: { transactions: [row] } }));
  const first = await planImport(source, emptyWorkspace(), 'test-owner');
  expect(first).toHaveLength(1);
  const current = emptyWorkspace();
  current.transactions = [{ ...row, id: first[0].id }];
  expect(await planImport(source, current, 'test-owner')).toEqual([]);
});
