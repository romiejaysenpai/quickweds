import { getFreePlanLimits } from '@/lib/monetization-server';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { isKnownAdminEmail } from '@/lib/admin';
import { getWeddingAccess } from '@/lib/wedding-access';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { createRateLimitMiddleware } from '@/lib/rate-limit';
import { toSafeHttpUrl } from '@/lib/url-safety';
import {
    getPlannerUsage,
    hasPlannerProAccess,
    PLANNER_ITEM_LIMITS,
    PLANNER_USAGE_KEYS,
    type PlannerItemType,
} from '@/lib/planner-limits';

export const dynamic = 'force-dynamic';

const PLANNER_TABLES: Record<string, string> = {
    task: 'planner_tasks',
    budget: 'planner_budgets',
    vendor: 'planner_vendors',
    event: 'planner_events',
    foodDrink: 'planner_food_drinks',
    honeymoon: 'planner_honeymoon_items',
};

const TASK_META_SEPARATOR = '||QW_TASK_META||';

function isSchemaMissingError(error: any) {
    const text = `${error?.code || ''} ${error?.message || ''} ${error?.details || ''}`.toLowerCase();
    return (
        text.includes('schema cache') ||
        text.includes('does not exist') ||
        text.includes('could not find the ') ||
        error?.code === 'PGRST204' ||
        error?.code === 'PGRST205' ||
        error?.code === '42P01' ||
        error?.code === '42703'
    );
}

function getMissingColumnName(error: any): string | null {
    if (!error) return null;
    const message = String(error.message || error.details || '').toLowerCase();

    const match1 = message.match(/could not find the '([^']+)' column/);
    if (match1 && match1[1]) return match1[1];

    const match2 = message.match(/column "([^"]+)" of relation/);
    if (match2 && match2[1]) return match2[1];

    const match3 = message.match(/column "([^"]+)" does not exist/);
    if (match3 && match3[1]) return match3[1];

    return null;
}

function cleanString(value: unknown) {
    const text = String(value || '').trim();
    return text || null;
}

function getNonNegativeNumber(value: unknown) {
    const amount = Number(value || 0);
    if (!Number.isFinite(amount) || amount < 0) return 0;
    return amount;
}

function parseReminderMinutes(value: unknown): number {
    if (value === undefined || value === null || value === '') return 1440;
    const num = Number(value);
    if (!Number.isFinite(num) || num < 0) return 1440;
    return Math.min(43200, Math.round(num));
}

function cleanSafeUrl(value: unknown): string | null {
    const raw = cleanString(value);
    if (!raw) return null;
    return toSafeHttpUrl(raw);
}

const PLANNER_UPDATE_ALLOWLIST: Record<string, readonly string[]> = {
    task: ['title', 'status', 'category', 'section', 'due_date', 'assigned_to', 'planner_vendor_id', 'custom_supplier_name', 'notes', 'template_key'],
    budget: ['category', 'item_name', 'estimated_cost', 'actual_cost', 'is_paid', 'due_date'],
    vendor: ['role', 'name', 'email', 'phone', 'notes', 'amount', 'payment_status', 'payment_method', 'directory_supplier_id'],
    event: ['title', 'starts_at', 'ends_at', 'location', 'notes', 'planner_task_id', 'reminder_minutes'],
    foodDrink: ['item_type', 'item_name', 'serving_category', 'reference_image_url', 'estimated_cost', 'planner_vendor_id', 'custom_supplier_name', 'notes'],
    honeymoon: ['category', 'title', 'destination', 'start_date', 'end_date', 'estimated_cost', 'status', 'supplier_name', 'booking_link', 'notes'],
};

function getTaskFallbackCategory(values: Record<string, any>) {
    const section = cleanString(values.section || values.category) || 'General';
    const meta: Record<string, any> = { section };
    for (const key of ['assigned_to', 'planner_vendor_id', 'custom_supplier_name', 'notes', 'template_key']) {
        const value = cleanString(values[key]);
        if (value) meta[key] = value;
    }

    if (Object.keys(meta).length <= 1) return section;
    return `${section}${TASK_META_SEPARATOR}${JSON.stringify(meta)}`;
}

