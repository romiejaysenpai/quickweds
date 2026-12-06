import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const loadedModule = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/onboarding-checklist.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { module: loadedModule, exports: loadedModule.exports });
const { getOnboardingChecklist } = loadedModule.exports;

test('milestones use the same workspace as their action and require both date and venue', () => {
    const weddings = [
        { id: 'one', wedding_date: '2027-02-01', venue_name: '', rsvps: [] },
        { id: 'two', wedding_date: '', venue_name: 'Garden', rsvps: [{ id: 'guest' }] },
    ];
    const steps = getOnboardingChecklist(weddings, 'site');
    assert.equal(steps.find(step => step.id === 'details').done, false);
    assert.equal(steps.find(step => step.id === 'share').done, false);
    assert.match(steps.find(step => step.id === 'details').href, /edit=one/);
    assert.match(steps.find(step => step.id === 'share').href, /one\?tab=guests/);
    weddings[0].venue_name = 'Garden';
    assert.equal(getOnboardingChecklist(weddings).find(step => step.id === 'details').done, true);
});

test('a pending guest counts as a guest, without claiming an RSVP was received', () => {
    const step = getOnboardingChecklist([{ id: 'one', rsvps: [{ id: 'pending-invite' }] }], 'guests').find(step => step.id === 'share');
    assert.equal(step.title, 'Add your first guest');
    assert.equal(step.done, true);
});

test('saved goals reorder suggestions and keep planning independent of a public website', () => {
    const steps = getOnboardingChecklist([{ id: 'planner', planner_only: true }], 'planner');
    assert.equal(steps[0].id, 'planner');
    assert.equal(steps[0].done, true);
    assert.match(steps.at(-1).title, /^Optional:/);
    assert.equal(steps.at(-1).done, false);
    assert.equal(getOnboardingChecklist([], 'external')[0].href, '/planner?goal=external');
    assert.equal(getOnboardingChecklist([], 'guests')[0].href, '/planner?goal=guests');
});
