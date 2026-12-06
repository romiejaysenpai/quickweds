import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const cache = new Map();
function load(file) {
    const fullPath = path.resolve(file);
    if (cache.has(fullPath)) return cache.get(fullPath).exports;
    if (fullPath.endsWith('.json')) return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    const loaded = { exports: {} };
    cache.set(fullPath, loaded);
    const code = ts.transpileModule(fs.readFileSync(fullPath, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText;
    vm.runInNewContext(code, {
        module: loaded, exports: loaded.exports, URL, URLSearchParams, console, process,
        require: name => {
            if (!name.startsWith('.') && !name.startsWith('@/')) return require(name);
            const resolved = name.startsWith('@/') ? path.resolve('src', name.slice(2)) : path.resolve(path.dirname(fullPath), name);
            return load(path.extname(resolved) ? resolved : `${resolved}.ts`);
        },
    });
    return loaded.exports;
}
const helper = load('src/lib/template-use.ts');
const account = load('src/lib/account.ts');
const catalog = load('src/lib/template-catalog.ts');
const proTemplates = load('src/lib/pro-templates.ts');

const selectionPath = helper.getTemplateUsePath('classic', 'cinematic-wisteria');

test('every catalog template and its exact styles produce validated selections and truthful publishing labels', () => {
    for (const template of catalog.TEMPLATES) {
        const basePath = helper.getTemplateUsePath(template.id);
        const base = helper.getTemplateUseIntent(basePath);
        assert.equal(base.templateId, template.id);
        assert.equal(base.name, template.name);
        assert.equal(helper.hasTemplateUseIntent(basePath), true);
        for (const variant of catalog.getTemplateStyleVariants(template.id)) {
            const usePath = helper.getTemplateUsePath(template.id, variant.id);
            const selected = helper.getTemplateUseIntent(usePath);
            assert.ok(selected, `${template.id}:${variant.id}`);
            assert.equal(selected.name, variant.name);
            assert.equal(selected.style, variant.id);
            assert.equal(selected.requiresPro, proTemplates.isProPublishTemplate({ template: template.id, template_style: variant.id }));
        }
    }
});

test('every Cinematic and Canva design including Sofia Sand resolves its exact base template and style', () => {
    const cinematic = load('src/lib/cinematic-invitations.ts').CINEMATIC_INVITATIONS;
    const canva = load('src/lib/canva-wedding-designs.ts').CANVA_WEDDING_DESIGNS;
    assert.ok(canva.some(design => design.id === 'sofia-sand'));
    for (const design of [...cinematic, ...canva]) {
        const selected = helper.getTemplateUseIntent(helper.getTemplateUsePath(design.templateId, design.id));
        assert.ok(selected, design.id);
        assert.equal(selected.templateId, design.templateId);
        assert.equal(selected.style, design.id);
        assert.equal(selected.name, design.name);
        assert.equal(selected.requiresPro, true);
    }
});

test('auth context identifies selected design and free-build Pro-publish requirement', () => {
    const selected = helper.getTemplateUseIntent(selectionPath);
    assert.equal(selected.name, 'Wisteria');
    assert.equal(selected.requiresPro, true);
    assert.equal(helper.getTemplateUseIntent(helper.getTemplateUsePath('classic')).requiresPro, false);
});

test('unknown templates, invalid style ownership, and empty styles never silently use a default design', () => {
    for (const [id, style] of [['unknown'], ['constructor'], ['classic', 'cinematic-amalfi'], ['classic', 'missing-style'], ['classic', '']]) {
        assert.equal(helper.getTemplateUsePath(id, style), '/templates?unavailable=1');
    }
    assert.equal(helper.getTemplateUseIntent('/builder?template=unknown&intent=use-template'), null);
    assert.equal(helper.getTemplateUseIntent('/builder?template=classic'), null);
});

test('explicit selection cannot overwrite an existing wedding or resume another draft', () => {
    for (const key of ['edit', 'resume', 'id', 'weddingId', 'wedding_id', 'plannerOnly', 'source']) {
        const unsafe = `${selectionPath}&${key}=existing-wedding`;
        assert.equal(helper.getTemplateUseIntent(unsafe), null, key);
        assert.equal(helper.hasTemplateUseIntent(unsafe), true);
    }
    for (const suffix of ['&template=minimal', '&style=default', '&intent=other', '#edit']) {
        assert.equal(helper.getTemplateUseIntent(`${selectionPath}${suffix}`), null);
    }
});

test('external URLs, malformed local paths, and unexpected destinations do not become template intents', () => {
    for (const unsafe of ['https://evil.test'+selectionPath, '//evil.test'+selectionPath, '/\\evil.test'+selectionPath, `${selectionPath}\n`, '/dashboard?template=classic&intent=use-template', '/builder/other?template=classic&intent=use-template']) {
        assert.equal(helper.getTemplateUseIntent(unsafe), null, unsafe);
    }
});

test('returning couples keep only explicit template selection; ordinary builder logins still use dashboard', () => {
    const returning = { account_type: 'couple', has_weddings: true };
    assert.equal(account.getPostLoginRedirect(returning, selectionPath), selectionPath);
    assert.equal(account.getPostLoginRedirect(returning, '/builder?template=classic'), '/dashboard');
    assert.equal(account.getPostLoginRedirect(returning, '/builder'), '/dashboard');
    assert.equal(account.getPostLoginRedirect(returning, '/dashboard/wedding-1/planner'), '/dashboard');
    assert.equal(account.getPostLoginRedirect(returning, `${selectionPath}&edit=wedding-1`), '/templates?unavailable=1');
});

test('supplier role remains protected and unknown role carries template choice through onboarding', () => {
    for (const has_weddings of [false, true]) {
        assert.equal(account.getPostLoginRedirect({ account_type: 'supplier', has_weddings }, selectionPath), '/supplier/dashboard');
        const next = account.getPostLoginRedirect({ account_type: null, has_weddings }, selectionPath);
        if (has_weddings) {
            assert.equal(next, selectionPath, 'legacy wedding owners keep their selected template');
        } else {
            assert.equal(new URL(next, 'https://test.invalid').pathname, '/onboarding/account-type');
            assert.equal(new URL(next, 'https://test.invalid').searchParams.get('next'), selectionPath);
        }
    }
    const noProfileNext = account.getPostLoginRedirect(null, selectionPath);
    assert.equal(new URL(noProfileNext, 'https://test.invalid').searchParams.get('next'), selectionPath);
});
