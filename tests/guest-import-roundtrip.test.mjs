import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { z } from 'zod';
function load(file, mocks = {}) {
 const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
 const loaded = { exports: {} };
 vm.runInNewContext(code, { module: loaded, exports: loaded.exports, console, process, require: name => { if (name in mocks) return mocks[name]; throw new Error(name); } });
 return loaded.exports;
}
const helpers = load('src/lib/guest-list.ts');
test('CSV imports preserve omitted columns and roundtrip known and custom groups', () => {
 const headers = ['Guest ID', 'Guest Name', 'Table Assignment', 'Guest Group'];
 const rows = helpers.buildImportedGuestRows(headers, [['g1', 'Alex', 'Rose', 'Bridesmaid / Groomsmen']], helpers.inferGuestImportMapping(headers));
 assert.equal(rows[0].id, 'g1');
 assert.equal(rows[0].guest_group, 'Bridesmaid / Groomsmen');
 assert.equal(rows[0].table_assignment, 'Rose');
 for (const field of ['rsvp_status', 'attendance', 'guest_email', 'num_guests', 'invitation_sent', 'plus_one_allowed', 'manual_entry']) assert.equal(field in rows[0], false, field);
 for (const option of helpers.GUEST_GROUP_OPTIONS) assert.equal(helpers.normalizeGuestGroup(option.label), option.value);
 assert.equal(helpers.normalizeRsvpStatus('confirmed_manual'), 'confirmed');
});
test('import plans reject stale IDs, ambiguous names, changed legacy details and repeated guests before writes', () => {
 const existing = [{ id:'a', guest_name:'Alex', guest_email:'a@example.test' }, { id:'b', guest_name:'Alex', guest_email:'b@example.test' }];
 assert.throws(() => helpers.planGuestImport([{ id:'foreign', guest_name:'Alex' }], existing), /not found/);
 assert.throws(() => helpers.planGuestImport([{ guest_name:'Alex' }], existing), /Multiple/);
 assert.throws(() => helpers.planGuestImport([{ guest_name:'Alex', guest_email:'changed@example.test' }], existing), /different details/);
 assert.throws(() => helpers.planGuestImport([{ id:'a', guest_name:'Alex' }, { id:'a', guest_name:'Alex' }], existing), /more than once/);
 assert.equal(helpers.planGuestImport([{ guest_name:' Alex ', guest_email:'A@example.test' }], existing)[0].existing.id, 'a');
});
const limits = load('src/lib/planner-limits.ts');
const monetization = load('src/lib/monetization.ts', { zod: { z } });
const missingPlan = { code:'PGRST202', message:'Could not find the function public.quickweds_plan_status(p_wedding) in the schema cache' };
const missingConfig = { code:'PGRST205', message:"Could not find the table 'public.monetization_config' in the schema cache" };
const missingCapacity = { code:'PGRST204', message:"Could not find the 'invited_guest_count' column of 'rsvps' in the schema cache" };
function fixture(existing, {
 failAfter = Infinity, planError, configError = missingConfig, missingColumn = false,
 profile = {}, wedding = {}, canManage = true, used = 0, limit = 50, usageError, maxRows = Infinity,
} = {}) {
 const writes = [];
 const db = { from: table => {
  if (table === 'user_app_profiles') return { select: () => ({ eq: (key, id) => {
   assert.equal(key,'user_id'); assert.equal(id,'owner');
   return { maybeSingle: async () => ({ data: profile, error:null }) };
  } }) };
  if (table === 'monetization_config') return { select: () => ({ limit: async () => ({ error:configError }) }) };
  if (table !== 'rsvps') throw new Error(table);
  return {
   select: (fields, options) => {
    let rows = existing.slice();
    const query = {
     eq: (key, value) => { rows = rows.filter(g => g[key] === value); return query; },
     maybeSingle: async () => ({ data:rows[0] || null, error:null }),
     order: () => { rows.sort((a,b) => a.id.localeCompare(b.id)); return query; },
     range: async (start,end) => ({ data:rows.slice(start,Math.min(start + maxRows,end+1)), error:null, count:options?.count === 'exact' ? rows.length : null }),
     limit: async n => {
      assert.equal(options?.count, 'exact');
      if (missingColumn && fields.includes('invited_guest_count')) return { error:{code:'42703',message:'column rsvps.invited_guest_count does not exist'} };
      return { data:rows.slice(0,Math.min(n,maxRows)), count:rows.length, error:usageError };
     },
    };
    return query;
   },
   update: patch => { const filters = {}; const chain = { eq: (key, value) => { filters[key] = value; return chain; }, select: () => chain, single: async () => {
    if (missingColumn && 'invited_guest_count' in patch) return { error:missingCapacity };
    if (writes.length >= failAfter) return {data:null,error:{message:'Test write failure'}};
    const row = existing.find(g => g.id === filters.id && g.wedding_id === filters.wedding_id);
    assert.ok(row); Object.assign(row, patch); writes.push({ action:'update', patch, filters }); return { data:row, error:null };
   } }; return chain; },
   insert: patch => ({ select: () => ({ single: async () => {
    if (missingColumn && 'invited_guest_count' in patch) return { error:missingCapacity };
    const row = { id:'new', ...patch }; existing.push(row); writes.push({action:'insert',patch}); return { data:row, error:null };
   } }) }),
  };
 } };
 const route = load('src/app/api/planner/guests/route.ts', {
  '@/lib/guest-list': helpers,
  '@/lib/monetization': monetization,
  '@/lib/monetization-server': { getWeddingPlanStatus: async (_, id) => {
   assert.equal(id,'w1');
   if (planError) throw planError;
   return {hasPro:false,limits:{plannedGuests:limit},usage:{plannedGuests:used}};
  } },
  'next/server': { NextResponse: { json: (body, options) => ({ body, status:options?.status || 200 }) } },
  '@/lib/api-rate-limit': { getAuthenticatedRequest: async () => ({ user:{id:'manager',email_confirmed_at:'2026-01-01'},response:null }) },
  '@/lib/admin': { isKnownAdminEmail: () => true },
  '@/lib/supabase-admin': { getSupabaseAdminClient: () => db },
  '@/lib/planner-limits': limits,
  '@/lib/rate-limiter': { sanitizeInput: v => v, sanitizeEmail:v => v, sanitizeWeddingId:v => v },
  '@/lib/wedding-access': { getWeddingAccess: async () => ({ wedding:{id:'w1',user_id:'owner',...wedding},canManage }) },
  '@/lib/dashboard-counters': { invalidateDashboardCounters: async () => {} },
 });
 const request = body => route.POST({ json:async () => ({weddingId:'w1',...body}) });
 return { writes, request, post: guests => request({action:'import',guests}) };
}
const confirmed = { guest_name:'New', rsvp_status:'confirmed', num_guests:1, invitation_sent:true, table_assignment:'VIP 2' };
const household = { id:'a', wedding_id:'w1', guest_name:'Family', num_guests:50 };
test('legacy paid wedding allows a manual confirmation and retries without the missing capacity column', async () => {
 const h = fixture([{...household}], { planError:missingPlan, wedding:{payment_status:'paid'}, missingColumn:true });
 const result = await h.request({guest:confirmed});
 assert.equal(result.status,200); assert.equal(result.body.guest.attendance,'Yes');
 assert.equal(h.writes.length,1); assert.equal('invited_guest_count' in h.writes[0].patch,false);
});
test('legacy owner Pro supports mixed CSV imports with and without Guest IDs', async () => {
 for (const id of ['a', undefined]) {
  const h = fixture([{...household}], {
   planError:{code:'42883',message:'function public.quickweds_plan_status(text) does not exist'},
   configError:{code:'42P01',message:'relation "public.monetization_config" does not exist'},
   profile:{is_pro:true}, missingColumn:true,
  });
  const result = await h.post([{id,guest_name:'Family',num_guests:50,table_assignment:'Rose'},confirmed]);
  assert.equal(result.status,200); assert.equal(result.body.updated,1); assert.equal(result.body.added,1);
  assert.deepEqual(h.writes.map(w => w.action),['update','insert']);
 }
});
test('legacy free limit counts households, plus-ones and only the selected wedding', async () => {
 const h = fixture([{...household,num_guests:47},{id:'b',wedding_id:'w1',num_guests:1,plus_one_allowed:true},{...household,wedding_id:'w2'}],
  {planError:missingPlan, missingColumn:true});
 assert.equal((await h.request({guest:confirmed})).status,200);
 const result = await h.request({guest:confirmed,hasPro:true,is_premium:true});
 assert.equal(result.status,402); assert.equal(result.body.used,50); assert.equal(h.writes.length,1);
});
test('legacy free growth checks updates and imports before writes and rejects understated capacity', async () => {
 const h = fixture([{...household,num_guests:48},{id:'b',wedding_id:'w1',guest_name:'Blair',num_guests:1}], {planError:missingPlan});
 assert.equal((await h.request({guest:{...confirmed,num_guests:3,invited_guest_count:1}})).status,402);
 assert.equal((await h.request({action:'update',id:'b',patch:{num_guests:3,invited_guest_count:1}})).status,402);
 assert.equal((await h.post([{id:'a',guest_name:'Family',table_assignment:'Garden'},{...confirmed,plus_one_allowed:true}])).status,402);
 assert.equal(h.writes.length,0);
 assert.equal((await h.request({action:'update',id:'b',patch:{plus_one_allowed:true}})).status,200);
});
test('truncated usage reads cannot bypass capacity and imports count every page', async () => {
 const h = fixture([{...household,num_guests:1},{id:'b',wedding_id:'w1',guest_name:'Blair',invited_guest_count:49,num_guests:0}],
  {planError:missingPlan, maxRows:1});
 assert.equal((await h.request({guest:confirmed})).status,500);
 const result = await h.post([confirmed]);
 assert.equal(result.status,402); assert.equal(result.body.used,50);
 assert.equal(h.writes.length,0);
});
test('working RPC caps override stored Pro and failure paths stay closed', async () => {
 for (const [options,status] of [
  [{limit:10,used:10},402],
  [{canManage:false,planError:missingPlan},403],
  [{planError:{...missingPlan,code:'42501'}},500],
  [{planError:{code:'42883',message:'function public.other_function(text) does not exist'}},500],
  [{planError:missingPlan,configError:null},500],
  [{planError:missingPlan,configError:{code:'42501',message:'permission denied'}},500],
  [{planError:missingPlan,wedding:{},usageError:{code:'57014',message:'timeout'}},500],
 ]) {
  const h = fixture([], {wedding:{is_premium:true},...options});
  assert.equal((await h.request({guest:confirmed})).status,status);
  assert.equal(h.writes.length,0);
 }
});
test('re-import updates an existing guest in wedding scope without clearing response or invitation capacity', async () => {
 const guest = { id:'a',wedding_id:'w1',guest_name:'Alex',guest_email:'alex@example.test',attendance:'Yes',rsvp_status:'confirmed',num_guests:1,invited_guest_count:4,message:'Keep',checked_in_at:'keep' };
 const { post, writes } = fixture([guest]);
 for (let n=0;n<2;n++) {
  const response = await post([{id:'a',guest_name:'Alex',table_assignment:'Rose'}]);
  assert.equal(response.status,200); assert.equal(response.body.updated,1); assert.equal(response.body.added,0);
 }
 assert.equal(writes.length,2); assert.equal(guest.message,'Keep'); assert.equal(guest.checked_in_at,'keep'); assert.equal(guest.rsvp_status,'confirmed'); assert.equal(guest.invited_guest_count,4);
 assert.equal(writes[0].filters.wedding_id,'w1');
});
test('foreign guest IDs and duplicate rows produce no writes', async () => {
 const { post, writes } = fixture([{id:'foreign',wedding_id:'w2',guest_name:'Other'}]);
 assert.equal((await post([{id:'foreign',guest_name:'Other'}])).status,400);
 assert.equal((await post([{guest_name:'New'},{guest_name:'New'}])).status,400);
 assert.equal(writes.length,0);
});

