import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';
import { dashboardRsvpStatus, guestPartySize, type GuestAttendance } from '@/lib/guest-counts';
import { isKnownAdminEmail } from '@/lib/admin';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { EMPTY_PLANNER_USAGE, getPlannerUsage } from '@/lib/planner-limits';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type PlannerAccessRole = 'owner' | 'partner' | 'coordinator' | 'pending' | 'denied';

const WEDDING_REQUIRED_COLUMNS = [
    'id',
    'user_id',
] as const;

const WEDDING_OPTIONAL_COLUMNS = [
    'hide_quickweds_branding',
    'bride_name',
    'groom_name',
    'wedding_date',
    'wedding_time',
    'venue_name',
    'venue_address',
    'maps_link',
    'reception_venue_name',
    'reception_venue_address',
    'reception_maps_link',
    'reception_venue_photos',
    'story',
    'quote',
    'hero_image',
    'couple_photo',
    'teaser_video',
    'gallery_images',
    'gallery_layout',
    'custom_domain',
    'template',
    'template_style',
    'card_style',
    'background_style',
    'section_title_font_style',
    'section_title_color_style',
    'font_style',
    'motif_color',
    'dress_code',
    'contact_person',
    'hashtag',
    'rsvp_deadline',
    'rsvp_events',
    'rsvp_allow_plus_ones',
    'rsvp_allow_children',
    'rsvp_search_guest_list',
    'program_timeline',
    'faq_items',
    'invitation_image',
    'accent_style',
    'logo_initials',
    'logo_shape',
    'logo_color',
    'logo_font',
    'logo_animation',
    'gift_bank',
    'gift_account_name',
    'gift_account_number',
    'gift_qr_image',
    'gift_registry_links',
    'cash_funds',
    'payment_links',
    'wedding_party',
    'include_entourage_section',
    'spotify_playlist_url',
    'background_music_url',
    'background_music_title',
    'background_music_enabled',
    'is_save_the_date',
    'is_thank_you_mode',
    'thank_you_message',
    'photo_album_link',
    'show_photos_in_thank_you_mode',
    'show_guestbook_in_thank_you_mode',
    'photo_recap_style',
    'voice_greeting_url',
    'couple_email',
    'public_slug',
    'planner_only',
    'external_website_url',
    'rsvp_page_enabled',
    'total_budget',
    'currency',
    'guest_limit',
    'notify_on_rsvp',
    'notify_on_updates',
    'is_premium',
    'payment_status',
    'payment_amount',
    'stripe_payment_intent_id',
    'plan_type',
    'deleted_at',
    'public_seat_finder_token',
    'seat_finder_enabled',
    'planner_calendar_token',
    'created_at',
    'updated_at',
] as const;

const WEDDING_OPTIONAL_COLUMN_SET = new Set<string>(WEDDING_OPTIONAL_COLUMNS);

function isSchemaMissingError(error: any) {
    const code = String(error?.code || '');
    const text = `${code} ${error?.message || ''} ${error?.details || ''}`.toLowerCase();
    return (
        code === 'PGRST204' ||
        code === 'PGRST205' ||
        code === '42P01' ||
        code === '42703' ||
        text.includes('schema cache') ||
        text.includes('does not exist') ||
        text.includes('could not find the')
    );
}

async function safePlannerList(query: any, label: string) {
    const result = await query;
    if (result.error) {
        if (isSchemaMissingError(result.error)) {
            console.warn(`Planner load skipped ${label}:`, result.error.message || result.error);
            return [];
        }

        throw result.error;
    }

    return result.data || [];
}

async function safePlannerMaybeSingle(query: any, label: string) {
    const result = await query;
    if (result.error) {
        if (isSchemaMissingError(result.error)) {
            console.warn(`Planner load skipped ${label}:`, result.error.message || result.error);
            return null;
        }

        throw result.error;
    }

    return result.data || null;
}

function getMissingColumnName(error: any) {
    const text = `${error?.message || ''} ${error?.details || ''} ${error?.hint || ''}`;
    const quotedMatch = text.match(/'([^']+)'\s+column/i);
    if (quotedMatch?.[1]) return quotedMatch[1];

    const qualifiedMatch = text.match(/column\s+(?:public\.)?(?:weddings\.)?([a-zA-Z0-9_]+)\s+does not exist/i);
    if (qualifiedMatch?.[1]) return qualifiedMatch[1];

    const unqualifiedMatch = text.match(/column\s+([a-zA-Z0-9_]+)\s+does not exist/i);
    if (unqualifiedMatch?.[1]) return unqualifiedMatch[1];

    return null;
}

