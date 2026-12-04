'use client';

import { Activity, useState, type ReactNode } from 'react';

/** Keep visited tab state while hidden effects pause; reactivation refreshes data. */
export default function RetainedPlannerTab({ active, children }: { active: boolean; children: ReactNode }) {
    const [visited, setVisited] = useState(active);
    if (active && !visited) {
        setVisited(true);
    }
    if (!active && !visited) return null;
    return <Activity mode={active ? 'visible' : 'hidden'}>{children}</Activity>;
}