test('large weddings match a guest beyond the first 1000 rows and add only new records', async () => {
 const existing = Array.from({length: 1100}, (_, index) => ({id:`g${String(index).padStart(4,'0')}`,wedding_id:'w1',guest_name:`Guest ${index}`}));
 const { post, writes } = fixture(existing);
 const response = await post([{id:'g1099',guest_name:'Guest 1099',table_assignment:'Garden'}, {guest_name:'New Guest'}]);
 assert.equal(response.status,200); assert.equal(response.body.updated,1); assert.equal(response.body.added,1);
 assert.equal(writes[0].filters.id,'g1099'); assert.equal(existing.length,1101);
 assert.equal(existing.find(g => g.id === 'g1099').table_assignment,'Garden');
});

test('CSV preserves declined zero counts and an explicit no plus-one value', () => {
 const headers = ['Guest Name','Guests','RSVP Status','Plus-One Allowed'];
 const rows = helpers.buildImportedGuestRows(headers, [['Alex','0','declined','No'],['Family','3','confirmed','No']], helpers.inferGuestImportMapping(headers));
 assert.equal(rows[0].num_guests,0); assert.equal(rows[0].attendance,'No');
 assert.equal(rows[1].plus_one_allowed,false);
});

test('attendance-only imports keep RSVP status consistent', () => {
 const headers = ['Guest Name','Attendance'];
 const rows = helpers.buildImportedGuestRows(headers, [['Alex','No']], helpers.inferGuestImportMapping(headers));
 assert.equal(rows[0].attendance,'No'); assert.equal(rows[0].rsvp_status,'declined');
});

test('partial write failures report the number saved and request a refresh', async () => {
 const { post, writes } = fixture([{id:'a',wedding_id:'w1',guest_name:'Alex'},{id:'b',wedding_id:'w1',guest_name:'Blair'}], {failAfter:1});
 const response = await post([{id:'a',guest_name:'Alex',table_assignment:'Rose'},{id:'b',guest_name:'Blair',table_assignment:'Garden'}]);
 assert.equal(response.status,500); assert.equal(response.body.appliedCount,1); assert.match(response.body.error,/Refresh/); assert.equal(writes.length,1);
});
test('all exported plus-one column names map back to import fields', () => {
 const headers = ['Plus-One Allowed','Plus-One Name','Plus-One Email','Plus-One Status'];
 const mapping = helpers.inferGuestImportMapping(headers);
 assert.equal(mapping.plus_one_allowed, headers[0]); assert.equal(mapping.plus_one_name,headers[1]);
 assert.equal(mapping.plus_one_email,headers[2]); assert.equal(mapping.plus_one_rsvp_status,headers[3]);
});
