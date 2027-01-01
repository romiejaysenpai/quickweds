import assert from 'node:assert/strict';
import test from 'node:test';
import { checkInviteSchema } from '../scripts/check-invite-schema.mjs';

const env = {
  VERCEL_ENV: 'production',
  NEXT_PUBLIC_SUPABASE_URL: 'https://fixture.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'synthetic-key',
};
const args = { p_email: {}, p_limit: {}, p_role: {}, p_user: {}, p_wedding: {} };
const schema = properties => Response.json({ paths: {
  '/rpc/quickweds_prepare_collaborator': { post: { parameters: [{ schema: { properties } }] } },
} });

test('no request outside production or with untrusted project URLs', async () => {
  let calls = 0;
  const request = () => { calls++; return schema(args); };
  for (const VERCEL_ENV of [undefined, 'development', 'preview']) {
    await checkInviteSchema({ ...env, VERCEL_ENV }, request);
  }
  for (const url of ['http://fixture.supabase.co', 'https://fixture.supabase.co.example.test', 'https://fixture.supabase.co@other.example.test']) {
    await assert.rejects(checkInviteSchema({ ...env, NEXT_PUBLIC_SUPABASE_URL: url }, request), /project URL/);
  }
  assert.equal(calls, 0);
});

test('schema check reads only OpenAPI with server credentials and rejects redirects', async () => {
  const calls = [];
  await checkInviteSchema(env, (url, options) => {
    calls.push({ url, options });
    return schema(args);
  });
  assert.equal(calls.length, 1);
  const [{ url, options }] = calls;
  assert.equal(url.href, 'https://fixture.supabase.co/rest/v1/');
  assert.equal(options.method ?? 'GET', 'GET');
  assert.equal(options.redirect, 'error');
  assert.ok(options.signal instanceof AbortSignal);
  assert.deepEqual(options.headers, { apikey: 'synthetic-key', Accept: 'application/openapi+json' });
});

test('missing RPC and changed arguments block production builds', async () => {
  for (const response of [Response.json({ paths: {} }), schema({ ...args, extra: {} }), schema({ p_role: {} })]) {
    await assert.rejects(checkInviteSchema(env, () => response), /restore_collaborator_invites/);
  }
});

test('transient failure retries and legacy credentials work without exposing errors', async () => {
  let calls = 0;
  const legacy = { ...env, SUPABASE_SERVICE_ROLE_KEY: undefined, SUPABASE_SERVICE_KEY: 'eyJ.synthetic.token' };
  let authorization;
  await checkInviteSchema(legacy, (_, options) => {
    authorization = options.headers.Authorization;
    return ++calls === 1 ? new Response(null, { status: 503 }) : schema(args);
  });
  assert.equal(authorization, 'Bearer eyJ.synthetic.token');
  assert.equal(calls, 2);
  await assert.rejects(checkInviteSchema(env, () => new Response('private details', { status: 401 })),
    error => /Could not verify/.test(error.message) && !/synthetic-key|private details/.test(error.message));
});