async function findWeddingById(db: any, weddingId: string) {
    const omittedColumns = new Set<string>();
    let includeDeletedAtFilter = true;

    for (let attempt = 0; attempt < WEDDING_OPTIONAL_COLUMNS.length + 3; attempt += 1) {
        const selectColumns = [
            ...WEDDING_REQUIRED_COLUMNS,
            ...WEDDING_OPTIONAL_COLUMNS.filter((column) => !omittedColumns.has(column)),
        ].join(', ');

        let query = db
            .from('weddings')
            .select(selectColumns)
            .eq('id', weddingId);

        if (includeDeletedAtFilter && !omittedColumns.has('deleted_at')) {
            query = query.is('deleted_at', null);
        }

        const { data, error } = await query.maybeSingle();
        if (!error) return { wedding: data, error: null };

        if (!isSchemaMissingError(error)) {
            return { wedding: null, error };
        }

        const missingColumn = getMissingColumnName(error);
        if (
            missingColumn &&
            missingColumn !== 'id' &&
            missingColumn !== 'user_id' &&
            !omittedColumns.has(missingColumn)
        ) {
            omittedColumns.add(missingColumn);
            if (missingColumn === 'deleted_at') {
                includeDeletedAtFilter = false;
            }
            console.warn(`Planner wedding lookup retrying without missing weddings.${missingColumn} column.`);
            continue;
        }

        return { wedding: null, error };
    }

    return { wedding: null, error: new Error('Unable to load wedding after retrying optional schema columns.') };
}

