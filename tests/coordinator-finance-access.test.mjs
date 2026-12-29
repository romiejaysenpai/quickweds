import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

test('coordinator grants default off, reject browser overrides and reset when re-invited', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role;
      create schema quickweds_private;
      create table public.wedding_collaborators (
        id int primary key, wedding_id text, email text, role text, status text
      );
      insert into public.wedding_collaborators values (1,'w','helper@example.test','coordinator','accepted');
      grant all on public.wedding_collaborators to anon, authenticated, service_role;
    `);
    await db.exec(readFileSync('supabase/migrations/20261229130915_coordinator_finance_access.sql', 'utf8'));
    const granted = async () => (await db.query('select can_manage_finances from public.wedding_collaborators where id=1')).rows[0].can_manage_finances;
    assert.equal(await granted(), false);
    for (const role of ['anon', 'authenticated']) {
      await db.exec('set role ' + role);
      for (const query of [
        'update public.wedding_collaborators set can_manage_finances = true',
        "update public.wedding_collaborators set role='partner'",
        "insert into public.wedding_collaborators values (2,'w','other@example.test','partner','accepted',true)",
      ]) await assert.rejects(db.exec(query), error => error.code === '42501');
      await db.exec('reset role');
    }
    await db.exec('set role service_role; update public.wedding_collaborators set can_manage_finances = true');
    assert.equal(await granted(), true);
    await db.exec("update public.wedding_collaborators set status='pending'; update public.wedding_collaborators set status='accepted'");
    assert.equal(await granted(), false);
    await db.exec("update public.wedding_collaborators set can_manage_finances = true; update public.wedding_collaborators set email='new@example.test'");
    assert.equal(await granted(), false);
  } finally {
    await db.close();
  }
});
