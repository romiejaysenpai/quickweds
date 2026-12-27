import { getWeddingPlanStatus } from '@/lib/monetization-server';
import { DEFAULT_MONETIZATION } from '@/lib/monetization';
import { normalizeGuestGroup, planGuestImport, type ImportedGuestRow } from '@/lib/guest-list';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { hasPlannerProAccess } from '@/lib/planner-limits';
import { sanitizeEmail, sanitizeInput, sanitizeWeddingId } from '@/lib/rate-limiter';
import { getWeddingAccess } from '@/lib/wedding-access';
import { invalidateDashboardCounters } from '@/lib/dashboard-counters';

export const dynamic = 'force-dynamic';

const RSVP_SELECT = '*';
const ALLOWED_UPDATE_FIELDS = new Set([
    'guest_name',
    'guest_email',
    'rsvp_status',
    'attendance',
    'num_guests',
    'invited_guest_count',
    'guest_group',
    'table_assignment',
    'invitation_sent',
    'invitation_sent_at',
    'plus_one_allowed',
    'plus_one_name',
    'plus_one_email',
    'plus_one_rsvp_status',
    'children_count',
    'meal_preference',
    'dietary_details',
    'plus_one_names',
    'song_request',
    'message',
]);

function nullableText(value: unknown, maxLength = 500) {
    const text = sanitizeInput(String(value || ''), { maxLength, allowNewlines: false });
    return text || null;
}

function nullableEmail(value: unknown) {
    const email = sanitizeEmail(String(value || ''));
    return email || null;
}

function normalizeStatus(value: unknown) {
    const status = String(value || 'pending');
    return ['pending', 'confirmed', 'confirmed_manual', 'declined'].includes(status) ? status : 'pending';
}

function statusToAttendance(status: string) {
    if (status === 'confirmed' || status === 'confirmed_manual') return 'Yes';
    if (status === 'declined') return 'No';
    return null;
}

function normalizeBoundedCount(value: unknown, min: number, max: number, fallback: number) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(max, Math.max(min, Math.floor(parsed)));
}

function normalizeIsoTimestamp(value: unknown): string {
    if (typeof value === 'string' && value.trim()) {
        const parsed = new Date(value.trim());
        if (!Number.isNaN(parsed.getTime())) {
            return parsed.toISOString();
        }
    }
    return new Date().toISOString();
}

function normalizeGuestPayload(weddingId: string, input: Record<string, any>) {
    const rsvpStatus = normalizeStatus(input.rsvp_status);
    const invitationSent = Boolean(input.invitation_sent);
    const plusOneAllowed = Boolean(input.plus_one_allowed);
    const numGuests = normalizeBoundedCount(input.num_guests ?? 1, rsvpStatus === 'declined' ? 0 : 1, 50, 1);
    const invitedGuestCount = Math.max(
        normalizeBoundedCount(input.invited_guest_count ?? numGuests, 1, 50, numGuests),
        plusOneAllowed ? 2 : 1,
    );

    return {
        wedding_id: weddingId,
        guest_name: nullableText(input.guest_name, 200),
        guest_email: nullableEmail(input.guest_email),
        rsvp_status: rsvpStatus,
        attendance: input.attendance === 'Yes' || input.attendance === 'No' ? input.attendance : statusToAttendance(rsvpStatus),
        num_guests: numGuests,
        invited_guest_count: Math.min(50, invitedGuestCount),
        guest_group: normalizeGuestGroup(nullableText(input.guest_group, 80)),
        table_assignment: nullableText(input.table_assignment, 160),
        invitation_sent: invitationSent,
        invitation_sent_at: invitationSent ? normalizeIsoTimestamp(input.invitation_sent_at) : null,
        plus_one_allowed: plusOneAllowed,
        plus_one_name: nullableText(input.plus_one_name, 200),
        plus_one_email: nullableEmail(input.plus_one_email),
        plus_one_rsvp_status: plusOneAllowed ? nullableText(input.plus_one_rsvp_status, 40) || 'not_invited' : 'not_invited',
        manual_entry: true,
    };
}

