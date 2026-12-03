import { Suspense } from "react";
import { forbidden, redirect } from "next/navigation";
import { connection } from "next/server";
import { EmptyState } from "@/components/ui-custom/empty-state";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import { OfficerQueueActions } from "./queue-live";

async function OfficerQueueContent() {
  await connection();
  const { session, profile, role } = await getCurrentUser();
  if (!session) redirect("/login");
  if (!profile || role !== "medical_officer") forbidden();

  const supabase = await createClient();
  const { data: officer, error: officerError } = await supabase
    .from("officer_profiles")
    .select("id, designation, room_label, departments(name)")
    .eq("profile_id", profile.id)
    .maybeSingle();
  if (officerError) throw officerError;
  if (!officer) return (
    <EmptyState
      className="min-h-64"
      description="Ask an administrator to configure your officer profile."
      title="Officer profile unavailable"
    />
  );

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const { data: entries, error } = await supabase
    .from("opd_queue_entries")
    .select("id, patient_id, token_number, queue_order, status, checked_in_at, called_at")
    .eq("officer_id", officer.id)
    .eq("queue_date", today)
    .order("queue_order", { ascending: true });
  if (error) throw error;

  const patientIds = [...new Set((entries ?? []).map((entry) => entry.patient_id))];
  let patientById = {};
  if (patientIds.length) {
    const { data: patients, error: patientsError } = await supabase
      .from("profile_directory")
      .select("id, full_name, college_id")
      .in("id", patientIds);
    if (patientsError) throw patientsError;
    patientById = Object.fromEntries(
      (patients ?? []).map((patient) => [patient.id, patient]),
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <header>
        <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-primary">
          Officer queue
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-text">
          {officer.departments?.name || "Campus health services"}
        </h1>
        <p className="mt-1 text-sm text-muted-text">
          {officer.designation}{officer.room_label ? ` / ${officer.room_label}` : ""}
        </p>
      </header>
      <OfficerQueueActions
        entries={entries ?? []}
        patientById={patientById}
        officerId={officer.id}
      />
    </div>
  );
}

export default function OfficerQueuePage() {
  return (
    <Suspense fallback={<div className="h-72 animate-pulse rounded-2xl bg-white" />}>
      <OfficerQueueContent />
    </Suspense>
  );
}
