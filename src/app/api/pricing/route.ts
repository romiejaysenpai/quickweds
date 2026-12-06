import { NextRequest, NextResponse } from 'next/server';
import { getVisitorCurrency } from '@/lib/pro-pricing';
import { getPriceQuote } from '@/lib/pro-pricing-server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    const headers = { 'Cache-Control': 'private, no-store' };
    try {
        const currency = getVisitorCurrency(req.headers.get('x-vercel-ip-country'), req.nextUrl.searchParams.get('currency'));
        return NextResponse.json(await getPriceQuote(currency), { headers });
    } catch {
        return NextResponse.json({ error: 'Pricing is unavailable. Please try again.' }, { status: 503, headers });
    }
}
