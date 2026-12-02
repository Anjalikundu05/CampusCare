import { Suspense } from "react";
import { connection } from "next/server";
import { forbidden, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui-custom/page-header";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import { QueueLive } from "./queue-live";

function QueueLoading() {
  return (
    <div aria-busy="true" aria-label="Loading OPD queue" className="space-y-4">
      {[0, 1].map((item) => (
        <div
          className="h-44 animate-pulse rounded-2xl border border-border bg-white shadow-card"
          key={item}
        />
      ))}
    </div>
  );
}

async function QueueContent() {
  await connection();
  const { session, profile, role } = await getCurrentUser();

  if (!session) redirect("/login");
  if (!profile || role !== "patient") forbidden();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_patient_queue_entries");

  return (
    <div className="pb-8">
      <PageHeader
        description="View the current status and assigned officer for your OPD queue entries."
        eyebrow="OPD queue"
        title="Your queue"
      />
      <div className="mt-7">
        <QueueLive
          initialEntries={error ? [] : (data ?? [])}
          initialError={
            error
              ? "Your queue could not be loaded right now. Please try again."
              : null
          }
          patientId={profile.id}
        />
      </div>
    </div>
  );
}

export default function PatientQueuePage() {
  return (
    <Suspense fallback={<QueueLoading />}>
      <QueueContent />
    </Suspense>
  );
}
