import { getMarketingNurtureStepCount, sendEmail } from '@/lib/email';
import { getStageNurtureEmail } from '@/lib/email-templates';
import { getMonetization, getWeddingPlanStatus } from '@/lib/monetization-server';
import { activeOffer } from '@/lib/monetization';
import { selectNurtureStage } from '@/lib/nurture-strategy';
import { PRICING } from '@/lib/stripe';

const DAY_MS = 24 * 60 * 60 * 1000;
const NEXT_STEP_DELAYS_IN_DAYS = [0, 2, 3, 4, 5, 7];
const FAILED_RETRY_DELAY_MS = 60 * 60 * 1000;

type AuthUser = {
    id: string;
    email?: string | null;
    created_at?: string | null;
    user_metadata?: Record<string, unknown> | null;
};

type UserProfile = {
    user_id: string;
    account_type?: string | null;
    is_pro?: boolean | null;
    payment_status?: string | null;
};

type Subscriber = {
    user_id: string;
    email: string;
    unsubscribe_token: string;
    sequence_step: number;
    last_sent_at?: string | null;
    status: 'active' | 'completed' | 'converted' | 'unsubscribed' | 'bounced';
};

export type MarketingNurtureRunOptions = {
    dryRun?: boolean;
    limit?: number;
};

export type MarketingNurtureRunResult = {
    success: true;
    dryRun: boolean;
    enrolled: number;
    due: number;
    sent: number;
    completed: number;
    converted: number;
    errors: string[];
};

function getAppUrl() {
    return (process.env.NEXT_PUBLIC_APP_URL || 'https://www.quickweds.site').replace(/\/+$/, '');
}

function getRunLimit(input?: number) {
    const envLimit = Number(process.env.MARKETING_NURTURE_SEND_LIMIT || 200);
    const requested = Number(input || envLimit);
    if (!Number.isFinite(requested) || requested <= 0) return 200;
    return Math.min(Math.floor(requested), 200);
}

