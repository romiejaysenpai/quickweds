import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedRequest } from "@/lib/api-rate-limit";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { getWeddingAccess } from "@/lib/wedding-access";
import { z } from "zod";
export const dynamic = "force-dynamic";
const milestone = z
  .object({
    type: z.literal("milestone"),
    id: z.uuid(),
    title: z.string().trim().min(1).max(200),
    amount: z.coerce
      .number()
      .positive()
      .max(999999999)
      .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 0.00001),
    due_date: z.iso.date(),
    planner_vendor_id: z.uuid().nullable(),
    planner_budget_id: z.uuid().nullable(),
  })
  .refine(
    (row) => Boolean(row.planner_vendor_id) !== Boolean(row.planner_budget_id),
  );
const gift = z.object({
  type: z.literal("gift"),
  id: z.uuid(),
  from_name: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(1000),
  rsvp_id: z.uuid().nullable(),
});
export async function GET(req: NextRequest) {
  return handle(req);
}
export async function POST(req: NextRequest) {
  return handle(req);
}
export async function DELETE(req: NextRequest) {return handle(req);}
export async function PATCH(req: NextRequest) {
  return handle(req);
}
function isSchemaMissingError(error: any) {
  const code = String(error?.code || "");
  const text = `${error?.message || ""} ${error?.details || ""}`.toLowerCase();
  return (
    code === "42703" ||
    code === "42P01" ||
    code === "PGRST204" ||
    code === "PGRST205" ||
    text.includes("schema cache") ||
    text.includes("does not exist")
  );
}

const OPTIONAL_PROGRESS_TABLES = new Set([
  "planner_payment_milestones",
  "planner_gifts",
  "planner_activity",
]);

