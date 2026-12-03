// Test-only preload for an isolated standalone server. It cannot access remote services.
import fs from 'node:fs';
if (!process.env.QUICKWEDS_CONTENT_FIXTURES?.startsWith('/tmp/')) throw Error('A /tmp synthetic fixture directory is required.');
const localFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url || input.toString());
  if (['127.0.0.1', 'localhost'].includes(url.hostname)) return localFetch(input, init);
  const json = body => new Response(JSON.stringify(body), { status:200, headers:{'content-type':'application/json'} });
  if (url.hostname.endsWith('.supabase.co')) {
    if (url.pathname === '/auth/v1/user') return json({ id:'22222222-2222-4222-8222-222222222222',email:'synthetic@example.test',aud:'authenticated',role:'authenticated' });
    if (url.pathname === '/rest/v1/weddings' && (!init.method || init.method === 'GET')) {
      const identifier=(url.searchParams.get('id') || url.searchParams.get('public_slug') || '').replace(/^eq\./,'');
      if (!/^[a-z0-9-]+$/i.test(identifier)) return json([]);
      const path=`${process.env.QUICKWEDS_CONTENT_FIXTURES}/${identifier}.json`;
      const row=fs.existsSync(path) ? JSON.parse(fs.readFileSync(path,'utf8')) : null;
      return json(row ? [row] : []);
    }
    return json([]);
  }
  throw Error(`External service blocked by the synthetic content test server: ${url.hostname}`);
};
