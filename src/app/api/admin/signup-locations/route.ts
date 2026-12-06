import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getRequestUser } from '@/lib/api-auth';
import { isKnownAdminEmail } from '@/lib/admin';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { createRateLimitMiddleware } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const noStoreHeaders = { 'Cache-Control': 'private, no-store' };

export async function GET(req: NextRequest) {
    try {
        const { user, error: authError } = await getRequestUser(req);
        if (!user) {
            return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401, headers: noStoreHeaders });
        }
        if (!user.email_confirmed_at || !isKnownAdminEmail(user.email)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: noStoreHeaders });
        }

        const rawMonths = req.nextUrl.searchParams.get('months');
        const months = rawMonths === null ? 12 : Number(rawMonths);
        if ((rawMonths !== null && !/^\d{1,2}$/.test(rawMonths)) || !Number.isInteger(months) || months < 1 || months > 24) {
            return NextResponse.json({ error: 'Months must be an integer from 1 to 24.' }, { status: 400, headers: noStoreHeaders });
        }

        const rateLimit = createRateLimitMiddleware('ADMIN_ACTION');
        const limited = await rateLimit.check(`admin-signup-locations:${user.id}`);
        if (limited.limited) {
            const response = limited.response || NextResponse.json(
                { error: 'Too many requests. Please try again later.' },
                { status: 429, headers: noStoreHeaders }
            );
            response.headers.set('Cache-Control', 'private, no-store');
            return response;
        }

        const db = getSupabaseAdminClient() as SupabaseClient;
        const { data, error } = await db.rpc('signup_country_report', { p_months: months });
        if (error) {
            console.error('Signup location report query failed:', { code: error.code });
            return NextResponse.json({ error: 'Unable to load signup locations.' }, { status: 500, headers: noStoreHeaders });
        }

        return NextResponse.json(
            { rows: data || [], months, source: 'self_reported', monthTimezone: 'UTC' },
            { headers: { ...limited.headers, ...noStoreHeaders } }
        );
    } catch {
        return NextResponse.json({ error: 'Unable to load signup locations.' }, { status: 500, headers: noStoreHeaders });
    }
}
