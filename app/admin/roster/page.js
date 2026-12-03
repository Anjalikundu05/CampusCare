import { Suspense } from "react";
import { connection } from "next/server";
import { AdminRoster } from "@/components/admin/admin-roster";
import { createClient } from "@/lib/supabase/server";

async function AdminRosterContent() {
  await connection();
  const supabase = await createClient();
  const [{ data: responders, error: responderError }, { data: shifts, error: shiftError }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name")
        .eq("role", "responder")
        .eq("active", true)
        .order("full_name"),
      supabase
        .from("responder_duty")
        .select("id, responder_id, shift_start, shift_end, priority_order, profiles(full_name)")
        .order("shift_start", { ascending: true }),
    ]);
  if (responderError) throw responderError;
  if (shiftError) throw shiftError;

  return <AdminRoster responders={responders ?? []} shifts={shifts ?? []} />;
}

export default function AdminRosterPage() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" className="rounded-2xl border border-border bg-white p-5 text-sm text-muted-text shadow-card sm:p-6">
          Loading responder roster...
        </div>
      }
    >
      <AdminRosterContent />
    </Suspense>
  );
}
