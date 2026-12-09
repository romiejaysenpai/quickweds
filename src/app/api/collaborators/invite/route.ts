import { getFreePlanLimits } from '@/lib/monetization-server';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';
import { getWeddingAccess } from '@/lib/wedding-access';
import { sendEmail, getCollaboratorInviteHtml } from '@/lib/email';
import { sanitizeEmail, sanitizeInput, sanitizeWeddingId } from '@/lib/rate-limiter';
import { hasPlannerProAccess } from '@/lib/planner-limits';
import { isKnownAdminEmail } from '@/lib/admin';

type WeddingInviteContext = {
    id: string;
    user_id: string;
    bride_name: string | null;
    groom_name: string | null;
    wedding_date: string | null;
    venue_name: string | null;
    is_premium?: boolean | null;
    payment_status?: string | null;
};

const inviteSchema = z.object({
    requestId: z.uuid(),
    weddingId: z.string().min(4).max(64).refine(value=>Boolean(sanitizeWeddingId(value)), 'Invalid wedding ID'),
    email: z.string().trim().email(),
    role: z.enum(['partner', 'coordinator']),
});

function getAppUrl() {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || 'https://quickweds.site';
    return appUrl.replace(/\/+$/, '');
}

export async function POST(req: NextRequest) {
    const auth = await getAuthenticatedRequest(req, 'AUTHENTICATED_DEFAULT');
    if (auth.response) return auth.response;
    const { user } = auth;

    let supabase: ReturnType<typeof getSupabaseAdminClient>;
    try {
        supabase = getSupabaseAdminClient();
    } catch {
        return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    }

    try {
        const body = await req.json().catch(() => null);
        const FREE_PLAN_LIMITS = await getFreePlanLimits();
        const parsed = inviteSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid invite details' }, { status: 400 });
        }

        const weddingId = sanitizeWeddingId(parsed.data.weddingId);
        const inviteEmail = sanitizeEmail(parsed.data.email);
        const role = parsed.data.role;

        if (!weddingId || !inviteEmail) {
            return NextResponse.json({ error: 'Invalid invite details' }, { status: 400 });
        }

        const access = await getWeddingAccess(supabase as any, user, weddingId, {
            select: 'id, user_id, bride_name, groom_name, wedding_date, venue_name, is_premium, payment_status',
            collaboratorRoles: ['partner'],
        });

        if (!access.wedding) {
            return NextResponse.json({ error: 'Wedding not found' }, { status: 404 });
        }

        if (!access.canManage) {
            return NextResponse.json({ error: 'Only the owner or accepted partner can invite collaborators' }, { status: 403 });
        }

        const weddingContext = access.wedding as WeddingInviteContext;

        // Prevent inviting the current user or the wedding owner
        if (user.email?.trim().toLowerCase() === inviteEmail) {
            return NextResponse.json({ error: 'You already have access to this wedding.' }, { status: 400 });
        }
        if (weddingContext.user_id) {
            const { data: ownerData } = await supabase.auth.admin.getUserById(weddingContext.user_id);
            if (ownerData?.user?.email?.trim().toLowerCase() === inviteEmail) {
                return NextResponse.json({ error: 'The wedding owner already has full access.' }, { status: 400 });
            }
        }

        // Prevent non-owner partners from escalating an existing coordinator to partner
        if (access.role === 'partner' && role === 'partner') {
            const { data: existingCollab } = await (supabase as any)
                .from('wedding_collaborators')
                .select('role')
                .eq('wedding_id', weddingId)
                .eq('email', inviteEmail)
                .maybeSingle();
            if (existingCollab && existingCollab.role === 'coordinator') {
                return NextResponse.json({ error: 'Only the wedding owner can upgrade a coordinator to partner.' }, { status: 403 });
            }
        }

        const { data: ownerProfile } = await supabase
            .from('user_app_profiles')
            .select('is_pro, payment_status')
            .eq('user_id', weddingContext.user_id)
            .maybeSingle();
        const hasPlannerPro = hasPlannerProAccess({
            isAdmin: Boolean(user.email_confirmed_at && isKnownAdminEmail(user.email)),
            wedding: weddingContext,
            accountProfile: ownerProfile,
        });

        if (!hasPlannerPro) {
            if (role !== 'partner') {
                return NextResponse.json({
                    error: 'Free workspaces include 1 partner collaborator. Coordinators are part of Planner Pro.',
                    code: 'planner_pro_required',
                }, { status: 402 });
            }

        }
        const {data:invite,error:inviteError}=await (supabase as any).rpc('quickweds_prepare_collaborator',{p_wedding:weddingId,p_email:inviteEmail,p_role:role,p_user:user.id,p_limit:hasPlannerPro?null:FREE_PLAN_LIMITS.collaborators});
        if(inviteError)throw inviteError;
        if(invite.status==='accepted')return NextResponse.json({collaborator:invite,emailSent:false,emailError:'This person already accepted the invitation.'});

        const roleLabel = role === 'partner' ? 'Partner' : 'Coordinator';
        const dashboardUrl = `${getAppUrl()}/dashboard`;
        const brideName = sanitizeInput(weddingContext.bride_name || 'Bride', { maxLength: 100 });
        const groomName = sanitizeInput(weddingContext.groom_name || 'Groom', { maxLength: 100 });
        const emailResult = await sendEmail({
            to: inviteEmail,
            tracking:{key:`collaborator:${weddingId}:${invite.id}:${role}:${parsed.data.requestId}`,weddingId,recoverable:true,guard:{table:'wedding_collaborators',id:invite.id,emailField:'email'}},
            subject: `You're invited to collaborate on ${brideName} & ${groomName}'s wedding`,
            html: getCollaboratorInviteHtml({
                inviteeEmail: inviteEmail,
                inviterEmail: user.email || undefined,
                role: roleLabel,
                brideName,
                groomName,
                weddingDate: sanitizeInput(weddingContext.wedding_date || '', { maxLength: 50 }),
                venueName: sanitizeInput(weddingContext.venue_name || '', { maxLength: 160 }),
                dashboardUrl,
            }),
        });

        return NextResponse.json({
            collaborator: invite,
            emailSent: emailResult.success,
            emailError: emailResult.success ? null : emailResult.error,
        });
    } catch (error) {
        console.error('Collaborator invite failed:', error);
        const msg = error instanceof Error && error.message.includes('collaborator_limit_reached')
            ? 'Free workspaces include 1 partner collaborator. Upgrade to Planner Pro for more helpers.'
            : 'Failed to invite collaborator.';
        return NextResponse.json({ error: msg }, { status: error instanceof Error && error.message.includes('collaborator_limit_reached') ? 402 : 500 });
    }
}
