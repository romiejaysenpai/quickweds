import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { isSupplierReviewAction, verifySupplierReviewAction, type SupplierReviewAction } from '@/lib/supplier-review';
import {
    getSupplierOwnerEmail,
    sendSupplierApprovedEmail,
    sendSupplierRejectedEmail,
} from '@/lib/supplier-notifications';
import type { SupplierProfile } from '@/lib/suppliers';
import { createRateLimitMiddleware, getClientIP } from '@/lib/rate-limit';
import { clearServerCache } from '@/lib/server-cache';

function escapeHtml(value: string) {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function renderReviewResult(title: string, message: string, status = 200) {
    const safeTitle = escapeHtml(title);
    const safeMessage = escapeHtml(message);

    return new NextResponse(
        `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex" />
  <title>${safeTitle} | QuickWeds</title>
  <style>
    body { margin: 0; font-family: Arial, sans-serif; background: #faf7f4; color: #34272b; }
    main { min-height: 100vh; display: grid; place-items: center; padding: 24px; }
    section { max-width: 560px; width: 100%; background: #fff; border: 1px solid #eadeda; border-radius: 24px; padding: 32px; box-shadow: 0 24px 80px rgba(52, 39, 43, 0.08); }
    h1 { margin: 0 0 12px; color: #D16C78; font-size: 28px; }
    p { margin: 0 0 24px; line-height: 1.7; color: #6f6266; }
    a { display: inline-block; border-radius: 12px; background: #D16C78; color: white; padding: 13px 18px; text-decoration: none; font-weight: 700; }
  </style>
</head>
<body>
  <main>
    <section>
      <h1>${safeTitle}</h1>
      <p>${safeMessage}</p>
      <a href="/supplier/dashboard">Open Supplier Dashboard</a>
    </section>
  </main>
</body>
</html>`,
        {
            status,
            headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'no-store',
            },
        }
    );
}

function renderReviewConfirmation(params: {
    supplierId: string;
    action: SupplierReviewAction;
    expires: string;
    token: string;
    businessName: string;
    category: string;
    currentStatus: string;
}) {
    const isApprove = params.action === 'approve';
    const actionLabel = isApprove ? 'Approve Listing' : 'Reject Listing';
    const buttonColor = isApprove ? '#059669' : '#be123c';

    return new NextResponse(
        `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex,nofollow" />
  <title>Confirm Supplier Review | QuickWeds</title>
  <style>
    body { margin: 0; font-family: Arial, sans-serif; background: #faf7f4; color: #34272b; }
    main { min-height: 100vh; display: grid; place-items: center; padding: 24px; }
    section { max-width: 560px; width: 100%; background: #fff; border: 1px solid #eadeda; border-radius: 24px; padding: 32px; box-shadow: 0 24px 80px rgba(52, 39, 43, 0.08); }
    h1 { margin: 0 0 12px; color: #D16C78; font-size: 26px; }
    p { margin: 0 0 20px; line-height: 1.7; color: #6f6266; }
    .actions { display: flex; flex-wrap: wrap; gap: 12px; }
    button { border: 0; border-radius: 12px; background: ${buttonColor}; color: #fff; padding: 13px 20px; font-weight: 700; font-size: 14px; cursor: pointer; }
    a { display: inline-block; border-radius: 12px; border: 1px solid #eadeda; background: #fff; color: #34272b; padding: 13px 18px; text-decoration: none; font-weight: 700; font-size: 14px; }
  </style>
</head>
<body>
  <main>
    <section>
      <h1>${escapeHtml(actionLabel)}</h1>
      <p>Business: <strong>${escapeHtml(params.businessName)}</strong> (${escapeHtml(params.category)}) &bull; Current status: <strong>${escapeHtml(params.currentStatus)}</strong>.</p>
      <p>Click below to confirm this moderation decision.</p>
      <form method="POST" action="/api/suppliers/review-action" class="actions">
        <input type="hidden" name="supplierId" value="${escapeHtml(params.supplierId)}" />
        <input type="hidden" name="action" value="${escapeHtml(params.action)}" />
        <input type="hidden" name="expires" value="${escapeHtml(params.expires)}" />
        <input type="hidden" name="token" value="${escapeHtml(params.token)}" />
        <button type="submit">Confirm ${escapeHtml(actionLabel)}</button>
        <a href="/supplier/dashboard">Open Supplier Dashboard</a>
      </form>
    </section>
  </main>
</body>
</html>`,
        {
            status: 200,
            headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'no-store',
            },
        }
    );
}