export async function GET(req: NextRequest) {
    const auth = await getAuthenticatedRequest(req, 'AUTHENTICATED_DEFAULT');
    if (auth.response) return auth.response;
    const { user } = auth;

    const { searchParams } = new URL(req.url);
    const weddingId = searchParams.get('weddingId');

    if (!weddingId) {
        return NextResponse.json({ error: 'Wedding ID is required', accessRole: 'denied' }, { status: 400 });
    }

    try {
        const db = getSupabaseAdminClient() as any;
        const { wedding, error: weddingError } = await findWeddingById(db, weddingId);

        if (weddingError || !wedding) {
            return NextResponse.json({
                error: weddingError?.message || `Wedding not found for ID: ${weddingId}`,
                code: 'wedding_not_found',
                accessRole: 'denied',
                requestedWeddingId: weddingId,
            }, { status: 404 });
        }

        const resolvedWeddingId = wedding.id;
        const isAdmin = Boolean(user.email_confirmed_at && isKnownAdminEmail(user.email));
        let coordinatorFinance = false;
        let accessRole: PlannerAccessRole = 'denied';

        if (wedding.user_id === user.id || isAdmin) {
            accessRole = 'owner';
        } else if (user.email_confirmed_at && user.email) {
            const { data: collaborator } = await db
                .from('wedding_collaborators')
                .select('*')
                .eq('wedding_id', resolvedWeddingId)
                .eq('email', user.email.trim().toLowerCase())
                .maybeSingle();

            if (collaborator) {
                coordinatorFinance = collaborator.can_manage_finances === true;
                accessRole = collaborator.status === 'accepted' ? collaborator.role : 'pending';
            }
        }

        if (accessRole !== 'owner' && accessRole !== 'partner' && accessRole !== 'coordinator') {
            return NextResponse.json({ accessRole }, { status: 403 });
        }

        const canManageFinances = accessRole !== 'coordinator' || coordinatorFinance;
        // Strip sensitive owner-only billing/token fields for non-owner collaborators
        const safeWedding = accessRole === 'owner'
            ? wedding
            : (() => {
                const copy = { ...wedding };
                delete copy.stripe_payment_intent_id;
                delete copy.stripe_checkout_session_id;
                delete copy.payment_amount;
                delete copy.planner_calendar_token;
                if (!canManageFinances) delete copy.total_budget;
                return copy;
            })();

        const profileUserId = wedding.user_id || user.id;
        // These reads depend on access above, but not on each other's results.
        const [accountProfile, entourageInvitationsForAccess, plannerLists, planUsage, payments] = await Promise.all([
            safePlannerMaybeSingle(
                db
                    .from('user_app_profiles')
                    .select('is_pro, plan_type, payment_status')
                    .eq('user_id', profileUserId)
                    .maybeSingle(),
                'account profile'
            ),

            accessRole === 'owner' || accessRole === 'partner'
                ? (async () => {
                    const fullResult = await db
                        .from('entourage_invitations')
                        .select('id, wedding_id, member_key, name, email, role, message, template_key, card_theme, proposal_title, proposal_hero_image_url, response_details, status, sent_at, responded_at, created_at, updated_at')
                        .eq('wedding_id', resolvedWeddingId)
                        .order('created_at', { ascending: false })
                        .limit(500);
                    if (!fullResult.error) return fullResult.data || [];
                    if (isSchemaMissingError(fullResult.error)) {
                        return safePlannerList(
                            db
                                .from('entourage_invitations')
                                .select('id, wedding_id, member_key, name, email, role, message, template_key, status, sent_at, responded_at, created_at, updated_at')
                                .eq('wedding_id', resolvedWeddingId)
                                .order('created_at', { ascending: false })
                                .limit(500),
                            'entourage invitations'
                        );
                    }
                    throw fullResult.error;
                })()
                : [],

            Promise.all([
                safePlannerList(db.from('planner_tasks').select('*').eq('wedding_id', resolvedWeddingId).order('created_at', { ascending: false }).limit(1000), 'checklist tasks'),
                canManageFinances ? safePlannerList(db.from('planner_budgets').select('*').eq('wedding_id', resolvedWeddingId).order('created_at', { ascending: false }).limit(1000), 'budgets') : [],
                safePlannerList(db.from('planner_vendors').select(canManageFinances ? '*' : 'id, role, name, email, phone').eq('wedding_id', resolvedWeddingId).limit(1000), 'vendors'),
                safePlannerList(db.from('planner_events').select('*').eq('wedding_id', resolvedWeddingId).order('starts_at', { ascending: true }).limit(1000), 'calendar events'),
                safePlannerList(db.from('planner_food_drinks').select('*').eq('wedding_id', resolvedWeddingId).order('created_at', { ascending: false }).limit(1000), 'food and drinks'),
                safePlannerMaybeSingle(db.from('planner_google_calendar_connections').select('connected_at, last_synced_at, google_calendar_id, revoked_at').eq('wedding_id', resolvedWeddingId).eq('user_id', user.id).is('revoked_at', null).maybeSingle(), 'Google calendar connection'),
                safePlannerList(db.from('planner_honeymoon_items').select('*').eq('wedding_id', resolvedWeddingId).order('created_at', { ascending: false }).limit(1000), 'honeymoon items'),
                safePlannerList(db.from('rsvps').select('num_guests, rsvp_status, attendance, plus_one_allowed, plus_one_name, plus_one_rsvp_status').eq('wedding_id', resolvedWeddingId).limit(5000), 'RSVPs'),
            ]),
            getPlannerUsage(db, resolvedWeddingId),
            canManageFinances ? db.from('planner_payment_milestones')
                .select('id, title, amount, due_date, paid_at, planner_vendor_id, planner_budget_id', { count: 'exact' })
                .eq('wedding_id', resolvedWeddingId).order('due_date').limit(5000) : null,
        ]);
        const [tasks, budgets, vendors, events, foodDrinks, googleCalendarConnection, honeymoonItems, rsvps] = plannerLists;

        const confirmedGuests = rsvps
            .filter((rsvp: GuestAttendance) => dashboardRsvpStatus(rsvp) === 'confirmed')
            .reduce((count: number, rsvp: GuestAttendance) => count + guestPartySize(rsvp), 0);

        return NextResponse.json({
            accessRole,
            wedding: safeWedding,
            accountProfile,
            planUsage,
            requestedWeddingId: weddingId,
            resolvedWeddingId,
            tasks,
            canManageFinances,
            milestones: payments?.error || (payments?.count ?? 0) > (payments?.data?.length ?? 0) ? null : payments?.data || [],
            budgets,
            vendors,
            events,
            foodDrinks,
            googleCalendar: googleCalendarConnection ? {
                connected: true,
                connectedAt: googleCalendarConnection.connected_at,
                lastSyncedAt: googleCalendarConnection.last_synced_at,
                calendarId: googleCalendarConnection.google_calendar_id,
            } : { connected: false },
            honeymoonItems,
            confirmedGuests,
            entourageInvitations: entourageInvitationsForAccess,
        });
    } catch (err) {
        console.error('Planner load error:', err);
        const rawMessage = err instanceof Error ? err.message : '';
        const isConfigMissing = rawMessage.includes('Missing Supabase admin configuration');
        const code = isConfigMissing
            ? 'server_config_missing'
            : 'planner_load_failed';

        return NextResponse.json({
            error: isConfigMissing ? 'Server configuration is incomplete.' : 'Unable to load planner data.',
            code,
            accessRole: 'denied',
        }, { status: 500 });
    }
}
