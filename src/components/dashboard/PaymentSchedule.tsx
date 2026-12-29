"use client";

import { useRef, useState } from "react";
import { getCachedSession } from "@/lib/session-cache";
import type { paymentRows } from "@/lib/planner-budget";

type Props = {
  weddingId: string;
  kind: "vendor" | "budget";
  source: ReturnType<typeof paymentRows>[number];
  symbol: string;
  reload: () => Promise<void>;
};

export default function PaymentSchedule({ weddingId, kind, source, symbol, reload }: Props) {
  const { rows, markedPaid, available, paid, remaining } = source.payment;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const attempt = useRef<{ fingerprint: string; id: string } | null>(null);
  const saving = useRef(false);
  const money = (value: number) => symbol + value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  const field = "block mt-1 w-full min-w-0 rounded-lg border border-border bg-white p-2 text-sm";

  async function save(method: "POST" | "PATCH" | "DELETE", values: Record<string, unknown>, form?: HTMLFormElement) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const token = (await getCachedSession()).data.session?.access_token;
      if (!token) throw new Error("Please sign in again.");
      if (method === "POST") {
        const fingerprint = JSON.stringify(values);
        if (attempt.current?.fingerprint !== fingerprint) attempt.current = { fingerprint, id: crypto.randomUUID() };
        values.id = attempt.current.id;
      }
      const response = await fetch("/api/planner/progress", {
        method,
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, weddingId, type: "milestone" }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save installment.");
      if (form) {
        attempt.current = null;
        form.reset();
      }
      await reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Check your connection and try again.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <details className="col-span-full min-w-0 rounded-xl bg-neutral/40 px-3 text-left text-xs text-foreground">
      <summary className="cursor-pointer py-3 font-bold leading-relaxed">
        Installments · Paid {money(paid)} · Remaining {money(remaining)}
      </summary>
      <div className="space-y-3 pb-3">
        {markedPaid && <p>Marked paid in full. Clear the full payment status to manage installments.</p>}
        {!markedPaid && !remaining && !rows.length && <p>Enter a cost first to schedule payments.</p>}
        {rows.map(row => (
          <div key={row.id} className="border-t border-border pt-2">
            <p className="break-words font-semibold">{row.title} · {money(Number(row.amount))}</p>
            <p>Due {row.due_date}{row.paid_at ? " · Paid " + new Date(row.paid_at).toLocaleDateString() : ""}</p>
            {!markedPaid && <div className="flex flex-wrap gap-x-4">
              <button type="button" disabled={busy} className="min-h-11 underline" onClick={() => save("PATCH", { id: row.id, complete: !row.paid_at })}>
                {row.paid_at ? "Undo payment" : "Mark paid"}
              </button>
              <button type="button" disabled={busy} className="min-h-11 text-red-700 underline" onClick={() => {
                if (window.confirm("Remove this installment and its payment record?")) void save("DELETE", { id: row.id });
              }}>Remove</button>
            </div>}
          </div>
        ))}
        {available > 0 && <form className="grid min-w-0 gap-2" onSubmit={event => {
          event.preventDefault();
          const form = event.currentTarget;
          const values = new FormData(form);
          void save("POST", {
            title: String(values.get("title")).trim(), amount: Number(values.get("amount")), due_date: values.get("due"),
            planner_vendor_id: kind === "vendor" ? source.id : null,
            planner_budget_id: kind === "budget" ? source.id : null,
          }, form);
        }}>
          <label>Payment name<input className={field} name="title" placeholder="Reservation deposit" required maxLength={200} /></label>
          <label>Amount · {money(available)} unscheduled<input className={field} name="amount" required type="number" min="0.01" max={available} step="0.01" inputMode="decimal" /></label>
          <label>Due date<input className={field} name="due" required type="date" /></label>
          <button type="submit" disabled={busy} className="min-h-11 rounded-lg bg-primary px-3 font-bold text-white disabled:opacity-50">Add installment</button>
          <p>Record payments here after you pay the supplier. QuickWeds won’t send money.</p>
        </form>}
        {error && <p role="alert" className="text-red-700">{error}</p>}
      </div>
    </details>
  );
}