// GET only renders a confirmation page so email link scanners cannot mutate listing status.
export async function GET(req: NextRequest) {
    const rateLimit = createRateLimitMiddleware('SUPPLIER_REVIEW');
    const limited = await rateLimit.check(`supplier-review-get:${getClientIP(req)}`);
    if (limited.limited) return limited.response;

    const params = req.nextUrl.searchParams;
    const supplierId = params.get('supplierId') || '';
    const action = params.get('action');
    const expires = params.get('expires') || '';
    const token = params.get('token') || '';

    if (!supplierId || !isSupplierReviewAction(action) || !expires || !token) {
        return renderReviewResult('Invalid Review Link', 'This supplier review link is missing required information.', 400);
    }

    const expiresAt = Number(expires);
    if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) {
        return renderReviewResult('Review Link Expired', 'This supplier review link has expired. Please review the listing from the admin dashboard.', 410);
    }

    if (!verifySupplierReviewAction(supplierId, action, expires, token)) {
        return renderReviewResult('Invalid Review Link', 'This supplier review link could not be verified.', 403);
    }

    try {
        const db = getSupabaseAdminClient() as any;
        const { data, error } = await db
            .from('supplier_profiles')
            .select('id, business_name, category, status')
            .eq('id', supplierId)
            .maybeSingle();

        if (error) throw error;
        if (!data) {
            return renderReviewResult('Listing Not Found', 'This supplier listing could not be found.', 404);
        }

        if (data.status !== 'pending_review') {
            return renderReviewResult(
                'Already Reviewed',
                `${data.business_name || 'This supplier'} is currently marked as "${data.status}" and is no longer pending review.`,
                200
            );
        }

        return renderReviewConfirmation({
            supplierId,
            action,
            expires,
            token,
            businessName: data.business_name || 'This supplier',
            category: data.category || 'Vendor',
            currentStatus: data.status,
        });
    } catch (err) {
        console.error('Supplier review GET failed:', err);
        return renderReviewResult('Review Failed', 'Unable to load supplier listing for review.', 500);
    }
}

export async function POST(req: NextRequest) {
    const rateLimit = createRateLimitMiddleware('SUPPLIER_REVIEW');
    const limited = await rateLimit.check(`supplier-review-post:${getClientIP(req)}`);
    if (limited.limited) return limited.response;

    let supplierId = '';
    let action: string | null = null;
    let expires = '';
    let token = '';

    const contentType = req.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
        const body = await req.json().catch(() => ({}));
        supplierId = String(body.supplierId || '').trim();
        action = typeof body.action === 'string' ? body.action.trim() : null;
        expires = String(body.expires || '').trim();
        token = String(body.token || '').trim();
    } else {
        const formData = await req.formData().catch(() => null);
        if (formData) {
            supplierId = String(formData.get('supplierId') || '').trim();
            action = String(formData.get('action') || '').trim() || null;
            expires = String(formData.get('expires') || '').trim();
            token = String(formData.get('token') || '').trim();
        }
    }

    if (!supplierId || !isSupplierReviewAction(action) || !expires || !token) {
        return renderReviewResult('Invalid Review Request', 'This supplier review request is missing required information.', 400);
    }

    const expiresAt = Number(expires);
    if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) {
        return renderReviewResult('Review Link Expired', 'This supplier review link has expired. Please review the listing from the admin dashboard.', 410);
    }

    try {
        if (!verifySupplierReviewAction(supplierId, action, expires, token)) {
            return renderReviewResult('Invalid Review Link', 'This supplier review link could not be verified.', 403);
        }

        const update = action === 'approve'
            ? { status: 'approved', is_active: true }
            : { status: 'rejected', is_active: false };

        const db = getSupabaseAdminClient() as any;
        const { data, error } = await db
            .from('supplier_profiles')
            .update({ ...update, updated_at: new Date().toISOString() })
            .eq('id', supplierId)
            .eq('status', 'pending_review')
            .select('*')
            .maybeSingle();

        if (error) throw error;
        if (!data) {
            return renderReviewResult(
                'Already Reviewed',
                'This supplier listing has already been reviewed or is no longer pending approval.',
                200
            );
        }

        clearServerCache('supplier_profiles:');
        try {
            revalidatePath('/suppliers');
            if (data.slug) revalidatePath(`/suppliers/${data.slug}`);
        } catch {
            // Safe to ignore outside request lifecycle
        }

        const profile = data as SupplierProfile;
        const ownerEmail = await getSupplierOwnerEmail(db, profile);
        if (action === 'approve') {
            await sendSupplierApprovedEmail(profile, ownerEmail);
        } else {
            await sendSupplierRejectedEmail(profile, ownerEmail);
        }

        const businessName = data?.business_name || 'This supplier';
        const message = action === 'approve'
            ? `${businessName} has been approved and is now eligible to appear in the public supplier directory.`
            : `${businessName} was not approved and will not appear in the public supplier directory.`;

        return renderReviewResult(action === 'approve' ? 'Listing Approved' : 'Listing Not Approved', message);
    } catch (err) {
        console.error('Supplier review POST failed:', err);
        return renderReviewResult('Review Failed', 'Unable to review supplier listing.', 500);
    }
}
