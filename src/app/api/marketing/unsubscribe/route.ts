import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createRateLimitMiddleware, getClientIP } from '@/lib/rate-limit';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';

export const dynamic = 'force-dynamic';

const TOKEN_PATTERN = /^[a-zA-Z0-9_-]{16,128}$/;

function escapeHtml(value: string) {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function html(message: string, detail: string, status = 200, extraHtml = '') {
    return new NextResponse(`<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex,nofollow" />
    <title>QuickWeds Email Preferences</title>
</head>
<body style="margin:0; font-family: Arial, sans-serif; background:#fff8f4; color:#3a2a2d;">
    <main style="max-width:560px; margin:80px auto; padding:36px; background:#fff; border-radius:24px; box-shadow:0 18px 38px rgba(209,108,120,0.14);">
        <p style="margin:0 0 10px; color:#d16c78; font-size:12px; font-weight:800; letter-spacing:.14em; text-transform:uppercase;">QuickWeds</p>
        <h1 style="margin:0 0 14px; font-size:28px; line-height:1.2;">${escapeHtml(message)}</h1>
        <p style="margin:0; font-size:16px; line-height:1.7; color:#7a5a61;">${escapeHtml(detail)}</p>
        ${extraHtml}
    </main>
</body>
</html>`, {
        status,
        headers: {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store',
        },
    });
}

async function findSubscriberByToken(token: string) {
    const db = getSupabaseAdminClient() as any;
    const { data, error } = await db
        .from('marketing_nurture_subscribers')
        .select('status')
        .eq('unsubscribe_token', token)
        .maybeSingle();

    if (error) throw error;
    return data as { status?: string } | null;
}

async function unsubscribeByToken(token: string) {
    const db = getSupabaseAdminClient() as any;
    const { data, error } = await db
        .from('marketing_nurture_subscribers')
        .update({
            status: 'unsubscribed',
            unsubscribed_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        })
        .eq('unsubscribe_token', token)
        .select('email')
        .maybeSingle();

    if (error) throw error;
    return data;
}

async function extractTokenFromRequest(req: NextRequest): Promise<string> {
    const queryToken = new URL(req.url).searchParams.get('token')?.trim();
    if (queryToken) return queryToken;

    const contentType = (req.headers.get('content-type') || '').toLowerCase();
    try {
        if (contentType.includes('application/json')) {
            const body = await req.json();
            if (typeof body?.token === 'string') return body.token.trim();
        } else if (
            contentType.includes('application/x-www-form-urlencoded') ||
            contentType.includes('multipart/form-data')
        ) {
            const formData = await req.formData();
            const formToken = formData.get('token');
            if (typeof formToken === 'string') return formToken.trim();
        } else {
            const rawText = await req.text();
            if (rawText) {
                const params = new URLSearchParams(rawText);
                const parsedToken = params.get('token')?.trim();
                if (parsedToken) return parsedToken;
            }
        }
    } catch {
        // Ignore body parse errors if token is missing
    }

    return '';
}

// GET only renders a confirmation button so email link scanners cannot unsubscribe users automatically.
export async function GET(req: NextRequest) {
    const limited = await createRateLimitMiddleware('DEFAULT').check(`marketing-unsub-get:${getClientIP(req)}`);
    if (limited.limited) {
        return html('Too many requests', 'Please wait a moment before trying again.', 429);
    }

    const token = new URL(req.url).searchParams.get('token')?.trim() || '';
    if (!token || !TOKEN_PATTERN.test(token)) {
        return html('Invalid unsubscribe link', 'The unsubscribe link is incomplete or invalid.', 400);
    }

    try {
        const subscriber = await findSubscriberByToken(token);
        if (!subscriber) {
            return html('Link not found', 'This unsubscribe link may have already been removed or replaced.', 404);
        }
        if (subscriber.status === 'unsubscribed') {
            return html('Already unsubscribed', 'You are already unsubscribed from QuickWeds marketing nurture emails.');
        }

        const formHtml = `
        <form method="POST" action="/api/marketing/unsubscribe" style="margin-top:24px;">
            <input type="hidden" name="token" value="${escapeHtml(token)}" />
            <input type="hidden" name="format" value="html" />
            <button type="submit" style="border:0; border-radius:12px; background:#d16c78; color:#fff; padding:13px 22px; font-weight:700; font-size:15px; cursor:pointer;">Confirm Unsubscribe</button>
        </form>`;

        return html(
            'Unsubscribe from planning tips?',
            'Click the button below to stop receiving QuickWeds marketing nurture emails. Transactional account and RSVP emails are not affected.',
            200,
            formHtml
        );
    } catch {
        return html('We could not load your preferences', 'Please contact QuickWeds support and we will help right away.', 500);
    }
}

// POST supports RFC 8058 One-Click Unsubscribe and the confirmation form above.
export async function POST(req: NextRequest) {
    const limited = await createRateLimitMiddleware('DEFAULT').check(`marketing-unsub-post:${getClientIP(req)}`);
    if (limited.limited) return limited.response;

    const wantsHtml = (req.headers.get('accept') || '').includes('text/html') && !(req.headers.get('content-type') || '').includes('application/json');
    const token = await extractTokenFromRequest(req);
    if (!token || !TOKEN_PATTERN.test(token)) {
        return wantsHtml
            ? html('Invalid unsubscribe request', 'The unsubscribe token is missing or invalid.', 400)
            : NextResponse.json({ error: 'Missing or invalid unsubscribe token' }, { status: 400 });
    }

    try {
        const data = await unsubscribeByToken(token);
        if (!data) {
            return wantsHtml
                ? html('Link not found', 'This unsubscribe link may have already been removed or replaced.', 404)
                : NextResponse.json({ error: 'Unsubscribe link not found' }, { status: 404 });
        }

        return wantsHtml
            ? html('You are unsubscribed', 'You will no longer receive QuickWeds marketing nurture emails.')
            : NextResponse.json({ success: true, status: 'unsubscribed' }, { status: 200 });
    } catch {
        return wantsHtml
            ? html('We could not update your preferences', 'Please contact QuickWeds support and we will help right away.', 500)
            : NextResponse.json({ error: 'Unable to update preferences' }, { status: 500 });
    }
}