function getTaskFallbackResponseItem(data: Record<string, any>, values: Record<string, any>) {
    const section = cleanString(values.section || values.category) || cleanString(data.category) || 'General';
    return {
        ...data,
        section,
        category: section,
        assigned_to: cleanString(values.assigned_to),
        planner_vendor_id: values.planner_vendor_id || null,
        custom_supplier_name: cleanString(values.custom_supplier_name),
        notes: cleanString(values.notes),
        template_key: cleanString(values.template_key),
    };
}

function getTaskCreatePayload(weddingId: string, values: Record<string, any>) {
    const section = cleanString(values.section || values.category) || 'General';
    return {
        wedding_id: weddingId,
        title: cleanString(values.title),
        status: cleanString(values.status) || 'pending',
        category: section,
        section,
        due_date: values.due_date || null,
        assigned_to: cleanString(values.assigned_to),
        planner_vendor_id: values.planner_vendor_id || null,
        custom_supplier_name: cleanString(values.custom_supplier_name),
        notes: cleanString(values.notes),
        template_key: cleanString(values.template_key),
        updated_at: new Date().toISOString(),
    };
}

function getTaskFallbackPayload(weddingId: string, values: Record<string, any>) {
    return {
        wedding_id: weddingId,
        title: cleanString(values.title),
        status: cleanString(values.status) || 'pending',
        category: getTaskFallbackCategory(values),
        due_date: values.due_date || null,
    };
}

function getCreatePayload(type: string, weddingId: string, values: Record<string, any>) {
    if (type === 'task') return getTaskCreatePayload(weddingId, values);
    if (type === 'budget') {
        return {
            wedding_id: weddingId,
            category: cleanString(values.category) || 'General',
            item_name: cleanString(values.item_name),
            estimated_cost: getNonNegativeNumber(values.estimated_cost),
            actual_cost: getNonNegativeNumber(values.actual_cost),
            is_paid: Boolean(values.is_paid),
            due_date: values.due_date || null,
        };
    }
    if (type === 'vendor') {
        return {
            wedding_id: weddingId,
            role: cleanString(values.role) || 'Supplier',
            name: cleanString(values.name),
            email: cleanString(values.email),
            phone: cleanString(values.phone),
            notes: cleanString(values.notes),
            amount: getNonNegativeNumber(values.amount),
            payment_status: cleanString(values.payment_status) || 'not paid',
            payment_method: cleanString(values.payment_method) || 'other',
            directory_supplier_id: values.directory_supplier_id || null,
        };
    }
    if (type === 'event') {
        return {
            wedding_id: weddingId,
            title: cleanString(values.title),
            starts_at: values.starts_at,
            ends_at: values.ends_at || null,
            location: cleanString(values.location),
            notes: cleanString(values.notes),
            planner_task_id: values.planner_task_id || null,
            reminder_minutes: parseReminderMinutes(values.reminder_minutes),
            updated_at: new Date().toISOString(),
        };
    }
    if (type === 'foodDrink') {
        return {
            wedding_id: weddingId,
            item_type: cleanString(values.item_type) || 'food',
            item_name: cleanString(values.item_name),
            serving_category: cleanString(values.serving_category),
            reference_image_url: cleanSafeUrl(values.reference_image_url),
            estimated_cost: getNonNegativeNumber(values.estimated_cost),
            planner_vendor_id: values.planner_vendor_id || null,
            custom_supplier_name: cleanString(values.custom_supplier_name),
            notes: cleanString(values.notes),
            updated_at: new Date().toISOString(),
        };
    }
    if (type === 'honeymoon') {
        return {
            wedding_id: weddingId,
            category: cleanString(values.category) || 'destination',
            title: cleanString(values.title),
            destination: cleanString(values.destination),
            start_date: values.start_date || null,
            end_date: values.end_date || null,
            estimated_cost: getNonNegativeNumber(values.estimated_cost),
            status: cleanString(values.status) || 'idea',
            supplier_name: cleanString(values.supplier_name),
            booking_link: cleanSafeUrl(values.booking_link),
            notes: cleanString(values.notes),
            updated_at: new Date().toISOString(),
        };
    }
    return { wedding_id: weddingId };
}

