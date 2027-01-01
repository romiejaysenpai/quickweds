'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { clearToolDraft, readToolDraft, type ToolDraft } from '@/lib/tool-draft';

type Props = { userId: string; workspace?: string; onSave?: (draft: ToolDraft) => Promise<boolean> };

export default function PendingTool({ userId, workspace, onSave }: Props) {
  const [draft, setDraft] = useState<ReturnType<typeof readToolDraft>>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const pending = readToolDraft(userId);
    if (!pending) return;
    setDraft(pending);
    const timeout = setTimeout(() => {
      if (readToolDraft(userId)?.expiresAt === pending.expiresAt) clearToolDraft();
      setDraft(null);
    }, pending.expiresAt - Date.now());
    return () => clearTimeout(timeout);
  }, [userId]);

  function dismiss() {
    clearToolDraft();
    setDraft(null);
  }

  async function save() {
    if (busy || !draft || !onSave) return;
    if (readToolDraft(userId)?.expiresAt !== draft.expiresAt) {
      setError('This draft has expired. Please create a new result in Free tools.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      if (await onSave(draft)) {
        dismiss();
        setSaved(true);
      } else {
        setError('This checklist has reached its free limit. Copy your result or choose a different workspace.');
      }
    } catch {
      setError('Unable to confirm the save. Check your checklist before trying again.');
    } finally {
      setBusy(false);
    }
  }

  if (saved) return <p role="status" className="mb-5 rounded-xl bg-white p-4 font-medium">Saved to General in your planner checklist.</p>;
  if (!draft || draft.userId !== userId) return null;
  return (
    <section className="mb-6 rounded-2xl border border-border bg-white p-5 text-sm leading-6">
      <h2 className="font-serif text-xl font-bold">{draft.title}</h2>
      {onSave ? (
        <>
          <p className="my-2">Add this note to the checklist for <strong className="break-words">{workspace}</strong>. People with planner access can read it.</p>
          <p className="whitespace-pre-wrap rounded-xl bg-neutral p-4 [overflow-wrap:anywhere]">{draft.result}</p>
          {error && <p role="alert" className="my-2">{error}</p>}
        </>
      ) : <p>Choose a wedding workspace to review and save your result.</p>}
      <div className="mt-3 flex flex-wrap items-center gap-4 font-semibold text-[#933f56]">
        {onSave ? (
          <button type="button" disabled={busy} onClick={save} className="min-h-11 rounded-xl bg-[#933f56] px-4 text-white">{busy ? 'Saving…' : 'Save to checklist'}</button>
        ) : <Link href="/planner" className="inline-flex min-h-11 items-center underline">Choose workspace</Link>}
        <button type="button" disabled={busy} onClick={dismiss} className="min-h-11">Discard draft</button>
      </div>
    </section>
  );
}
