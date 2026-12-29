/** Costs are commitments regardless of whether money has already changed hands. */
export function calculatePlannerBudget(
  budgets: Array<{
    estimated_cost?: unknown;
    actual_cost?: unknown;
    is_paid?: boolean;
  }>,
  vendors: Array<{ amount?: unknown; payment_status?: string }>,
  foodDrinks: Array<{
    estimated_cost?: unknown;
    planner_vendor_id?: string | null;
  }>,
) {
  const amount = (value: unknown) => Math.max(0, Number(value) || 0);
  const budgetCommitted = budgets.reduce(
    (sum, item) =>
      sum + (amount(item.actual_cost) || amount(item.estimated_cost)),
    0,
  );
  const vendorCommitted = vendors.reduce(
    (sum, vendor) => sum + amount(vendor.amount),
    0,
  );
  const foodCommitted = foodDrinks
    .filter((item) => !item.planner_vendor_id)
    .reduce((sum, item) => sum + amount(item.estimated_cost), 0);
  const paid =
    budgets
      .filter((item) => item.is_paid)
      .reduce(
        (sum, item) =>
          sum + (amount(item.actual_cost) || amount(item.estimated_cost)),
        0,
      ) +
    vendors
      .filter((vendor) => vendor.payment_status?.toLowerCase() === "paid")
      .reduce((sum, vendor) => sum + amount(vendor.amount), 0);
  const committed = budgetCommitted + vendorCommitted + foodCommitted;
  return {
    committed,
    paid,
    outstanding: Math.max(0, committed - paid),
    budgetCommitted,
    vendorCommitted,
    foodCommitted,
  };
}

/** Installment payments belong to one cost; an overpayment cannot hide another cost. */
export function calculateInstallmentPaid(
  budgets: Array<{
    id: string;
    actual_cost?: unknown;
    estimated_cost?: unknown;
    is_paid?: boolean;
  }>,
  vendors: Array<{ id: string; amount?: unknown; payment_status?: string }>,
  milestones: Array<{
    planner_vendor_id?: string | null;
    planner_budget_id?: string | null;
    paid_at?: unknown;
    amount?: unknown;
  }>,
) {
  const positive = (value: unknown) =>
    Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;
  const paid = new Map<string, number>();
  for (const item of milestones) {
    if (!item.paid_at) continue;
    const key = item.planner_vendor_id
      ? `vendor:${item.planner_vendor_id}`
      : `budget:${item.planner_budget_id}`;
    paid.set(key, (paid.get(key) || 0) + positive(item.amount));
  }
  return (
    vendors.reduce(
      (sum, item) =>
        sum +
        (item.payment_status?.toLowerCase() === "paid"
          ? 0
          : Math.min(
              positive(item.amount),
              paid.get(`vendor:${item.id}`) || 0,
            )),
      0,
    ) +
    budgets.reduce(
      (sum, item) =>
        sum +
        (item.is_paid
          ? 0
          : Math.min(
              positive(item.actual_cost) || positive(item.estimated_cost),
              paid.get(`budget:${item.id}`) || 0,
            )),
      0,
    )
  );
}

export type Installment = {
  id: string;
  title: string;
  amount: number | string;
  due_date: string;
  paid_at: string | null;
  planner_vendor_id: string | null;
  planner_budget_id: string | null;
};

type Cost = {
  id: string;
  amount?: unknown;
  actual_cost?: unknown;
  estimated_cost?: unknown;
  payment_status?: string;
  is_paid?: boolean;
};

const cents = (value: unknown) => Math.max(0, Math.round((Number(value) || 0) * 100));

/** Project a schedule onto each source without changing its stored paid flag. */
export function paymentRows<T extends Cost>(kind: "vendor" | "budget", sources: T[], milestones: Installment[]) {
  const groups = new Map<string, Installment[]>();
  for (const row of milestones) {
    const id = kind === "vendor" ? row.planner_vendor_id : row.planner_budget_id;
    if (!id) continue;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(row);
  }
  return sources.map(source => {
    const rows = groups.get(source.id) || [];
    const total = kind === "vendor" ? cents(source.amount) : cents(source.actual_cost) || cents(source.estimated_cost);
    const markedPaid = kind === "vendor" ? source.payment_status?.toLowerCase() === "paid" : Boolean(source.is_paid);
    const scheduled = rows.reduce((sum, row) => sum + cents(row.amount), 0);
    const received = rows.reduce((sum, row) => sum + (row.paid_at ? cents(row.amount) : 0), 0);
    const paid = markedPaid ? total : Math.min(total, received);
    const complete = markedPaid || (total > 0 && paid === total);
    return {
      ...source,
      ...(kind === "budget" ? { is_paid: complete } : { payment_status: complete ? "paid" : paid ? "partial" : source.payment_status }),
      payment: {
        rows, markedPaid, complete, paid: paid / 100,
        remaining: (total - paid) / 100,
        available: complete ? 0 : Math.max(0, total - scheduled) / 100,
      },
    };
  });
}
