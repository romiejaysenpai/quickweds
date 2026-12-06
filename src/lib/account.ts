import type { PlannerUsage } from '@/lib/planner-limits';
import type { OnboardingGoal } from '@/lib/onboarding';
import { getTemplateUseIntent, hasTemplateUseIntent } from '@/lib/template-use';

export type AccountType = 'couple' | 'supplier';

export type AccountProfile = {
    user_id: string;
    account_type: AccountType | null;
    onboarding_completed: boolean;
    onboarding_goal?: OnboardingGoal | null;
    residence_country_code?: string | null;
    residence_country_updated_at?: string | null;
    is_pro?: boolean | null;
    plan_type?: string | null;
    payment_status?: string | null;
    payment_amount?: number | null;
    payment_currency?: string | null;
    stripe_payment_intent_id?: string | null;
    stripe_checkout_session_id?: string | null;
    pro_unlocked_at?: string | null;
    created_at?: string;
    updated_at?: string;
    has_weddings?: boolean;
    dashboard_path?: string | null;
};

export type WeddingUsageSummary = {
    id: string;
    wedding_name: string;
    is_premium: boolean;
    payment_status: string | null;
    has_pro: boolean;
    guest_email_count: number;
    user_triggered_emails_used: number;
    user_triggered_emails_remaining: number | 'unlimited';
    user_triggered_emails_limit: number | 'unlimited';
    planner_usage: PlannerUsage;
};

export type AccountUsageSummary = {
    is_account_pro: boolean;
    active_weddings_count: number;
    active_weddings_limit: number | 'unlimited';
    weddings: WeddingUsageSummary[];
};

export const ACCOUNT_ONBOARDING_PATH = '/onboarding/account-type';

export function isAccountType(value: unknown): value is AccountType {
    return value === 'couple' || value === 'supplier';
}

const DISALLOWED_REDIRECT_PREFIXES = ['/login', '/signup', '/auth/callback', '/api'];

