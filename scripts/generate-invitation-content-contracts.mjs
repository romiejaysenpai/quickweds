import fs from 'node:fs';
import ts from 'typescript';
import vm from 'node:vm';
const source = fs.readFileSync('src/lib/cinematic-layout.ts', 'utf8');
const mod = { exports: {} };
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: mod.exports });
const plan = JSON.parse(fs.readFileSync('docs/template-builder-connection-audit-plan.json'));
const contracts = plan.templates.map(template => {
  const bindingScopes = {};
  const scope = (binding, sections) => { const scopes = bindingScopes[binding] ||= []; if (!scopes.some(existing => JSON.stringify(existing) === JSON.stringify(sections))) scopes.push(sections); };
  let bindings = [...template.declaredBindings], sections = [...template.sections], photoSlots = template.declaredPhotoSlots.length;
  if (template.renderer === 'expanded') {
    bindings = []; sections = []; photoSlots = 0;
    const scene = JSON.parse(fs.readFileSync(`public/templates/cinematic/expanded/${template.id.replace('cinematic-', '')}.json`));
    const visit = (node, ancestors = []) => {
      if (!node || typeof node !== 'object') return;
      const ancestorsNext = node.section ? [...ancestors, node.section] : ancestors;
      if (node.binding) { bindings.push(node.binding); scope(node.binding, ancestorsNext); }
      if (node.section) sections.push(node.section);
      if (node.repeat) bindings.push(`repeat.${node.repeat}`);
      if (node.photo) photoSlots++;
      if (node.slot) bindings.push(`slot.${node.slot}`);
      node.children?.forEach(child => visit(child, ancestorsNext));
    };
    for (const variant of Object.values(scene.variants)) { visit(variant.open); visit(variant.closed); }
  } else if (['wisteria', 'amalfi', 'emerald-lace'].includes(template.id.replace('cinematic-', ''))) {
    const slug = template.id.replace('cinematic-', '');
    bindings = Object.values(mod.exports.cinematicBindings[slug]);
    const tree = JSON.parse(fs.readFileSync(`public/templates/cinematic/${slug}.json`));
    const visit = (node, ancestors = []) => { if (!node || typeof node !== 'object') return; const section = mod.exports.cinematicSectionIds[slug][node.uid]; const next = section ? [...ancestors, section] : ancestors; const binding = mod.exports.cinematicBindings[slug][node.uid]; if (binding) scope(binding, next); node.children?.forEach(child => visit(child, next)); }; visit(tree);
    bindings.push('repeat.timeline', ...(slug === 'amalfi' ? ['repeat.stay'] : []), ...(slug === 'wisteria' ? ['repeat.menu'] : []));
  }
  return { id: template.id, templateId: template.templateId, format: template.format, renderer: template.renderer, bindingScopes, sections: [...new Set(sections)].sort(), bindings: [...new Set(bindings)].sort(), photoSlots };
});
for (const design of JSON.parse(fs.readFileSync('src/lib/cinematic-world-designs.json'))) {
  contracts.push({ id: design.id, templateId: design.templateId, format: 'invitation', renderer: 'world',
    bindingScopes: { quote: [['story']], venueNote: [['venue']] },
    sections: ['attire', 'countdown', 'date', 'gallery', 'rsvp', 'story', 'timeline', 'venue', 'wishes'],
    bindings: ['names', 'date', 'invitation', 'welcome', 'venueNote', 'repeat.timeline', 'repeat.story', 'quote', 'hashtag'], photoSlots: 1 });
}
// The audit plan predates the editorial, immersive and studio imports.
// Retain their separately authored contracts when regenerating audited rows.
const output = 'src/lib/invitation-content-contracts.json';
const generatedIds = new Set(contracts.map(row => row.id));
if (fs.existsSync(output)) {
  const existing = JSON.parse(fs.readFileSync(output, 'utf8'));
  contracts.push(...existing.filter(row => !generatedIds.has(row.id)));
}
fs.writeFileSync(output, JSON.stringify(contracts, null, 2) + '\n');
console.log(`Generated ${contracts.length} invitation content contracts.`);
