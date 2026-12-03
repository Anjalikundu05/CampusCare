import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect, forbidden } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, MapPin, ShieldAlert } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/current-user";
import { formatDuration } from "@/lib/responder/timing";
import { createClient } from "@/lib/supabase/server";
import {
  CancelPatientIncidentForm,
  IncidentRealtime,
  ResponderIncidentRealtime,
} from "./incident-live";

const statusLabels = {
  reported: "Reported",
  acknowledged: "Acknowledged",
  en_route: "En route",
  on_scene: "On scene",
  resolved: "Resolved",
  escalated: "Escalated",
  cancelled: "Cancelled as false alarm",
};

const incidentTypeLabels = {
  medical: "Medical",
  injury: "Injury",
  fire_related: "Fire-related incident",
  other: "Other campus incident",
};

function formatReportedAt(value) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function buildTimeline(incident) {
  const updates = (incident.events ?? [])
    .filter((event) => event.event_type === "status_changed" && event.to_status)
    .map((event) => ({
      status: event.to_status,
      occurredAt: event.created_at,
    }));

  const timeline = [
    { status: "reported", occurredAt: incident.reportedAt },
    ...updates,
  ];
  const terminal = ["resolved", "cancelled"].includes(incident.status);

  if (!terminal) {
    const recorded = new Set(timeline.map((event) => event.status));
    for (const status of ["acknowledged", "en_route", "on_scene", "resolved"]) {
      if (!recorded.has(status)) timeline.push({ status, occurredAt: null });
    }
  }

  return timeline;
}

function getResponderEventLabel(event) {
  if (event.event_type === "status_changed" && event.to_status) {
    return statusLabels[event.to_status] ?? "Status updated";
  }
  if (event.event_type === "escalated") return "Alert escalated";
  if (event.event_type === "assignment_changed") {
    return event.meta?.reason === "responder_off_duty"
      ? "Reassigned when responder went off duty"
      : "Incident assignment changed";
  }
  return event.event_type.replaceAll("_", " ");
}