function normalizeUpdatePayload(input: Record<string, any>) {
    const payload: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(input)) {
        if (!ALLOWED_UPDATE_FIELDS.has(key)) continue;

        if (key === 'guest_group') payload[key] = normalizeGuestGroup(nullableText(value, 80));
        else if (key === 'guest_email' || key === 'plus_one_email') payload[key] = nullableEmail(value);
        else if (key === 'guest_name' || key === 'table_assignment' || key === 'plus_one_name') payload[key] = nullableText(value, 200);
        else if (key === 'rsvp_status') {
            const status = normalizeStatus(value);
            payload.rsvp_status = status;
            if (!Object.prototype.hasOwnProperty.call(input, 'attendance')) payload.attendance = statusToAttendance(status);
        } else if (key === 'attendance') {
            payload.attendance = value === 'Yes' || value === 'No' ? value : null;
        } else if (key === 'invited_guest_count') {
            const count = Number(value);
            if (Number.isFinite(count)) payload[key] = Math.min(50, Math.max(1, Math.floor(count)));
        } else if (key === 'num_guests') {
            payload[key] = normalizeBoundedCount(value, 0, 50, 1);
        } else if (key === 'children_count') {
            payload[key] = normalizeBoundedCount(value, 0, 50, 0);
        } else if (key === 'invitation_sent') {
            payload.invitation_sent = Boolean(value);
            payload.invitation_sent_at = value ? new Date().toISOString() : null;
        } else if (key === 'invitation_sent_at') {
            payload.invitation_sent_at = value ? normalizeIsoTimestamp(value) : null;
        } else if (typeof value === 'string') {
            payload[key] = nullableText(value, 1000);
        } else {
            payload[key] = value;
        }
    }

    if ('num_guests' in payload && !('invited_guest_count' in payload)) payload.invited_guest_count = Math.min(50, Math.max(1, Number(payload.num_guests), payload.plus_one_allowed ? 2 : 1));
    return payload;
}

function withoutCapacity<T>(payload: T): T {
    if (Array.isArray(payload)) return payload.map((row) => withoutCapacity(row)) as T;
    const copy = { ...(payload as Record<string, unknown>) }; delete copy.invited_guest_count; return copy as T;
}
async function persistWithCapacityFallback<T>(payload: T, persist: (value: T) => PromiseLike<any>) {
    const result = await persist(payload);
    if (result.error && String(result.error.message || '').includes('invited_guest_count')) return persist(withoutCapacity(payload));
    return result;
}

async function getContext(req: NextRequest, weddingId: string) {
    const auth = await getAuthenticatedRequest(req, 'AUTHENTICATED_DEFAULT');
    if (auth.response) return { response: auth.response };
    const { user } = auth;

    const db = getSupabaseAdminClient() as any;
    const access = await getWeddingAccess(db, user, weddingId, {
        select: 'id, user_id, is_premium, payment_status',
        collaboratorRoles: ['partner', 'coordinator'],
    });

    if (!access.wedding) return { response: NextResponse.json({ error: 'Wedding not found.' }, { status: 404 }) };
    if (!access.canManage) return { response: NextResponse.json({ error: 'You do not have permission to manage this guest list.' }, { status: 403 }) };

    const { data: accountProfile, error: profileError } = await db
        .from('user_app_profiles')
        .select('is_pro, payment_status')
        .eq('user_id', access.wedding.user_id)
        .maybeSingle();
    if (profileError) throw profileError;

    return {
        db,
        hasPro: hasPlannerProAccess({ wedding: access.wedding, accountProfile }),
    };
}

function plannedSize(row: Record<string, unknown>) {
    // A smaller client-supplied invitation allowance cannot hide a larger party.
    return Math.max(row.plus_one_allowed ? 2 : 1, Number(row.invited_guest_count ?? 0), Number(row.num_guests ?? 0));
}

type GuestContext = { db: ReturnType<typeof getSupabaseAdminClient>; hasPro: boolean };