function isValidEmail(email: unknown) {
    return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function isProProfile(profile?: UserProfile | null) {
    return Boolean(profile?.is_pro) || profile?.payment_status === 'paid';
}

function getUserName(user?: AuthUser | null) {
    const metadata = user?.user_metadata || {};
    const name = metadata.full_name || metadata.name || metadata.first_name;
    if (typeof name === 'string' && name.trim()) return name.trim().split(/\s+/)[0];
    const emailName = user?.email?.split('@')[0]?.replace(/[._-]+/g, ' ');
    return emailName ? emailName.charAt(0).toUpperCase() + emailName.slice(1) : 'there';
}

function getFailedRetryAt() {
    return new Date(Date.now() + FAILED_RETRY_DELAY_MS).toISOString();
}

async function listAllAuthUsers(db: any) {
    const users: AuthUser[] = [];
    let page = 1;
    const perPage = 1000;

    while (true) {
        const { data, error } = await db.auth.admin.listUsers({ page, perPage });
        if (error) throw error;

        const batch = data?.users || [];
        users.push(...batch);
        if (batch.length < perPage) return users;
        page += 1;
    }
}

async function getProfilesByUserId(db: any, userIds: string[]) {
    const profiles = new Map<string, UserProfile>();
    if (userIds.length === 0) return profiles;

    for (let index = 0; index < userIds.length; index += 500) {
        const chunk = userIds.slice(index, index + 500);
        const { data, error } = await db
            .from('user_app_profiles')
            .select('user_id, account_type, is_pro, payment_status')
            .in('user_id', chunk);

        if (error) throw error;
        for (const profile of data || []) profiles.set(profile.user_id, profile);
    }

    return profiles;
}

async function enrollEligibleUsers(db: any, users: AuthUser[], profiles: Map<string, UserProfile>, dryRun: boolean) {
    const rows = users
        .filter((user) => user.id && isValidEmail(user.email))
        .filter((user) => {
            const profile = profiles.get(user.id);
            return !isProProfile(profile) && profile?.account_type !== 'supplier';
        })
        .map((user) => ({
            user_id: user.id,
            email: String(user.email).trim().toLowerCase(),
            status: 'active',
            sequence_step: 0,
            next_send_at: new Date().toISOString(),
            unsubscribe_token: crypto.randomUUID(),
            created_at: user.created_at || new Date().toISOString(),
            updated_at: new Date().toISOString(),
        }));

    if (dryRun || rows.length === 0) return rows.length;

    let enrolled = 0;
    for (let index = 0; index < rows.length; index += 500) {
        const chunk = rows.slice(index, index + 500);
        const { data, error } = await db
            .from('marketing_nurture_subscribers')
            .upsert(chunk, { onConflict: 'user_id', ignoreDuplicates: true })
            .select('user_id');

        if (error) throw error;
        enrolled += data?.length || 0;
    }

    return enrolled;
}

async function getDueSubscribers(db: any, limit: number) {
    const { data, error } = await db
        .from('marketing_nurture_subscribers')
        .select('user_id, email, unsubscribe_token, sequence_step, status, last_sent_at')
        .eq('status', 'active')
        .lte('next_send_at', new Date().toISOString())
        .order('next_send_at', { ascending: true })
        .limit(limit);

    if (error) throw error;
    return (data || []) as Subscriber[];
}

async function markConvertedProfiles(db: any, dueSubscribers: Subscriber[], profiles: Map<string, UserProfile>, dryRun: boolean) {
    const converted = dueSubscribers
        .filter((subscriber) => isProProfile(profiles.get(subscriber.user_id)))
        .map((subscriber) => subscriber.user_id);

    if (!dryRun && converted.length > 0) {
        const { error } = await db
            .from('marketing_nurture_subscribers')
            .update({
                status: 'converted',
                converted_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            })
            .in('user_id', converted);

        if (error) throw error;
    }

    return new Set(converted);
}

export async function runMarketingNurture(db: any, options: MarketingNurtureRunOptions = {}): Promise<MarketingNurtureRunResult> {
    const dryRun = Boolean(options.dryRun);
    const limit = getRunLimit(options.limit);
    const appUrl = getAppUrl();
    const stepCount = getMarketingNurtureStepCount();
    const settings = await getMonetization(db);
    if (!settings.config.nurture.enabled) return { success: true, dryRun, enrolled: 0, due: 0, sent: 0, completed: 0, converted: 0, errors: [] };
    const offer = activeOffer(settings.config, Math.round(PRICING.PLANNER_PRO_PRICE * 100));
    const formatPrice = (minor: number) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 2 }).format(minor / 100);

    const users = await listAllAuthUsers(db);
    const authUserById = new Map(users.map((user) => [user.id, user]));
    const authProfiles = await getProfilesByUserId(db, users.map((user) => user.id));
    const enrolled = await enrollEligibleUsers(db, users, authProfiles, dryRun);
    const dueSubscribers = await getDueSubscribers(db, limit);
    const dueProfiles = await getProfilesByUserId(db, dueSubscribers.map((subscriber) => subscriber.user_id));
    const convertedUsers = await markConvertedProfiles(db, dueSubscribers, dueProfiles, dryRun);

    let sent = 0;
    let completed = 0;
    const errors: string[] = [];

    async function deferSubscriber(subscriber: Subscriber, patch: Record<string, unknown>) {
        if (dryRun) return;
        const { error } = await db.from('marketing_nurture_subscribers').update({ ...patch, updated_at: new Date().toISOString() }).eq('user_id', subscriber.user_id).eq('status', 'active');
        if (error) throw error;
    }
    for (const subscriber of dueSubscribers) {
        if (convertedUsers.has(subscriber.user_id)) continue;

        if (subscriber.sequence_step >= stepCount) {
            completed += 1;
            if (!dryRun) {
                await db
                    .from('marketing_nurture_subscribers')
                    .update({ status: 'completed', updated_at: new Date().toISOString() })
                    .eq('user_id', subscriber.user_id);
            }
            continue;
        }

        const user = authUserById.get(subscriber.user_id);
        const unsubscribeUrl = `${appUrl}/api/marketing/unsubscribe?token=${encodeURIComponent(subscriber.unsubscribe_token)}`;
        // Resolve the owner's current planning context instead of selling by account age alone.
        const { data: weddings, error: weddingsError } = await db.from('weddings').select('id,is_published,wedding_date,is_premium,payment_status').eq('user_id', subscriber.user_id).is('deleted_at', null).order('created_at', { ascending: false }).limit(20);
        if (weddingsError) throw weddingsError;
        // A per-wedding purchase is already a conversion: avoid selling the same tools again.
        if ((weddings || []).some((w: any) => w.is_premium || w.payment_status === 'paid')) { await deferSubscriber(subscriber, { status: 'converted', converted_at: new Date().toISOString(), next_send_at: null }); continue; }
        const wedding = (weddings || []).find((w: any) => !w.wedding_date || Date.parse(w.wedding_date) >= Date.now() - DAY_MS);
        if (!wedding && weddings?.length) { await deferSubscriber(subscriber, { status: 'completed', completed_at: new Date().toISOString(), next_send_at: null }); continue; }
        const plan = wedding ? await getWeddingPlanStatus(db, wedding.id) : null;
        if (plan?.hasPro) { await deferSubscriber(subscriber, { status: 'converted', converted_at: new Date().toISOString(), next_send_at: null }); continue; }
        const { data: recentEvents, error: activityError } = await db.from('monetization_events').select('feature').eq('user_id', subscriber.user_id).in('event_type', ['premium_preview','upgrade_cta_clicked']).gte('created_at', new Date(Date.now() - 30 * DAY_MS).toISOString()).order('created_at', { ascending: false }).limit(1);
        if (activityError) throw activityError;
        const stage = selectNurtureStage({ weddingId: wedding?.id, published: wedding?.is_published, weddingDate: wedding?.wedding_date, guests: plan?.usage.plannedGuests, guestLimit: plan?.limits.plannedGuests, tables: plan?.usage.seatingTables, photos: plan?.usage.guestPhotos, photoLimit: plan?.limits.guestPhotos, recentFeature: recentEvents?.[0]?.feature });
        if (!stage) { await deferSubscriber(subscriber, { status: 'completed', completed_at: new Date().toISOString(), next_send_at: null }); continue; }
        const cooldown = settings.config.nurture.promotionCooldownDays * DAY_MS;
        if (subscriber.last_sent_at && Date.now() - Date.parse(subscriber.last_sent_at) < cooldown) { await deferSubscriber(subscriber, { next_send_at: new Date(Date.parse(subscriber.last_sent_at) + cooldown).toISOString() }); continue; }
        const { data: previousStages, error: stageError } = await db.from('marketing_nurture_events').select('stage').eq('user_id', subscriber.user_id).eq('status', 'sent').eq('stage', stage).limit(1);
        if (stageError) throw stageError;
        if (previousStages?.length) { await deferSubscriber(subscriber, { next_send_at: new Date(Date.now() + cooldown).toISOString() }); continue; }
        const email = getStageNurtureEmail({ userName: getUserName(user), appUrl, unsubscribeUrl, stage, weddingId: wedding?.id, campaignId: offer.campaignId, campaignLabel: offer.campaignLabel, endsAt: offer.endsAt, price: formatPrice(offer.amountMinor), regularPrice: formatPrice(offer.regularAmountMinor) });

        if (dryRun) {
            sent += 1;
            continue;
        }

        const { data: currentSubscriber, error: consentError } = await db.from('marketing_nurture_subscribers').select('status,sequence_step').eq('user_id', subscriber.user_id).maybeSingle();
        if (consentError) throw consentError;
        if (currentSubscriber?.status !== 'active' || currentSubscriber.sequence_step !== subscriber.sequence_step) continue;
        const { data: currentUser, error: userError } = await db.auth.admin.getUserById(subscriber.user_id);
        if (userError) throw userError;
        if (!currentUser?.user?.email) { await deferSubscriber(subscriber, { status: 'completed', next_send_at: null }); continue; }
        const freshProfiles = await getProfilesByUserId(db, [subscriber.user_id]);
        if (isProProfile(freshProfiles.get(subscriber.user_id))) { await deferSubscriber(subscriber, { status: 'converted', converted_at: new Date().toISOString(), next_send_at: null }); continue; }
        if (wedding && (await getWeddingPlanStatus(db, wedding.id)).hasPro) { await deferSubscriber(subscriber, { status: 'converted', converted_at: new Date().toISOString(), next_send_at: null }); continue; }
        const result = await sendEmail({
            tracking: { key: `nurture:v1:${subscriber.user_id}:${subscriber.sequence_step}` },
            to: currentUser.user.email,
            subject: email.subject,
            html: email.html,
        });

        const now = new Date().toISOString();
        const { error: eventError } = await db.from('marketing_nurture_events').insert({
            user_id: subscriber.user_id,
            email: subscriber.email,
            sequence_step: subscriber.sequence_step,
            stage,
            wedding_id: wedding?.id || null,
            campaign_id: offer.campaignId,
            config_version: settings.version,
            subject: email.subject,
            status: result.success ? 'sent' : 'failed',
            provider_message_id: result.success ? result.id || null : null,
            error_message: result.success ? null : result.error || 'Email send failed',
            created_at: now,
        });

        if (eventError) throw eventError;
        if (result.success) {
            sent += 1;
            const nextStep = subscriber.sequence_step + 1;
            const hasMore = nextStep < stepCount;
            const { error } = await db
                .from('marketing_nurture_subscribers')
                .update({
                    sequence_step: nextStep,
                    last_sent_at: now,
                    next_send_at: hasMore ? new Date(Date.now() + Math.max(settings.config.nurture.promotionCooldownDays, NEXT_STEP_DELAYS_IN_DAYS[nextStep] || 7) * DAY_MS).toISOString() : null,
                    status: hasMore ? 'active' : 'completed',
                    completed_at: hasMore ? null : now,
                    updated_at: now,
                })
                .eq('user_id', subscriber.user_id);

            if (error) throw error;
        } else {
            await db
                .from('marketing_nurture_subscribers')
                .update({
                    next_send_at: getFailedRetryAt(),
                    updated_at: now,
                })
                .eq('user_id', subscriber.user_id);
            errors.push(`${subscriber.email}: ${result.error || 'send failed'}`);
        }
    }

    return {
        success: true,
        dryRun,
        enrolled,
        due: dueSubscribers.length,
        sent,
        completed,
        converted: convertedUsers.size,
        errors: errors.slice(0, 25),
    };
}
