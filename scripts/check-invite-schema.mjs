import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

// Inspect the schema visible to the invite route without calling the mutating RPC.
export async function checkInviteSchema(env, request = fetch) {
  if (env.VERCEL_ENV !== 'production') return;

  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_KEY || env.SUPABASE_SERVICE_ROLE;
  if (!key || !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)) {
    throw new Error('Invite check requires a Supabase project URL and server credentials.');
  }

  const headers = { apikey: key, Accept: 'application/openapi+json' };
  if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;

  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await delay(500 * attempt);
    let schema;
    try {
      const response = await request(new URL('/rest/v1/', url), {
        headers, redirect: 'error', signal: AbortSignal.timeout(8000),
      });
      if (response.status === 429 || response.status >= 500) continue;
      if (!response.ok) break;
      schema = await response.json();
    } catch {
      // Never log raw network errors, response bodies or headers.
      continue;
    }
    const params = schema?.paths?.['/rpc/quickweds_prepare_collaborator']?.post?.parameters;
    const args = params?.[0]?.schema?.properties || {};
    const expected = ['p_email', 'p_limit', 'p_role', 'p_user', 'p_wedding'];
    if (Object.keys(args).length !== expected.length || !expected.every(name => Object.hasOwn(args, name))) {
      throw new Error('Missing or incompatible quickweds_prepare_collaborator. Verify the restore_collaborator_invites migration before releasing.');
    }
    return;
  }
  throw new Error('Could not verify the Supabase invitation schema. Check connectivity and server credentials.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await checkInviteSchema(process.env);
}