async function guestCapacity({ db, hasPro }: GuestContext, weddingId: string, existingGuests?: Record<string, unknown>[]) {
    try {
        const status = await getWeddingPlanStatus(db, weddingId);
        return { limit: status.limits.plannedGuests, used: status.usage.plannedGuests };
    } catch (error) {
        const failure = error as { code?: string; message?: string };
        if (!['PGRST202', '42883'].includes(failure?.code || '') ||
            !/\bfunction\s+(?:public\.)?quickweds_plan_status\s*\(/i.test(failure?.message || '')) throw error;

        // A partially migrated installation may have custom or purchased limits.
        // Only use legacy defaults when the plan table itself is also absent.
        const { error: configError } = await db.from('monetization_config').select('id').limit(1);
        if (!configError) throw error;
        if (!['PGRST205', '42P01'].includes(configError.code) ||
            !/\b(?:table|relation)\s+['"]?(?:public\.)?monetization_config\b/i.test(configError.message)) throw configError;
    }

    const limit = hasPro ? DEFAULT_MONETIZATION.pro.plannedGuests : DEFAULT_MONETIZATION.free.plannedGuests;
    if (limit === null) return { limit, used: 0 };
    const total = (rows: Record<string, unknown>[]) => rows.reduce((sum, row) => sum + plannedSize(row), 0);
    if (existingGuests) return { limit, used: total(existingGuests) };

    // Each row costs at least one place. Stop at the limit and reject truncated reads.
    const read = (fields: 'num_guests,plus_one_allowed' | 'num_guests,plus_one_allowed,invited_guest_count') =>
        db.from('rsvps').select(fields, { count: 'exact' }).eq('wedding_id', weddingId).limit(limit);
    let result = await read('num_guests,plus_one_allowed,invited_guest_count');
    if (result.error && ['42703', 'PGRST204'].includes(result.error.code) && result.error.message.includes('invited_guest_count')) {
        result = await read('num_guests,plus_one_allowed');
    }
    if (result.error) throw result.error;
    if (!Array.isArray(result.data) || result.count == null || result.data.length !== Math.min(result.count, limit)) {
        throw new Error('Incomplete guest capacity data.');
    }
    return { limit, used: Math.max(result.count, total(result.data)) };
}

async function enforcePlannedLimit(context: GuestContext, weddingId: string, added: number, existingGuests?: Record<string, unknown>[]) {
    if (added <= 0) return null;
    const { limit, used } = await guestCapacity(context, weddingId, existingGuests);
    if (limit === null || used + added <= limit) return null;
    return NextResponse.json({ error: 'Make room for your whole celebration with expanded Pro guest capacity. Existing invited guests can still RSVP.', code: 'planned_guest_limit_reached', limit, used, requested: added }, { status: 402 });
}

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    const weddingId = sanitizeWeddingId(String(body.weddingId || ''));
    const action = String(body.action || 'create');

    if (!weddingId) return NextResponse.json({ error: 'Wedding ID is required.' }, { status: 400 });

    let importedCount = 0;
    try {
        const context = await getContext(req, weddingId);
        if ('response' in context) return context.response;
        const { db } = context;
        const inputs = action === 'import' && Array.isArray(body.guests) ? body.guests : [action === 'update' ? body.patch : body.guest || body];
        if (inputs.some((input: any) => typeof input?.guest_group === 'string' && input.guest_group.trim().length > 80)) {
            return NextResponse.json({ error: 'Guest group names must be 80 characters or fewer.' }, { status: 400 });
        }

        if (action === 'delete') {
            const id = String(body.id || '');
            if (!id) return NextResponse.json({ error: 'Guest ID is required.' }, { status: 400 });

            const { error } = await db.from('rsvps').delete().eq('id', id).eq('wedding_id', weddingId);
            if (error) throw error;
            await invalidateDashboardCounters(weddingId);
            return NextResponse.json({ success: true, deletedId: id });
        }

        if (action === 'update') {
            const id = String(body.id || '');
            if (!id) return NextResponse.json({ error: 'Guest ID is required.' }, { status: 400 });

            const existing = await db.from('rsvps').select('*').eq('id', id).eq('wedding_id', weddingId).maybeSingle();
            if (existing.error) throw existing.error;
            if (!existing.data) return NextResponse.json({ error: 'Guest not found.' }, { status: 404 });

            const payload = normalizeUpdatePayload(body.patch || {});
            if (payload.plus_one_allowed === true && !('invited_guest_count' in payload)) payload.invited_guest_count = Math.max(2, existing.data.invited_guest_count || existing.data.num_guests || 1);
            const limitResponse = await enforcePlannedLimit(context, weddingId, plannedSize({ ...existing.data, ...payload }) - plannedSize(existing.data));
            if (limitResponse) return limitResponse;

            const { data, error } = await persistWithCapacityFallback(payload, (value) => db.from('rsvps').update(value).eq('id', id).eq('wedding_id', weddingId).select(RSVP_SELECT).single());
            if (error) throw error;
            await invalidateDashboardCounters(weddingId);
            return NextResponse.json({ guest: data });
        }

        if (action === 'import') {
            const rows = Array.isArray(body.guests) ? body.guests : [];
            if (rows.length === 0) return NextResponse.json({ error: 'No guests were provided.' }, { status: 400 });
            if (rows.length > 500) return NextResponse.json({ error: 'Import is limited to 500 guests per request.' }, { status: 400 });

            if (rows.some((row: unknown) => !row || typeof row !== 'object' || Array.isArray(row) || !String((row as Record<string, unknown>).guest_name || '').trim())) {
                return NextResponse.json({ error: 'Every imported guest needs a name.' }, { status: 400 });
            }
            const existingGuests: Array<{ id: string; guest_name: string; guest_email?: string | null; invited_guest_count?: number; num_guests?: number }> = [];
            const pageSize = 500;
            let totalRows: number | undefined;
            while (totalRows === undefined || existingGuests.length < totalRows) {
                const offset = existingGuests.length;
                const page = await db.from('rsvps').select('*', offset === 0 ? { count: 'exact' } : {})
                    .eq('wedding_id', weddingId).order('id', { ascending: true }).range(offset, offset + pageSize - 1);
                if (page.error) throw page.error;
                if (offset === 0) totalRows = page.count;
                if (totalRows == null || !page.data || (!page.data.length && offset < totalRows)) {
                    throw new Error('Incomplete guest list for import.');
                }
                existingGuests.push(...page.data);
            }
            let plan;
            try {
                plan = planGuestImport(rows as ImportedGuestRow[], existingGuests);
            } catch (error) {
                return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to match imported guests.' }, { status: 400 });
            }
            const prepared = plan.map(({ row, existing }) => {
                const payload = existing ? normalizeUpdatePayload(row) : normalizeGuestPayload(weddingId, row);
                if (existing && 'invited_guest_count' in payload) {
                    payload.invited_guest_count = Math.max(Number(payload.invited_guest_count), Number(existing.invited_guest_count || existing.num_guests || 1));
                }
                if (existing && row.invitation_sent === true && !Object.prototype.hasOwnProperty.call(row, 'invitation_sent_at') && (existing as any).invitation_sent) delete payload.invitation_sent_at;
                return { existing, payload };
            });
            const added = prepared.reduce((sum, { existing, payload }) => sum + Math.max(0, plannedSize({ ...existing, ...payload }) - (existing ? plannedSize(existing) : 0)), 0);
            const limitResponse = await enforcePlannedLimit(context, weddingId, added, existingGuests);
            if (limitResponse) return limitResponse;

            const guests = [];
            for (const { existing, payload } of prepared) {
                // Sparse updates preserve check-in state, notes, invitation tokens,
                // and any columns the couple omitted from their spreadsheet.
                const { data, error } = await persistWithCapacityFallback(payload, (value) => existing
                    ? db.from('rsvps').update(value).eq('id', existing.id).eq('wedding_id', weddingId).select(RSVP_SELECT).single()
                    : db.from('rsvps').insert(value).select(RSVP_SELECT).single());
                if (error) throw error;
                guests.push(data);
                importedCount += 1;
            }
            await invalidateDashboardCounters(weddingId);
            return NextResponse.json({ guests, updated: plan.filter((item) => item.existing).length, added: plan.filter((item) => !item.existing).length });
        }

        const payload = normalizeGuestPayload(weddingId, body.guest || body);
        if (!payload.guest_name) return NextResponse.json({ error: 'Guest name is required.' }, { status: 400 });

        const limitResponse = await enforcePlannedLimit(context, weddingId, plannedSize(payload));
        if (limitResponse) return limitResponse;

        const { data, error } = await persistWithCapacityFallback(payload, (value) => db.from('rsvps').insert(value).select(RSVP_SELECT).single());
        if (error) throw error;
        await invalidateDashboardCounters(weddingId);
        return NextResponse.json({ guest: data });
    } catch (err) {
        if (String((err as any)?.message || '').includes('planned_guest_limit_reached')) {
            if (importedCount > 0) await invalidateDashboardCounters(weddingId);
            return NextResponse.json({ error: `${importedCount ? `Saved ${importedCount} guests before reaching the limit. Refresh before retrying. ` : ''}Pro gives you more room for your guest list. Existing invited guests can still RSVP.`, code: 'planned_guest_limit_reached', appliedCount: importedCount }, { status: 402 });
        }
        if (importedCount > 0) {
            await invalidateDashboardCounters(weddingId);
            return NextResponse.json({ error: `Import stopped after saving ${importedCount} guests. Refresh your guest list before retrying.`, appliedCount: importedCount }, { status: 500 });
        }
        if (String((err as any)?.message || '').includes('rsvps_guest_group_check')) {
            return NextResponse.json({ error: 'Custom guest groups are not available yet. Please contact QuickWeds support to enable them.' }, { status: 400 });
        }
        console.error('Planner guests API error:', err);
        return NextResponse.json({ error: 'Unable to update guest list.' }, { status: 500 });
    }
}

export async function PATCH(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    return POST(new NextRequest(req.url, {
        method: 'POST',
        headers: req.headers,
        body: JSON.stringify({ ...body, action: 'update' }),
    }));
}

export async function DELETE(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    return POST(new NextRequest(req.url, {
        method: 'POST',
        headers: req.headers,
        body: JSON.stringify({
            action: 'delete',
            weddingId: searchParams.get('weddingId'),
            id: searchParams.get('id'),
        }),
    }));
}
