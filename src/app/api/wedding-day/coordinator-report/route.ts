import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { sanitizeWeddingId } from '@/lib/rate-limit';
import { getWeddingAccess } from '@/lib/wedding-access';

export const dynamic = 'force-dynamic';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function safeQueryList(query: any, label: string) {
    const result = await query;
    if (result.error) {
        console.warn(`Coordinator report query skipped for ${label}:`, result.error.message || result.error);
        return [];
    }
    return result.data || [];
}

export async function GET(req: NextRequest) {
    const weddingId = sanitizeWeddingId(req.nextUrl.searchParams.get('weddingId') || '');
    if (!weddingId) {
        return NextResponse.json({ error: 'Wedding ID is required.' }, { status: 400 });
    }

    try {
        const auth = await getAuthenticatedRequest(req, 'AUTHENTICATED_DEFAULT');
        if (auth.response) return auth.response;
        const { user } = auth;

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const db = getSupabaseAdminClient() as any;
        const access = await getWeddingAccess(db, user, weddingId, {
            select: 'id, user_id, bride_name, groom_name, wedding_date, wedding_time, venue_name, venue_address, currency',
            collaboratorRoles: ['partner', 'coordinator'],
        });

        if (!access.wedding) {
            return NextResponse.json({ error: 'Wedding not found.' }, { status: 404 });
        }
        if (!access.canManage) {
            return NextResponse.json({ error: 'You do not have permission to view this report.' }, { status: 403 });
        }

        const resolvedWeddingId = access.wedding.id;
        const canManageFinances = access.role !== 'coordinator' || access.coordinatorFinance === true;

        // Fetch settings, guests, seating tables/assignments, vendors, budget items, timeline events in parallel
        // Use explicit non-secret column selections (excludes seat_lookup_token / guest_code / private tokens)
        const [
            settingsResult,
            rsvps,
            seatingTables,
            seatingAssignments,
            vendors,
            budgets,
            events, payments
        ] = await Promise.all([
            db.from('wedding_day_settings').select('emergency_contacts, coordinator_notes, check_in_enabled, photo_upload_enabled').eq('wedding_id', resolvedWeddingId).maybeSingle(),
            safeQueryList(
                db
                    .from('rsvps')
                    .select('id, guest_name, guest_email, phone, rsvp_status, attendance, num_guests, guest_group, table_assignment, plus_one_allowed, plus_one_name, plus_one_email, plus_one_rsvp_status, children_count, meal_preference, dietary_details, message')
                    .eq('wedding_id', resolvedWeddingId)
                    .order('guest_name', { ascending: true })
                    .limit(2000),
                'rsvps'
            ),
            safeQueryList(
                db
                    .from('seating_tables')
                    .select('id, table_name, table_shape, capacity')
                    .eq('wedding_id', resolvedWeddingId)
                    .order('table_name', { ascending: true })
                    .limit(500),
                'seating_tables'
            ),
            safeQueryList(
                db
                    .from('seating_assignments')
                    .select('id, table_id, rsvp_id, guest_name, guest_email')
                    .eq('wedding_id', resolvedWeddingId)
                    .limit(2000),
                'seating_assignments'
            ),
            safeQueryList(
                db
                    .from('planner_vendors')
                    .select(canManageFinances ? 'id, role, name, email, phone, notes, amount, payment_status, payment_method' : 'id, role, name, email, phone')
                    .eq('wedding_id', resolvedWeddingId)
                    .order('name', { ascending: true })
                    .limit(500),
                'vendors'
            ),
            canManageFinances ? safeQueryList(
                db
                    .from('planner_budgets')
                    .select('id, category, item_name, estimated_cost, actual_cost, is_paid')
                    .eq('wedding_id', resolvedWeddingId)
                    .order('item_name', { ascending: true })
                    .limit(1000),
                'budgets'
            ) : [],
            safeQueryList(
                db
                    .from('planner_events')
                    .select('id, title, starts_at, ends_at, location, notes')
                    .eq('wedding_id', resolvedWeddingId)
                    .order('starts_at', { ascending: true })
                    .limit(500),
                'events'
            ),
            canManageFinances ? db.from('planner_payment_milestones')
                .select('planner_budget_id, planner_vendor_id, amount, paid_at', { count: 'exact' })
                .eq('wedding_id', resolvedWeddingId).limit(5000) : null,
        ]);

        const settings = settingsResult.error ? null : (settingsResult.data || { emergency_contacts: [], coordinator_notes: '' });

        return NextResponse.json({
            wedding: canManageFinances ? access.wedding : { ...access.wedding, total_budget: undefined },
            settings,
            rsvps,
            seatingTables,
            seatingAssignments,
            vendors,
            budgets,
            events,
            canManageFinances,
            milestones: payments?.error || (payments?.count ?? 0) > (payments?.data?.length ?? 0) ? null : payments?.data || [],
            accessRole: access.role
        }, { headers: { 'Cache-Control': 'no-store' } });

    } catch (err) {
        console.error('Error loading coordinator report data:', err);
        return NextResponse.json({ error: 'Unable to load coordinator report data.' }, { status: 500 });
    }
}