export function getSafeAppPath(value: string | null | undefined, fallback = '/dashboard') {
    if (!value) return fallback;
    const trimmed = value.trim();
    if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return fallback;
    if (trimmed.includes('\\') || /[\u0000-\u001f\u007f]/.test(trimmed)) return fallback;

    try {
        const parsed = new URL(trimmed, 'https://quickweds.invalid');
        if (parsed.origin !== 'https://quickweds.invalid') return fallback;
        if (DISALLOWED_REDIRECT_PREFIXES.some((prefix) => parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`))) {
            return fallback;
        }
        return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
        return fallback;
    }
}

export function getDefaultRoleRedirect(accountType?: AccountType | null) {
    if (accountType === 'supplier') return '/supplier/dashboard';
    if (accountType === 'couple') return '/dashboard';
    return ACCOUNT_ONBOARDING_PATH;
}

export function hasAccountPro(profile?: Pick<AccountProfile, 'is_pro' | 'payment_status'> | null) {
    return Boolean(profile?.is_pro) || profile?.payment_status === 'paid';
}

export function hasSupplierIntent(path?: string | null) {
    const safePath = getSafeAppPath(path, '');
    return safePath === '/supplier' || safePath.startsWith('/supplier/');
}

const SHARED_ACCOUNT_PREFIXES = ['/profile', '/settings', '/privacy', '/terms', '/cookies', '/support'];

export function isPathAllowedForAccountType(path: string, accountType: AccountType) {
    const safePath = getSafeAppPath(path, getDefaultRoleRedirect(accountType));

    if (safePath.startsWith(ACCOUNT_ONBOARDING_PATH)) return true;
    if (safePath.startsWith('/suppliers')) return true;
    if (SHARED_ACCOUNT_PREFIXES.some((prefix) => safePath === prefix || safePath.startsWith(`${prefix}/`) || safePath.startsWith(`${prefix}?`))) {
        return true;
    }

    if (accountType === 'supplier') {
        return safePath.startsWith('/supplier');
    }

    return !safePath.startsWith('/supplier');
}

export function getRoleAwareRedirect(accountType?: AccountType | null, requestedPath?: string | null) {
    if (!accountType) {
        const safeNext = getSafeAppPath(requestedPath, '');
        return safeNext ? `${ACCOUNT_ONBOARDING_PATH}?next=${encodeURIComponent(safeNext)}` : ACCOUNT_ONBOARDING_PATH;
    }

    const defaultPath = getDefaultRoleRedirect(accountType);
    const safeNext = getSafeAppPath(requestedPath, defaultPath);

    return isPathAllowedForAccountType(safeNext, accountType) ? safeNext : defaultPath;
}

export function getPostLoginRedirect(profile?: AccountProfile | null, requestedPath?: string | null) {
    // Only an explicit, validated catalog selection can start another site for a returning couple.
    if (hasTemplateUseIntent(requestedPath)) {
        if (profile?.account_type === 'supplier') return '/supplier/dashboard';
        if (!getTemplateUseIntent(requestedPath)) return '/templates?unavailable=1';
        return getRoleAwareRedirect(profile?.account_type || (profile?.has_weddings ? 'couple' : undefined), requestedPath);
    }

    // Returning users with weddings always land on the welcome dashboard so
    // they can see all their weddings and choose which one to open — regardless
    // of where the login flow started (builder, direct login, OAuth, etc.).
    if (profile?.has_weddings) return getDefaultRoleRedirect(profile.account_type || 'couple');

    // New users without an account type go to onboarding.
    if (!profile?.account_type) return getRoleAwareRedirect(null, requestedPath);

    const defaultPath = getDefaultRoleRedirect(profile.account_type);
    const safeNext = getSafeAppPath(requestedPath, defaultPath);

    return getRoleAwareRedirect(profile.account_type, safeNext);
}

export async function getClientAccountProfile(token: string) {
    const response = await fetch('/api/account/profile?includeUsage=false', {
        headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        const message = data.error || 'Unable to load account profile';
        if (response.status === 401 || String(message).toLowerCase().includes('auth session missing')) {
            throw new Error('Please sign in again to continue.');
        }
        throw new Error(message);
    }

    return data.profile as AccountProfile | null;
}

export async function updateClientAccountProfile(
    token: string,
    payload: { account_type?: AccountType; onboarding_completed?: boolean; residence_country_code?: string | null; onboarding_goal?: OnboardingGoal | null },
) {
    const response = await fetch('/api/account/profile', {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.error || 'Unable to save account profile');
    }

    return data.profile as AccountProfile;
}

export async function setClientAccountType(token: string, accountType: AccountType, residenceCountryCode?: string | null) {
    return updateClientAccountProfile(token, {
        account_type: accountType,
        ...(residenceCountryCode !== undefined ? { residence_country_code: residenceCountryCode } : {}),
    });
}

export async function completeClientOnboarding(token: string) {
    return updateClientAccountProfile(token, { onboarding_completed: true });
}

export async function getClientAccountProfileForIntent(token: string, requestedPath?: string | null) {
    const profile = await getClientAccountProfile(token);

    if (!profile?.account_type && hasSupplierIntent(requestedPath)) {
        return setClientAccountType(token, 'supplier');
    }

    return profile;
}

export async function getClientAccountSummary(token: string) {
    const response = await fetch('/api/account/profile', {
        headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        const message = data.error || 'Unable to load account profile and credits';
        if (response.status === 401 || String(message).toLowerCase().includes('auth session missing')) {
            throw new Error('Please sign in again to continue.');
        }
        throw new Error(message);
    }

    return {
        profile: data.profile as AccountProfile | null,
        usageSummary: (data.usageSummary || null) as AccountUsageSummary | null,
    };
}

export async function getClientAdminStatus(token: string) {
    const response = await fetch('/api/auth/check-admin', {
        headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) return false;

    const data = await response.json().catch(() => ({}));
    return Boolean(data?.isAdmin);
}
