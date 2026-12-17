import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import vm from 'node:vm';
import { cinematicRegistry } from './helpers/cinematic-registry.mjs';
const contracts = JSON.parse(fs.readFileSync('src/lib/invitation-content-contracts.json'));
const mod = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/invitation-content.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: mod.exports, require: () => ({ default: contracts }) });
const content = mod.exports;
const walk = (n, visit) => { if (!n || typeof n !== 'object') return; visit(n); n.children?.forEach(child => walk(child, visit)); };

test('all 150 styles have a unique typed content contract and declared presentation format', () => {
  assert.equal(content.INVITATION_CONTENT_CONTRACTS.length,150);
  assert.equal(content.getInvitationContentContract('cinematic-bordeaux-jewel','classic'),undefined);
  assert.equal(content.getInvitationContentContract('cinematic-emerald-lace').format,'invitation');
  assert.equal(contracts.length, 150); assert.equal(new Set(contracts.map(row => row.id)).size, 150);
  for (const design of cinematicRegistry.CINEMATIC_INVITATIONS) {
    const contract = content.getInvitationContentContract(design.id, design.templateId);
    assert.equal(contract?.format, design.format || 'invitation', design.id);
  }
  assert.equal(contracts.filter(row => row.format === 'save-the-date').length, 30);
  for (const row of contracts) { assert.ok(['invitation','save-the-date'].includes(row.format)); assert.ok(row.bindings.every(value => typeof value === 'string')); }
});
test('content notes handle serialized and array records without leaking internal notes into FAQs', () => {
  const notes = [{ question: ' Welcome message ', answer: ' Our own welcome ' }, { question: 'Ceremony photos', answer: '["ours"]' }];
  assert.equal(content.invitationNotes({ faq_items: notes })['welcome message'], 'Our own welcome');
  assert.equal(content.invitationNotes({ faq_items: JSON.stringify(notes) })['welcome message'], 'Our own welcome');
  assert.equal(Object.keys(content.invitationNotes({ faq_items: 'broken' })).length, 0);
  assert.equal(content.invitationNotes({ faq_items: [...notes,{question:'Welcome message',answer:'Duplicate old value'}] })['welcome message'],'Our own welcome');
  for (const question of ['Welcome message','Invitation wording','Story moments','Traditions','Ceremony photos','Recovery day']) assert.ok(content.isInvitationContentNote(question));
  assert.equal(content.isInvitationContentNote('Can I bring my children?'), false);
});
test('custom initials replace reference monograms and clearing them restores the couple initials', () => {
  assert.deepEqual(Array.from(content.invitationInitials({ bride_name:'Avery',groom_name:'Casey',logo_initials:'Z & X' })), ['Z','X']);
  assert.deepEqual(Array.from(content.invitationInitials({ bride_name:'Avery',groom_name:'Casey',logo_initials:'' })), ['A','C']);
});
test('known reference dates use wedding bindings in every imported viewport and state', () => {
  const classes = /^(mn-date|mn-night-d|ic-date|ic-end-d|sb-date|sb-end-d|pl-date|pl-close-date)$/;
  let count = 0;
  for (const row of contracts.filter(row => row.renderer === 'expanded')) {
    const scene = JSON.parse(fs.readFileSync(`public/templates/cinematic/expanded/${row.id.replace('cinematic-','')}.json`));
    for (const variant of Object.values(scene.variants)) for (const tree of Object.values(variant)) walk(tree, node => {
      if (node.className?.split(/\s+/).some(name => classes.test(name))) { count++; assert.equal(node.binding,'date',row.id); assert.equal(node.children.join(''),'{{date}}'); }
    });
  }
  assert.ok(count >= 12);
});
test('source portraits are classified as user photo slots in all four affected families', () => {
  const hashes = ['5ea4b622a4189b8a4e2bc7af','6e2db636b74a891aca2d9c61','686fc1006fe1f37183c81fa1','d3344ff448a3b06986e31c48','84d1c2c910753201be0ab640','8ac58f79e1d9ce53f05e7e47','8c8a1d69c064536a428e74d0','5fc20bf9d97e17e0750363ac','2ddeff9aba76d4fe0f5dbe47','57f3c6ec8fa8131988cf9b3e','7aab41a893983ea84b713d78'];
  const seen = new Set();
  for (const row of contracts.filter(row => row.renderer === 'expanded')) {
    const scene = JSON.parse(fs.readFileSync(`public/templates/cinematic/expanded/${row.id.replace('cinematic-','')}.json`));
    for (const variant of Object.values(scene.variants)) for (const tree of Object.values(variant)) walk(tree, node => {
      const hash = hashes.find(hash => node.attrs?.src?.includes(hash));
      if (hash) { seen.add(hash); assert.ok(['couple','gallery'].includes(node.photo), `${row.id}: ${hash}`); }
    });
  }
  assert.equal(seen.size,hashes.length);
});
test('Satin Ribbon acts repeat only the saved program rather than the reference schedule', () => {
  const scene = JSON.parse(fs.readFileSync('public/templates/cinematic/expanded/satin-ribbon.json'));
  let count = 0;
  for (const variant of Object.values(scene.variants)) walk(variant.open,node => { if (node.className?.split(/\s+/).includes('eg-acts')) { count++; assert.equal(node.repeat,'timeline'); assert.ok(node.children.some(child=>child.row==='timeline')); } });
  assert.equal(count,2);
});
test('Disco Floral no longer prints its reference ceremony time', () => {
  const scene = JSON.parse(fs.readFileSync('public/templates/canva-pages/disco-floral/layout.json'));
  let found = 0;
  for (const pages of Object.values(scene.variants)) for (const page of pages) for (const section of page.sections) for (const layer of section.layers) {
    assert.ok(!/1:30\s*PM\s*CEREMONY/i.test(layer.text || ''));
    if (layer.content?.field==='program.0.inline') found++;
  }
  assert.ok(found>=2);
});


test('every imported timeline row has a saved event title as well as its time', () => {
  let rows=0;
  for(const file of fs.readdirSync('public/templates/cinematic/expanded').filter(file=>file.endsWith('.json'))){
    const scene=JSON.parse(fs.readFileSync(`public/templates/cinematic/expanded/${file}`));
    if(!scene.variants)continue;
    for(const variant of Object.values(scene.variants)) for(const tree of Object.values(variant)) walk(tree,node=>{
      if(node.row!=='timeline')return;
      const bindings=[];walk(node,child=>{if(child.binding)bindings.push(child.binding)});
      assert.ok(bindings.includes('row.title'),`${file}: row ${node.uid}`);rows++;
    });
  }
  assert.ok(rows>100);
});

test('returning browsers request the same current revision across both layout renderers', () => {
  const canva=fs.readFileSync('src/lib/canva-wedding-designs.ts','utf8');
  assert.ok(canva.includes(content.INVITATION_CONTENT_REVISION));
});
