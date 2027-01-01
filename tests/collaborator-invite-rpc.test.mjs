import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

test('only the invitation service can prepare collaborators and retries preserve accepted access', async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync('tests/fixtures/audit-security-schema.sql', 'utf8'));
    await db.exec('alter table public.wedding_collaborators add unique (wedding_id, email)');
    await db.exec(readFileSync('supabase/migrations/20261021162258_audit_access_and_moderation_guards.sql', 'utf8'));
    await db.exec(readFileSync('supabase/migrations/20261229130915_coordinator_finance_access.sql', 'utf8'));

    const owner = '00000000-0000-0000-0000-000000000001';
    const partner = 'partner@example.test';
    const helper = 'coordinator@example.test';
    const prepare = async (email, role, limit, wedding = 'wedding-owner') => {
      const result = await db.query(
        'select public.quickweds_prepare_collaborator(p_wedding => $1, p_email => $2, p_role => $3, p_user => $4, p_limit => $5) as invite',
        [wedding, email, role, owner, limit],
      );
      return result.rows[0].invite;
    };

    await assert.rejects(prepare(partner, 'partner', 1), { code: '42883' });
    const repair = readFileSync('supabase/migrations/20270101081212_restore_collaborator_invites.sql', 'utf8');
    await db.exec(repair);
    await db.exec(repair); // Also works where the function already exists.
    for (const role of ['anon', 'authenticated']) {
      await db.exec('set role ' + role);
      await assert.rejects(prepare(partner, 'partner', null), /permission denied for function quickweds_prepare_collaborator/);
      await db.exec('reset role');
    }

    await db.exec('set role service_role');
    await assert.rejects(prepare(partner, 'partner', 1, 'wedding-deleted'), /Wedding not found/);
    const first = await prepare(partner, 'partner', 1);
    assert.equal(first.invited_by_user_id, owner);
    assert.equal(first.status, 'pending');
    assert.equal(first.role, 'partner');
    assert.equal((await prepare(partner, 'partner', 1)).id, first.id);
    await assert.rejects(prepare('other@example.test', 'partner', 1), /collaborator_limit_reached/);

    const second = await prepare(helper, 'coordinator', null);
    assert.equal(second.role, 'coordinator');
    assert.equal(second.status, 'pending');
    assert.equal(second.can_manage_finances, false);
    await db.query("update public.wedding_collaborators set status = 'accepted' where id = $1", [second.id]);
    await db.query('update public.wedding_collaborators set can_manage_finances = true where id = $1', [second.id]);
    const existing = await prepare(helper, 'partner', null);
    assert.equal(existing.id, second.id);
    assert.equal(existing.role, 'coordinator');
    assert.equal(existing.status, 'accepted');
    assert.equal(existing.can_manage_finances, true);
    assert.equal((await db.query('select * from public.wedding_collaborators')).rows.length, 2);
  } finally {
    await db.close();
  }
});
