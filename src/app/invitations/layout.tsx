import type { ReactNode } from 'react';
import { ResourceShell } from '@/components/resources/ResourceShell';

export default function InvitationsLayout({ children }: { children: ReactNode }) {
  return (
    <ResourceShell>
      <main className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 sm:pb-24 sm:pt-10">
        {children}
      </main>
    </ResourceShell>
  );
}
