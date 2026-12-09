import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { z } from 'zod';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { createRateLimitMiddleware, getClientIP, sanitizeInput } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const responseSchema = z.object({
    token: z.string().min(20).max(200),
    response: z.enum(['accepted', 'declined']),
    details: z.object({
        attireSize: z.string().trim().max(100).optional(),
        dietaryNotes: z.string().trim().max(500).optional(),
        phoneNumber: z.string().trim().max(50).optional(),
        personalNote: z.string().trim().max(1000).optional(),
    }).optional(),
});

function hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
}

function parseWeddingParty(raw: unknown): any[] {
    if (Array.isArray(raw)) return raw;
    if (typeof raw === 'string' && raw.trim()) {
        try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }
    return [];
}

function enrichInvitationWithMemberConfig(invitation: any) {
    if (!invitation?.weddings || invitation.weddings.deleted_at) return null;
    const party = parseWeddingParty(invitation.weddings?.wedding_party);
    const invKey = typeof invitation.member_key === 'string' ? invitation.member_key.trim() : '';
    const invEmail = typeof invitation.email === 'string' ? invitation.email.trim().toLowerCase() : '';
    const invName = typeof invitation.name === 'string' ? invitation.name.trim().toLowerCase() : '';

    const matchedMember = party.find((member: any) => {
        if (!member || typeof member !== 'object') return false;
        const mKey = String(member.memberKey || member.id || '').trim();
        if (invKey) return invKey === mKey;
        const mEmail = typeof member.email === 'string' ? member.email.trim().toLowerCase() : '';
        if (invEmail) return invEmail === mEmail;
        const mName = typeof member.name === 'string' ? member.name.trim().toLowerCase() : '';
        if (invName && mName && invName === mName) {
            return party.filter((candidate: any) =>
                typeof candidate?.name === 'string' && candidate.name.trim().toLowerCase() === invName
            ).length === 1;
        }
        return false;
    });

    return {
        name: invitation.name,
        role: invitation.role,
        message: invitation.message,
        template_key: invitation.template_key,
        card_theme: invitation.card_theme,
        proposal_title: invitation.proposal_title,
        status: invitation.status,
        response_details: invitation.response_details ? {
            attireSize: invitation.response_details.attireSize,
            dietaryNotes: invitation.response_details.dietaryNotes,
            phoneNumber: invitation.response_details.phoneNumber,
            personalNote: invitation.response_details.personalNote,
            respondedAt: invitation.response_details.respondedAt,
        } : null,
        weddings: invitation.weddings ? {
            bride_name: invitation.weddings.bride_name,
            groom_name: invitation.weddings.groom_name,
            wedding_date: invitation.weddings.wedding_date,
            venue_name: invitation.weddings.venue_name,
        } : null,
        proposalHeroImage: invitation.proposal_hero_image_url || matchedMember?.proposalHeroImage || null,
        requestAttireSize: matchedMember?.requestAttireSize !== undefined ? Boolean(matchedMember.requestAttireSize) : true,
        requestDietaryNotes: matchedMember?.requestDietaryNotes !== undefined ? Boolean(matchedMember.requestDietaryNotes) : true,
        requestPhoneNumber: matchedMember?.requestPhoneNumber !== undefined ? Boolean(matchedMember.requestPhoneNumber) : false,
    };
}

const INVITATION_SELECT_FULL = 'id, wedding_id, member_key, name, email, role, message, template_key, card_theme, proposal_title, proposal_hero_image_url, status, sent_at, responded_at, response_details, weddings!inner(bride_name, groom_name, wedding_date, venue_name, wedding_party, deleted_at)';
const INVITATION_SELECT_FALLBACK = 'id, wedding_id, member_key, name, email, role, message, template_key, card_theme, proposal_title, status, sent_at, responded_at, response_details, weddings!inner(bride_name, groom_name, wedding_date, venue_name, wedding_party, deleted_at)';

function isMissingColumnError(error: any) {
    const code = String(error?.code || '');
    const msg = String(error?.message || '').toLowerCase();
    return code === '42703' || code === 'PGRST204' || msg.includes('proposal_hero_image_url');
}

async function findInvitationByToken(token: string) {
    const db = getSupabaseAdminClient() as any;
    const tokenHash = hashToken(token);
    let result = await db
        .from('entourage_invitations')
        .select(INVITATION_SELECT_FULL)
        .eq('token_hash', tokenHash)
        .is('weddings.deleted_at', null)
        .maybeSingle();

    if (result.error && isMissingColumnError(result.error)) {
        result = await db
            .from('entourage_invitations')
            .select(INVITATION_SELECT_FALLBACK)
            .eq('token_hash', tokenHash)
            .is('weddings.deleted_at', null)
            .maybeSingle();
    }

    if (result.error) throw result.error;
    return enrichInvitationWithMemberConfig(result.data);
}