function IncidentLoading() {
  return (
    <div aria-busy="true" className="space-y-4">
      <div className="h-12 w-48 animate-pulse rounded-xl bg-white" />
      <div className="h-72 animate-pulse rounded-2xl border border-[#b8adad] bg-white" />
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
          type: data[0].incident_type,
          status: data[0].status,
          location: data[0].location_name,
          zone: data[0].location_zone,
          locationNote: data[0].location_note,
          hasGps: data[0].has_gps,
          assignedFirstName: data[0].assigned_first_name,
          reportedAt: data[0].reported_at,
          isSimulated: data[0].is_simulated,
        }
      : null;

    if (incident) {
      const { data: events, error: eventsError } = await supabase
        .from("incident_events")
        .select("event_type, to_status, created_at")
        .eq("incident_id", id)
        .order("created_at", { ascending: true });
      if (eventsError) throw eventsError;
      incident.events = events ?? [];
    }
  } else if (role === "responder") {
    const { data, error } = await supabase.rpc("get_responder_incidents", {
      p_history: true,
      p_incident_id: id,
    });
    if (error) throw error;
    incident = data?.[0]
      ? {
          id: data[0].incident_id,
          type: data[0].type,
          status: data[0].status,
          location: data[0].location_name,
          zone: data[0].location_zone,
          reportedAt: data[0].reported_at,
          isSimulated: data[0].is_simulated,
        }
      : null;
    if (incident) {
      const { data: events, error: eventsError } = await supabase
        .from("incident_events")
        .select("event_type, from_status, to_status, meta, created_at")
        .eq("incident_id", id)
        .order("created_at", { ascending: true });
      if (eventsError) throw eventsError;
      incident.events = events ?? [];
    }
  } else {
    const { data, error } = await supabase
      .from("incidents")
      .select(
        "id, status, is_simulated, reported_at, campus_locations!incidents_location_id_fkey(name, zone)",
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
          isSimulated: data.is_simulated,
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
  const patientView = role === "patient";
  const responderView = role === "responder";
  const canCancel =
    patientView && ["reported", "escalated"].includes(incident.status);
  const timeline = patientView ? buildTimeline(incident) : [];

  const content = (
    <main className="mx-auto max-w-3xl bg-white pb-10 text-[#211d1d]">
      <Link
        className="inline-flex min-h-12 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[#302a2a] hover:bg-[#f5f2f2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#211d1d]"
        href={backHref}
      >
        <ArrowLeft aria-hidden="true" size={18} />
        Back to dashboard
      </Link>

      <section className="mt-3 rounded-2xl border border-[#b8adad] bg-white p-5 shadow-sm sm:p-7">
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#d64545] text-white">
            <ShieldAlert aria-hidden="true" size={23} />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#7b2525]">
              Campus response coordination
            </p>
            <h1 className="mt-1 text-xl font-extrabold tracking-tight text-[#211d1d] sm:text-2xl">
              Incident status
            </h1>
            <p className="mt-2 text-sm leading-6 text-[#4c4444]">
              Follow response updates for this report. CampusCare coordinates response and does not provide clinical guidance.
            </p>
            {incident.isSimulated ? (
              <p className="mt-3 inline-flex rounded-lg border border-[#b8dfd0] bg-[#e6f5ef] px-3 py-2 text-sm font-bold text-[#17694f]">
                SIMULATED INCIDENT — Demo only, not a real emergency report.
              </p>
            ) : null}
          </div>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-[#ded7d7] pt-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-[#5b5252]">Current status</dt>
            <dd className="mt-1 text-base font-extrabold text-[#211d1d]">
              {statusLabels[incident.status] ?? "Status update"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#5b5252]">Reported</dt>
            <dd className="mt-1 text-sm font-semibold text-[#211d1d]">
              {formatReportedAt(incident.reportedAt)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#5b5252]">Incident type</dt>
            <dd className="mt-1 text-sm font-semibold text-[#211d1d]">
              {incidentTypeLabels[incident.type] ?? "Campus incident"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#5b5252]">Campus location</dt>
            <dd className="mt-1 flex items-start gap-2 text-sm font-semibold text-[#211d1d]">
              <MapPin aria-hidden="true" className="mt-0.5 shrink-0" size={16} />
              <span>
                {incident.location || "Campus location"}
                {incident.zone ? ` / ${incident.zone}` : ""}
              </span>
            </dd>
            {incident.locationNote ? (
              <p className="mt-1 text-sm text-[#4c4444]">{incident.locationNote}</p>
            ) : null}
            {incident.hasGps ? (
              <p className="mt-1 text-xs font-medium text-[#4c4444]">
                GPS location was shared with the response team.
              </p>
            ) : null}
          </div>
          {patientView && incident.assignedFirstName ? (
            <div>
              <dt className="text-xs font-medium text-[#5b5252]">Assigned responder</dt>
              <dd className="mt-1 text-sm font-semibold text-[#211d1d]">
                {incident.assignedFirstName}
              </dd>
            </div>
          ) : null}
        </dl>

        {patientView ? (
          <section aria-labelledby="incident-timeline-title" className="mt-7 border-t border-[#ded7d7] pt-5">
            <h2 className="text-base font-extrabold text-[#211d1d]" id="incident-timeline-title">
              Response timeline
            </h2>
            <ol className="mt-5 space-y-0">
              {timeline.map((entry, index) => {
                const occurred = Boolean(entry.occurredAt);
                const isLast = index === timeline.length - 1;
                return (
                  <li className="relative flex min-h-16 gap-4" key={`${entry.status}-${index}`}>
                    {!isLast ? (
                      <span
                        aria-hidden="true"
                        className="absolute left-[9px] top-5 h-full border-l-2 border-[#d6cece]"
                      />
                    ) : null}
                    <span
                      aria-hidden="true"
                      className={`relative mt-1 size-5 shrink-0 rounded-full border-2 ${
                        occurred
                          ? "border-[#7b2525] bg-[#d64545]"
                          : "border-[#a99d9d] bg-white"
                      }`}
                    />
                    <div className="pb-5">
                      <p className={`text-sm font-bold ${occurred ? "text-[#211d1d]" : "text-[#5b5252]"}`}>
                        {statusLabels[entry.status] ?? "Status update"}
                      </p>
                      <p className="mt-1 text-xs text-[#5b5252]">
                        {occurred
                          ? formatReportedAt(entry.occurredAt)
                          : "Waiting for update"}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        ) : null}

        {responderView ? (
          <section aria-labelledby="responder-timeline-title" className="mt-7 border-t border-[#ded7d7] pt-5">
            <h2 className="text-base font-extrabold text-[#211d1d]" id="responder-timeline-title">
              Incident event timeline
            </h2>
            {!incident.events.length ? (
              <p className="mt-3 text-sm text-[#4c4444]">
                No response events have been recorded yet.
              </p>
            ) : (
              <ol className="mt-5 space-y-0">
                {[
                  {
                    event_type: "reported",
                    created_at: incident.reportedAt,
                  },
                  ...incident.events,
                ].map((event, index, events) => {
                  const previousEvent = events[index - 1];
                  const elapsedSeconds = previousEvent
                    ? Math.max(
                        0,
                        Math.floor(
                          (new Date(event.created_at).getTime() -
                            new Date(previousEvent.created_at).getTime()) /
                            1000,
                        ),
                      )
                    : null;
                  return (
                    <li className="relative flex min-h-16 gap-4" key={`${event.event_type}-${event.created_at}-${index}`}>
                      {index < events.length - 1 ? (
                        <span
                          aria-hidden="true"
                          className="absolute left-[9px] top-5 h-full border-l-2 border-[#d6cece]"
                        />
                      ) : null}
                      <span
                        aria-hidden="true"
                        className="relative mt-1 size-5 shrink-0 rounded-full border-2 border-[#7b2525] bg-[#d64545]"
                      />
                      <div className="pb-5">
                        <p className="text-sm font-bold capitalize text-[#211d1d]">
                          {event.event_type === "reported"
                            ? "Reported"
                            : getResponderEventLabel(event)}
                        </p>
                        <p className="mt-1 text-xs text-[#5b5252]">
                          {formatReportedAt(event.created_at)}
                          {elapsedSeconds !== null
                            ? ` · ${formatDuration(elapsedSeconds)} after previous event`
                            : ""}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        ) : null}

        {canCancel ? (
          <div className="mt-2 border-t border-[#ded7d7] pt-5">
            <p className="text-sm leading-5 text-[#4c4444]">
              You can cancel this report only before a responder starts handling it.
            </p>
            <CancelPatientIncidentForm incidentId={incident.id} />
          </div>
        ) : null}
      </section>
    </main>
  );

  return patientView ? (
    <IncidentRealtime incidentId={id} reporterId={profile.id}>
      {content}
    </IncidentRealtime>
  ) : responderView ? (
    <ResponderIncidentRealtime incidentId={id} userId={profile.id}>
      {content}
    </ResponderIncidentRealtime>
  ) : (
    content
  );
}

export default function IncidentNotificationPage({ params }) {
  return (
    <Suspense fallback={<IncidentLoading />}>
      <IncidentNotificationContent params={params} />
    </Suspense>
  );
}
