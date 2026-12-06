import type { OnboardingGoal } from './onboarding';

type SetupWedding = {
    id: string;
    planner_only?: boolean;
    rsvp_page_enabled?: boolean;
    wedding_date?: string | null;
    venue_name?: string | null;
    rsvps?: Array<{ id: string }>;
};

export type SetupStepId = 'site' | 'details' | 'share' | 'planner';

export function getOnboardingChecklist(weddings: SetupWedding[], goal: OnboardingGoal = 'site') {
    const primary = goal === 'site' ? weddings.find((wedding) => !wedding.planner_only) || weddings[0] : weddings[0];
    const external = Boolean(primary?.planner_only) || (!primary && goal === 'external');
    const start = goal === 'site' ? '/builder' : `/planner${goal === 'external' || goal === 'guests' ? `?goal=${goal}` : ''}`;
    const detailsPath = primary ? (external ? `/dashboard/${primary.id}/connection` : `/builder?edit=${primary.id}`) : start;
    const steps = {
        planner: {
            id: 'planner' as const,
            title: 'Create your planning workspace',
            body: 'Start a workspace for your checklist, budget, suppliers, and guests.',
            href: primary ? `/dashboard/${primary.id}/planner` : start,
            done: Boolean(primary),
        },
        site: {
            id: 'site' as const,
            title: goal === 'planner' ? 'Optional: set up an RSVP page' : external ? 'Enable your RSVP page' : 'Create your wedding site',
            body: goal === 'planner' ? 'Add a guest-facing page whenever you are ready to collect replies.' : external ? 'Set up your QuickWeds RSVP page and connect it to your existing invitation.' : 'Choose a template and create your wedding website.',
            href: detailsPath,
            done: Boolean(primary && (!primary.planner_only || primary.rsvp_page_enabled)),
        },
        details: {
            id: 'details' as const,
            title: 'Add your event date and venue',
            body: 'Save both the wedding date and venue for this workspace.',
            href: detailsPath,
            done: Boolean(primary?.wedding_date?.trim() && primary?.venue_name?.trim()),
        },
        share: {
            id: 'share' as const,
            title: 'Add your first guest',
            body: 'Start your guest list. A pending invitation counts here; an RSVP is not required.',
            href: primary ? `/dashboard/${primary.id}?tab=guests` : start,
            done: Boolean(primary?.rsvps?.length),
        },
    };
    const order: SetupStepId[] = goal === 'site' ? ['site', 'details', 'share', 'planner']
        : goal === 'guests' ? ['planner', 'share', 'site', 'details']
        : goal === 'external' ? ['planner', 'site', 'details', 'share']
        : ['planner', 'share', 'details', 'site'];
    return order.map((id) => steps[id]);
}