export async function GET(req: NextRequest) {
    const limited = await createRateLimitMiddleware('ENTOURAGE_RESPONSE').check(getClientIP(req));
    if (limited.limited) return limited.response;

    const token = new URL(req.url).searchParams.get('token') || '';
    if (token.length < 20 || token.length > 200) {
        return NextResponse.json({ error: 'Invalid proposal link.' }, { status: 400 });
    }

    try {
        const invitation = await findInvitationByToken(token);
        if (!invitation) {
            return NextResponse.json({ error: 'Proposal link not found.' }, { status: 404 });
        }

        return NextResponse.json({ invitation }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (err) {
        console.error('Entourage proposal load error:', err);
        return NextResponse.json({ error: 'Unable to load proposal.' }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    const limited = await createRateLimitMiddleware('ENTOURAGE_RESPONSE').check(getClientIP(req));
    if (limited.limited) return limited.response;

    const parsed = responseSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid proposal response.' }, { status: 400 });
    }

    try {
        const existingInvitation = await findInvitationByToken(parsed.data.token);
        if (!existingInvitation) {
            return NextResponse.json({ error: 'Proposal link not found.' }, { status: 404 });
        }
        if (existingInvitation.status === 'draft') {
            return NextResponse.json({ error: 'This proposal is not active yet.' }, { status: 403 });
        }
        if (existingInvitation.status === 'accepted' || existingInvitation.status === 'declined') {
            if (existingInvitation.status === parsed.data.response) {
                if (existingInvitation.status === 'accepted' && parsed.data.details) {
                    const dbUpdate = getSupabaseAdminClient() as any;
                    const updatedDetails = {
                        ...(existingInvitation.response_details || {}),
                        ...(parsed.data.details.attireSize !== undefined ? { attireSize: sanitizeInput(parsed.data.details.attireSize, { maxLength: 100 }) } : {}),
                        ...(parsed.data.details.dietaryNotes !== undefined ? { dietaryNotes: sanitizeInput(parsed.data.details.dietaryNotes, { maxLength: 500 }) } : {}),
                        ...(parsed.data.details.phoneNumber !== undefined ? { phoneNumber: sanitizeInput(parsed.data.details.phoneNumber, { maxLength: 50 }) } : {}),
                    };
                    const { data: refreshed } = await dbUpdate
                        .from('entourage_invitations')
                        .update({ response_details: updatedDetails })
                        .eq('token_hash', hashToken(parsed.data.token))
                        .select()
                        .maybeSingle();
                    return NextResponse.json(
                        { invitation: refreshed || { ...existingInvitation, response_details: updatedDetails } },
                        { status: 200, headers: { 'Cache-Control': 'no-store' } }
                    );
                }
                return NextResponse.json(
                    { invitation: existingInvitation },
                    { status: 200, headers: { 'Cache-Control': 'no-store' } }
                );
            }
            return NextResponse.json(
                {
                    error: 'Your response has already been recorded for this proposal.',
                    invitation: existingInvitation,
                },
                { status: 409, headers: { 'Cache-Control': 'no-store' } }
            );
        }

        const db = getSupabaseAdminClient() as any;
        const tokenHash = hashToken(parsed.data.token);

        const sanitizedDetails = parsed.data.details ? {
            attireSize: parsed.data.details.attireSize ? sanitizeInput(parsed.data.details.attireSize, { maxLength: 100 }) : undefined,
            dietaryNotes: parsed.data.details.dietaryNotes ? sanitizeInput(parsed.data.details.dietaryNotes, { maxLength: 500 }) : undefined,
            phoneNumber: parsed.data.details.phoneNumber ? sanitizeInput(parsed.data.details.phoneNumber, { maxLength: 50 }) : undefined,
            personalNote: parsed.data.details.personalNote ? sanitizeInput(parsed.data.details.personalNote, { maxLength: 1000, allowNewlines: true }) : undefined,
            respondedAt: new Date().toISOString(),
        } : null;

        const updateData: Record<string, any> = {
            status: parsed.data.response,
            responded_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        };

        if (sanitizedDetails) {
            updateData.response_details = sanitizedDetails;
        }

        let updateRes = await db
            .from('entourage_invitations')
            .update(updateData)
            .eq('token_hash', tokenHash)
            .eq('status', 'sent')
            .select(INVITATION_SELECT_FULL)
            .is('weddings.deleted_at', null)
            .maybeSingle();

        if (updateRes.error && isMissingColumnError(updateRes.error)) {
            updateRes = await db
                .from('entourage_invitations')
                .update(updateData)
                .eq('token_hash', tokenHash)
                .eq('status', 'sent')
                .select(INVITATION_SELECT_FALLBACK)
                .is('weddings.deleted_at', null)
                .maybeSingle();
        }

        const { data: invitation, error } = updateRes;
        if (error) throw error;
        if (!invitation) {
            return NextResponse.json({ error: 'Your response has already been recorded or this proposal is no longer active.' }, { status: 409 });
        }

        return NextResponse.json({ invitation: enrichInvitationWithMemberConfig(invitation) }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (err) {
        console.error('Entourage proposal response error:', err);
        return NextResponse.json({ error: 'Unable to save proposal response.' }, { status: 500 });
    }
}
