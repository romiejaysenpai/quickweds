import { createHmac } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';
import { getWeddingAccess } from '@/lib/wedding-access';
import { resolvePublicWeddingById } from '@/lib/public-wedding-lookup';
import { createRateLimitMiddleware, getClientIP, sanitizeInput, sanitizeWeddingId } from '@/lib/rate-limit';
import { z } from 'zod';

function hashVisitorSession(weddingId: string, clientIP: string) {
    const secret = process.env.ANALYTICS_HASH_SECRET
        || process.env.RSVP_ACCESS_SECRET
        || process.env.SUPABASE_SERVICE_ROLE_KEY
        || 'quickweds-analytics-fallback';
    return `anon-${createHmac('sha256', secret).update(`${weddingId}:${clientIP}`).digest('hex').slice(0, 16)}`;
}

// Validation schema for analytics events (supports both 8-char and 36-char UUID wedding IDs)
const analyticsEventSchema = z.object({
    weddingId: z.string().min(4).max(64),
    eventType: z.enum(['visit', 'qr_scan', 'rsvp_submitted', 'share_copy', 'share_whatsapp', 'share_email', 'share_sms', 'gallery_view', 'video_play']),
    source: z.string().max(50).optional(),
    metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
    sessionId: z.string().max(100).optional(),
});

/**
 * POST /api/analytics/track
 * Secure endpoint for tracking wedding analytics events
 * CRITICAL FIX #1: Added IP-based rate limiting and input sanitization
 */
export async function POST(req: NextRequest) {
    // Rate limit by IP address
    const clientIP = getClientIP(req);
    const rateLimit = createRateLimitMiddleware('ANALYTICS_TRACK');
    const rateLimitResult = await rateLimit.check(clientIP);

    if (rateLimitResult.limited) {
        return rateLimitResult.response;
    }

    try {
        const body = await req.json();

        // Validate request body
        const validation = analyticsEventSchema.safeParse(body);
        if (!validation.success) {
            return NextResponse.json(
                { error: 'Invalid request data', details: validation.error.issues },
                { status: 400 }
            );
        }

        const { weddingId, eventType, source, metadata, sessionId } = validation.data;

        // Additional sanitization
        const sanitizedWeddingId = sanitizeWeddingId(weddingId);
        if (!sanitizedWeddingId) {
            return NextResponse.json({ error: 'Invalid wedding ID' }, { status: 400 });
        }

        // Sanitize metadata
        const sanitizedMetadata: Record<string, unknown> = {};
        if (metadata) {
            for (const [key, value] of Object.entries(metadata)) {
                const sanitizedKey = sanitizeInput(key, { maxLength: 50 });
                if (!sanitizedKey) continue;

                if (typeof value === 'string') {
                    sanitizedMetadata[sanitizedKey] = sanitizeInput(value, { maxLength: 200 });
                } else if (typeof value === 'number' || typeof value === 'boolean') {
                    sanitizedMetadata[sanitizedKey] = value;
                }
            }
        }

        // Get referrer from headers if not provided
        const referrer = req.headers.get('referer') || null;
        const sanitizedReferrer = referrer ? sanitizeInput(referrer, { maxLength: 500 }) : null;

        const supabase = getSupabaseAdminClient() as any;

        // Verify the target wedding exists and is not deleted before recording public events
        const { wedding: publicWedding, error: weddingLookupError } = await resolvePublicWeddingById(supabase, sanitizedWeddingId, 'id');
        if (weddingLookupError) {
            console.error('Analytics wedding lookup error:', weddingLookupError);
            return NextResponse.json({ error: 'Failed to track event' }, { status: 500 });
        }
        if (!publicWedding) {
            return NextResponse.json({ error: 'Wedding not found' }, { status: 404 });
        }

        // Insert analytics event
        const { error: insertError } = await supabase.from('wedding_analytics_events').insert({
            wedding_id: sanitizedWeddingId,
            event_type: eventType,
            source: source ? sanitizeInput(source, { maxLength: 50 }) : 'direct',
            session_id: sessionId
                ? sanitizeInput(sessionId, { maxLength: 100 })
                : hashVisitorSession(sanitizedWeddingId, clientIP),
            referrer: sanitizedReferrer,
            metadata: sanitizedMetadata,
        });

        if (insertError) {
            console.error('Analytics insert error:', insertError);
            return NextResponse.json({ error: 'Failed to track event' }, { status: 500 });
        }

        return NextResponse.json({ success: true }, { headers: rateLimitResult.headers });
    } catch (error) {
        console.error('Analytics tracking error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

/**
 * GET /api/analytics/track
 * Get analytics summary for a wedding
 */
export async function GET(req: NextRequest) {
    try {
        const auth = await getAuthenticatedRequest(req, 'AUTHENTICATED_DEFAULT');
        if (auth.response) return auth.response;
        const { user } = auth;

        const { searchParams } = new URL(req.url);
        const weddingId = searchParams.get('weddingId');

        if (!weddingId) {
            return NextResponse.json({ error: 'weddingId is required' }, { status: 400 });
        }

        const sanitizedWeddingId = sanitizeWeddingId(weddingId);
        if (!sanitizedWeddingId) {
            return NextResponse.json({ error: 'Invalid wedding ID' }, { status: 400 });
        }

        const supabase = getSupabaseAdminClient() as any;
        const access = await getWeddingAccess(supabase, user, sanitizedWeddingId, {
            select: 'id, user_id',
            collaboratorRoles: ['partner', 'coordinator'],
        });

        if (!access.wedding) {
            return NextResponse.json({ error: 'Wedding not found' }, { status: 404 });
        }
        if (!access.canManage) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        // Get analytics summary (bounded up to 10,000 events)
        const { data: events, error: eventsError } = await supabase
            .from('wedding_analytics_events')
            .select('id, event_type, source, session_id, referrer, metadata, created_at')
            .eq('wedding_id', sanitizedWeddingId)
            .order('created_at', { ascending: false })
            .limit(10000);

        if (eventsError) {
            console.error('Analytics fetch error:', eventsError);
            return NextResponse.json({ error: 'Failed to fetch analytics' }, { status: 500 });
        }

        // Calculate summary and strip session_id before returning recentEvents
        const visitEvents = events?.filter((e: any) => e.event_type === 'visit') || [];
        const uniqueVisitors = new Set(visitEvents.map((e: any) => e.session_id).filter(Boolean)).size;

        const summary = {
            totalEvents: events?.length || 0,
            totalVisits: visitEvents.length,
            uniqueVisitors,
            qrScans: events?.filter((e: any) => e.event_type === 'qr_scan').length || 0,
            rsvpSubmissions: events?.filter((e: any) => e.event_type === 'rsvp_submitted').length || 0,
            shareActions: events?.filter((e: any) => e.event_type?.startsWith('share_')).length || 0,
            sourceBreakdown: calculateSourceBreakdown(events || []),
            recentEvents: (events || []).slice(0, 50).map(({ session_id: _sid, ...rest }: any) => rest),
        };

        return NextResponse.json(summary, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch (error) {
        console.error('Analytics GET error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

function calculateSourceBreakdown(events: Array<{ source?: string }>) {
    const counts: Record<string, number> = {};
    events.forEach(event => {
        const source = event.source || 'direct';
        counts[source] = (counts[source] || 0) + 1;
    });
    return Object.entries(counts)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value);
}
