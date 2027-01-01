'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export default function CopyText({ text, label = 'Copy message' }: { text: string; label?: string }) {
  const [feedback, setFeedback] = useState<{ text: string; status: 'copied' | 'failed' }>();
  const status = feedback?.text === text ? feedback.status : 'ready';
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback({ text, status: 'copied' });
    } catch {
      setFeedback({ text, status: 'failed' });
    }
  }
  return (
    <button type="button" onClick={copy} aria-live="polite" className="[@media(scripting:none)]:hidden inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[#933f56] hover:underline">
      {status === 'copied' ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
      {status === 'copied' ? 'Copied' : status === 'failed' ? 'Select the text above to copy it manually' : label}
    </button>
  );
}
