import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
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
function fixture(existing, { failAfter = Infinity } = {}) {
 const writes = [];
 const db = { from: table => {
  if (table === 'user_app_profiles') return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: {}, error:null }) }) }) };
  if (table !== 'rsvps') throw new Error(table);
  return {
   select: () => ({ eq: (_key, value) => ({ order: () => ({ range: async (start, end) => ({ data: existing.filter(g => g.wedding_id === value).sort((a,b) => a.id.localeCompare(b.id)).slice(start, end + 1), error:null }) }) }) }),
   update: patch => { const filters = {}; const chain = { eq: (key, value) => { filters[key] = value; return chain; }, select: () => chain, single: async () => {
    if (writes.length >= failAfter) return {data:null,error:{message:'Test write failure'}};
    const row = existing.find(g => g.id === filters.id && g.wedding_id === filters.wedding_id);
    assert.ok(row); Object.assign(row, patch); writes.push({ action:'update', patch, filters }); return { data:row, error:null };
   } }; return chain; },
   insert: patch => ({ select: () => ({ single: async () => { const row = { id:'new', ...patch }; existing.push(row); writes.push({action:'insert',patch}); return { data:row, error:null }; } }) }),
  };
 } };
 const route = load('src/app/api/planner/guests/route.ts', {
  '@/lib/guest-list': helpers,
  '@/lib/monetization-server': { getWeddingPlanStatus: async () => ({hasPro:false,limits:{plannedGuests:50},usage:{plannedGuests:0}}) },
  'next/server': { NextResponse: { json: (body, options) => ({ body, status:options?.status || 200 }) } },
  '@/lib/api-rate-limit': { getAuthenticatedRequest: async () => ({ user:{id:'owner'},response:null }) },
  '@/lib/admin': { isKnownAdminEmail: () => false },
  '@/lib/supabase-admin': { getSupabaseAdminClient: () => db },
  '@/lib/planner-limits': { FREE_PLAN_LIMITS:{guestEmails:50}, hasPlannerProAccess: () => true },
  '@/lib/rate-limiter': { sanitizeInput: v => v, sanitizeEmail:v => v, sanitizeWeddingId:v => v },
  '@/lib/wedding-access': { getWeddingAccess: async () => ({ wedding:{id:'w1',user_id:'owner'},canManage:true }) },
  '@/lib/dashboard-counters': { invalidateDashboardCounters: async () => {} },
 });
 return { writes, post: guests => route.POST({ json:async () => ({action:'import',weddingId:'w1',guests}) }) };
}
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
