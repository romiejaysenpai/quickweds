import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import ts from 'typescript';

function load(file, imports = {}) {
  const source = readFileSync(file, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  vm.runInNewContext(outputText, { exports, require: id => imports[id], Date, console, URL, Request, Response });
  return exports;
}

test('historical seed reviews and unapproved submissions never contribute to public ratings', () => {
  const { publicReviews } = load('src/lib/public-reviews.ts');
  const { calculateReviewStats } = load('src/lib/reviews.ts');
  const sql = readFileSync('supabase/migrations/20261020091000_add_app_reviews.sql', 'utf8');
  const seeds = [...sql.matchAll(/SELECT '([^']+)', '[^']+', 5, '([^']+)', true, 'approved'/g)]
    .map(([, couple_names, quote]) => ({ couple_names, quote, status: 'approved', rating: 5 }));
  assert.equal(seeds.length, 3);
  assert.equal(publicReviews(seeds).length, 0);
  assert.equal(calculateReviewStats(publicReviews(seeds)).totalCount, 0);
  const genuine = { ...seeds[0], quote: 'A different review by a real couple', rating: 4 };
  const result = publicReviews([...seeds, genuine, { ...genuine, status: 'pending' }]);
  assert.equal(result.length, 1);
  assert.equal(result[0], genuine);
  assert.equal(calculateReviewStats(result).averageRating, 4);
});

test('legacy planner tasks preserve a complete note when the notes column is absent', async () => {
  const writes = [];
  const db = {
    from(table) {
      if (table === 'user_app_profiles') return {
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { is_pro: true } }) }) }),
      };
      assert.equal(table, 'planner_tasks');
      return { insert: payload => {
        writes.push({ ...payload });
        return { select: () => ({ single: async () => 'notes' in payload
          ? { error: { code: '42703', message: 'column "notes" does not exist' } }
          : { data: { ...payload, id: 'new' } } }) };
      } };
    },
  };
  const { POST } = load('src/app/api/planner/items/route.ts', {
    'next/server': { NextResponse: Response },
    '@/lib/api-auth': { getRequestUser: async () => ({ user: { id: 'owner' } }) },
    '@/lib/supabase-admin': { getSupabaseAdminClient: () => db },
    '@/lib/wedding-access': { getWeddingAccess: async () => ({ wedding: { id: 'demo', user_id: 'owner' }, canManage: true }) },
    '@/lib/rate-limit': { createRateLimitMiddleware: () => ({ check: async () => ({ limited: false }) }) },
    '@/lib/planner-limits': { hasPlannerProAccess: () => true },
  });
  const notes = 'Budget ₱300,000\n100 guests · Sample only';
  const res = await POST(new Request('https://example.test/api/planner/items', {
    method: 'POST', body: JSON.stringify({ action: 'create', weddingId: 'demo', type: 'task', values: { title: 'Test', notes } }),
  }));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).item.notes, notes);
  assert.equal(writes.length, 2);
  assert.equal(JSON.parse(writes[1].category.split('||QW_TASK_META||')[1]).notes, notes);
});

test('search and AI referral classes never contain a search query, identifier or domain', () => {
  const { entryChannel } = load('src/lib/acquisition.ts', { '@vercel/analytics': {} });
  assert.equal(entryChannel('https://www.google.com.ph/search?q=private'), 'search_referral');
  assert.equal(entryChannel('https://gemini.google.com/app/private'), 'ai_referral');
  assert.equal(entryChannel('https://chatgpt.com/?q=private'), 'ai_referral');
  assert.equal(entryChannel('https://chatgpt.com.example.test/'), 'other_referral');
  assert.equal(entryChannel(''), 'direct_or_unknown');
});
