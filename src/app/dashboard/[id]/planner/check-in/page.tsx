import { redirect } from 'next/navigation';

export default async function PlannerCheckInRedirectPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    redirect(`/dashboard/${encodeURIComponent(id)}/check-in`);
}
