import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireProFeature } from '@/lib/monetization-server';
import { hasPlannerProAccess } from '@/lib/planner-limits';

/** Keep the printed QR and reception display in sync with public seat lookup. */
export function weddingDaySeatToken(
    wedding: { public_seat_finder_token?: string | null; seat_finder_enabled?: boolean | null },
    day: { is_enabled?: boolean | null; seat_finder_enabled?: boolean | null } | null,
) {
    if (wedding.seat_finder_enabled === false || (day?.is_enabled && day.seat_finder_enabled === false)) return null;
    return wedding.public_seat_finder_token || null;
}

/** Call after checking wedding management access. The owner's plan applies to coordinators too. */
export async function hasWeddingDayPro(db: SupabaseClient, weddingId: string): Promise<boolean> {
    try {
        return await requireProFeature(db, weddingId);
    } catch (error) {
        // Some installations have Wedding Day before the plan-status RPC. Preserve
        // explicit denials, grandfathered access and every other database error.
        const failure = error as { code?: string; message?: string } | null;
        if (failure?.code !== 'PGRST202' || !failure.message?.includes('quickweds_plan_status')) throw error;
    }

    const { data: wedding, error: weddingError } = await db.from('weddings')
        .select('user_id, is_premium, payment_status').eq('id', weddingId).is('deleted_at', null).maybeSingle();
    if (weddingError) throw weddingError;
    if (!wedding) return false;
    if (hasPlannerProAccess({ wedding })) return true;
    if (!wedding.user_id) return false;

    const { data: accountProfile, error } = await db.from('user_app_profiles')
        .select('is_pro, payment_status').eq('user_id', wedding.user_id).maybeSingle();
    if (error) throw error;
    return hasPlannerProAccess({ wedding, accountProfile });
}
