import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { createRateLimitMiddleware, getClientIP, sanitizeWeddingId } from '@/lib/rate-limit';
import { createRsvpAccessToken, getRsvpManageUrl, verifyRsvpAccessToken } from '@/lib/rsvp-access';
import { resolveRsvpWeddingById } from '@/lib/rsvp-wedding';
import { isRsvpDeadlineExpired } from '@/lib/rsvp-deadline';
import { normalizeExternalWebsiteUrl } from '@/lib/url-safety';
import { createElement } from 'react';
import { sendEmail } from '@/lib/email';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store' };
const accepted = () => NextResponse.json({ message: 'If this invitation has an email address, a secure link will be sent there. Otherwise, please contact the couple.' }, { status: 202, headers });

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    const weddingId = sanitizeWeddingId(String(body.weddingId || ''));
    const rsvpId = typeof body.rsvpId === 'string' ? body.rsvpId.slice(0, 100) : '';
    const verifying = body.action === 'verify';
    const ipLimit = await createRateLimitMiddleware(verifying ? 'RSVP_GUEST_SEARCH' : 'RSVP_ACCESS_IP').check(`rsvp-access:${getClientIP(req)}`);
    if (ipLimit.limited) return ipLimit.response;
    if (!weddingId || !rsvpId) return verifying ? NextResponse.json({ error: 'This link is invalid or expired.' }, { status: 403, headers }) : accepted();
    if (!verifying) {
        const guestLimit = await createRateLimitMiddleware('RSVP_ACCESS_GUEST').check(`${weddingId}:${rsvpId}`);
        if (guestLimit.limited) return accepted();
    }
    try {
        const db = getSupabaseAdminClient() as any;
        const { wedding, error: weddingError } = await resolveRsvpWeddingById(
            db,
            weddingId,
            'id, template, motif_color, hero_image, couple_photo, rsvp_deadline, rsvp_search_guest_list, rsvp_events, rsvp_allow_plus_ones, rsvp_allow_children, bride_name, groom_name, external_website_url'
        );
        if (weddingError) throw weddingError;
        if (!wedding) return verifying ? NextResponse.json({ error: 'This link is invalid or expired.' }, { status: 403, headers }) : accepted();
        if (isRsvpDeadlineExpired(wedding.rsvp_deadline)) {
            return verifying
                ? NextResponse.json({ error: 'RSVPs for this wedding are closed. Please contact the couple directly.', code: 'rsvp_closed' }, { status: 403, headers })
                : accepted();
        }
        const { data: guest, error } = await db.from('rsvps').select('*').eq('id', rsvpId).eq('wedding_id', weddingId).maybeSingle();
        if (error) throw error;
        if (verifying) {
            if (!guest || !verifyRsvpAccessToken(body.token, weddingId, rsvpId, guest.guest_email || '')) return NextResponse.json({ error: 'This link is invalid or expired. Request a new link from the invitation.' }, { status: 403, headers });
            return NextResponse.json({ wedding, guest: {
                id: guest.id, guestName: guest.guest_name, guestEmail: guest.guest_email,
                attendance: guest.attendance, numGuests: guest.num_guests,
                invitedGuestCount: guest.invited_guest_count ?? Math.max(1, guest.num_guests || 1, guest.plus_one_allowed ? 2 : 1),
                plusOneAllowed: guest.plus_one_allowed, plusOneName: guest.plus_one_names || guest.plus_one_name || '',
                childrenCount: guest.children_count || 0, mealPreference: guest.meal_preference || '',
                dietaryDetails: guest.dietary_details || '', message: guest.message || '', songRequest: guest.song_request || '',
                householdName: guest.household_name || '', householdMembers: guest.household_members || [], eventResponses: guest.event_responses || [],
            } }, { headers });
        }
        if (guest?.guest_email) {
            const token = createRsvpAccessToken(weddingId, rsvpId, guest.guest_email);
            const url = getRsvpManageUrl(weddingId, rsvpId, token);
            const heroUrl = typeof wedding.hero_image === 'string' ? normalizeExternalWebsiteUrl(wedding.hero_image) : null;
            const coupleNames = [wedding.bride_name, wedding.groom_name].filter(Boolean).join(' & ') || 'Your Wedding Invitation';
            const result = await sendEmail({
                to: guest.guest_email,
                tracking: { key: `rsvp-access:${weddingId}:${rsvpId}:${Math.floor(Date.now() / 600000)}` },
                subject: `Your secure RSVP link — ${coupleNames}`,
                react: createElement(
                    'div',
                    { style: { fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif', maxWidth: '560px', margin: '0 auto', padding: '24px 16px', color: '#3A2A2D' } },
                    heroUrl
                        ? createElement('img', {
                              src: heroUrl,
                              alt: coupleNames,
                              style: { display: 'block', width: '100%', maxWidth: '528px', height: 'auto', maxHeight: '280px', objectFit: 'cover', borderRadius: '16px', marginBottom: '20px' },
                          })
                        : null,
                    createElement('p', { style: { fontSize: '12px', fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: '#D16C78', margin: '0 0 8px' } }, coupleNames),
                    createElement('h1', { style: { fontFamily: 'Georgia, serif', fontSize: '26px', margin: '0 0 12px' } }, 'Manage your RSVP'),
                    createElement('p', { style: { fontSize: '15px', lineHeight: '1.6', color: '#6B5E62', margin: '0 0 20px' } }, 'Use this private link to view or update your RSVP. It expires in 30 minutes. Please do not share it.'),
                    createElement('a', {
                        href: url,
                        style: { display: 'inline-block', backgroundColor: '#D16C78', color: '#ffffff', textDecoration: 'none', padding: '12px 22px', borderRadius: '999px', fontWeight: 700, fontSize: '14px' },
                    }, 'Manage my RSVP')
                ),
            });
            if (!result.success) console.error('RSVP access email delivery failed');
        }
        return accepted();
    } catch {
        console.error('RSVP access request failed');
        return verifying ? NextResponse.json({ error: 'Unable to verify this link. Please try again.' }, { status: 503, headers }) : accepted();
    }
}
