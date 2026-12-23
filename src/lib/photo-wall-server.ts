import 'server-only';

import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isSchemaMissingError } from '@/lib/photo-portal';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const wallHeaders = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' };
export const wallJson = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: wallHeaders });
export const wallError = (error: string, status: number) => wallJson({ error }, status);

export function wallFailure(error: unknown) {
    const code = (error as { code?: string })?.code;
    console.error('Photo wall request failed', code || 'unexpected error');
    return wallError('The live wall is unavailable. Try again shortly.', 503);
}

export function wallDigest(value: string) {
    return createHash('sha256').update(value).digest('hex');
}

export function newWallPairing() {
    const pairingCode = Array.from(randomBytes(8), byte => alphabet[byte % alphabet.length]).join('');
    return {
        pairingCode,
        fields: {
            pair_hash: wallDigest(pairingCode),
            pair_until: new Date(Date.now() + 5 * 60_000).toISOString(),
            screen_hash: null,
        },
    };
}

export async function activeWall(db: SupabaseClient, weddingId: string, optional = false) {
    const { data, error } = await db.from('photo_walls')
        .select('id, paused, featured_id, screen_hash, pair_until, expires_at, theme, layout, motion, continuous, frame, prompt, seconds, hearts, invite_until, invite_code_id, screen_card')
        .eq('wedding_id', weddingId).gt('expires_at', new Date().toISOString()).maybeSingle();
    if (error && !(optional && isSchemaMissingError(error))) throw error;
    return data;
}

export async function activeUploadCode(db: SupabaseClient, weddingId: string) {
    const { data, error } = await db.from('photo_sharing_codes')
        .select('id, code, max_uploads, current_uploads')
        .eq('wedding_id', weddingId).eq('is_active', true)
        .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
        .order('created_at', { ascending: false }).limit(100);
    if (error) throw error;
    return data?.find(code => (code.current_uploads ?? 0) < (code.max_uploads ?? 1000)) ?? null;
}
