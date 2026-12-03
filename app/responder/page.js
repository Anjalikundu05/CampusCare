import { Suspense } from "react";
import Link from "next/link";
import {
  Ambulance,
  Bell,
  CircleHelp,
  Clock3,
  Flame,
  MapPin,
  ShieldAlert,
  Stethoscope,
  Timer,
} from "lucide-react";
import { forbidden, redirect } from "next/navigation";
import { connection } from "next/server";
import { DashboardMetric } from "@/components/dashboard/metric-card";
import { DashboardSectionError } from "@/components/dashboard/section-error";
import { EmptyState } from "@/components/ui-custom/empty-state";
import { getCurrentUser } from "@/lib/auth/current-user";
import {
  formatCampusDateTime,
  formatElapsedTime,
  getCampusDayWindow,
} from "@/lib/campus-time";
import {
  formatDuration,
  getResponseTimeStats,
} from "@/lib/responder/timing";
import { createClient } from "@/lib/supabase/server";
import {
  IncidentLiveTiming,
  IncidentStatusActions,
  ResponderIncidentTabs,
  ResponderDutyControl,
  ResponderRealtime,
} from "./incident-controls";

const incidentTypeLabels = {
  medical: { label: "Medical support", icon: Stethoscope },
  injury: { label: "Injury", icon: Ambulance },
  fire_related: { label: "Fire-related incident", icon: Flame },
  other: { label: "Other campus incident", icon: CircleHelp },
};

const incidentStatusLabels = {
  reported: "New alert",
  escalated: "Escalated",
  acknowledged: "Acknowledged",
  en_route: "En route",
  on_scene: "On scene",
  resolved: "Resolved",
};

function ResponderLoading() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div className="h-24 animate-pulse rounded-2xl bg-[#2f2929]" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div className="h-32 animate-pulse rounded-2xl bg-white" key={item} />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-2xl bg-[#2f2929]" />
    </div>
  );
}

