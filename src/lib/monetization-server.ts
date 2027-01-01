import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { DEFAULT_MONETIZATION, monetizationSchema, type MonetizationConfig, type PlanStatus } from '@/lib/monetization';
import { isSchemaMissingError } from '@/lib/planner-limits';
import { redisDel, redisJsonGet, redisJsonSet } from '@/lib/redis';
import signatureDesigns from './istudio-designs.json';

type CachedMonetization = { version: number; config: MonetizationConfig; persisted: boolean };
const MONETIZATION_CACHE_KEY = 'quickweds:monetization:config';
const MONETIZATION_TTL_SECONDS = 5 * 60;
let localMonetizationCache: { expiresAt: number; value: CachedMonetization } | null = null;

export async function invalidateMonetizationCache() {
    localMonetizationCache = null;
    await redisDel(MONETIZATION_CACHE_KEY);
}

export async function getMonetization(db?: any): Promise<CachedMonetization> {
    const useCache = db === undefined;
    if (useCache) {
        if (localMonetizationCache && localMonetizationCache.expiresAt > Date.now()) {
            return localMonetizationCache.value;
        }
        const redisHit = await redisJsonGet<CachedMonetization>(MONETIZATION_CACHE_KEY);
        if (redisHit && typeof redisHit.version === 'number' && redisHit.config) {
            const parsed = { version: redisHit.version, config: monetizationSchema.parse(redisHit.config), persisted: Boolean(redisHit.persisted) };
            localMonetizationCache = { expiresAt: Date.now() + MONETIZATION_TTL_SECONDS * 1000, value: parsed };
            return parsed;
        }
    }

    const client = db ?? getSupabaseAdminClient();
    const { data, error } = await client.from('monetization_config').select('version,config').eq('id', true).maybeSingle();
    if (error && !isSchemaMissingError(error)) throw error;
    const result: CachedMonetization = !data
        ? { version: 0, config: DEFAULT_MONETIZATION, persisted: false }
        : { version: Number(data.version), config: monetizationSchema.parse(data.config), persisted: true };

    if (useCache) {
        localMonetizationCache = { expiresAt: Date.now() + MONETIZATION_TTL_SECONDS * 1000, value: result };
        void redisJsonSet(MONETIZATION_CACHE_KEY, result, MONETIZATION_TTL_SECONDS);
    }
    return result;
}
export async function getFreePlanLimits(db?: any) { return (await getMonetization(db)).config.free; }
export async function getWeddingPlanStatus(db: any, weddingId: string): Promise<PlanStatus> {
    const { data, error } = await db.rpc('quickweds_plan_status', { p_wedding: weddingId });
    if (error) throw error;
    if (!data) throw new Error('Wedding plan is unavailable.');
    return data as PlanStatus;
}
// Match the styles protected by the two legacy database triggers.
const guardedStyles = new Set([
    ...signatureDesigns.map(design => design.id),
    'cinematic-blue-hour',
    'cinematic-paper-studio',
    'cinematic-cinema-club',
    'cinematic-moonlit-fable',
    'cinematic-velvet-coronation',
    'cinematic-candlelight-passage',
    'cinematic-firefly-vows',
    'cinematic-azure-reverie',
    'cinematic-passport-to-always',
    'cinematic-the-vow-gazette',
    'cinematic-confetti-post',
    'forever-on-vinyl',
    'lucky-in-love',
    'paws-and-promises',
    'ever-after-national-park',
    'a-perfect-match',
    'groovy-ever-after',
    'library-of-us',
    'casa-amor',
    'golden-heritage',
    'double-happiness',
]);
type FeatureAccess = Pick<PlanStatus, 'hasPro' | 'premiumFeatures' | 'legacyTemplate'>;

// Some installations predate the plan RPC. Only guarded designs
// can use stored purchases there. A denied or broken RPC remains authoritative.
export async function getWeddingFeatureAccess(db: SupabaseClient, weddingId: string,
    request: { feature: 'publish'; style?: string } | { feature: 'check-in' }): Promise<FeatureAccess> {
    try {
        return await getWeddingPlanStatus(db, weddingId);
    } catch (error) {
        const failure = error as { code?: string; message?: string };
        if (!['PGRST202', '42883'].includes(failure?.code || '') ||
            !/\bfunction\s+(?:public\.)?quickweds_plan_status\s*\(/i.test(failure?.message || '')) throw error;
        if (request.feature === 'publish' && !guardedStyles.has(request.style || '')) throw error;

        const { data: wedding, error: weddingError } = await db.from('weddings')
            .select('user_id, template_style, is_premium, payment_status, deleted_at')
            .eq('id', weddingId).is('deleted_at', null).maybeSingle();
        if (weddingError) throw weddingError;
        if (!wedding?.user_id || wedding.deleted_at) return { hasPro: false };
        if (request.feature === 'check-in' && !guardedStyles.has(wedding.template_style)) throw error;
        if (wedding.is_premium === true || wedding.payment_status === 'paid') return { hasPro: true };

        const { data: owner, error: ownerError } = await db.from('user_app_profiles')
            .select('is_pro, payment_status').eq('user_id', wedding.user_id).maybeSingle();
        if (ownerError) throw ownerError;
        return { hasPro: owner?.is_pro === true || owner?.payment_status === 'paid' };
    }
}

export async function requireProFeature(db: any, weddingId: string, feature?: 'check-in') {
    const status = feature === 'check-in'
        ? await getWeddingFeatureAccess(db, weddingId, { feature })
        : await getWeddingPlanStatus(db, weddingId);
    return status.hasPro || Boolean(status.premiumFeatures);
}
export async function recordMonetizationEvent(db: any, input: { eventType: string; userId: string; weddingId?: string | null; eventKey?: string; feature?: string; source?: string; campaignId?: string | null; configVersion?: number; scope?: string }) {
    try {
        const { error } = await db.from('monetization_events').upsert({ event_key: input.eventKey || crypto.randomUUID(), event_type: input.eventType, user_id: input.userId, wedding_id: input.weddingId || null, feature: input.feature || 'pro', source: input.source || 'app', campaign_id: input.campaignId || null, config_version: input.configVersion || 0, scope: input.scope || 'wedding' }, { onConflict: 'event_key', ignoreDuplicates: true });
        if (error) { if (input.eventType === 'purchase_succeeded') throw error; console.warn('Monetization event could not be recorded:', error.code); }
    } catch (error) { if (input.eventType === 'purchase_succeeded') throw error; console.warn('Monetization event could not be recorded.'); }
}
