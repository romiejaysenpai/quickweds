import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
function load(file,mocks={}) {
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const loadedModule={exports:{}};vm.runInNewContext(code,{module:loadedModule,exports:loadedModule.exports,console,process,URL,Buffer,fetch:mocks.fetch,require:name=>name in mocks?mocks[name]:require(name)});return loadedModule.exports;
}
test('A08 unpaid commitments reduce remaining budget and paying does not increase cost',()=>{
 const {calculatePlannerBudget}=load('src/lib/planner-budget.ts');
 const pending=calculatePlannerBudget([], [{amount:50000,payment_status:'not paid'}],[]);
 assert.equal(pending.committed,50000);assert.equal(pending.paid,0);assert.equal(pending.outstanding,50000);
 const paid=calculatePlannerBudget([], [{amount:50000,payment_status:'paid'}],[]);
 assert.equal(paid.committed,50000);assert.equal(paid.paid,50000);assert.equal(paid.outstanding,0);
 assert.equal(calculatePlannerBudget([], [{amount:100,payment_status:'paid'}],[{estimated_cost:100,planner_vendor_id:'linked'},{estimated_cost:25}]).committed,125);
});
test('A12 declined named companion consumes no extra seat and nonattendees consume zero',()=>{
 const {guestPartySize,isGuestAttending}=load('src/lib/guest-counts.ts');
 assert.equal(guestPartySize({num_guests:1,plus_one_allowed:true,plus_one_name:'Companion',plus_one_rsvp_status:'declined'}),1);
 assert.equal(guestPartySize({num_guests:1,plus_one_allowed:true,plus_one_name:'Companion',plus_one_rsvp_status:'confirmed'}),2);
 assert.equal(guestPartySize({attendance:'No',num_guests:3}),0);assert.equal(guestPartySize(null),0);
 assert.equal(isGuestAttending({attendance:'No',rsvp_status:'confirmed'}),false);
});
test('A13/A14 calendar event uses stable remote identity after successful insert but failed local persistence',async()=>{
 const requests=[]; const {upsertGoogleCalendarEvent}=load('src/lib/google-calendar.ts',{'@/lib/site-url':{},fetch:async(url,opts)=>{requests.push({url,...opts});return requests.length===1?Response.json({},{status:409}):Response.json({id:'stable'});}});
 await upsertGoogleCalendarEvent('synthetic-token','primary',{id:'synthetic-event',title:'Ceremony',starts_at:'2027-01-01T12:00:00Z'});
 const first=JSON.parse(requests[0].body);assert.match(first.id,/^[0-9a-f]{64}$/);assert.equal(requests[1].method,'PUT');assert.ok(requests[1].url.endsWith('/'+first.id));
});
test('A18/A21 database enforces all-or-nothing idempotent checklist and atomic seating mirror', {skip:!process.env.PGLITE_MODULE},async()=>{
 const {PGlite}=await import(process.env.PGLITE_MODULE);const db=new PGlite();
 try {
 await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;
 CREATE TABLE weddings(id text PRIMARY KEY,user_id uuid,bride_name text,groom_name text,deleted_at timestamptz,is_published boolean DEFAULT false);
 CREATE TABLE planner_tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),wedding_id text REFERENCES weddings(id),title text,status text,category text,due_date timestamptz);
 CREATE TABLE rsvps(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),wedding_id text,guest_name text,table_assignment text,attendance text,rsvp_status text,num_guests integer,plus_one_allowed boolean,plus_one_name text,plus_one_rsvp_status text);
 CREATE TABLE seating_tables(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),wedding_id text,table_name text,capacity integer);
 CREATE TABLE seating_assignments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),wedding_id text,table_id uuid REFERENCES seating_tables(id) ON DELETE CASCADE,rsvp_id uuid REFERENCES rsvps(id) ON DELETE SET NULL UNIQUE,seat_number integer);
 INSERT INTO weddings(id)VALUES('wedding1'),('wedding2');
 GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;`);
 await db.exec(fs.readFileSync('supabase/migrations/20261022053614_planner_atomic_operations.sql','utf8'));
 const rows=[{title:'Book venue',template_key:'venue',section:'Plan'},{title:'Invite guests',template_key:'guests',section:'Plan'}];
 await db.exec('SET ROLE service_role');
 await assert.rejects(db.query('SELECT * FROM quickweds_seed_checklist($1,$2,1)',['wedding1',JSON.stringify(rows)]));
 assert.equal((await db.query('SELECT count(*)::int n FROM planner_tasks')).rows[0].n,0);
 assert.equal((await db.query('SELECT * FROM quickweds_seed_checklist($1,$2,25)',['wedding1',JSON.stringify(rows)])).rows.length,2);
 assert.equal((await db.query('SELECT * FROM quickweds_seed_checklist($1,$2,25)',['wedding1',JSON.stringify(rows)])).rows.length,0);
 await db.exec('RESET ROLE');
 const table=(await db.query("INSERT INTO seating_tables(wedding_id,table_name,capacity)VALUES('wedding1','Garden',2)RETURNING id")).rows[0].id;
 const guest=(await db.query("INSERT INTO rsvps(wedding_id,guest_name,attendance,num_guests)VALUES('wedding1','Family','Yes',2)RETURNING id")).rows[0].id;
 await db.query('INSERT INTO seating_assignments(wedding_id,table_id,rsvp_id)VALUES($1,$2,$3)',['wedding1',table,guest]);
 assert.equal((await db.query('SELECT table_assignment FROM rsvps WHERE id=$1',[guest])).rows[0].table_assignment,'Garden');
 await assert.rejects(db.query('UPDATE seating_tables SET capacity=1 WHERE id=$1',[table]));
 await db.query("UPDATE seating_tables SET table_name='Rose' WHERE id=$1",[table]);assert.equal((await db.query('SELECT table_assignment FROM rsvps WHERE id=$1',[guest])).rows[0].table_assignment,'Rose');
 const other=(await db.query("INSERT INTO rsvps(wedding_id,attendance,num_guests)VALUES('wedding1','Yes',1)RETURNING id")).rows[0].id;
 await assert.rejects(db.query('INSERT INTO seating_assignments(wedding_id,table_id,rsvp_id)VALUES($1,$2,$3)',['wedding1',table,other]));
 await db.query('UPDATE seating_assignments SET seat_number=0 WHERE rsvp_id=$1',[guest]);assert.equal((await db.query('SELECT seat_number FROM seating_assignments WHERE rsvp_id=$1',[guest])).rows[0].seat_number,1);
 await db.query('UPDATE rsvps SET num_guests=3 WHERE id=$1',[guest]);assert.equal((await db.query('SELECT count(*)::int n FROM seating_assignments WHERE rsvp_id=$1',[guest])).rows[0].n,0);assert.equal((await db.query('SELECT table_assignment FROM rsvps WHERE id=$1',[guest])).rows[0].table_assignment,null);
 await db.query('UPDATE rsvps SET num_guests=2 WHERE id=$1',[guest]);await db.query('INSERT INTO seating_assignments(wedding_id,table_id,rsvp_id)VALUES($1,$2,$3)',['wedding1',table,guest]);
 await db.query('DELETE FROM seating_tables WHERE id=$1',[table]);assert.equal((await db.query('SELECT table_assignment FROM rsvps WHERE id=$1',[guest])).rows[0].table_assignment,null);
 await db.exec('SET ROLE authenticated');await assert.rejects(db.query('SELECT * FROM quickweds_seed_checklist($1,$2,25)',['wedding1',JSON.stringify(rows)]));
 } finally {await db.close();}
});

test('installment overpayments cannot hide another supplier balance',()=>{
 const {calculateInstallmentPaid}=load('src/lib/planner-budget.ts');
 assert.equal(calculateInstallmentPaid([],[{id:'a',amount:10},{id:'b',amount:90}],[{planner_vendor_id:'a',amount:100,paid_at:'2026-01-01'}]),10);
 assert.equal(calculateInstallmentPaid([],[{id:'a',amount:10,payment_status:'paid'}],[{planner_vendor_id:'a',amount:100,paid_at:'2026-01-01'}]),0);
 assert.equal(calculateInstallmentPaid([],[],[{planner_vendor_id:'deleted',amount:100,paid_at:'2026-01-01'}]),0);
});
test('UUID planner wedding IDs resolve as IDs and malformed identifiers remain rejected',()=>{
 const {isWeddingIdLike}=load('src/lib/wedding-slugs.ts');
 assert.equal(isWeddingIdLike('d1390c44-2c7b-41ad-9c57-138114391fa0'),true);
 assert.equal(isWeddingIdLike('legacy123'),true);
 assert.equal(isWeddingIdLike('a-published-slug'),false);
 const {isWeddingPhotoPath}=load('src/lib/photo-path.ts');
 assert.equal(isWeddingPhotoPath('guest-uploads/wedding1/photo.jpg','wedding1'),true);
 for(const path of ['guest-uploads/wedding2/photo.jpg','guest-uploads/wedding1/../photo.jpg','guest-uploads/wedding1/%2e%2e/photo.jpg'])assert.equal(isWeddingPhotoPath(path,'wedding1'),false);
});

test('checklist route falls back cleanly when quickweds_seed_checklist RPC and due_date column are absent',async()=>{
 const inserted=[];
 let existing=[{id:'t0',title:'Book venue',section:'12-Month Wedding Plan',category:'12-Month Wedding Plan',template_key:'venue'}];
 const db={
  rpc:async()=>({data:null,error:{code:'PGRST202',message:'Could not find the function public.quickweds_seed_checklist in the schema cache'}}),
  from:(table)=>{
   if(table==='user_app_profiles')return {select:()=>({eq:()=>({maybeSingle:async()=>({data:{is_pro:false,payment_status:'free'},error:null})})})};
   if(table==='planner_tasks')return {
    select:()=>({eq:async()=>({data:existing,error:null})}),
    insert:(rows)=>({select:async()=>{
     if(rows.some(r=>'due_date' in r))return {data:null,error:{code:'PGRST204',message:"Could not find the 'due_date' column of 'planner_tasks' in the schema cache"}};
     inserted.push(...rows);
     return {data:rows.map((r,i)=>({id:`new-${i}`,...r})),error:null};
    }}),
   };
   throw new Error('Unexpected table '+table);
  },
 };
 const route=load('src/app/api/planner/checklist/route.ts',{
  '@/lib/monetization-server':{getFreePlanLimits:async()=>({checklistTasks:2})},
  'next/server':{NextResponse:{json:(body,init)=>({status:init?.status||200,body})}},
  '@/lib/api-rate-limit':{getAuthenticatedRequest:async()=>({user:{id:'u1',email:'couple@example.com'},response:null,rateLimitHeaders:{}})},
  '@/lib/supabase-admin':{getSupabaseAdminClient:()=>db},
  '@/lib/wedding-access':{getWeddingAccess:async()=>({wedding:{id:'w1',user_id:'u1',is_premium:false,payment_status:'free'},canManage:true})},
  '@/lib/planner-limits':{FREE_PLAN_LIMITS:{checklistTasks:2},hasPlannerProAccess:()=>false},
  '@/lib/admin':{isKnownAdminEmail:()=>false},
 });
 const okRes=await route.POST({json:async()=>({weddingId:'w1',rows:[{title:'Book venue',template_key:'venue',section:'12-Month Wedding Plan',due_date:'2027-01-01'},{title:'Invite guests',template_key:'guests',section:'12-Month Wedding Plan',due_date:'2027-02-01'}]})});
 assert.equal(okRes.status,200);
 assert.equal(okRes.body.tasks.length,1);
 assert.equal(inserted.length,1);
 assert.equal('due_date' in inserted[0],false);
 existing=[...existing,...okRes.body.tasks];
 const limitRes=await route.POST({json:async()=>({weddingId:'w1',rows:[{title:'Order cake',template_key:'cake',section:'12-Month Wedding Plan'}]})});
 assert.equal(limitRes.status,402);
});

test('planner progress GET tolerates missing planner_only column and optional progress tables',async()=>{
 const optionalMissing=new Set(['planner_payment_milestones','planner_gifts','planner_activity']);
 const db={
  from:(table)=>({
   select:()=>({
    eq:()=>({
     order:()=>({
      limit:async()=>optionalMissing.has(table)?{data:null,error:{code:'PGRST205',message:`Could not find the table 'public.${table}' in the schema cache`}}:{data:[],error:null},
     }),
    }),
   }),
  }),
 };
 const route=load('src/app/api/planner/progress/route.ts',{
  'next/server':{NextResponse:{json:(body,init)=>({status:init?.status||200,body})}},
  '@/lib/api-rate-limit':{getAuthenticatedRequest:async()=>({user:{id:'u1',email:'couple@example.com'},response:null})},
  '@/lib/supabase-admin':{getSupabaseAdminClient:()=>db},
  '@/lib/wedding-access':{getWeddingAccess:async(_db,_u,_id,opts)=>{
   if(String(opts?.select||'').includes('planner_only'))throw {code:'42703',message:'column weddings.planner_only does not exist'};
   return {wedding:{id:'w1',user_id:'u1',currency:'USD',total_budget:1000},role:'owner',canManage:true};
  }},
 });
 const res=await route.GET({method:'GET',nextUrl:new URL('http://localhost/api/planner/progress?weddingId=w1')});
 assert.equal(res.status,200);
 assert.equal(res.body.wedding.planner_only,false);
 assert.deepEqual(Array.from(res.body.planner_payment_milestones),[]);
 assert.deepEqual(Array.from(res.body.planner_gifts),[]);
 assert.deepEqual(Array.from(res.body.planner_activity),[]);
});

test('installments use cents, distinguish identical IDs and never add a payment twice', () => {
  const { paymentRows } = load('src/lib/planner-budget.ts');
  const rows = [
    { planner_vendor_id: 'a', paid_at: 'today', amount: '0.10' },
    { planner_vendor_id: 'a', paid_at: null, amount: '0.20' },
    { planner_budget_id: 'a', paid_at: 'today', amount: '35.75' },
  ];
  const vendor = { id: 'a', amount: 0.30 };
  const [partial] = paymentRows('vendor', [vendor], rows);
  assert.equal(partial.payment_status, 'partial');
  assert.equal(partial.payment.remaining, 0.20);
  assert.equal(partial.payment.available, 0);
  rows[1].paid_at = 'today';
  assert.equal(paymentRows('vendor', [vendor], rows)[0].payment_status, 'paid');
  const expense = { id: 'a', estimated_cost: 110, actual_cost: 90 };
  assert.equal(paymentRows('budget', [expense], rows)[0].payment.remaining, 54.25);
  assert.equal(paymentRows('budget', [{ ...expense, is_paid: true }], rows)[0].payment.paid, 90);
  assert.equal(paymentRows('budget', [{ ...expense, actual_cost: 0 }], rows)[0].payment.available, 74.25);
});

function financeFixture(role, coordinatorFinance) {
  const user = { id: role, email: role + '@example.test', email_confirmed_at: '2026-01-01' };
  const access = { wedding: { id: 'w1', user_id: 'owner', total_budget: 500 }, role, coordinatorFinance, canManage: true };
  const queries = [];
  const db = { from(table) {
    const entry = { table, filters: {} };
    queries.push(entry);
    const chain = {
      select(columns) { entry.columns = columns; return chain; },
      eq(key, value) { entry.filters[key] = value; return chain; },
      update(values) { entry.values = values; return chain; },
      order() { return chain; },
      limit() { return Promise.resolve({ data: [], error: null }); },
      maybeSingle() { return Promise.resolve({ data: entry.values || { id: 'w1' }, error: null }); },
    };
    return chain;
  } };
  const mocks = {
    'next/server': { NextResponse: { json: (body, init) => ({ status: init?.status || 200, body }) } },
    '@/lib/api-rate-limit': { getAuthenticatedRequest: async () => ({ user }) },
    '@/lib/api-auth': { getRequestUser: async () => ({ user }) },
    '@/lib/admin': {}, '@/lib/url-safety': {}, '@/lib/monetization-server': {}, '@/lib/planner-limits': {},
    '@/lib/rate-limit': { sanitizeWeddingId: value => value, createRateLimitMiddleware: () => ({ check: async () => ({ limited: false }) }) },
    '@/lib/supabase-admin': { getSupabaseAdminClient: () => db },
    '@/lib/wedding-access': { getWeddingAccess: async () => access },
  };
  const id = '11111111-1111-4111-8111-111111111111';
  const req = (method, values = {}) => ({
    method, url: 'https://example.test/?weddingId=w1', nextUrl: new URL('https://example.test/?weddingId=w1'),
    json: async () => ({ weddingId: 'w1', id, ...values }),
  });
  return { queries, req, id, route: path => load('src/app/api/' + path + '/route.ts', mocks) };
}

test('private coordinators cannot write financial rows, including POST delete fallback', async () => {
  const { queries, req, route } = financeFixture('coordinator', false);
  const items = route('planner/items');
  const progress = route('planner/progress');
  for (const method of ['POST', 'PATCH', 'DELETE']) {
    for (const type of ['vendor', 'budget']) {
      assert.equal((await items[method](req(method, { type }))).status, 403);
      assert.equal((await items.POST(req('POST', { type, action: 'delete' }))).status, 403);
    }
    assert.equal((await progress[method](req(method, { type: 'milestone', complete: true }))).status, 403);
  }
  assert.equal(queries.length, 0);
});

test('private coordinators see contacts only through overview and coordinator report', async () => {
  for (const path of ['planner/progress', 'wedding-day/coordinator-report']) {
    const { queries, req, route } = financeFixture('coordinator', false);
    const response = await route(path).GET(req('GET'));
    assert.equal(response.status, 200);
    assert.equal(response.body.wedding.total_budget, undefined);
    assert.equal(queries.find(q => q.table === 'planner_vendors').columns, 'id, role, name, email, phone');
    assert.ok(!queries.some(q => ['planner_budgets', 'planner_payment_milestones'].includes(q.table)));
  }
});

test('only the owner can grant or revoke, scoped to an accepted coordinator in this wedding', async () => {
  for (const role of ['owner', 'partner', 'admin', 'coordinator']) {
    const { req, route, id, queries } = financeFixture(role, true);
    const permissions = route('collaborators/list');
    for (const enabled of [true, false]) {
      const result = await permissions.PATCH(req('PATCH', { collaboratorId: id, enabled }));
      assert.equal(result.status, role === 'owner' ? 200 : 403);
      if (role === 'owner') {
        assert.deepEqual(queries.at(-1).filters, { wedding_id: 'w1', id, role: 'coordinator', status: 'accepted' });
        assert.equal(queries.at(-1).values.can_manage_finances, enabled);
      } else assert.equal(queries.length, 0);
    }
  }
});

test('coordinator permission allows scoped payment updates but never gift edits', async () => {
  const { queries, req, route, id } = financeFixture('coordinator', true);
  const progress = route('planner/progress');
  assert.equal((await progress.PATCH(req('PATCH', { type: 'gift', complete: true }))).status, 403);
  assert.equal((await progress.PATCH(req('PATCH', { type: 'milestone', complete: true }))).status, 200);
  assert.equal(queries.length, 1);
  assert.equal(queries[0].table, 'planner_payment_milestones');
  assert.deepEqual(queries[0].filters, { id, wedding_id: 'w1' });
});