function IncidentCard({
  incident,
  history = false,
  escalationStartedAt,
  serverNow,
}) {
  const urgent = ["reported", "escalated"].includes(incident.status);
  const incidentType = incidentTypeLabels[incident.type] ?? {
    label: "Campus incident",
    icon: ShieldAlert,
  };
  const TypeIcon = incidentType.icon;
  const responseTime = incident.acknowledged_at
    ? formatElapsedTime(incident.reported_at, incident.acknowledged_at)
    : formatElapsedTime(incident.reported_at);

  return (
    <li
      className={`rounded-2xl border-2 p-5 shadow-card sm:p-6 ${
        urgent
          ? "border-[#503434] bg-[#2f2929] text-white"
          : "border-border bg-white text-text"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <TypeIcon aria-hidden="true" size={17} />
            <p className={`text-xs font-bold uppercase tracking-[0.12em] ${
              urgent ? "text-[#ffc16b]" : "text-primary"
            }`}>
              {incidentType.label}
            </p>
            {urgent ? (
              <span
                aria-label="New assignment awaiting acknowledgement"
                className="size-2.5 animate-pulse rounded-full bg-danger"
                role="img"
              />
            ) : null}
          </div>
          <h3 className="mt-2 text-base font-semibold">
            {incident.location_name}
          </h3>
          <p className={`mt-1 text-xs ${urgent ? "text-[#d5c9c9]" : "text-muted-text"}`}>
            {incident.location_zone}
            {incident.location_note ? ` / ${incident.location_note}` : ""}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          {incident.is_simulated ? (
            <span className="inline-flex min-h-8 items-center rounded-full border border-[#b8dfd0] bg-[#e6f5ef] px-3 text-xs font-bold text-[#17694f]">
              Simulated
            </span>
          ) : null}
          <span
            className={`inline-flex min-h-8 items-center rounded-full px-3 text-xs font-bold ${
              urgent ? "bg-[#503434] text-[#ffd18d]" : "bg-primary-soft text-primary"
            }`}
          >
            {incidentStatusLabels[incident.status] ?? incident.status}
          </span>
        </div>
      </div>

      <dl className={`mt-5 grid gap-4 border-t pt-4 sm:grid-cols-2 ${
        urgent ? "border-[#6a5656]" : "border-border"
      }`}>
        <div>
          <dt className={`text-[11px] ${urgent ? "text-[#c8bcbc]" : "text-muted-text"}`}>
            Reported
          </dt>
          <dd className="mt-1 text-sm font-semibold">
            {formatCampusDateTime(incident.reported_at, {
              day: "numeric",
              month: "short",
              hour: "numeric",
              minute: "2-digit",
            })}
          </dd>
        </div>
        <div>
          <dt className={`text-[11px] ${urgent ? "text-[#c8bcbc]" : "text-muted-text"}`}>
            Response time
          </dt>
          <dd className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
            <Timer aria-hidden="true" size={15} />
            {incident.resolved_at
              ? formatElapsedTime(incident.reported_at, incident.resolved_at)
              : incident.acknowledged_at
                ? `Acknowledged in ${responseTime}`
                : `${responseTime} since report`}
          </dd>
        </div>
        <div>
          <dt className={`text-[11px] ${urgent ? "text-[#c8bcbc]" : "text-muted-text"}`}>
            Reporter
          </dt>
          <dd className="mt-1 text-sm font-semibold">
            {incident.is_simulated
              ? "Demo reporter (identity hidden)"
              : incident.reporter_name}
          </dd>
          {!incident.is_simulated && incident.reporter_phone ? (
            <a
              className={`mt-1 inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold underline underline-offset-2 ${
                urgent ? "text-white" : "text-primary"
              }`}
              href={`tel:${incident.reporter_phone}`}
            >
              Contact reporter
            </a>
          ) : null}
        </div>
        <div>
          <dt className={`text-[11px] ${urgent ? "text-[#c8bcbc]" : "text-muted-text"}`}>
            Coordination note
          </dt>
          <dd className="mt-1 text-sm leading-5">
            {incident.short_note || "No additional coordination note"}
          </dd>
        </div>
        {history ? (
          <div>
            <dt className={`text-[11px] ${urgent ? "text-[#c8bcbc]" : "text-muted-text"}`}>
              Outcome
            </dt>
            <dd className="mt-1 text-sm font-semibold">
              {incident.resolution_category?.replaceAll("_", " ") ?? "Not recorded"}
            </dd>
          </div>
        ) : null}
      </dl>

      {!history ? (
        <IncidentLiveTiming
          acknowledgementStartedAt={escalationStartedAt}
          acknowledgementTimeoutSeconds={incident.ack_timeout_seconds}
          awaitingAcknowledgement={urgent}
          reportedAt={incident.reported_at}
          serverNow={serverNow}
        />
      ) : null}
      {!history ? (
        <IncidentStatusActions
          incident={incident}
          key={`status-actions-${incident.status}`}
        />
      ) : null}
      <Link
        className={`mt-3 inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold ${
          urgent ? "text-white" : "text-primary"
        }`}
        href={`/emergency/${incident.incident_id}`}
      >
        <MapPin aria-hidden="true" size={14} />
        View response details
      </Link>
    </li>
  );
}

async function ResponderDashboard() {
  await connection();
  const { session, profile, role } = await getCurrentUser();
  if (!session) redirect("/login");
  if (!profile || role !== "responder") forbidden();

  const supabase = await createClient();
  const [activeResult, historyResult, dutyResult, notificationResult] =
    await Promise.all([
      supabase.rpc("get_responder_incidents", {
        p_history: false,
        p_incident_id: null,
      }),
      supabase.rpc("get_responder_incidents", {
        p_history: true,
        p_incident_id: null,
      }),
      supabase.rpc("get_responder_duty_status"),
      supabase
        .from("notifications")
        .select("id, title, body, link, created_at, read_at")
        .eq("user_id", profile.id)
        .order("created_at", { ascending: false })
        .limit(4),
    ]);

  for (const result of [activeResult, historyResult, dutyResult, notificationResult]) {
    if (result.error) throw result.error;
  }

  const incidents = activeResult.data ?? [];
  const history = historyResult.data ?? [];
  const { start } = getCampusDayWindow();
  const resolvedToday = history.filter(
    (incident) =>
      incident.resolved_at && incident.resolved_at >= start,
  ).length;
  const duty = dutyResult.data?.[0] ?? {
    is_on_duty: false,
    shift_end_at: null,
    server_now: new Date().toISOString(),
  };
  const incidentIds = incidents.map((incident) => incident.incident_id);
  const escalationStartedAtById = new Map();
  if (incidentIds.length) {
    const { data: escalationEvents, error: escalationEventsError } = await supabase
      .from("incident_events")
      .select("incident_id, created_at")
      .in("incident_id", incidentIds)
      .eq("event_type", "escalated")
      .order("created_at", { ascending: false });

    if (escalationEventsError) throw escalationEventsError;
    for (const event of escalationEvents ?? []) {
      if (!escalationStartedAtById.has(event.incident_id)) {
        escalationStartedAtById.set(event.incident_id, event.created_at);
      }
    }
  }
  const newAlerts = incidents.filter((incident) =>
    ["reported", "escalated"].includes(incident.status),
  );
  const assigned = incidents.filter(
    (incident) => !["reported", "escalated"].includes(incident.status),
  );
  const serverNow = new Date(duty.server_now);
  const shiftDefault = new Date(serverNow.getTime() + 4 * 60 * 60 * 1000);
  const shiftStartMinimum = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(serverNow)
    .replace(" ", "T");
  const shiftEndDefault = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(shiftDefault)
    .replace(" ", "T");
  const responseStats = getResponseTimeStats(history);
  const emptyHistory = (
    <EmptyState
      className="min-h-36"
      description="Resolved assigned incidents will be retained here."
      icon={Clock3}
      title="No resolved requests yet"
    />
  );

  return (
    <div className="space-y-6 pb-8">
      <header className="rounded-2xl border-2 border-[#503434] bg-[#2f2929] p-5 text-white shadow-card sm:p-7">
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-danger text-white">
            <Ambulance aria-hidden="true" size={23} />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#ffc16b]">
              Campus response coordination
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight">
              Responder dashboard
            </h2>
            <p className="mt-1 text-sm leading-6 text-[#d5c9c9]">
              {profile.full_name}, active requests assigned to your response account.
            </p>
            <p className="mt-2 text-sm font-bold text-white">
              {duty.is_on_duty && duty.shift_end_at
                ? `On duty until ${formatCampusDateTime(duty.shift_end_at, {
                    hour: "numeric",
                    minute: "2-digit",
                  })}`
                : "Off duty"}
            </p>
          </div>
        </div>
      </header>

      <ResponderRealtime userId={profile.id}>
        <section
          aria-label="Emergency response summary"
          className="grid grid-cols-2 gap-3 xl:grid-cols-4"
        >
          <DashboardMetric
            icon={ShieldAlert}
            label="New emergency alerts"
            value={newAlerts.length}
            helper="Reported or escalated"
            tone="urgent"
          />
          <DashboardMetric
            icon={Ambulance}
            label="Assigned requests"
            value={incidents.length}
            helper="Active incidents assigned to you"
            tone="urgent"
          />
          <DashboardMetric
            icon={Clock3}
            label="Resolved today"
            value={resolvedToday}
            helper="Requests with completed timelines"
          />
          <DashboardMetric
            icon={Bell}
            label="Unread notifications"
            value={(notificationResult.data ?? []).filter((item) => !item.read_at).length}
            helper="Recent responder updates"
          />
        </section>

        <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.7fr)]">
          <div className="space-y-6">
            <ResponderIncidentTabs
              activeCount={incidents.length}
              activeContent={
                <div className="space-y-6" id="incidents">
                  <section aria-labelledby="new-alerts-heading">
                    <div className="mb-3 flex items-end justify-between gap-3">
                      <div>
                        <h2 className="text-base font-semibold text-text" id="new-alerts-heading">
                          New emergency alerts
                        </h2>
                        <p className="mt-1 text-xs text-muted-text">
                          Acknowledge new or escalated requests promptly.
                        </p>
                      </div>
                      <span className="inline-flex min-h-8 items-center rounded-full bg-[#fff0ef] px-3 text-xs font-bold text-danger">
                        {newAlerts.length} active
                      </span>
                    </div>
                    {!newAlerts.length ? (
                      <EmptyState
                        className="min-h-40"
                        description="New assigned emergency alerts will appear here."
                        icon={ShieldAlert}
                        title="No new alerts"
                      />
                    ) : (
                      <ul className="space-y-4">
                        {newAlerts.map((incident) => (
                          <IncidentCard
                            escalationStartedAt={escalationStartedAtById.get(incident.incident_id)}
                            incident={incident}
                            key={incident.incident_id}
                            serverNow={duty.server_now}
                          />
                        ))}
                      </ul>
                    )}
                  </section>

                  <section aria-labelledby="assigned-heading">
                    <div className="mb-3">
                      <h2 className="text-base font-semibold text-text" id="assigned-heading">
                        Assigned emergency requests
                      </h2>
                      <p className="mt-1 text-xs text-muted-text">
                        Continue updates through arrival and resolution.
                      </p>
                    </div>
                    {!assigned.length ? (
                      <EmptyState
                        className="min-h-40"
                        description="Accepted requests will appear here until they are resolved."
                        icon={Ambulance}
                        title="No accepted requests"
                      />
                    ) : (
                      <ul className="space-y-4">
                        {assigned.map((incident) => (
                          <IncidentCard
                            incident={incident}
                            key={incident.incident_id}
                            serverNow={duty.server_now}
                          />
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              }
              historyContent={
                <section aria-labelledby="resolution-heading" id="activity">
                  <div className="mb-3">
                    <h2 className="text-base font-semibold text-text" id="resolution-heading">
                      Resolution tracking
                    </h2>
                    <p className="mt-1 text-xs text-muted-text">
                      Report-to-resolution time for your completed responses.
                    </p>
                  </div>
                  <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      ["Resolved", String(responseStats.count)],
                      ["Average", responseStats.averageSeconds === null ? "—" : formatDuration(responseStats.averageSeconds)],
                      ["Fastest", responseStats.fastestSeconds === null ? "—" : formatDuration(responseStats.fastestSeconds)],
                      ["Longest", responseStats.slowestSeconds === null ? "—" : formatDuration(responseStats.slowestSeconds)],
                    ].map(([label, value]) => (
                      <div className="rounded-xl border border-border bg-white p-3 shadow-card" key={label}>
                        <p className="text-[11px] font-medium text-muted-text">{label}</p>
                        <p className="mt-1 text-sm font-bold text-text">{value}</p>
                      </div>
                    ))}
                  </div>
                  {!history.length ? (
                    emptyHistory
                  ) : (
                    <ul className="space-y-3">
                      {history.slice(0, 8).map((incident) => (
                        <IncidentCard
                          history
                          incident={incident}
                          key={incident.incident_id}
                        />
                      ))}
                    </ul>
                  )}
                </section>
              }
            />
          </div>

          <aside className="space-y-5">
            <ResponderDutyControl
              defaultShiftEnd={shiftEndDefault}
              isOnDuty={duty.is_on_duty}
              key={`duty-${duty.is_on_duty}-${duty.shift_end_at ?? "none"}`}
              minimumShiftStart={shiftStartMinimum}
              shiftEndAt={duty.shift_end_at}
            />
            <section
              className="rounded-2xl border border-border bg-white p-5 shadow-card"
              id="support"
            >
              <h2 className="text-base font-semibold text-text">
                Duty and response status
              </h2>
              <p className="mt-2 text-xs leading-5 text-muted-text">
                {duty.is_on_duty && duty.shift_end_at
                  ? `Your current shift ends ${formatCampusDateTime(duty.shift_end_at, {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      hour: "numeric",
                      minute: "2-digit",
                    })}.`
                  : "Start a duty shift to receive new responder assignments."}
              </p>
              <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-muted-text">
                <MapPin aria-hidden="true" className="mt-0.5 shrink-0" size={14} />
                Incident locations and coordination notes are shown without clinical records.
              </p>
            </section>
            <section className="rounded-2xl border border-border bg-white p-5 shadow-card">
              <h2 className="text-base font-semibold text-text">Recent notifications</h2>
              {!notificationResult.data?.length ? (
                <p className="mt-3 text-xs text-muted-text">No recent notifications.</p>
              ) : (
                <ul className="mt-3 divide-y divide-border">
                  {notificationResult.data.map((notification) => (
                    <li className="py-3 first:pt-0 last:pb-0" key={notification.id}>
                      <p className="text-xs font-semibold text-text">{notification.title}</p>
                      <p className="mt-1 text-xs leading-5 text-muted-text">{notification.body}</p>
                      {notification.link ? (
                        <Link className="mt-2 inline-flex min-h-9 items-center text-xs font-semibold text-primary" href={notification.link}>
                          Open update
                        </Link>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </aside>
        </div>
      </ResponderRealtime>
    </div>
  );
}

export default function ResponderPage() {
  return (
    <Suspense fallback={<ResponderLoading />}>
      <ResponderDashboard />
    </Suspense>
  );
}
