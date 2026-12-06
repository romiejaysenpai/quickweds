import { getTemplateUseIntent } from '@/lib/template-use';

export default function TemplateAuthNotice({ nextPath }: { nextPath: string | null | undefined }) {
    const selection = getTemplateUseIntent(nextPath);
    if (!selection) return null;

    return (
        <aside aria-label="Selected wedding design" className="mb-6 rounded-2xl border border-primary/20 bg-primary/5 p-4 text-sm text-foreground">
            <p className="font-bold">Continue with {selection.name}</p>
            <p className="mt-2 leading-6 text-text-secondary">Sign in or create an account to personalize this design. Your selection will be carried into the builder.</p>
            {selection.requiresPro && <p className="mt-2 font-semibold text-primary">Free to build and preview · Pro required to publish</p>}
        </aside>
    );
}
