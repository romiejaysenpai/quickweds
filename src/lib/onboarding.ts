import { getSafeAppPath } from '@/lib/account';

export type OnboardingGoal = 'site' | 'external' | 'guests' | 'planner';

export function isOnboardingGoal(value: unknown): value is OnboardingGoal {
    return value === 'site' || value === 'external' || value === 'guests' || value === 'planner';
}

export function getInitialOnboardingGoal(nextPath: string, savedGoal?: string | null): OnboardingGoal {
    const safePath = getSafeAppPath(nextPath, '');
    if (safePath) {
        const requested = new URL(safePath, 'https://quickweds.invalid');
        if (requested.pathname === '/builder') return 'site';
        if (requested.pathname === '/planner') {
            const goal = requested.searchParams.get('goal');
            if (goal === 'external' || goal === 'guests') return goal;
            return 'planner';
        }
    }
    return isOnboardingGoal(savedGoal) ? savedGoal : 'site';
}

export function getOnboardingDestination(goal: OnboardingGoal, nextPath?: string): string {
    if (goal === 'external') return '/planner?goal=external';
    if (goal === 'guests') return '/planner?goal=guests';
    if (goal === 'planner') return '/planner';

    const safePath = getSafeAppPath(nextPath, '');
    if (safePath && new URL(safePath, 'https://quickweds.invalid').pathname === '/builder') {
        return safePath;
    }
    return '/builder';
}