function getUpdatePayload(type: string, values: Record<string, any>) {
    const payload: Record<string, any> = {};
    const allowed = PLANNER_UPDATE_ALLOWLIST[type] || [];

    for (const key of allowed) {
        if (Object.prototype.hasOwnProperty.call(values, key)) {
            payload[key] = values[key] === '' ? null : values[key];
        }
    }

    if (type === 'task' && payload.section && !payload.category) {
        payload.category = payload.section;
    }

    if (type === 'budget') {
        if (Object.prototype.hasOwnProperty.call(payload, 'estimated_cost')) {
            payload.estimated_cost = getNonNegativeNumber(payload.estimated_cost);
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'actual_cost')) {
            payload.actual_cost = getNonNegativeNumber(payload.actual_cost);
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'is_paid')) {
            payload.is_paid = payload.is_paid === true || payload.is_paid === 'true';
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'due_date') && !payload.due_date) {
            payload.due_date = null;
        }
    }

    if (type === 'vendor' && Object.prototype.hasOwnProperty.call(payload, 'amount')) {
        payload.amount = getNonNegativeNumber(payload.amount);
    }

    if (type === 'event') {
        if (Object.prototype.hasOwnProperty.call(payload, 'reminder_minutes')) {
            payload.reminder_minutes = parseReminderMinutes(payload.reminder_minutes);
        }
        if (
            Object.prototype.hasOwnProperty.call(payload, 'starts_at') ||
            Object.prototype.hasOwnProperty.call(payload, 'reminder_minutes')
        ) {
            payload.reminder_sent_at = null;
        }
    }

    if (type === 'foodDrink') {
        if (Object.prototype.hasOwnProperty.call(payload, 'estimated_cost')) {
            payload.estimated_cost = getNonNegativeNumber(payload.estimated_cost);
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'reference_image_url')) {
            payload.reference_image_url = cleanSafeUrl(payload.reference_image_url);
        }
    }

    if (type === 'honeymoon') {
        if (Object.prototype.hasOwnProperty.call(payload, 'estimated_cost')) {
            payload.estimated_cost = getNonNegativeNumber(payload.estimated_cost);
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'booking_link')) {
            payload.booking_link = cleanSafeUrl(payload.booking_link);
        }
    }

    if (type !== 'budget' && type !== 'vendor') {
        payload.updated_at = new Date().toISOString();
    }

    delete payload.id;
    delete payload.wedding_id;
    return payload;
}

async function verifyScopedForeignKeys(db: any, weddingId: string, payload: Record<string, any>): Promise<string | null> {
    if (payload.planner_vendor_id) {
        const { data } = await db
            .from('planner_vendors')
            .select('id')
            .eq('id', payload.planner_vendor_id)
            .eq('wedding_id', weddingId)
            .maybeSingle();
        if (!data) return 'Referenced vendor does not belong to this wedding.';
    }
    if (payload.planner_task_id) {
        const { data } = await db
            .from('planner_tasks')
            .select('id')
            .eq('id', payload.planner_task_id)
            .eq('wedding_id', weddingId)
            .maybeSingle();
        if (!data) return 'Referenced task does not belong to this wedding.';
    }
    return null;
}

function getTaskUpdateFallbackPayload(values: Record<string, any>) {
    const payload: Record<string, any> = {};
    if (Object.prototype.hasOwnProperty.call(values, 'title')) payload.title = cleanString(values.title);
    if (Object.prototype.hasOwnProperty.call(values, 'status')) payload.status = cleanString(values.status) || 'pending';
    if (Object.prototype.hasOwnProperty.call(values, 'due_date')) payload.due_date = values.due_date || null;
    if (Object.prototype.hasOwnProperty.call(values, 'section') || Object.prototype.hasOwnProperty.call(values, 'category')) {
        payload.category = getTaskFallbackCategory(values);
    }
    return payload;
}

