import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const sql = (name) => readFileSync(name, 'utf8');
const migration = (name) => sql('supabase/migrations/' + name);

// Keep the original NOT NULL constraints and defaults. Private uploads do not
// have a public Cloudinary URL. PGlite supplies the built-in UUID generator.
function tableDDL(file, name) {
  const table = sql(file).match(new RegExp('CREATE TABLE IF NOT EXISTS ' + name + ' \\([\\s\\S]*?\\);'));
  assert.ok(table, 'Missing fixture DDL for ' + name);
  return table[0].replaceAll('uuid_generate_v4()', 'gen_random_uuid()');
}

async function install(db) {
  const settings = sql('supabase-disposable-camera-mode.sql');
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA storage;
    CREATE TABLE storage.buckets(id text PRIMARY KEY, name text, public boolean,
      file_size_limit bigint, allowed_mime_types text[]);
    CREATE TABLE weddings(id text PRIMARY KEY, bride_name text, groom_name text,
      template text, template_style text, motif_color text, font_style text, section_title_font_style text, private_note text,
      seat_finder_enabled boolean, public_seat_finder_token text, is_thank_you_mode boolean, show_guestbook_in_thank_you_mode boolean,
      deleted_at timestamptz, planner_only boolean NOT NULL DEFAULT false);
    CREATE TABLE guest_book(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), wedding_id text, guest_name text, message text);
    GRANT ALL ON guest_book TO service_role;
    ${tableDDL('supabase-power-features.sql', 'wedding_photos')}
    ${tableDDL('supabase-power-features.sql', 'photo_sharing_codes')}
    ${tableDDL('supabase-premium-features.sql', 'public.wedding_day_settings')}
    ${tableDDL('supabase-disposable-camera-mode.sql', 'photo_portal_settings')}
    ${settings.match(/^ALTER TABLE wedding_photos ADD COLUMN IF NOT EXISTS .+;$/gm).join('\n')}
    GRANT ALL ON weddings, photo_sharing_codes, wedding_photos, photo_portal_settings, wedding_day_settings TO service_role;
    INSERT INTO weddings(id) VALUES ('one'), ('two');
    INSERT INTO photo_sharing_codes(wedding_id, code) VALUES ('one', 'A'), ('two', 'B');
    INSERT INTO photo_portal_settings(wedding_id) VALUES ('one'), ('two');
    INSERT INTO wedding_photos(wedding_id, cloudinary_url, cloudinary_public_id, status, is_approved)
      VALUES ('one', 'old-public-url', 'legacy', 'approved', true);
  `);
  await db.exec(migration('20261022055307_photo_reservations_and_private_uploads.sql'));
  await db.exec(migration('20261223080100_live_photo_wall.sql'));
  await db.exec('SET ROLE service_role');
}

test('live photo wall enforces consent and revocation through real reservation completion', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await install(db);
  const query = (text, ...params) => db.query(text, params);
  const scalar = async (text, ...params) => Object.values((await query(text, ...params)).rows[0])[0];
  const start = (wedding, screen) =>
    scalar('INSERT INTO photo_walls(wedding_id,screen_hash) VALUES ($1,$2) RETURNING id', wedding, screen);
  const frame = (screen = 'screen-one') => scalar('SELECT quickweds_wall_frame($1)', screen);
  const cheer = (session) => scalar("SELECT quickweds_wall_heart('one',$1)", session);
  const wall = await start('one', 'screen-one');
  const other = await start('two', 'screen-two');
  const select = (photo, action = 'show', session = wall, wedding = 'one') =>
    scalar('SELECT quickweds_wall_select($1,$2,$3,$4)', wedding, session, photo, action);
  const approve = (id) => query("UPDATE wedding_photos SET status='approved',is_approved=true WHERE id=$1", id);
  const consent = { wall_id: wall, wall_consent: true, wall_consent_at: new Date().toISOString() };
  async function reserve(metadata, wedding = 'one') {
    const data = { metadata, uploader_name: 'Sample', caption: 'Gallery only', cloudinary_url: null, is_approved: true };
    const job = await scalar(`
      SELECT quickweds_reserve_photo(wedding_id,id,$2,$3,'hash',$4,3,$5)
      FROM photo_sharing_codes WHERE wedding_id=$1
    `, wedding, 'browser:' + randomUUID(), randomUUID(),
    'guest-uploads/' + wedding + '/' + randomUUID() + '.jpg', JSON.stringify(data));
    assert.equal(job.state, 'reserved');
    return () => scalar("SELECT quickweds_complete_photo($1,'{}'::jsonb,$2)", job.id, job.claim_token);
  }

  await t.test('reapplying the wall migration preserves paired screens', async () => {
    await db.exec('RESET ROLE');
    await db.exec(migration('20261223080100_live_photo_wall.sql'));
    await db.exec('SET ROLE service_role');
    assert.equal(await scalar("SELECT id FROM photo_walls WHERE screen_hash='screen-one'"), wall);
    assert.equal(await scalar("SELECT id FROM photo_walls WHERE screen_hash='screen-two'"), other);
  });

  await t.test('the browser roles cannot access wall tables, selection RPC or screen RPC', async () => {
    assert.equal(await scalar(`SELECT count(*)::int FROM pg_class
      WHERE oid IN ('public.photo_walls'::regclass,'public.photo_wall_items'::regclass)
      AND relrowsecurity`), 2);
    for (const role of ['anon', 'authenticated']) {
      await db.exec('RESET ROLE; SET ROLE ' + role);
      try {
        for (const table of ['photo_walls', 'photo_wall_items']) {
          await assert.rejects(query('SELECT * FROM ' + table), { code: '42501' });
          await assert.rejects(query('DELETE FROM ' + table), { code: '42501' });
        }
        await assert.rejects(frame(), { code: '42501' });
        await assert.rejects(query("SELECT quickweds_wall_website('one')"), { code: '42501' });
        await assert.rejects(cheer(wall), { code: '42501' });
        await assert.rejects(select(randomUUID()), { code: '42501' });
      } finally {
        await db.exec('RESET ROLE; SET ROLE service_role');
      }
    }
  });

  await t.test('the paired display follows the host design and only counts applause for an active session', async () => {
    assert.equal(await cheer(other), false);
    assert.equal(await cheer(wall), true);
    await db.exec("UPDATE photo_walls SET theme='pop',layout='heart',seconds=5,prompt='dance' WHERE wedding_id='one'");
    assert.deepEqual((await frame()).design, { theme: 'pop', layout: 'heart', seconds: 5, prompt: 'dance',
      motion: 'fade', continuous: false, frame: 'original' });
    await assert.rejects(query("UPDATE photo_walls SET continuous=true WHERE wedding_id='one'"), { code: '23514' });
    assert.equal((await frame()).website, null);
    await db.exec(`UPDATE weddings SET template='garden', motif_color='#234567', private_note='hidden' WHERE id='one';
        UPDATE photo_walls SET theme='website',motion='down',continuous=true,layout='duet',frame='social' WHERE wedding_id='one'`);
    const live = await frame();
    assert.deepEqual(live.design, { theme: 'website', layout: 'duet', seconds: 5, prompt: 'dance',
      motion: 'down', continuous: true, frame: 'social' });
    assert.equal(live.website.motif_color, '#234567');
    assert.equal(live.website.private_note, undefined);
    assert.equal(live.website.background_style, null);
    assert.equal((await frame('screen-two')).website, null);
    await db.exec("UPDATE weddings SET motif_color='#ff8866' WHERE id='one'");
    assert.equal((await frame()).website.motif_color, '#ff8866');
    assert.equal((await frame()).hearts, 1);
    assert.equal((await frame('screen-two')).hearts, 0);
    await db.exec("UPDATE photo_walls SET paused=true WHERE wedding_id='one'");
    assert.equal(await cheer(wall), false);
    await db.exec("UPDATE photo_walls SET paused=false WHERE wedding_id='one'");
  });

  await t.test('reception screens only disclose active QR targets and handpicked wishes from this wedding', async () => {
    const wish = async wedding => scalar("INSERT INTO guest_book(wedding_id,guest_name,message) VALUES ($1,'Mia',$1) RETURNING id", wedding);
    const a = await wish('one'), b = await wish('two');
    await wish('one');
    const screen = (qr, ids = [], code = 'A') => query(`UPDATE photo_walls SET screen_card=$1,
        screen_code_id=(SELECT id FROM photo_sharing_codes WHERE code=$2) WHERE wedding_id='one'`,
      JSON.stringify({ kind: 'wishes', title: 'Hello', message: 'Cheers', qr, wishIds: ids }), code);
    await db.exec("UPDATE weddings SET public_seat_finder_token='seat123' WHERE id='one'");
    await screen('wishes', [a, b]);
    const card = (await frame()).screen_card;
    assert.deepEqual(card.wishes, [{ guest_name: 'Mia', message: 'one' }]);
    assert.equal(card.wishIds, undefined);
    assert.equal(card.seat_token, null);
    assert.equal(card.upload_code, null);
    await db.exec("UPDATE weddings SET is_thank_you_mode=true,show_guestbook_in_thank_you_mode=false WHERE id='one'");
    assert.deepEqual((await frame()).screen_card.wishes, []);
    assert.equal((await frame()).screen_card.wishes_enabled, false);
    await db.exec("UPDATE weddings SET is_thank_you_mode=false WHERE id='one'");
    await query("DELETE FROM guest_book WHERE id=$1", a);
    assert.deepEqual((await frame()).screen_card.wishes, []);
    await screen('seats');
    assert.equal((await frame()).screen_card.seat_token, 'seat123');
    await db.exec("UPDATE weddings SET seat_finder_enabled=false WHERE id='one'");
    assert.equal((await frame()).screen_card.seat_token, null);
    await screen('photos', [], 'B');
    assert.equal((await frame()).screen_card.upload_code, null);
    await screen('photos');
    assert.equal((await frame()).screen_card.upload_code, 'A');
    await db.exec("UPDATE photo_sharing_codes SET is_active=false WHERE code='A'");
    assert.equal((await frame()).screen_card.upload_code, null);
    await db.exec("UPDATE photo_walls SET paused=true WHERE wedding_id='one'");
    assert.equal((await frame()).screen_card, null);
    await db.exec("UPDATE photo_walls SET paused=false,screen_card=null,screen_code_id=null; UPDATE photo_sharing_codes SET is_active=true");
  });

  await t.test('old, gallery-only, forged edits and cross-wedding uploads stay off the wall', async () => {
    const legacy = await scalar("SELECT id FROM wedding_photos WHERE cloudinary_public_id='legacy'");
    const declined = await (await reserve({ wall_consent: false, edits: consent }))();
    const cross = await (await reserve(consent, 'two'))();
    await approve(declined);
    await approve(cross);
    await query('UPDATE wedding_photos SET metadata=$1 WHERE id=$2', JSON.stringify(consent), declined);
    assert.equal(await scalar('SELECT count(*)::int FROM photo_wall_items'), 0);
    for (const id of [legacy, declined, cross]) assert.equal(await select(id), 'ineligible');
    assert.deepEqual((await frame()).photos, []);
  });

  await t.test('gallery approval and host selection are separate, even with auto-approval', async () => {
    const finish = await reserve(consent);
    const id = await finish();
    assert.equal(await finish(), id);
    assert.equal(await scalar('SELECT count(*)::int FROM photo_wall_items'), 1);
    assert.equal(await select(id), 'ineligible');
    await approve(id);
    assert.equal(await select(id, 'feature'), 'ineligible');
    assert.equal(await select(id, 'show', other, 'two'), 'ineligible');
    assert.equal(await select(id, 'show', wall, 'two'), 'expired');
    assert.deepEqual((await frame()).photos, []);
    assert.equal(await select(id), 'ok');
    assert.equal(await select(id, 'feature'), 'ok');
    const slides = (await frame()).photos;
    assert.equal(slides.length, 1);
    assert.equal(slides[0].id, id);
    assert.equal(slides[0].featured, true);
    assert.deepEqual((await frame('screen-two')).photos, []);
    assert.equal((await frame()).invite_code, null);
    const invite = code => query(`UPDATE photo_walls SET invite_until=now()+interval '1 minute',
        invite_code_id=(SELECT id FROM photo_sharing_codes WHERE code=$1) WHERE wedding_id='one'`, code);
    await invite('B');
    assert.equal((await frame()).invite_code, null);
    await invite('A');
    assert.equal((await frame()).invite_code, 'A');
    assert.deepEqual((await frame()).photos, []);
    await db.exec("INSERT INTO wedding_day_settings(wedding_id,photo_upload_enabled) VALUES ('one',false)");
    assert.equal((await frame()).invite_code, null);
    await db.exec("UPDATE wedding_day_settings SET photo_upload_enabled=true WHERE wedding_id='one'");
    await db.exec("UPDATE photo_sharing_codes SET is_active=false WHERE code='A'");
    assert.equal((await frame()).invite_code, null);
    await db.exec("UPDATE photo_sharing_codes SET is_active=true WHERE code='A'");
    await db.exec("UPDATE photo_walls SET invite_until=now()-interval '1 second' WHERE wedding_id='one'");
    assert.equal((await frame()).invite_code, null);
    assert.deepEqual((await frame()).photos, slides);
    assert.equal(await select(id, 'remove'), 'ok');
    assert.deepEqual((await frame()).photos, []);

    await db.exec(`UPDATE photo_portal_settings SET disposable_camera_enabled=true, require_approval=false
      WHERE wedding_id='one'`);
    const auto = await (await reserve(consent))();
    assert.equal(await scalar('SELECT is_approved FROM wedding_photos WHERE id=$1', auto), true);
    assert.deepEqual((await frame()).photos, []);
  });

  await t.test('reveal and pause hide images and rejection permanently clears the selected slide', async () => {
    const id = await (await reserve(consent))();
    assert.equal(await select(id), 'ok');
    assert.equal(await select(id, 'feature'), 'ok');
    await db.exec("UPDATE photo_portal_settings SET reveal_datetime=now()+interval '1 day' WHERE wedding_id='one'");
    assert.deepEqual((await frame()).photos, []);
    await db.exec("UPDATE photo_portal_settings SET reveal_datetime=now()-interval '1 day' WHERE wedding_id='one'");
    assert.equal((await frame()).photos.length, 1);
    await db.exec("UPDATE photo_walls SET paused=true WHERE wedding_id='one'");
    assert.deepEqual((await frame()).photos, []);
    await db.exec("UPDATE photo_walls SET paused=false WHERE wedding_id='one'");
    assert.equal((await frame()).photos.length, 1);
    await query("UPDATE wedding_photos SET status='rejected',is_approved=false WHERE id=$1", id);
    await approve(id);
    assert.deepEqual((await frame()).photos, []);
    assert.equal(await select(id), 'ok');
    assert.equal((await frame()).photos[0].featured, false);
    await query("UPDATE wedding_photos SET metadata=metadata-'wall_consent' WHERE id=$1", id);
    assert.deepEqual((await frame()).photos, []);
    assert.equal(await select(id), 'ineligible');
  });

  await t.test('screen rotation, expiry and ending the wall do not delete photos or carry old consent forward', async () => {
    const id = await (await reserve(consent))();
    assert.equal(await select(id), 'ok');
    const late = await reserve(consent);
    await db.exec("UPDATE weddings SET planner_only=true WHERE id='one'");
    assert.equal(await frame(), null);
    await db.exec("UPDATE weddings SET planner_only=false,deleted_at=now() WHERE id='one'");
    assert.equal(await frame(), null);
    await db.exec("UPDATE weddings SET deleted_at=null WHERE id='one'");
    await db.exec("UPDATE photo_walls SET screen_hash='new-screen' WHERE wedding_id='one'");
    assert.equal(await frame(), null);
    assert.equal((await frame('new-screen')).photos.length, 1);
    await db.exec("UPDATE photo_walls SET expires_at=now()-interval '1 second' WHERE wedding_id='one'");
    assert.equal(await frame('new-screen'), null);
    assert.equal(await cheer(wall), false);
    assert.equal(await select(id), 'expired');
    const count = await scalar('SELECT count(*)::int FROM wedding_photos');
    await query('DELETE FROM photo_walls WHERE id=$1', wall);
    assert.equal(await scalar('SELECT count(*)::int FROM wedding_photos'), count);
    const replacement = await start('one', 'replacement');
    const delayedPhoto = await late();
    assert.equal(await select(id), 'expired');
    assert.equal(await select(id, 'show', replacement), 'ineligible');
    assert.equal(await select(delayedPhoto, 'show', replacement), 'ineligible');
    assert.deepEqual((await frame('replacement')).photos, []);
    assert.equal(await scalar("SELECT cloudinary_url FROM wedding_photos WHERE cloudinary_public_id='legacy'"), 'old-public-url');
  });
});
