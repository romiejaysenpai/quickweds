import type { ReactNode } from 'react';
import { ResourceShell } from '@/components/resources/ResourceShell';

export default function GuidesLayout({ children }: { children: ReactNode }) {
  return <ResourceShell>{children}</ResourceShell>;
}
