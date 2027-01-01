'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bookmark } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { stageTool, type ToolDraft } from '@/lib/tool-draft';
import { trackAcquisition } from '@/lib/acquisition';

export default function SaveToolResult(draft: ToolDraft) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [error, setError] = useState(false);
  function start() {
    try {
      stageTool(draft, user?.id ?? null);
    } catch {
      setError(true);
      return;
    }
    trackAcquisition('tool_save_started', 'tools');
    router.push(user ? '/planner' : '/signup?next=%2Fplanner');
  }
  return (
    <div>
      <button type="button" disabled={loading} onClick={start} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#933f56] px-4 py-2 text-sm font-bold text-white hover:bg-[#783347] disabled:opacity-60">
        <Bookmark aria-hidden size={16} /> Save to QuickWeds
      </button>
      <p className="mt-2 text-xs leading-5 text-text-secondary">
        {user ? 'Choose a workspace' : 'Sign up or sign in'} to review this as a checklist note. Keep this tab open. The draft expires in one hour.
      </p>
      {error && <p role="alert" className="mt-2 text-sm">This browser blocked session storage. Copy or download the result instead.</p>}
    </div>
  );
}
