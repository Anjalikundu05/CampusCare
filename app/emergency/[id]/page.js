import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect, forbidden } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, MapPin, ShieldAlert } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";

const statusLabels = {
  reported: "Reported",
  acknowledged: "Acknowledged",
  en_route: "Responder en route",
  on_scene: "Responder on scene",
  resolved: "Resolved",
  escalated: "Escalated",
  cancelled: "Cancelled",
};

function formatReportedAt(value) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function IncidentLoading() {
  return (
    <div aria-busy="true" className="space-y-4">
      <div className="h-12 w-48 animate-pulse rounded-xl bg-white" />
      <div className="h-72 animate-pulse rounded-2xl border-2 border-[#503434] bg-white" />
    </div>
  );
}

async function IncidentNotificationContent({ params }) {
  await connection();
  const { id } = await params;
  const { session, profile, role } = await getCurrentUser();
  if (!session) redirect("/login");
  if (!profile || !["patient", "responder", "admin"].includes(role)) forbidden();

  const supabase = await createClient();
  let incident;

  if (role === "patient") {
    const { data, error } = await supabase.rpc(
      "get_patient_incident_summary",
      { p_incident_id: id },
    );
    if (error) throw error;
    incident = data?.[0]
      ? {
          id: data[0].incident_id,
          status: data[0].status,
          location: data[0].location_name,
          zone: data[0].location_zone,
          reportedAt: data[0].reported_at,
        }
      : null;
  } else if (role === "responder") {
    const { data, error } = await supabase.rpc("get_responder_incidents", {
      p_history: true,
      p_incident_id: id,
    });
    if (error) throw error;
    incident = data?.[0]
      ? {
          id: data[0].incident_id,
          status: data[0].status,
          location: data[0].location_name,
          zone: data[0].location_zone,
          reportedAt: data[0].reported_at,
        }
      : null;
  } else {
    const { data, error } = await supabase
      .from("incidents")
      .select(
        "id, status, reported_at, campus_locations!incidents_location_id_fkey(name, zone)",
      )
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    incident = data
      ? {
          id: data.id,
          status: data.status,
          location: data.campus_locations?.name,
          zone: data.campus_locations?.zone,
          reportedAt: data.reported_at,
        }
      : null;
  }

  if (!incident) notFound();

  const backHref =
    role === "responder"
      ? "/responder"
      : role === "admin"
        ? "/admin"
        : "/patient";

  return (
    <main className="min-h-[calc(100vh-76px)]">
      <Link
        className="inline-flex min-h-12 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-text hover:bg-white"
        href={backHref}
      >
        <ArrowLeft aria-hidden="true" size={18} />
        Back to dashboard
      </Link>

      <section className="mt-4 rounded-2xl border-2 border-[#503434] bg-[#fff9f8] p-5 shadow-card sm:p-7">
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#503434] text-white">
            <ShieldAlert aria-hidden="true" size={23} />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#503434]">
              Campus response coordination
            </p>
            <h1 className="mt-1 text-xl font-bold tracking-tight text-[#302323] sm:text-2xl">
              Incident update
            </h1>
            <p className="mt-2 text-sm leading-6 text-[#594b4b]">
              This page shows coordination status and location only.
            </p>
          </div>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-[#e7d8d6] pt-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-[#716363]">Current status</dt>
            <dd className="mt-1 text-base font-bold text-[#302323]">
              {statusLabels[incident.status] ?? "Status update"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#716363]">Reported</dt>
            <dd className="mt-1 text-sm font-semibold text-[#302323]">
              {formatReportedAt(incident.reportedAt)}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs font-medium text-[#716363]">Campus location</dt>
            <dd className="mt-1 flex items-start gap-2 text-sm font-semibold text-[#302323]">
              <MapPin aria-hidden="true" className="mt-0.5 shrink-0" size={16} />
              <span>
                {incident.location || "Campus location"}
                {incident.zone ? ` / ${incident.zone}` : ""}
              </span>
            </dd>
          </div>
        </dl>
      </section>
    </main>
  );
}

export default function IncidentNotificationPage({ params }) {
  return (
    <Suspense fallback={<IncidentLoading />}>
      <IncidentNotificationContent params={params} />
    </Suspense>
  );
}