async function handle(req: NextRequest) {
  const auth = await getAuthenticatedRequest(req, "AUTHENTICATED_DEFAULT");
  if (auth.response) return auth.response;
  const body = req.method === "GET" ? {} : await req.json().catch(() => ({}));
  const weddingId = String(
    req.nextUrl.searchParams.get("weddingId") || body.weddingId || "",
  );
  if (!weddingId || weddingId.length > 100)
    return NextResponse.json(
      { error: "Wedding ID required." },
      { status: 400 },
    );
  try {
    const db = getSupabaseAdminClient() as any;
    let access;
    try {
      access = await getWeddingAccess(db, auth.user, weddingId, {
        select:
          "id,user_id,currency,total_budget,wedding_date,rsvp_events,planner_only",
      });
    } catch (accessError) {
      if (!isSchemaMissingError(accessError)) throw accessError;
      access = await getWeddingAccess(db, auth.user, weddingId, {
        select: "id,user_id,currency,total_budget,wedding_date,rsvp_events",
      });
      if (access.wedding) access.wedding = { ...access.wedding, planner_only: false };
    }
    if (!access.wedding || !access.canManage)
      return NextResponse.json(
        { error: "Planner access required." },
        { status: 403 },
      );
    const canManageFinances = access.role !== "coordinator" || access.coordinatorFinance === true;
    if (req.method === "GET") {
      const tables = [
        "planner_payment_milestones",
        "planner_gifts",
        "planner_activity",
        "rsvps",
        "seating_assignments",
        "planner_tasks",
        "planner_budgets",
        "planner_vendors",
        "planner_food_drinks",
      ];
      const results = await Promise.all(
        tables.map((table) =>
          !canManageFinances && ["planner_budgets", "planner_payment_milestones"].includes(table)
            ? { data: [], error: null }
            : db
            .from(table)
            .select(
              table === "planner_vendors" && !canManageFinances
                ? "id, role, name, email, phone"
                : table === "rsvps"
                ? "id,guest_name,attendance,rsvp_status,num_guests,plus_one_allowed,plus_one_name,plus_one_rsvp_status,meal_preference,dietary_details,children_count,event_responses"
                : "*",
              table === "planner_payment_milestones" ? { count: "exact" } : undefined,
            )
            .eq("wedding_id", weddingId)
            .order(table === "planner_activity" ? "created_at" : "id", {
              ascending: table !== "planner_activity",
            })
            .limit(table === "planner_activity" ? 100 : 5001),
        ),
      );
      const data: Record<string, unknown> = {
        wedding: canManageFinances ? access.wedding : { ...access.wedding, total_budget: undefined },
        canManageFinances,
        canManageGifts: access.role !== "coordinator",
      };
      for (let i = 0; i < tables.length; i++) {
        if (results[i].error) {
          if (
            OPTIONAL_PROGRESS_TABLES.has(tables[i]) &&
            isSchemaMissingError(results[i].error)
          ) {
            console.warn(
              `Planner progress skipped missing table ${tables[i]}:`,
              results[i].error.message || results[i].error,
            );
            data[tables[i]] = [];
            continue;
          }
          throw results[i].error;
        }
        if (results[i].data?.length > 5000 || (results[i].count ?? 0) > (results[i].data?.length ?? 0))
          return NextResponse.json(
            {
              error:
                "This planner is too large for the overview. Use the individual planning tools.",
            },
            { status: 413 },
          );
        data[tables[i]] = results[i].data || [];
      }
      return NextResponse.json(data, {
        headers: { "Cache-Control": "no-store" },
      });
    }
    if (access.role === "coordinator" && (!canManageFinances || body?.type !== "milestone"))
      return NextResponse.json(
        { error: "You don’t have permission to update this record." },
        { status: 403 },
      );
    if (req.method === "POST") {
      const parsed = z.union([milestone, gift]).safeParse(body);
      if (!parsed.success)
        return NextResponse.json(
          { error: "Check the name, date, linked item, and amount." },
          { status: 400 },
        );
      const { type, ...values } = parsed.data;
      const table =
        type === "gift" ? "planner_gifts" : "planner_payment_milestones";

      // Verify any linked records belong to the same wedding before writing
      if (type === "milestone") {
        const ms = parsed.data;
        if (ms.planner_vendor_id) {
          const { data: vendorRow } = await db
            .from("planner_vendors")
            .select("id")
            .eq("id", ms.planner_vendor_id)
            .eq("wedding_id", weddingId)
            .maybeSingle();
          if (!vendorRow) {
            return NextResponse.json(
              { error: "Linked vendor does not belong to this wedding." },
              { status: 400 },
            );
          }
        }
        if (ms.planner_budget_id) {
          const { data: budgetRow } = await db
            .from("planner_budgets")
            .select("id")
            .eq("id", ms.planner_budget_id)
            .eq("wedding_id", weddingId)
            .maybeSingle();
          if (!budgetRow) {
            return NextResponse.json(
              { error: "Linked budget item does not belong to this wedding." },
              { status: 400 },
            );
          }
        }
      } else if (parsed.data.rsvp_id) {
        const { data: rsvpRow } = await db
          .from("rsvps")
          .select("id")
          .eq("id", parsed.data.rsvp_id)
          .eq("wedding_id", weddingId)
          .maybeSingle();
        if (!rsvpRow) {
          return NextResponse.json(
            { error: "Linked guest RSVP does not belong to this wedding." },
            { status: 400 },
          );
        }
      }

      // Client UUID makes a retried create idempotent without querying other weddings.
      const { data: existing, error: existingError } = await db
        .from(table)
        .select("id")
        .eq("id", values.id)
        .eq("wedding_id", weddingId)
        .maybeSingle();
      if (existingError) throw existingError;
      if (existing) {
        return NextResponse.json({ success: true, id: existing.id });
      }
      const { error } = await db
        .from(table)
        .insert({ ...values, wedding_id: weddingId });
      if (error) {
        if (error.code === "P0001" && type === "milestone") {
          return NextResponse.json({ error: "Check the linked cost and its remaining unscheduled amount." }, { status: 400 });
        }
        if (error.code === "23505") {
          return NextResponse.json(
            { error: "Invalid request." },
            { status: 409 },
          );
        }
        throw error;
      }
      return NextResponse.json({ success: true, id: values.id });
    }
    if(req.method==='DELETE'){
      const parsed=z.object({id:z.uuid(),type:z.enum(['gift','milestone'])}).safeParse(body);
      if(!parsed.success)return NextResponse.json({error:'Invalid removal request.'},{status:400});
      const {data,error}=await db.from(parsed.data.type==='gift'?'planner_gifts':'planner_payment_milestones').delete().eq('id',parsed.data.id).eq('wedding_id',weddingId).select('id').maybeSingle();
      if(error)throw error;if(!data)return NextResponse.json({error:'Item not found.'},{status:404});return NextResponse.json({success:true});
    }
    const parsed = z
      .object({
        id: z.uuid(),
        type: z.enum(["gift", "milestone"]),
        complete: z.boolean(),
      })
      .safeParse(body);
    if (!parsed.success)
      return NextResponse.json({ error: "Invalid update." }, { status: 400 });
    const { id, type, complete } = parsed.data;
    const { data, error } = await db
      .from(type === "gift" ? "planner_gifts" : "planner_payment_milestones")
      .update({
        [type === "gift" ? "thank_you_completed_at" : "paid_at"]: complete
          ? new Date().toISOString()
          : null,
      })
      .eq("id", id)
      .eq("wedding_id", weddingId)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data)
      return NextResponse.json({ error: "Item not found." }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Planner progress failed:", error);
    return NextResponse.json(
      { error: "Unable to load or save planner progress. Please retry." },
      { status: 500 },
    );
  }
}
