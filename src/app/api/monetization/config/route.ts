import { NextResponse } from 'next/server';
import { getMonetization } from '@/lib/monetization-server';
export const dynamic = 'force-dynamic';
export async function GET() {
    try { return NextResponse.json(await getMonetization(), { headers: { 'Cache-Control': 'no-store' } }); }
    catch { return NextResponse.json({ error: 'Plan settings are unavailable.' }, { status: 503 }); }
}
