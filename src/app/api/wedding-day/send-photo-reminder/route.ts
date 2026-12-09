import { getFreePlanLimits } from '@/lib/monetization-server';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { sendEmail } from '@/lib/email';
import { getPhotoReminderEmailHtml } from '@/lib/photo-reminder-email';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { getPublicAppUrl } from '@/lib/site-url';
import { getWeddingPublicUrl } from '@/lib/wedding-slugs';
import { createRateLimitMiddleware, sanitizeWeddingId } from '@/lib/rate-limit';
import { isKnownAdminEmail } from '@/lib/admin';
import { isGuestAttending } from '@/lib/guest-counts';
import { hasPlannerProAccess } from '@/lib/planner-limits';
import { getWeddingAccess } from '@/lib/wedding-access';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const AUTOMATION_TYPE = 'photo_upload_reminder';

function normalizeEmail(value: unknown) {
    return String(value || '').trim().toLowerCase();
}

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    const weddingId = sanitizeWeddingId(String(body.weddingId || ''));
    if (!weddingId) return NextResponse.json({ error: 'Wedding ID is required.' }, { status: 400 });

    try {
        const { user, error } = await getRequestUser(req);
        if (!user) return NextResponse.json({ error: error || 'Unauthorized' }, { status: 401 });

        const rateLimit = createRateLimitMiddleware('EMAIL_RESEND');
        const limited = await rateLimit.check(`photo-reminder:${user.id}:${weddingId}`);
        if (limited.limited) return limited.response;

        const db = getSupabaseAdminClient() as any;
        const FREE_PLAN_LIMITS = await getFreePlanLimits();
        let access;
        try {
            access = await getWeddingAccess(db, user, weddingId, {
                select: 'id, user_id, bride_name, groom_name, wedding_date, public_slug, custom_domain, planner_only, is_premium, payment_status',
                collaboratorRoles: ['partner', 'coordinator'],
            });
        } catch (accessError: any) {
            const code = String(accessError?.code || '');
            if (code !== '42703' && code !== 'PGRST204') throw accessError;
            access = await getWeddingAccess(db, user, weddingId, {
                select: 'id, user_id, bride_name, groom_name, wedding_date, public_slug, custom_domain, is_premium, payment_status',
                collaboratorRoles: ['partner', 'coordinator'],
            });
        }

        if (!access.wedding) return NextResponse.json({ error: 'Wedding not found.' }, { status: 404 });
        if (!access.canManage) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        if (access.wedding.planner_only) {
            return NextResponse.json(
                { error: 'Guest photo portal reminders are only available for QuickWeds-hosted wedding websites.' },
                { status: 409 }
            );
        }

        const { data: daySettings, error: daySettingsError } = await db
            .from('wedding_day_settings')
            .select('photo_upload_enabled')
            .eq('wedding_id', weddingId)
            .maybeSingle();
        if (
            daySettingsError &&
            daySettingsError.code !== '42P01' &&
            daySettingsError.code !== 'PGRST205' &&
            !String(daySettingsError.message || '').includes('wedding_day_settings')
        ) {
            throw daySettingsError;
        }
        if (daySettings?.photo_upload_enabled === false) {
            return NextResponse.json(
                { error: 'Guest photo uploads are currently paused. Re-enable uploads before sending photo reminders.' },
                { status: 409 }
            );
        }

        const { data: ownerProfile, error: profileError } = await db.from('user_app_profiles').select('is_pro,payment_status').eq('user_id', access.wedding.user_id).maybeSingle();
        if (profileError) throw profileError;
        const pro = hasPlannerProAccess({
            isAdmin: Boolean(user.email_confirmed_at && isKnownAdminEmail(user.email)),
            wedding: access.wedding,
            accountProfile: ownerProfile,
        });
        const { data: rsvps, error: rsvpError } = await db
            .from('rsvps')
            .select('id, guest_name, guest_email, rsvp_status, attendance')
            .eq('wedding_id', weddingId)
            .not('guest_email', 'is', null);

        if (rsvpError) throw rsvpError;

        const recipientsByEmail = new Map<string, any>();
        for (const rsvp of rsvps || []) {
            const email = normalizeEmail(rsvp.guest_email);
            if (!email || !isGuestAttending(rsvp) || recipientsByEmail.has(email)) continue;
            recipientsByEmail.set(email, rsvp);
        }

        const emails = Array.from(recipientsByEmail.keys());
        if (emails.length === 0) {
            return NextResponse.json({ sent: 0, skipped: 0, failed: 0, message: 'No confirmed guests with email addresses were found.' });
        }

        const [{ data: existingLogs, error: logsError }, { data: sharingCodes }] = await Promise.all([
            db
                .from('automation_logs')
                .select('id,target_email,status')
                .eq('wedding_id', weddingId)
                .eq('automation_type', AUTOMATION_TYPE)
                .in('target_email', emails),
            db
                .from('photo_sharing_codes')
                .select('code, expires_at')
                .eq('wedding_id', weddingId)
                .eq('is_active', true)
                .order('created_at', { ascending: false })
                .limit(5),
        ]);

        if (logsError) throw logsError;

        const activeCode = (sharingCodes || []).find(
            (row: any) => row?.code && (!row.expires_at || new Date(row.expires_at).getTime() > Date.now())
        )?.code;
        const alreadySent = new Set((existingLogs || []).filter((log: any) => log.status === 'sent').map((log: any) => normalizeEmail(log.target_email)));
        const baseUrl = getPublicAppUrl();
        const publicUrl = getWeddingPublicUrl(baseUrl, access.wedding);
        const baseUploadUrl = `${publicUrl.replace(/\/+$/, '')}/photos`;
        const uploadUrl = activeCode ? `${baseUploadUrl}?code=${encodeURIComponent(activeCode)}` : baseUploadUrl;
        const coupleName = [access.wedding.bride_name, access.wedding.groom_name].filter(Boolean).join(' & ') || 'the couple';

        let sent = 0;
        let skipped = 0;
        let failed = 0;
        const failures: string[] = [];

        for (const email of emails) {
            const rsvp = recipientsByEmail.get(email);
            if (alreadySent.has(email)) {
                skipped += 1;
                continue;
            }

            const result = await sendEmail({
                to: email,
                tracking: { key: `photo-reminder:${weddingId}:${email}`, weddingId, quotaLimit: pro ? null : FREE_PLAN_LIMITS.userTriggeredEmails, recoverable:true, guard:{table:'rsvps',id:rsvp.id,emailField:'guest_email'} },
                subject: `Share your photos from ${coupleName}'s wedding`,
                html: getPhotoReminderEmailHtml({
                    guestName: rsvp.guest_name,
                    coupleName,
                    photoUploadUrl: uploadUrl,
                    weddingDate: access.wedding.wedding_date,
                }),
            });

            const status = result.success ? 'sent' : 'failed';
            const logPayload = {
                wedding_id: weddingId,
                automation_type: AUTOMATION_TYPE,
                target_email: email,
                target_rsvp_id: rsvp.id,
                status,
                metadata: {
                    resend_id: result.success ? result.id || null : null,
                    error: result.success ? null : result.error || 'Email send failed',
                    sent_by: user.id,
                },
            };
            const previous = (existingLogs || []).find((log: any) => normalizeEmail(log.target_email) === email);
            const { error: insertError } = previous
                ? await db.from('automation_logs').update(logPayload).eq('id', previous.id).eq('wedding_id', weddingId)
                : await db.from('automation_logs').insert(logPayload);
            if (insertError) throw insertError;

            if (result.success) {
                sent += 1;
            } else {
                failed += 1;
                failures.push(`${email}: ${result.error || 'Email send failed'}`);
            }
        }

        return NextResponse.json({ sent, skipped, failed, failures });
    } catch (err) {
        console.error('Send photo reminder error:', err);
        return NextResponse.json({ error: 'Unable to send photo reminders.' }, { status: 500 });
    }
}