async function getAuthorizedPlannerContext(req: NextRequest, weddingId: string, type: string) {
    const { user, error } = await getRequestUser(req);
    if (!user) {
        return { response: NextResponse.json({ error }, { status: 401 }) };
    }

    const rateLimit = createRateLimitMiddleware('AUTHENTICATED_DEFAULT');
    const limited = await rateLimit.check(`planner-items:${user.id}`);
    if (limited.limited) {
        return { response: limited.response };
    }

    const db = getSupabaseAdminClient() as any;
    const access = await getWeddingAccess(db, user, weddingId, {
        select: 'id, user_id, is_premium, payment_status',
        collaboratorRoles: ['partner', 'coordinator'],
    });

    if (!access.wedding) {
        return { response: NextResponse.json({ error: 'Wedding not found.' }, { status: 404 }) };
    }
    if (!access.canManage) {
        return { response: NextResponse.json({ error: 'You do not have permission to manage this planner.' }, { status: 403 }) };
    }
    if (access.role === 'coordinator' && !access.coordinatorFinance && (type === 'budget' || type === 'vendor')) {
        return { response: NextResponse.json({ error: 'The owner has kept vendor and budget changes private.' }, { status: 403 }) };
    }
    const wedding = access.wedding;

    const accountProfile = await db
        .from('user_app_profiles')
        .select('is_pro, payment_status')
        .eq('user_id', wedding.user_id)
        .maybeSingle();

    if (accountProfile.error) throw accountProfile.error;

    const isAdmin = Boolean(user.email_confirmed_at && isKnownAdminEmail(user.email));
    return {
        db,
        wedding,
        user,
        isAdmin,
        hasPlannerPro: hasPlannerProAccess({
            isAdmin,
            wedding,
            accountProfile: accountProfile.data,
        }),
    };
}

async function handleDeletePlannerItem(req: NextRequest, parsedBody?: Record<string, any>) {
    const body = parsedBody || await req.json().catch(() => ({}));
    const { searchParams } = new URL(req.url);
    const weddingId = String(body.weddingId || searchParams.get('weddingId') || '');
    const itemId = String(body.id || searchParams.get('id') || '');
    const type = String(body.type || searchParams.get('type') || '');
    const table = PLANNER_TABLES[type];

    if (!weddingId || !itemId || !table) {
        return NextResponse.json({ error: 'Wedding ID, item ID, and planner item type are required.' }, { status: 400 });
    }

    try {
        const context = await getAuthorizedPlannerContext(req, weddingId, type);
        if (context.response) return context.response;
        const { db, wedding } = context;

        const { data: item, error: itemError } = await db
            .from(table)
            .select('id, wedding_id')
            .eq('id', itemId)
            .maybeSingle();

        if (itemError) throw itemError;
        if (!item) {
            return NextResponse.json({ success: true, deletedId: itemId, type, alreadyDeleted: true });
        }

        if (String(item.wedding_id) !== String(wedding.id)) {
            return NextResponse.json({ error: 'Planner item does not belong to this wedding.' }, { status: 403 });
        }

        const { error: deleteError } = await db
            .from(table)
            .delete()
            .eq('id', itemId)
            .eq('wedding_id', wedding.id);

        if (deleteError) throw deleteError;

        return NextResponse.json({ success: true, deletedId: itemId, type });
    } catch (err) {
        console.error('Error in handleDeletePlannerItem:', err);
        return NextResponse.json({ error: 'Unable to delete planner item.' }, { status: 500 });
    }
}

