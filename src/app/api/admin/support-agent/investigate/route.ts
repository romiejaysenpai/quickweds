import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { isKnownAdminEmail } from '@/lib/admin';
import { createRateLimitMiddleware } from '@/lib/rate-limit';
import { runSupportInvestigation } from '@/lib/support-agent';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
    const { user, error } = await getRequestUser(req);
    if (!user) return NextResponse.json({ error }, { status: 401 });
    if (!user.email_confirmed_at || !isKnownAdminEmail(user.email)) {
        return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });
    }
    const rateLimit = createRateLimitMiddleware('ADMIN_ACTION');
    const limited = await rateLimit.check(`admin-support-investigate:${user.id}`);
    if (limited.limited) return limited.response;

    try {
        const body = await req.json().catch(() => ({}));
        const ticketId = String(body.ticketId || '').trim();

        if (!ticketId) {
            return NextResponse.json({ error: 'Missing ticketId.' }, { status: 400 });
        }

        const investigation = await runSupportInvestigation(ticketId, user.email || user.id);

        return NextResponse.json({
            success: true,
            investigation,
        });
    } catch (err) {
        console.error('Support ticket investigation error:', err);
        return NextResponse.json({ error: 'Unable to investigate ticket.' }, { status: 500 });
    }
}
