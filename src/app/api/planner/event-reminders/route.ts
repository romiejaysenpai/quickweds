import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { sendEmail } from '@/lib/email';
import { getPublicAppUrl } from '@/lib/site-url';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function escapeHtml(value: string | null | undefined) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function safeBearerMatch(authHeader: string | null, secret: string): boolean {
    if (!authHeader || !secret) return false;
    const expected = `Bearer ${secret}`;
    const hashA = crypto.createHash('sha256').update(authHeader).digest();
    const hashB = crypto.createHash('sha256').update(expected).digest();
    return crypto.timingSafeEqual(hashA, hashB);
}

function reminderHtml(rawInput: {
    title: string;
    couple: string;
    startsAt: string;
    location?: string | null;
    notes?: string | null;
    plannerUrl: string;
}) {
    const input = {
        title: escapeHtml(rawInput.title),
        couple: escapeHtml(rawInput.couple),
        startsAt: escapeHtml(rawInput.startsAt),
        location: rawInput.location ? escapeHtml(rawInput.location) : '',
        notes: rawInput.notes ? escapeHtml(rawInput.notes) : '',
        plannerUrl: escapeHtml(rawInput.plannerUrl),
    };
    return `
        <div style="font-family: Georgia, serif; background:#fff8f4; padding:32px; color:#3a2a2d;">
            <div style="max-width:620px; margin:0 auto; background:#fff; border-radius:28px; padding:32px; border:1px solid rgba(209,108,120,.18);">
                <p style="margin:0 0 10px; text-transform:uppercase; letter-spacing:.2em; color:#d16c78; font-size:11px; font-weight:700;">QuickWeds Planner Reminder</p>
                <h1 style="margin:0 0 16px; color:#3a2a2d;">${input.title}</h1>
                <p style="font-size:16px; line-height:1.7;">Upcoming schedule for ${input.couple}.</p>
                <div style="background:#fff8f4; border-radius:18px; padding:18px; margin:20px 0;">
                    <p style="margin:0 0 8px;"><strong>When:</strong> ${input.startsAt}</p>
                    ${input.location ? `<p style="margin:0 0 8px;"><strong>Where:</strong> ${input.location}</p>` : ''}
                    ${input.notes ? `<p style="margin:0;"><strong>Notes:</strong> ${input.notes}</p>` : ''}
                </div>
                <a href="${input.plannerUrl}" style="display:inline-block; background:#d16c78; color:#fff; padding:14px 22px; border-radius:14px; text-decoration:none; font-weight:700;">Open Planner</a>
            </div>
        </div>
    `;
}

export async function GET(req: Request) {
    const authHeader = req.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET?.trim() || '';
    if (cronSecret ? !safeBearerMatch(authHeader, cronSecret) : process.env.NODE_ENV !== 'development') {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = getSupabaseAdminClient() as any;
    const now = new Date();
    const horizon = new Date(now.getTime() + 31 * 24 * 60 * 60 * 1000);

    const { data: events, error } = await db
        .from('planner_events')
        .select('*, weddings!inner(id, user_id, bride_name, groom_name, deleted_at)')
        .is('weddings.deleted_at', null)
        .is('reminder_sent_at', null)
        .gte('starts_at', now.toISOString())
        .lte('starts_at', horizon.toISOString())
        .order('starts_at', { ascending: true })
        .limit(100);

    if (error) {
        console.error('Planner event reminders query failed:', error);
        return NextResponse.json({ error: 'Unable to load planner reminders.' }, { status: 500 });
    }

    const dueEvents = (events || []).filter((event: any) => {
        if (!event.weddings || event.weddings.deleted_at) return false;
        const reminderMinutes = Number(event.reminder_minutes ?? 1440);
        const remindAt = new Date(new Date(event.starts_at).getTime() - reminderMinutes * 60 * 1000);
        return remindAt <= now;
    });

    const ownerEmailCache = new Map<string, string | null>();
    const results: Array<{ id: string; title: string; email: boolean }> = [];
    const errors: Array<{ id: string; error: string }> = [];

    for (const event of dueEvents) {
        try {
            const wedding = event.weddings;
            if (!wedding?.user_id || wedding.deleted_at) continue;

            let ownerEmail = ownerEmailCache.get(wedding.user_id);
            if (ownerEmail === undefined) {
                const { data: owner } = await db.auth.admin.getUserById(wedding.user_id);
                const resolvedOwnerEmail: string | null = owner?.user?.email ?? null;
                ownerEmailCache.set(wedding.user_id, resolvedOwnerEmail);
                ownerEmail = resolvedOwnerEmail;
            }

            const couple = `${wedding.bride_name || 'Your'} & ${wedding.groom_name || 'Wedding'}`;
            const plannerUrl = `${getPublicAppUrl()}/dashboard/${wedding.id}/planner?tab=calendar`;
            const startsAt = `${new Date(event.starts_at).toLocaleString('en-US', {
                dateStyle: 'medium',
                timeStyle: 'short',
                timeZone: 'UTC',
            })} UTC`;

            if (ownerEmail) {
                const delivery = await sendEmail({
                    to: ownerEmail,
                    tracking: { key: `planner-reminder:${event.id}:${event.starts_at}`, weddingId: wedding.id },
                    subject: `QuickWeds reminder: ${event.title}`,
                    html: reminderHtml({
                        title: event.title,
                        couple,
                        startsAt,
                        location: event.location,
                        notes: event.notes,
                        plannerUrl,
                    }),
                });
                if (!delivery.success) {
                    errors.push({ id: String(event.id), error: 'Failed to deliver reminder email' });
                    continue;
                }
            }

            const { error: notificationError } = await db.from('user_notifications').upsert({
                delivery_key: `planner-reminder:${event.id}:${event.starts_at}`,
                user_id: wedding.user_id,
                wedding_id: wedding.id,
                title: `Upcoming schedule: ${event.title}`,
                message: `${startsAt}${event.location ? ` at ${event.location}` : ''}`,
                type: 'info',
                link: `/dashboard/${wedding.id}/planner?tab=calendar`,
            }, { onConflict: 'delivery_key' });
            if (notificationError) throw notificationError;

            const { error: markerError } = await db
                .from('planner_events')
                .update({ reminder_sent_at: new Date().toISOString() })
                .eq('id', event.id);
            if (markerError) throw markerError;

            results.push({ id: event.id, title: event.title, email: Boolean(ownerEmail) });
        } catch (eventErr) {
            console.error('Planner event reminder failed for event:', event.id, eventErr);
            errors.push({ id: String(event.id), error: 'Failed to process reminder' });
        }
    }

    return NextResponse.json({ success: errors.length === 0, sent: results.length, failed: errors.length, results });
}
