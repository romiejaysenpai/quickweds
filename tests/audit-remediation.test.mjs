import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

test('expanded and template CSS files contain zero stripped ": ;" declarations', () => {
    const dirs = [
        path.join(root, 'public/templates/cinematic/expanded'),
        path.join(root, 'src/components/templates'),
    ];
    for (const dir of dirs) {
        for (const file of fs.readdirSync(dir)) {
            if (!file.endsWith('.css')) continue;
            const css = fs.readFileSync(path.join(dir, file), 'utf8');
            assert.equal(css.includes(': ;'), false, `${file} contains a stripped ": ;" declaration`);
        }
    }
});

test('cinematic locales and expanded JSONs do not leak demo surnames or typos', () => {
    const wisteria = JSON.parse(fs.readFileSync(path.join(root, 'public/templates/cinematic/locales/wisteria.json'), 'utf8'));
    const wisteriaRaw = JSON.stringify(wisteria);
    assert.equal(/ES91|2027|19 June|Bellagio/.test(wisteriaRaw), false, 'wisteria locale should not contain hardcoded demo IBAN or dates');

    const expandedDir = path.join(root, 'public/templates/cinematic/expanded');
    for (const file of fs.readdirSync(expandedDir)) {
        if (!file.endsWith('.json')) continue;
        const raw = fs.readFileSync(path.join(expandedDir, file), 'utf8');
        for (const surname of ['Laurent', 'Moreau', 'Ríos', 'Blake']) {
            assert.equal(raw.includes(surname), false, `${file} still contains demo surname ${surname}`);
        }
    }

    const yellowFloral = fs.readFileSync(path.join(root, 'public/templates/canva-pages/yellow-floral-envelope/layout.json'), 'utf8');
    assert.equal(yellowFloral.includes('ACCOMODATIONS'), false, 'yellow-floral-envelope should spell ACCOMMODATIONS correctly');
});

test('FAQSection and BuilderForm unconditionally filter internal invitation content notes', () => {
    const faqSource = fs.readFileSync(path.join(root, 'src/components/wedding/FAQSection.tsx'), 'utf8');
    const builderSource = fs.readFileSync(path.join(root, 'src/components/BuilderForm.tsx'), 'utf8');
    assert.equal(faqSource.includes('!isInvitationContentNote(item.question)'), true);
    assert.equal(faqSource.includes('getInvitationContentContract('), false, 'FAQSection should not gate isInvitationContentNote on template contract');
    assert.equal(builderSource.includes('const isHiddenFaq = (question: string) => isVenueStorageNote(question) || isInvitationContentNote(question);'), true);
});

test('SmartCalendar time regex supports time ranges like "4:00 PM - 10:00 PM" and "16:00 - 22:00"', () => {
    const source = fs.readFileSync(path.join(root, 'src/components/wedding/SmartCalendar.tsx'), 'utf8');
    const match = source.match(/weddingTime\.trim\(\)\.match\((\/[^;]+\/i)\)/);
    assert.ok(match, 'SmartCalendar should contain weddingTime regex');
    const regex = eval(match[1]);
    for (const [input, expectedHour, expectedMinute, expectedMeridiem] of [
        ['4:00 PM - 10:00 PM', '4', '00', 'PM'],
        ['16:00 - 22:00', '16', '00', undefined],
        ['4:30pm', '4', '30', 'pm'],
        ['4:00 PM to 10:00 PM', '4', '00', 'PM'],
    ]) {
        const m = String(input).match(regex);
        assert.ok(m, `Expected "${input}" to match SmartCalendar time regex`);
        assert.equal(m[1], expectedHour);
        assert.equal(m[2], expectedMinute);
        assert.equal(m[3], expectedMeridiem);
    }
});

test('coordinator-report uses check_in_enabled, vercel.json schedules event-reminders, and admin API routes require email_confirmed_at', () => {
    const reportApi = fs.readFileSync(path.join(root, 'src/app/api/wedding-day/coordinator-report/route.ts'), 'utf8');
    assert.equal(reportApi.includes('check_in_enabled'), true);
    assert.equal(reportApi.includes('checkin_enabled'), false);

    const vercelConfig = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
    assert.ok(
        vercelConfig.crons.some((c) => c.path === '/api/planner/event-reminders'),
        'vercel.json should schedule /api/planner/event-reminders'
    );

    const verifySession = fs.readFileSync(path.join(root, 'src/app/api/stripe/verify-session/route.ts'), 'utf8');
    assert.equal(verifySession.includes('paidSessionDetails(session)'), true);
    const paymentChecks = fs.readFileSync(path.join(root, 'src/lib/stripe-payment.ts'), 'utf8');
    assert.equal(paymentChecks.includes("session.payment_status !== 'paid'"), true);
    assert.equal(verifySession.includes('currentPaymentStatus(stripe, session)'), true);
    assert.equal(verifySession.includes('wedding.user_id !== user.id'), true);

    const apiDir = path.join(root, 'src/app/api');
    const walk = (dir) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(full);
            else if (entry.name.endsWith('.ts')) {
                const text = fs.readFileSync(full, 'utf8');
                if (!text.includes('isKnownAdminEmail(')) continue;
                assert.equal(
                    text.includes('email_confirmed_at'),
                    true,
                    `${path.relative(root, full)} calls isKnownAdminEmail without checking email_confirmed_at`
                );
            }
        }
    };
    walk(apiDir);
});
