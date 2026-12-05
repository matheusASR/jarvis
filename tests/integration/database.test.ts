import { PGlite } from '@electric-sql/pglite';
import { readFile, readdir } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const one = '89d26e27-8111-4e7a-b7c0-a9c2922ac89a';
const two = '095a4978-de40-4fdf-bd6b-abf5914cf69b';
const transactionId = 'a7bd6d84-349a-42db-988d-c256619d562d';
const entry = {
  entry_date: '2026-01-10',
  amount_minor: 650,
  type: 'expense',
  currency: 'USD',
  description: 'Transit',
  category_id: null,
  payment_method: null,
  recurrence: 'none',
};
let db: PGlite;
async function signIn(id: string) {
  await db.exec('reset role; set role authenticated;');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
}
async function operation(
  key: string,
  table: string,
  id: string,
  revision: number | null,
  payload: object | null,
) {
  return (
    await db.query<{ result: string }>(
      'select public.apply_jarvis_operation($1,$2,$3,$4,$5::jsonb) result',
      [key, table, id, revision, payload],
    )
  ).rows[0].result;
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;
    $$;
    grant usage on schema auth to anon, authenticated, service_role;
  `);
  const folder = new URL('../../supabase/migrations/', import.meta.url);
  for (const name of (await readdir(folder)).sort())
    await db.exec(await readFile(new URL(name, folder), 'utf8'));
  await db.query('insert into auth.users(id) values($1),($2)', [one, two]);
}, 30000);
afterAll(async () => {
  await db?.close();
});

describe.sequential('PostgreSQL permissions and mutation receipts', () => {
  it('denies anonymous access to records and mutations', async () => {
    await db.exec('set role anon');
    await expect(db.query('select * from public.transactions')).rejects.toThrow(/permission denied/i);
    await expect(
      operation(crypto.randomUUID(), 'transactions', transactionId, null, entry),
    ).rejects.toThrow(/permission denied/i);
  });
  it('denies access until the project operator provisions its sole owner', async () => {
    await signIn(one);
    expect((await db.query('select public.is_jarvis_owner() as allowed')).rows).toEqual([
      { allowed: false },
    ]);
    await expect(db.query('select public.record_jarvis_recurrences()')).rejects.toThrow(
      /owner account/i,
    );
    await db.exec('reset role');
    await db.query('insert into jarvis_private.workspace_owner(user_id) values($1)', [one]);
    await expect(
      db.query('insert into jarvis_private.workspace_owner(user_id) values($1)', [two]),
    ).rejects.toThrow(/duplicate key/i);
  });
  it('uses idempotent writes and detects revision conflicts', async () => {
    await signIn(one);
    const key = crypto.randomUUID();
    expect(await operation(key, 'transactions', transactionId, null, entry)).toBe('applied');
    expect(await operation(key, 'transactions', transactionId, null, entry)).toBe('applied');
    expect(
      await operation(crypto.randomUUID(), 'transactions', transactionId, 0, {
        ...entry,
        amount_minor: 900,
      }),
    ).toBe('applied');
    expect(
      await operation(crypto.randomUUID(), 'transactions', transactionId, 0, {
        ...entry,
        amount_minor: 13,
      }),
    ).toBe('conflict');
    expect((await db.query('select description, amount_minor from public.transactions')).rows).toEqual([
      { description: 'Transit', amount_minor: 900 },
    ]);
    await expect(db.query('update public.transactions set amount_minor = 13')).rejects.toThrow(
      /permission denied/i,
    );
  });
  it('denies reads, mutations, and reminders to another authenticated account', async () => {
    await signIn(two);
    expect((await db.query('select public.is_jarvis_owner() as allowed')).rows).toEqual([
      { allowed: false },
    ]);
    expect((await db.query('select * from public.transactions')).rows).toEqual([]);
    expect((await db.query('select * from public.workspace_versions')).rows).toEqual([]);
    await expect(
      operation(crypto.randomUUID(), 'transactions', transactionId, 1, {
        ...entry,
        description: 'Changed',
      }),
    ).rejects.toThrow(/owner account/i);
    await expect(
      operation(crypto.randomUUID(), 'transactions', crypto.randomUUID(), null, entry),
    ).rejects.toThrow(/owner account/i);
    await expect(
      db.query('select public.register_jarvis_push($1,$2,$3)', [
        'https://fcm.googleapis.com/fcm/send/test',
        'a'.repeat(87),
        'b'.repeat(22),
      ]),
    ).rejects.toThrow(/owner account/i);
    await expect(db.query('select public.delete_jarvis_account()')).rejects.toThrow(/owner account/i);
    await signIn(one);
    expect(await operation(crypto.randomUUID(), 'transactions', transactionId, 1, null)).toBe('applied');
    expect((await db.query('select * from public.transactions')).rows).toEqual([]);
  });
  it('rejects duplicate and future workout dates', async () => {
    await signIn(one);
    const workout = { entry_date: '2025-05-15' };
    expect(
      await operation(crypto.randomUUID(), 'workout_checkins', crypto.randomUUID(), null, workout),
    ).toBe('applied');
    expect(
      await operation(crypto.randomUUID(), 'workout_checkins', crypto.randomUUID(), null, workout),
    ).toBe('conflict');
    await expect(
      operation(crypto.randomUUID(), 'workout_checkins', crypto.randomUUID(), null, {
        entry_date: '2099-01-01',
      }),
    ).rejects.toThrow(/future/);
  });
  it('posts a recurring transaction once even after a retry', async () => {
    await signIn(one);
    const id = crypto.randomUUID();
    const day = new Date(Date.now() - 8 * 86400000).toISOString().slice(0, 10);
    expect(
      await operation(crypto.randomUUID(), 'transactions', id, null, {
        ...entry,
        entry_date: day,
        recurrence: 'weekly',
      }),
    ).toBe('applied');
    expect((await db.query('select public.record_jarvis_recurrences() count')).rows).toEqual([
      { count: 1 },
    ]);
    expect((await db.query('select public.record_jarvis_recurrences() count')).rows).toEqual([
      { count: 0 },
    ]);
  });
  it('claims due push deliveries once and keeps subscription keys out of authenticated reads', async () => {
    await signIn(one);
    const now = new Date();
    expect(
      await operation(crypto.randomUUID(), 'notification_preferences', crypto.randomUUID(), null, {
        enabled: true,
        quiet_start: null,
        quiet_end: null,
        kinds: ['Personal'],
      }),
    ).toBe('applied');
    expect(
      await operation(crypto.randomUUID(), 'reminders', crypto.randomUUID(), null, {
        title: 'A reminder',
        kind: 'Personal',
        enabled: true,
        entry_date: now.toISOString().slice(0, 10),
        entry_time: now.toISOString().slice(11, 16),
        recurrence: 'none',
      }),
    ).toBe('applied');
    await db.query('select public.register_jarvis_push($1,$2,$3)', [
      'https://fcm.googleapis.com/fcm/send/test',
      'a'.repeat(87),
      'b'.repeat(22),
    ]);
    await expect(db.query('select * from public.push_subscriptions')).rejects.toThrow(
      /permission denied/i,
    );
    await expect(db.query('select * from public.claim_jarvis_push()')).rejects.toThrow(
      /permission denied/i,
    );
    await db.exec('reset role; set role service_role');
    const result = await db.query<{ delivery_id: string }>(
      'select delivery_id from public.claim_jarvis_push()',
    );
    expect(result.rows).toHaveLength(1);
    expect((await db.query('select delivery_id from public.claim_jarvis_push()')).rows).toHaveLength(0);
    await db.query("select public.finish_jarvis_push($1,'sent')", [result.rows[0].delivery_id]);
    expect((await db.query('select delivery_id from public.claim_jarvis_push()')).rows).toHaveLength(0);
  });
});