async function handleCreatePlannerItem(req: NextRequest, parsedBody?: Record<string, any>) {
    const body = parsedBody || await req.json().catch(() => ({}));
    const weddingId = String(body.weddingId || '');
    const type = String(body.type || '');
    const table = PLANNER_TABLES[type];
    const values = (body.values || body.item || {}) as Record<string, any>;

    if (!weddingId || !table) {
        return NextResponse.json({ error: 'Wedding ID and planner item type are required.' }, { status: 400 });
    }

    try {
        const context = await getAuthorizedPlannerContext(req, weddingId, type);
        if (context.response) return context.response;
        const { db, hasPlannerPro } = context;
        const payload = getCreatePayload(type, weddingId, values);

        const requiredLabel =
            type === 'budget' || type === 'foodDrink'
                ? cleanString((payload as any).item_name)
                : type === 'vendor'
                    ? cleanString((payload as any).name)
                    : cleanString((payload as any).title);

        if (!requiredLabel) {
            return NextResponse.json({ error: 'Planner item title/name is required.' }, { status: 400 });
        }
        if (type === 'event') {
            const startsAt = cleanString((payload as any).starts_at);
            if (!startsAt || Number.isNaN(new Date(startsAt).getTime())) {
                return NextResponse.json({ error: 'A valid event start date and time is required.' }, { status: 400 });
            }
        }

        const fkError = await verifyScopedForeignKeys(db, weddingId, payload);
        if (fkError) {
            return NextResponse.json({ error: fkError }, { status: 400 });
        }

        if (!hasPlannerPro && Object.prototype.hasOwnProperty.call(PLANNER_ITEM_LIMITS, type)) {
            const usage = await getPlannerUsage(db, weddingId);
            const limits = await getFreePlanLimits(db);
            const limit = ({ task: limits.checklistTasks, budget: limits.budgetItems, vendor: limits.vendors, event: limits.calendarEvents, foodDrink: limits.foodDrinks, honeymoon: limits.honeymoonItems })[type as PlannerItemType];
            const usageKey = PLANNER_USAGE_KEYS[type as PlannerItemType];
            if (usage[usageKey] >= limit) {
                return NextResponse.json({
                    error: `Your Free allowance is ${limit}. Pro gives your wedding plans more room to grow.`,
                    code: 'planner_lite_limit_reached',
                    limit,
                    used: usage[usageKey],
                    type,
                }, { status: 402 });
            }
        }

        const currentPayload = { ...payload };
        let result = await db.from(table).insert(currentPayload).select('*').single();

        // Dynamically strip missing columns (like due_date) and retry
        let retryCount = 0;
        while (result.error && isSchemaMissingError(result.error) && retryCount < 5) {
            const missingColumn = getMissingColumnName(result.error);
            // Legacy tasks keep notes in the existing category metadata fallback.
            if (type === 'task' && missingColumn === 'notes' && cleanString(values.notes)) break;
            if (missingColumn && missingColumn in currentPayload) {
                console.warn(`[Supabase Schema Fallback] Stripping missing column '${missingColumn}' and retrying insert...`);
                delete (currentPayload as any)[missingColumn];
                result = await db.from(table).insert(currentPayload).select('*').single();
                retryCount++;
            } else {
                break;
            }
        }

        if (!result.error) {
            return NextResponse.json({ success: true, item: result.data, type });
        }

        if (type === 'task' && isSchemaMissingError(result.error)) {
            const fallbackPayload = getTaskFallbackPayload(weddingId, values);
            let fallback = await db.from(table).insert(fallbackPayload).select('*').single();

            let fbRetryCount = 0;
            while (fallback.error && isSchemaMissingError(fallback.error) && fbRetryCount < 5) {
                const missingColumn = getMissingColumnName(fallback.error);
                if (missingColumn === 'category' && cleanString(values.notes)) break;
                if (missingColumn && missingColumn in fallbackPayload) {
                    console.warn(`[Supabase Fallback Schema Fallback] Stripping missing column '${missingColumn}' and retrying fallback insert...`);
                    delete (fallbackPayload as any)[missingColumn];
                    fallback = await db.from(table).insert(fallbackPayload).select('*').single();
                    fbRetryCount++;
                } else {
                    break;
                }
            }

            if (!fallback.error) {
                return NextResponse.json({ success: true, item: getTaskFallbackResponseItem(fallback.data, values), type, fallback: true });
            }
            throw fallback.error;
        }

        throw result.error;
    } catch (err) {
        console.error('Error in handleCreatePlannerItem:', err);
        return NextResponse.json({ error: 'Unable to create planner item.' }, { status: 500 });
    }
}

