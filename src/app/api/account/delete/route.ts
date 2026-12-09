import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { invalidateWeddingPublicCache } from '@/lib/public-wedding';

async function safeDelete(db: any, table: string, column: string, value: string) {
    const { error } = await db.from(table).delete().eq(column, value);
    if (error) {
        console.warn(`Account deletion skipped ${table}:`, error.message);
    }
}

async function safeUpdate(db: any, table: string, payload: Record<string, unknown>, column: string, value: string) {
    const { error } = await db.from(table).update(payload).eq(column, value);
    if (error) {
        console.warn(`Account deletion skipped ${table} update:`, error.message);
    }
}

async function detachCustomDomainsFromVercel(domains: string[]) {
    const projectId = process.env.VERCEL_PROJECT_ID;
    const token = process.env.VERCEL_TOKEN;
    if (!projectId || !token || domains.length === 0) return;

    await Promise.all(
        domains.map((domain) =>
            fetch(`https://api.vercel.com/v9/projects/${projectId}/domains/${encodeURIComponent(domain)}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` },
            }).catch((err) => {
                console.warn(`Account deletion failed to detach Vercel domain ${domain}:`, err);
            })
        )
    );
}

async function removeStoragePrefixRecursive(db: any, bucket: string, rootPrefix: string, maxDepth = 4) {
    const queue: Array<{ prefix: string; depth: number }> = [{ prefix: rootPrefix, depth: 0 }];
    while (queue.length > 0) {
        const current = queue.shift()!;
        const { data: entries } = await db.storage.from(bucket).list(current.prefix, { limit: 1000 });
        if (!Array.isArray(entries) || entries.length === 0) continue;

        const filePaths: string[] = [];
        for (const entry of entries) {
            if (!entry?.name) continue;
            const fullPath = `${current.prefix}/${entry.name}`;
            if (entry.id) {
                filePaths.push(fullPath);
            } else if (current.depth < maxDepth) {
                queue.push({ prefix: fullPath, depth: current.depth + 1 });
            }
        }
        if (filePaths.length > 0) {
            await db.storage.from(bucket).remove(filePaths).catch(() => {});
        }
    }
}

async function removeOwnedStorageObjects(db: any, userId: string, weddingIds: string[]) {
    try {
        const prefixes = [userId, ...weddingIds.map((id) => `weddings/${id}`)];
        for (const prefix of prefixes) {
            await removeStoragePrefixRecursive(db, 'quickweds', prefix);
        }
        for (const weddingId of weddingIds) {
            await removeStoragePrefixRecursive(db, 'quickweds-guest-photos', `guest-uploads/${weddingId}`);
        }
    } catch (storageErr) {
        console.warn('Account deletion skipped storage cleanup:', storageErr);
    }
}

export async function DELETE(req: NextRequest) {
    const auth = await getAuthenticatedRequest(req, 'AUTHENTICATED_DEFAULT');
    if (auth.response) return auth.response;
    const { user } = auth;

    try {
        const db = getSupabaseAdminClient() as any;
        const now = new Date().toISOString();

        const { data: weddings, error: weddingsError } = await db
            .from('weddings')
            .select('id, public_slug, custom_domain')
            .eq('user_id', user.id);

        if (weddingsError) throw weddingsError;

        const weddingIds = (weddings || [])
            .map((wedding: { id?: string | null }) => wedding.id)
            .filter((id: string | null | undefined): id is string => Boolean(id));
        const customDomains = (weddings || [])
            .map((wedding: { custom_domain?: string | null }) => wedding.custom_domain?.trim().toLowerCase())
            .filter((domain: string | null | undefined): domain is string => Boolean(domain));

        // 1. Clean up external resources & owned weddings BEFORE removing account profile / auth user
        //    so a mid-flight failure never strips paid Pro status from an active user.
        await detachCustomDomainsFromVercel(customDomains);
        await removeOwnedStorageObjects(db, user.id, weddingIds);

        if (weddingIds.length > 0) {
            const { error: deleteWeddingsError } = await db
                .from('weddings')
                .delete()
                .in('id', weddingIds);

            if (deleteWeddingsError) {
                console.warn('Account deletion could not hard-delete weddings, falling back to scrubbed soft delete:', deleteWeddingsError.message);
                const { error: softDeleteError } = await db
                    .from('weddings')
                    .update({
                        deleted_at: now,
                        user_id: null,
                        custom_domain: null,
                        couple_email: null,
                        contact_person: null,
                        gift_bank: null,
                        gift_account_name: null,
                        gift_account_number: null,
                        gift_qr_image: null,
                    })
                    .in('id', weddingIds);
                if (softDeleteError) throw softDeleteError;
            }

            await invalidateWeddingPublicCache(...weddingIds, ...(weddings || []).map(
                (wedding: { public_slug?: string | null }) => wedding.public_slug
            ));
        }

        // 2. Delete user-scoped auxiliary records and detach supplier listings
        const normalizedEmail = user.email?.trim().toLowerCase();
        await Promise.all([
            safeDelete(db, 'user_notifications', 'user_id', user.id),
            safeDelete(db, 'wedding_template_presets', 'user_id', user.id),
            safeDelete(db, 'planner_google_calendar_connections', 'user_id', user.id),
            safeDelete(db, 'wedding_collaborators', 'invited_by_user_id', user.id),
            ...(normalizedEmail ? [safeDelete(db, 'wedding_collaborators', 'email', normalizedEmail)] : []),
            safeUpdate(db, 'supplier_profiles', {
                owner_user_id: null,
                is_active: false,
                status: 'inactive',
                updated_at: now,
            }, 'owner_user_id', user.id),
        ]);

        // 3. Delete user_app_profiles and auth user last
        await safeDelete(db, 'user_app_profiles', 'user_id', user.id);

        const { error: deleteUserError } = await db.auth.admin.deleteUser(user.id);
        if (deleteUserError) {
            if (weddingIds.length > 0) {
                const { error: softDeleteError } = await db
                    .from('weddings')
                    .update({ deleted_at: now, user_id: null, custom_domain: null })
                    .in('id', weddingIds);
                if (softDeleteError) throw softDeleteError;
            }

            const retry = await db.auth.admin.deleteUser(user.id);
            if (retry.error) throw retry.error;
        }

        return NextResponse.json({ success: true });
    } catch (err) {
        console.error('Account deletion failed:', err);
        return NextResponse.json({ error: 'Unable to delete account right now. Please try again or contact support.' }, { status: 500 });
    }
}
