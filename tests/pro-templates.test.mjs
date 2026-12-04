import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const root = process.cwd();

function loadTsModule(relPath, mocks = {}) {
    const abs = path.join(root, relPath);
    const source = fs.readFileSync(abs, 'utf8');
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, resolveJsonModule: true },
    });
    const mod = { exports: {} };
    const fn = new Function('require', 'module', 'exports', outputText);
    fn((spec) => {
        if (spec in mocks) return mocks[spec];
        if (spec.startsWith('./') || spec.startsWith('../')) {
            const resolved = path.resolve(path.dirname(abs), spec);
            for (const ext of ['', '.ts', '.json', '/index.ts']) {
                const candidate = resolved + ext;
                if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
                    if (candidate.endsWith('.json')) {
                        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
                        return { __esModule: true, default: parsed };
                    }
                    return loadTsModule(path.relative(root, candidate), mocks);
                }
            }
        }
        return require(spec);
    }, mod, mod.exports);
    return mod.exports;
}

const proTemplates = loadTsModule('src/lib/pro-templates.ts');
const { CANVA_WEDDING_DESIGNS } = loadTsModule('src/lib/canva-wedding-designs.ts');
const { CINEMATIC_INVITATIONS } = loadTsModule('src/lib/cinematic-invitations.ts');

test('standard templates are free to publish for non-Pro users', () => {
    assert.equal(proTemplates.isProPublishTemplate({ template: 'classic', template_style: 'default' }), false);
    assert.equal(proTemplates.getProPublishTemplateLabel({ template: 'classic', template_style: 'default' }), null);
    assert.equal(
        proTemplates.canPublishWeddingTemplate({
            template: 'classic',
            template_style: 'default',
            isAdmin: false,
            accountIsPro: false,
            weddingIsPro: false,
            grandfathered: false,
        }),
        true
    );
});

test('Canva-style and Cinematic templates require Pro unless unlocked by Account Pro, Wedding Pro, Admin, or grandfathering', () => {
    const canvaDesign = CANVA_WEDDING_DESIGNS[0];
    const cinematicDesign = CINEMATIC_INVITATIONS[0];
    const canvaSelection = { template: canvaDesign.templateId, template_style: canvaDesign.id };
    const cinematicSelection = { template: cinematicDesign.templateId, template_style: cinematicDesign.id };

    assert.equal(proTemplates.getProPublishTemplateLabel(canvaSelection), 'Canva-style');
    assert.equal(proTemplates.getProPublishTemplateLabel(cinematicSelection), 'Cinematic');

    for (const selection of [canvaSelection, cinematicSelection]) {
        assert.equal(
            proTemplates.canPublishWeddingTemplate({ ...selection, isAdmin: false, accountIsPro: false, weddingIsPro: false, grandfathered: false }),
            false,
            'Non-Pro users cannot publish Pro templates'
        );
        assert.equal(
            proTemplates.canPublishWeddingTemplate({ ...selection, accountIsPro: true }),
            true,
            'Account Pro unlocks publishing'
        );
        assert.equal(
            proTemplates.canPublishWeddingTemplate({ ...selection, weddingIsPro: true }),
            true,
            'Per-wedding Pro unlocks publishing'
        );
        assert.equal(
            proTemplates.canPublishWeddingTemplate({ ...selection, isAdmin: true }),
            true,
            'Admin unlocks publishing'
        );
        assert.equal(
            proTemplates.canPublishWeddingTemplate({ ...selection, grandfathered: true }),
            true,
            'Grandfathered existing weddings remain editable and publishable'
        );
    }
});

test('server-side /api/builder/can-publish enforces verified admin, account Pro, wedding Pro, and grandfathering', () => {
    const route = fs.readFileSync(path.join(root, 'src/app/api/builder/can-publish/route.ts'), 'utf8');
    assert.equal(route.includes('user.email_confirmed_at && isKnownAdminEmail(user.email)'), true);
    assert.equal(route.includes('hasAccountPro(profile)'), true);
    assert.equal(route.includes("access.wedding.is_premium || access.wedding.payment_status === 'paid'"), true);
    assert.equal(route.includes('grandfathered: true'), true);
});
