import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';
import { isKnownAdminEmail } from '@/lib/admin';

/**
 * GET /api/auth/check-admin
 * Server-authoritative admin check. Do not leak configured admin emails.
 */
export async function GET(req: NextRequest) {
    try {
        const auth = await getAuthenticatedRequest(req, 'AUTHENTICATED_DEFAULT');
        if (auth.response) {
            return NextResponse.json({ isAdmin: false }, { status: auth.response.status, headers: { 'Cache-Control': 'private, no-store' } });
        }

        const { user } = auth;
        const isVerifiedAdmin = Boolean(user?.email && user.email_confirmed_at && isKnownAdminEmail(user.email));

        return NextResponse.json(
            { isAdmin: isVerifiedAdmin },
            { headers: { 'Cache-Control': 'private, no-store' } }
        );
    } catch (error) {
        console.error('Admin check error:', error);
        return NextResponse.json({ isAdmin: false }, { status: 500, headers: { 'Cache-Control': 'private, no-store' } });
    }
}
