import { NextRequest, NextResponse } from 'next/server';
import { createRateLimitMiddleware, getClientIP, sanitizeEmail } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const AUTH_ACTIONS = new Set(['login', 'signup', 'password-reset']);

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '');
    const email = sanitizeEmail(String(body.email || ''));

    if (!AUTH_ACTIONS.has(action)) {
        return NextResponse.json({ error: 'Invalid auth action.' }, { status: 400 });
    }

    const ip = getClientIP(req);
    const bucket = action === 'signup' ? 'SIGNUP' : 'LOGIN';
    const limiter = createRateLimitMiddleware(bucket);

    // Enforce both an IP-only cap (stops password spraying across emails) and an IP+email cap
    const ipLimited = await limiter.check(`${ip}:${action}:ip`);
    if (ipLimited.limited) return ipLimited.response;

    if (email) {
        const emailLimited = await limiter.check(`${ip}:${email}:${action}`);
        if (emailLimited.limited) return emailLimited.response;
        return NextResponse.json({ success: true }, { headers: emailLimited.headers });
    }

    return NextResponse.json({ success: true }, { headers: ipLimited.headers });
}
