import { test, expect } from '@playwright/test';
import { CANVA_WEDDING_DESIGNS } from '../src/lib/canva-wedding-designs';
import { mockWeddingPage } from './fixtures/wedding-preview';

for (const design of CANVA_WEDDING_DESIGNS.filter(item => 'stationery' in item)) {
    test(`${design.id} displays saved invitation copy on the card`, async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await mockWeddingPage(page, design.templateId, {
            template_style: design.id,
            faq_items: [
                { question: 'Invitation wording', answer: 'Please join our winter brunch.' },
                { question: 'Welcome message', answer: 'With our families' },
            ],
        });
        await page.locator('[data-canva-open-envelope]').click();
        const card = page.locator('[data-canva-page="invitation"]');
        await expect(card.locator('[data-canva-text="invitationWording"]')).toHaveText('Please join our winter brunch.');
        await expect(card.locator('[data-canva-text="welcomeHeading"]')).toHaveText('With our families');
        await expect(card).not.toContainText(/summer celebration|evening of celebration|dinner, dancing/i);
    });
}

test('Paws renders the saved guest palette and dates spanning a year boundary', async ({ page }) => {
    const design = CANVA_WEDDING_DESIGNS.find(item => item.id === 'paws-and-promises')!;
    const guests = { attire: 'Garden attire', color: '#1A3456', colors: ['#1A3456', '#8694AB'] };
    await mockWeddingPage(page, design.templateId, {
        template_style: design.id, wedding_date: '2031-01-01',
        dress_code: JSON.stringify({ v: 3, guests, sponsors: guests }),
    });
    await page.locator('[data-canva-open-envelope]').click();
    const card = page.locator('[data-canva-page="invitation"]');
    await expect(card.locator('[data-canva-palette="0"]').first()).toHaveCSS('background-color', 'rgb(26, 52, 86)');
    await expect(card.locator('[data-canva-palette="1"]').first()).toHaveCSS('background-color', 'rgb(134, 148, 171)');
    await expect(card.locator('[data-canva-text="calendarDay.-1"]')).toHaveText('31');
    await expect(card.locator('[data-canva-text="calendarMonth.-1"]')).toHaveText(/Dec/i);
    await expect(card.locator('[data-canva-text="calendarDay.1"]')).toHaveText('2');
});
