import { z } from 'zod';

const cap = z.number().int().min(1).max(100000);
const capacity = z.object({ plannedGuests: cap.nullable(), seatingTables: cap.nullable(), guestPhotos: cap.nullable() });
export const monetizationSchema = z.object({
    free: z.object({ plannedGuests: cap, seatingTables: cap, guestPhotos: cap, guestEmails: cap, userTriggeredEmails: cap, checklistTasks: cap, budgetItems: cap, vendors: cap, calendarEvents: cap, foodDrinks: cap, honeymoonItems: cap, collaborators: cap }),
    pro: capacity,
    freeTemplateIds: z.array(z.string().min(1).max(100)).min(1).max(100),
    pricing: z.object({ enabled: z.boolean(), regularAmountMinor: z.number().int().min(100).max(99999999), promoAmountMinor: z.number().int().min(100).max(99999999), campaignId: z.string().regex(/^[a-z0-9-]{1,60}$/), campaignLabel: z.string().min(1).max(80), promoEnabled: z.boolean(), startsAt: z.iso.datetime().nullable(), endsAt: z.iso.datetime().nullable() }),
    nurture: z.object({ enabled: z.boolean(), promotionCooldownDays: z.number().int().min(7).max(90) }),
    guestWarningRatio: z.number().min(0.5).max(1),
}).superRefine((value, context) => {
    const p = value.pricing;
    if (p.promoAmountMinor >= p.regularAmountMinor) context.addIssue({ code: 'custom', message: 'Promotional price must be below the regular price.' });
    if (p.promoEnabled && (!p.startsAt || !p.endsAt || Date.parse(p.endsAt) <= Date.parse(p.startsAt))) context.addIssue({ code: 'custom', message: 'An active campaign needs a start and later end date.' });
    for (const key of ['plannedGuests', 'seatingTables', 'guestPhotos'] as const) if (value.pro[key] !== null && value.pro[key]! < value.free[key]) context.addIssue({ code: 'custom', message: `Pro ${key} must cover the Free allowance.` });
});
export type MonetizationConfig = z.infer<typeof monetizationSchema>;
export const DEFAULT_MONETIZATION: MonetizationConfig = {
    free: { plannedGuests: 50, seatingTables: 3, guestPhotos: 20, guestEmails: 50, userTriggeredEmails: 50, checklistTasks: 25, budgetItems: 10, vendors: 5, calendarEvents: 5, foodDrinks: 5, honeymoonItems: 3, collaborators: 1 },
    pro: { plannedGuests: null, seatingTables: null, guestPhotos: null },
    freeTemplateIds: ['classic', 'minimal', 'romantic', 'love-letter', 'butter-blue', 'ribbon-romance'],
    pricing: { enabled: false, regularAmountMinor: 85000, promoAmountMinor: 59900, campaignId: 'pro-launch', campaignLabel: 'Pro launch offer', promoEnabled: false, startsAt: null, endsAt: null },
    nurture: { enabled: true, promotionCooldownDays: 7 }, guestWarningRatio: 0.8,
};
export type PlanStatus = { hasPro: boolean; legacy: boolean; premiumFeatures?: boolean; legacyTemplate?: { template: string; template_style: string; published: boolean }; limits: { plannedGuests: number | null; seatingTables: number | null; guestPhotos: number | null }; usage: { plannedGuests: number; seatingTables: number; guestPhotos: number } };
export function activeOffer(config: MonetizationConfig, fallbackAmountMinor: number, now = Date.now()) {
    const p = config.pricing;
    const promotional = p.enabled && p.promoEnabled && Boolean(p.startsAt && p.endsAt && now >= Date.parse(p.startsAt) && now < Date.parse(p.endsAt));
    return { amountMinor: p.enabled ? (promotional ? p.promoAmountMinor : p.regularAmountMinor) : fallbackAmountMinor, regularAmountMinor: p.enabled ? p.regularAmountMinor : fallbackAmountMinor, campaignId: promotional ? p.campaignId : null, campaignLabel: promotional ? p.campaignLabel : null, endsAt: promotional ? p.endsAt : null };
}