export async function PATCH(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    const weddingId = String(body.weddingId || '');
    const itemId = String(body.id || '');
    const type = String(body.type || '');
    const table = PLANNER_TABLES[type];
    const values = (body.values || body.patch || {}) as Record<string, any>;

    if (!weddingId || !itemId || !table) {
        return NextResponse.json({ error: 'Wedding ID, item ID, and planner item type are required.' }, { status: 400 });
    }

    try {
        const context = await getAuthorizedPlannerContext(req, weddingId, type);
        if (context.response) return context.response;
        const { db } = context;

        const item = await db.from(table).select('id, wedding_id').eq('id', itemId).maybeSingle();
        if (item.error) throw item.error;
        if (!item.data) return NextResponse.json({ success: true, alreadyDeleted: true, id: itemId, type });
        if (String(item.data.wedding_id) !== String(weddingId)) {
            return NextResponse.json({ error: 'Planner item does not belong to this wedding.' }, { status: 403 });
        }

        const payload = getUpdatePayload(type, values);
        const requiredKey =
            type === 'budget' || type === 'foodDrink'
                ? 'item_name'
                : type === 'vendor'
                    ? 'name'
                    : 'title';
        if (Object.prototype.hasOwnProperty.call(payload, requiredKey)) {
            const cleanedRequired = cleanString(payload[requiredKey]);
            if (!cleanedRequired) {
                return NextResponse.json({ error: 'Planner item title/name cannot be blank.' }, { status: 400 });
            }
            payload[requiredKey] = cleanedRequired;
        }
        if (type === 'event' && Object.prototype.hasOwnProperty.call(payload, 'starts_at')) {
            const startsAt = cleanString(payload.starts_at);
            if (!startsAt || Number.isNaN(new Date(startsAt).getTime())) {
                return NextResponse.json({ error: 'A valid event start date and time is required.' }, { status: 400 });
            }
            payload.starts_at = startsAt;
        }
        const fkError = await verifyScopedForeignKeys(db, weddingId, payload);
        if (fkError) {
            return NextResponse.json({ error: fkError }, { status: 400 });
        }
        const currentPayload = { ...payload };
        let result = await db.from(table).update(currentPayload).eq('id', itemId).eq('wedding_id', weddingId).select('*').single();

        // Dynamically strip missing columns (like due_date) and retry
        let retryCount = 0;
        while (result.error && isSchemaMissingError(result.error) && retryCount < 5) {
            const missingColumn = getMissingColumnName(result.error);
            if (missingColumn && missingColumn in currentPayload) {
                console.warn(`[Supabase Schema Fallback] Stripping missing column '${missingColumn}' and retrying update...`);
                delete (currentPayload as any)[missingColumn];
                result = await db.from(table).update(currentPayload).eq('id', itemId).eq('wedding_id', weddingId).select('*').single();
                retryCount++;
            } else {
                break;
            }
        }

        if (!result.error) return NextResponse.json({ success: true, item: result.data, type });

        if (type === 'task' && isSchemaMissingError(result.error)) {
            const fallbackPayload = getTaskUpdateFallbackPayload(values);
            let fallback = await db.from(table).update(fallbackPayload).eq('id', itemId).eq('wedding_id', weddingId).select('*').single();

            let fbRetryCount = 0;
            while (fallback.error && isSchemaMissingError(fallback.error) && fbRetryCount < 5) {
                const missingColumn = getMissingColumnName(fallback.error);
                if (missingColumn && missingColumn in fallbackPayload) {
                    console.warn(`[Supabase Fallback Schema Fallback] Stripping missing column '${missingColumn}' and retrying fallback update...`);
                    delete (fallbackPayload as any)[missingColumn];
                    fallback = await db.from(table).update(fallbackPayload).eq('id', itemId).eq('wedding_id', weddingId).select('*').single();
                    fbRetryCount++;
                } else {
                    break;
                }
            }

            if (!fallback.error) return NextResponse.json({ success: true, item: getTaskFallbackResponseItem(fallback.data, values), type, fallback: true });
            throw fallback.error;
        }

        if (result.error.code === 'P0001' && result.error.message?.includes('Adjust the installments')) {
            return NextResponse.json({ error: 'Adjust the installments before reducing this cost.' }, { status: 400 });
        }
        throw result.error;
    } catch (err) {
        console.error('Error in PATCH planner item:', err);
        return NextResponse.json({ error: 'Unable to update planner item.' }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    if (body.action === 'delete') return handleDeletePlannerItem(req, body);
    return handleCreatePlannerItem(req, body);
}

export async function DELETE(req: NextRequest) {
    return handleDeletePlannerItem(req);
}
