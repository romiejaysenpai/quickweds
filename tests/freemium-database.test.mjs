import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
const owner='00000000-0000-0000-0000-000000000001';
const newcomer='00000000-0000-0000-0000-000000000002';
const paidOwner='00000000-0000-0000-0000-000000000003';
const migration=fs.readdirSync('supabase/migrations').find(n=>n.endsWith('_freemium_monetization.sql'));
async function fixture() {
 const db=new PGlite();
 await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;
 CREATE SCHEMA quickweds_private;
 GRANT USAGE ON SCHEMA quickweds_private TO authenticated;
 CREATE FUNCTION quickweds_private.owns_collaborator_wedding(p_wedding text) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT p_wedding='old' $$;
 REVOKE ALL ON FUNCTION quickweds_private.owns_collaborator_wedding(text) FROM PUBLIC;
 GRANT EXECUTE ON FUNCTION quickweds_private.owns_collaborator_wedding(text) TO authenticated;
 CREATE TABLE public.existing_policy_data(wedding_id text); ALTER TABLE public.existing_policy_data ENABLE ROW LEVEL SECURITY;
 CREATE POLICY existing_owner_access ON public.existing_policy_data TO authenticated USING(quickweds_private.owns_collaborator_wedding(wedding_id));
 INSERT INTO public.existing_policy_data VALUES('old'),('new');
 CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$; CREATE SCHEMA storage; CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 CREATE FUNCTION public.is_service_role_caller() RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('role',true) IN ('service_role','none') $$;
 CREATE TABLE weddings(id text PRIMARY KEY,user_id uuid,template text DEFAULT 'classic',template_style text DEFAULT 'default',is_published boolean DEFAULT true,is_premium boolean DEFAULT false,payment_status text DEFAULT 'unpaid',public_seat_finder_token text,deleted_at timestamptz,planner_only boolean DEFAULT false);
 CREATE TABLE user_app_profiles(user_id uuid PRIMARY KEY,is_pro boolean DEFAULT false,payment_status text DEFAULT 'unpaid',account_type text DEFAULT 'couple');
 CREATE TABLE rsvps(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),wedding_id text,invited_guest_count integer DEFAULT 1,num_guests integer DEFAULT 1,plus_one_allowed boolean DEFAULT false,manual_entry boolean DEFAULT false,attendance text,guest_name text);
 CREATE TABLE seating_tables(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),wedding_id text,table_name text);
 CREATE TABLE wedding_photos(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),wedding_id text,uploader_name text,cloudinary_url text,cloudinary_public_id text,caption text,message text,guest_identifier text,upload_source text,status text,is_approved boolean,approved_at timestamptz,metadata jsonb);
 CREATE TABLE photo_sharing_codes(id uuid PRIMARY KEY,wedding_id text,is_active boolean,max_uploads integer,current_uploads integer DEFAULT 0,expires_at timestamptz);
 CREATE TABLE wedding_day_settings(wedding_id text PRIMARY KEY,is_enabled boolean DEFAULT false);
 CREATE TABLE marketing_nurture_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,created_at timestamptz DEFAULT now());
 INSERT INTO marketing_nurture_events(user_id)VALUES('${owner}');
 INSERT INTO user_app_profiles(user_id)VALUES('${owner}'),('${paidOwner}');
 INSERT INTO weddings(id,user_id,is_premium,payment_status,public_seat_finder_token)VALUES('old-paid','${paidOwner}',true,'paid','old-paid-seat-token');
 INSERT INTO wedding_day_settings(wedding_id,is_enabled)VALUES('old-paid',true);
 INSERT INTO weddings(id,user_id,payment_status,public_seat_finder_token)VALUES('already-refunded','${paidOwner}','refunded','revoked-token');
 INSERT INTO wedding_day_settings(wedding_id,is_enabled)VALUES('already-refunded',true);
 INSERT INTO weddings(id,user_id,template,template_style)VALUES('old','${owner}','royal','cinematic-emerald-lace');
 INSERT INTO rsvps(wedding_id,invited_guest_count,manual_entry)VALUES('old',30,true),('old',25,true);
 INSERT INTO seating_tables(wedding_id)SELECT 'old' FROM generate_series(1,4);
 INSERT INTO wedding_photos(wedding_id)SELECT 'old' FROM generate_series(1,21);
 GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated,service_role;`);
 await db.exec(fs.readFileSync('supabase/migrations/20261022055307_photo_reservations_and_private_uploads.sql','utf8'));
 try { await db.exec(fs.readFileSync(`supabase/migrations/${migration}`,'utf8')); } catch(error) { console.error(error.message); await db.close(); throw error; }
 await db.exec(`INSERT INTO user_app_profiles(user_id)VALUES('${newcomer}');INSERT INTO weddings(id,user_id)VALUES('new','${newcomer}');GRANT ALL ON weddings,rsvps,seating_tables,wedding_day_settings TO authenticated;SET ROLE service_role;`);
 return db;
}
test('iStudio migration is repeatable and protects every premium style without blocking draft edits', async () => {
 const db = await fixture();
 try {
  const sql = fs.readFileSync('supabase/migrations/20261222201528_istudio_invitation_styles.sql', 'utf8');
  const designs = JSON.parse(fs.readFileSync('src/lib/istudio-designs.json', 'utf8'));
  await db.exec('RESET ROLE');
  await db.exec(sql);
  await db.exec(sql);
  const rows = await db.query("SELECT style FROM quickweds_private.premium_template_styles WHERE style LIKE 'cinematic-istudio-%'");
  assert.deepEqual(rows.rows.map(row => row.style).sort(), designs.map(item => item.id).sort());
  await db.exec(`SELECT set_config('test.uid','${newcomer}',false); SET ROLE authenticated`);
  await assert.rejects(db.query('SELECT * FROM quickweds_private.premium_template_styles'), /permission denied/);
  for (const { id } of designs) {
   await db.query("UPDATE weddings SET is_published=false,template='classic',template_style=$1 WHERE id='new'", [id]);
   await assert.rejects(db.exec("UPDATE weddings SET is_published=true WHERE id='new'"), /premium_template_required/);
  }
  await db.exec(`SET ROLE service_role; UPDATE user_app_profiles SET is_pro=true WHERE user_id='${newcomer}'; SET ROLE authenticated`);
  await db.exec("UPDATE weddings SET is_published=true WHERE id='new'");
 } finally { await db.close(); }
});
test('Free guest quota counts households; existing RSVP updates and public submissions remain safe',async()=>{
 const db=await fixture();try {
 await db.exec("INSERT INTO rsvps(wedding_id,invited_guest_count,manual_entry)VALUES('new',49,true);");
 await assert.rejects(db.exec("INSERT INTO rsvps(wedding_id,invited_guest_count,plus_one_allowed,manual_entry)VALUES('new',1,true,true)"),/planned_guest_limit_reached/);
 await db.exec("INSERT INTO rsvps(wedding_id,manual_entry)VALUES('new',true)");
 await assert.rejects(db.exec("INSERT INTO rsvps(wedding_id,manual_entry)VALUES('new',true)"),/planned_guest_limit_reached/);
 await db.exec("UPDATE rsvps SET attendance='Yes',num_guests=49,manual_entry=false WHERE invited_guest_count=49;INSERT INTO rsvps(wedding_id,manual_entry)VALUES('new',false)");
 await db.exec(`SELECT set_config('test.uid','${newcomer}',false); SET ROLE authenticated`);
 await assert.rejects(db.exec("INSERT INTO rsvps(wedding_id,manual_entry)VALUES('new',false)"),/planned_guest_limit_reached/);
 await db.exec("UPDATE rsvps SET attendance='No',num_guests=0 WHERE wedding_id='new'");
 }finally {await db.close();}
});
test('Immutable legacy usage and published template survive; new Free tables and premium writes are enforced',async()=>{
 const db=await fixture();try {
 const old=(await db.query("SELECT quickweds_plan_status('old') AS s")).rows[0].s;
 assert.equal(old.limits.plannedGuests,55);assert.equal(old.limits.seatingTables,4);assert.equal(old.limits.guestPhotos,21);assert.equal(old.premiumFeatures,false);
 await db.exec("UPDATE weddings SET template_style='cinematic-emerald-lace' WHERE id='old';UPDATE seating_tables SET table_name='Garden' WHERE wedding_id='old'");
 await assert.rejects(db.exec("INSERT INTO seating_tables(wedding_id)VALUES('old')"),/seating_table_limit_reached/);
 await db.exec("INSERT INTO seating_tables(wedding_id)SELECT 'new' FROM generate_series(1,3)");
 await assert.rejects(db.exec("INSERT INTO seating_tables(wedding_id)VALUES('new')"),/seating_table_limit_reached/);
 await assert.rejects(db.exec("UPDATE weddings SET template='royal' WHERE id='new'"),/premium_template_required/);
 await db.exec("UPDATE weddings SET is_published=false,template='classic',template_style='cinematic-wisteria' WHERE id='new'");
 await assert.rejects(db.exec("UPDATE weddings SET is_published=true WHERE id='new'"),/premium_template_required/);
 await assert.rejects(db.exec("UPDATE weddings SET hide_quickweds_branding=true WHERE id='new'"),/branding_removal_requires_pro/);
 await assert.rejects(db.exec("INSERT INTO wedding_day_settings(wedding_id,is_enabled)VALUES('new',true)"),/wedding_day_requires_pro/);
 await db.exec(`UPDATE user_app_profiles SET is_pro=true WHERE user_id='${owner}';SELECT set_config('test.uid','${newcomer}',false);SET ROLE authenticated`);
 await assert.rejects(db.exec(`INSERT INTO weddings(id,user_id,template)VALUES('forged','${owner}','royal')`),/premium_template_required/);
 await db.exec(`SELECT set_config('test.uid','${owner}',false)`);
 await assert.rejects(db.exec("UPDATE weddings SET is_published=true WHERE id='new'"),/premium_template_required/,'paid collaborator cannot lend their personal entitlement to Free wedding owner');
 await db.exec('SET ROLE service_role');
 await db.exec(`UPDATE user_app_profiles SET is_pro=true WHERE user_id='${newcomer}';UPDATE weddings SET is_published=true,hide_quickweds_branding=true WHERE id='new';INSERT INTO seating_tables(wedding_id)VALUES('new');INSERT INTO wedding_day_settings(wedding_id,is_enabled)VALUES('new',true)`);
 assert.equal((await db.query("SELECT quickweds_plan_status('new') AS s")).rows[0].s.limits.seatingTables,null);
 }finally {await db.close();}
});
test('Pre-rollout paid tools do not become permanent Free grants after refund',async()=>{
 const db=await fixture();try {
 const paid=(await db.query("SELECT quickweds_plan_status('old-paid') AS s")).rows[0].s;
 assert.equal(paid.hasPro,true);assert.equal(paid.premiumFeatures,false,'paid features are not legacy Free access');
 assert.equal((await db.query("SELECT quickweds_plan_status('already-refunded') AS s")).rows[0].s.premiumFeatures,false,'refunds before rollout do not restore paid features');
 await db.exec("UPDATE weddings SET is_premium=false,payment_status='refunded' WHERE id='old-paid'");
 const refunded=(await db.query("SELECT quickweds_plan_status('old-paid') AS s")).rows[0].s;
 assert.equal(refunded.hasPro,false);assert.equal(refunded.premiumFeatures,false);
 await assert.rejects(db.exec("UPDATE weddings SET hide_quickweds_branding=true WHERE id='old-paid'"),/branding_removal_requires_pro/);
 await db.exec("UPDATE wedding_day_settings SET is_enabled=false WHERE wedding_id='old-paid'");
 await assert.rejects(db.exec("UPDATE wedding_day_settings SET is_enabled=true WHERE wedding_id='old-paid'"),/wedding_day_requires_pro/);
 }finally {await db.close();}
});
test('Photo quota counts pending reservations across codes, releases failed work and avoids completion double count',async()=>{
 const db=await fixture();try {
 await db.exec("INSERT INTO wedding_photos(wedding_id)SELECT 'new' FROM generate_series(1,19);INSERT INTO photo_sharing_codes(id,wedding_id,is_active,max_uploads)VALUES('00000000-0000-0000-0000-000000000001','new',true,50),('00000000-0000-0000-0000-000000000002','new',true,50)");
 const reserve=async(n)=>(await db.query("SELECT quickweds_reserve_photo('new',$1,$2,$3,'hash',$4,50) AS r",[`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`,`browser:${n}`,`10000000-0000-0000-0000-${String(n).padStart(12,'0')}`,`guest-uploads/new/${n}.jpg`])).rows[0].r;
 const first=await reserve(1);assert.equal(first.state,'reserved');
 await assert.rejects(reserve(2),/guest_photo_limit_reached/);
 assert.equal((await db.query("SELECT current_uploads FROM photo_sharing_codes WHERE id='00000000-0000-0000-0000-000000000002'")).rows[0].current_uploads,0);
 await db.query('SELECT quickweds_release_photo($1,$2)',[first.id,first.claim_token]);
 const second=await reserve(2);assert.equal(second.state,'reserved');
 await db.query('SELECT quickweds_complete_photo($1,$2,$3)',[second.id,JSON.stringify({uploader_name:'Guest'}),second.claim_token]);
 assert.equal((await db.query("SELECT quickweds_plan_status('new') AS s")).rows[0].s.usage.guestPhotos,20);
 await assert.rejects(reserve(1),/guest_photo_limit_reached/);
 }finally {await db.close();}
});
test('Purchased Pro capacity survives later finite policies; new purchases capture their advertised capacity',async()=>{
 const db=await fixture();try {
 await db.exec(`UPDATE user_app_profiles SET is_pro=true WHERE user_id='${owner}'`);
 const row=(await db.query('SELECT * FROM monetization_config')).rows[0];
 const cfg={...row.config,pro:{plannedGuests:200,seatingTables:30,guestPhotos:1000}};
 await db.query('SELECT quickweds_save_monetization_config($1,1,$2)',[JSON.stringify(cfg),owner]);
 assert.equal((await db.query("SELECT quickweds_plan_status('old') AS s")).rows[0].s.limits.plannedGuests,null);
 await db.exec(`UPDATE user_app_profiles SET is_pro=true WHERE user_id='${newcomer}'`);
 assert.equal((await db.query("SELECT quickweds_plan_status('new') AS s")).rows[0].s.limits.plannedGuests,200);
 await db.exec(`UPDATE user_app_profiles SET is_pro=false,payment_status='refunded' WHERE user_id='${newcomer}'`);
 assert.equal((await db.query("SELECT quickweds_plan_status('new') AS s")).rows[0].s.hasPro,false,'capacity snapshot never grants active access');
 }finally {await db.close();}
});
test('Config writes are optimistic and audited; snapshots/config/report deny browser access',async()=>{
 const db=await fixture();try {
 const existingNurture=(await db.query('SELECT * FROM marketing_nurture_events')).rows[0];assert.equal(existingNurture.user_id,owner);assert.equal(existingNurture.stage,null);
 const row=(await db.query('SELECT * FROM monetization_config')).rows[0];assert.equal(row.config.pricing.enabled,false);assert.equal(row.config.pricing.promoEnabled,false);
 const cfg={...row.config,free:{...row.config.free,seatingTables:4}};
 await db.query('SELECT quickweds_save_monetization_config($1,1,$2)',[JSON.stringify(cfg),owner]);
 await assert.rejects(db.query('SELECT quickweds_save_monetization_config($1,1,$2)',[JSON.stringify(cfg),owner]),/configuration_version_conflict/);
 assert.equal((await db.query('SELECT count(*)::integer AS n FROM monetization_config_history')).rows[0].n,2);
 await db.exec(`INSERT INTO monetization_events(event_key,user_id,event_type,source,scope)VALUES('purchase:one','${newcomer}','purchase_succeeded','email:seating','wedding'),('purchase:two','${newcomer}','purchase_succeeded','email:seating','account')`);
 const report=(await db.query('SELECT quickweds_monetization_report() AS r')).rows[0].r;assert.equal(report.convertedAccounts,1);assert.equal(report.eligibleFreeAccounts,2);assert.equal(report.conversionRate,0.5);
 await db.exec('SET ROLE authenticated');
 assert.deepEqual((await db.query('SELECT wedding_id FROM existing_policy_data')).rows,[{wedding_id:'old'}],'existing RLS helper grants remain functional');
 for(const sql of ['SELECT * FROM monetization_config','SELECT * FROM wedding_plan_legacy',"SELECT quickweds_plan_status('new')",'SELECT quickweds_monetization_report()'])await assert.rejects(db.exec(sql),/permission denied/);
 }finally {await db.close();}
});

test('celebration styles allow drafts and require Pro for publication even on a free base template', async () => {
 const db = await fixture();
 try {
  const sql = fs.readFileSync('supabase/migrations/20270101193829_invitation_style_access.sql', 'utf8');
  const styles = ['forever-on-vinyl', 'lucky-in-love', 'paws-and-promises', 'ever-after-national-park', 'a-perfect-match',
   'groovy-ever-after', 'library-of-us', 'casa-amor', 'golden-heritage', 'double-happiness'];
  await db.exec('RESET ROLE');
  await db.exec(sql);
  await db.exec(sql);
  await db.exec(`SELECT set_config('test.uid','${newcomer}',false); SET ROLE authenticated`);
  for (const style of styles) {
   await db.query("UPDATE weddings SET is_published=false, template='classic', template_style=$1 WHERE id='new'", [style]);
   await assert.rejects(db.exec("UPDATE weddings SET is_published=true WHERE id='new'"), /premium_template_required/, style);
  }
  await db.exec(`SET ROLE service_role; UPDATE user_app_profiles SET is_pro=true WHERE user_id='${newcomer}'; SET ROLE authenticated`);
  for (const style of styles) {
   const result = await db.query("UPDATE weddings SET template_style=$1, is_published=true WHERE id='new' RETURNING template_style", [style]);
   assert.equal(result.rows[0].template_style, style);
  }
 } finally { await db.close(); }
});
