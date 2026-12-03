import { Suspense } from "react";
import { randomUUID } from "node:crypto";
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ShieldAlert,
  UsersRound,
} from "lucide-react";
import { forbidden, redirect } from "next/navigation";
import { connection } from "next/server";
import { DashboardMetric } from "@/components/dashboard/metric-card";
import { EmptyState } from "@/components/ui-custom/empty-state";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCampusDayWindow } from "@/lib/campus-time";
import { createClient } from "@/lib/supabase/server";
import { UserManagement } from "@/components/admin/user-management";
import { AdminAnalytics } from "@/components/admin/admin-analytics";
import { SimulateIncidentForm } from "@/components/admin/simulate-incident-form";

function AdminLoading() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div className="h-24 animate-pulse rounded-2xl bg-white" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div className="h-32 animate-pulse rounded-2xl bg-white" key={item} />
        ))}
      </div>
      <div className="h-80 animate-pulse rounded-2xl bg-white" />
    </div>
  );
}

function countQuery(supabase, table, column, value) {
  let query = supabase.from(table).select("id", { count: "exact", head: true });
  if (column) query = query.eq(column, value);
  return query;
}

function RoleDistribution({ counts, total }) {
  const roles = [
    ["patient", "Patients"],
    ["medical_officer", "Medical officers"],
    ["opd_desk", "OPD desk"],
    ["responder", "Responders"],
    ["admin", "Administrators"],
  ];

  return (
    <ul className="mt-4 space-y-4">
      {roles.map(([role, label]) => {
        const count = counts[role] ?? 0;
        const width = total ? Math.max((count / total) * 100, count ? 4 : 0) : 0;
        return (
          <li key={role}>
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-medium text-text">{label}</span>
              <span className="font-semibold tabular-nums text-text">{count}</span>
            </div>
            <div
              aria-label={`${label}: ${count} of ${total}`}
              className="mt-2 h-2 overflow-hidden rounded-full bg-[#edf4f1]"
              role="img"
            >
              <span
                className="block h-full rounded-full bg-primary"
                style={{ width: `${width}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function ActivityList({ events }) {
  if (!events.length) {
    return (
      <EmptyState
        className="min-h-36"
        description="Recorded platform events will appear here as staff operations are logged."
        icon={Activity}
        title="No activity recorded yet"
      />
    );
  }

  return (
    <ul className="divide-y divide-border">
      {events.map((event) => (
        <li className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0" key={event.id}>
          <div>
            <p className="text-xs font-semibold text-text">
              {event.action.replaceAll("_", " ")}
            </p>
            <p className="mt-1 text-xs text-muted-text">
              {event.entity.replaceAll("_", " ")}
              {event.entity_id ? ` / ${event.entity_id.slice(0, 8)}` : ""}
            </p>
          </div>
          <time className="shrink-0 text-[10px] text-muted-text" dateTime={event.created_at}>
            {new Intl.DateTimeFormat("en-IN", {
              timeZone: "Asia/Kolkata",
              day: "numeric",
              month: "short",
              hour: "numeric",
              minute: "2-digit",
            }).format(new Date(event.created_at))}
          </time>
        </li>
      ))}
    </ul>
  );
}

async function AdminDashboard({ searchParams }) {
  await connection();
  const params = await searchParams;
  const range = typeof params?.range === "string" ? params.range : "30";
  let from;
  let to = new Date();
  if (range === "today") {
    const now = new Date();
    from = new Date(now);
    from.setHours(0, 0, 0, 0);
  } else if (range === "7") {
    from = new Date(to.getTime() - 7 * 24 * 60 * 60 * 1000);
  } else if (range === "custom" && typeof params?.from === "string" && typeof params?.to === "string") {
    from = new Date(`${params.from}T00:00:00+05:30`);
    to = new Date(`${params.to}T23:59:59+05:30`);
  } else {
    from = new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
  }
  const { session, profile, role } = await getCurrentUser();
  if (!session) redirect("/login");
  if (!profile || role !== "admin") forbidden();

  const supabase = await createClient();
  const [analyticsResult, latestIncidentsResult] = await Promise.all([
    supabase.rpc("get_admin_analytics", {
      p_from: from.toISOString(),
      p_to: to.toISOString(),
    }),
    supabase
      .from("incidents")
      .select("id, type, status, is_simulated, reported_at, acknowledged_at, resolved_at")
      .gte("reported_at", from.toISOString())
      .lte("reported_at", to.toISOString())
      .order("reported_at", { ascending: false })
      .limit(12),
  ]);
  if (analyticsResult.error) throw analyticsResult.error;
  if (latestIncidentsResult.error) throw latestIncidentsResult.error;
  const analytics = analyticsResult.data ?? {};
  const latestIncidents = (latestIncidentsResult.data ?? []).map((incident) => ({
    ...incident,
    acknowledge_minutes:
      incident.acknowledged_at
        ? Math.round((new Date(incident.acknowledged_at).getTime() - new Date(incident.reported_at).getTime()) / 60000)
        : null,
    resolve_minutes:
      incident.resolved_at
        ? Math.round((new Date(incident.resolved_at).getTime() - new Date(incident.reported_at).getTime()) / 60000)
        : null,
  }));
  const { date } = getCampusDayWindow();
  const [
    usersResult,
    rolePatients,
    roleOfficers,
    roleDesk,
    roleResponders,
    roleAdmins,
    appointmentsTotal,
    appointmentsBooked,
    appointmentsCompleted,
    queueWaiting,
    queueServing,
    queueDone,
    incidentsTotal,
    incidentsActive,
    incidentsResolved,
    resolvedTimes,
    officerResult,
    departmentsResult,
    activityResult,
    appointmentActivityResult,
    queueActivityResult,
    incidentActivityResult,
    incidentEventActivityResult,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, email, role, active, created_at", { count: "exact" })
      .order("created_at", { ascending: false }),
    countQuery(supabase, "profiles", "role", "patient"),
    countQuery(supabase, "profiles", "role", "medical_officer"),
    countQuery(supabase, "profiles", "role", "opd_desk"),
    countQuery(supabase, "profiles", "role", "responder"),
    countQuery(supabase, "profiles", "role", "admin"),
    countQuery(supabase, "appointments", null, null),
    countQuery(supabase, "appointments", "status", "booked"),
    countQuery(supabase, "appointments", "status", "completed"),
    countQuery(supabase, "opd_queue_entries", "status", "waiting").eq("queue_date", date),
    countQuery(supabase, "opd_queue_entries", "status", "in_consult").eq("queue_date", date),
    countQuery(supabase, "opd_queue_entries", "status", "done").eq("queue_date", date),
    countQuery(supabase, "incidents", null, null),
    supabase
      .from("incidents")
      .select("id", { count: "exact", head: true })
      .in("status", ["reported", "acknowledged", "en_route", "on_scene", "escalated"]),
    countQuery(supabase, "incidents", "status", "resolved"),
    supabase
      .from("incidents")
      .select("reported_at, resolved_at")
      .eq("status", "resolved")
      .not("resolved_at", "is", null)
      .order("resolved_at", { ascending: false })
      .limit(100),
    supabase
      .from("officer_profiles")
      .select("id, profile_id, department_id, designation, room_label, departments(name)")
      .order("designation", { ascending: true })
      .limit(100),
    supabase
      .from("departments")
      .select("id, name")
      .eq("active", true)
      .order("name", { ascending: true }),
    supabase
      .from("audit_logs")
      .select("id, action, entity, entity_id, created_at")
      .order("created_at", { ascending: false })
      .limit(8),
    supabase
      .from("appointments")
      .select("id, created_at")
      .order("created_at", { ascending: false })
      .limit(8),
    supabase
      .from("opd_queue_entries")
      .select("id, checked_in_at")
      .not("checked_in_at", "is", null)
      .order("checked_in_at", { ascending: false })
      .limit(8),
    supabase
      .from("incidents")
      .select("id, reported_at")
      .order("reported_at", { ascending: false })
      .limit(8),
    supabase
      .from("incident_events")
      .select("id, incident_id, to_status, created_at")
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const results = [
    usersResult,
    rolePatients,
    roleOfficers,
    roleDesk,
    roleResponders,
    roleAdmins,
    appointmentsTotal,
    appointmentsBooked,
    appointmentsCompleted,
    queueWaiting,
    queueServing,
    queueDone,
    incidentsTotal,
    incidentsActive,
    incidentsResolved,
    resolvedTimes,
    officerResult,
    departmentsResult,
    activityResult,
    appointmentActivityResult,
    queueActivityResult,
    incidentActivityResult,
    incidentEventActivityResult,
  ];
  const failed = results.find((result) => result.error);
  if (failed) throw failed.error;

  const totalUsers = usersResult.count ?? 0;
  const roleCounts = {
    patient: rolePatients.count ?? 0,
    medical_officer: roleOfficers.count ?? 0,
    opd_desk: roleDesk.count ?? 0,
    responder: roleResponders.count ?? 0,
    admin: roleAdmins.count ?? 0,
  };
  const officers = officerResult.data ?? [];
  const officerByProfileId = Object.fromEntries(
    officers.map((officer) => [officer.profile_id, officer]),
  );
  const resolvedRows = resolvedTimes.data ?? [];
  const activityEvents = [
    ...(activityResult.data ?? []),
    ...(appointmentActivityResult.data ?? []).map((event) => ({
      id: `appointment-${event.id}`,
      action: "appointment_booked",
      entity: "appointment",
      entity_id: event.id,
      created_at: event.created_at,
    })),
    ...(queueActivityResult.data ?? []).map((event) => ({
      id: `queue-${event.id}`,
      action: "opd_check_in",
      entity: "opd_visit",
      entity_id: event.id,
      created_at: event.checked_in_at,
    })),
    ...(incidentActivityResult.data ?? []).map((event) => ({
      id: `incident-${event.id}`,
      action: "emergency_reported",
      entity: "emergency",
      entity_id: event.id,
      created_at: event.reported_at,
    })),
    ...(incidentEventActivityResult.data ?? []).map((event) => ({
      id: `incident-event-${event.id}`,
      action: `emergency_${event.to_status ?? "updated"}`,
      entity: "emergency",
      entity_id: event.incident_id,
      created_at: event.created_at,
    })),
  ]
    .sort(
      (first, second) =>
        new Date(second.created_at).getTime() -
        new Date(first.created_at).getTime(),
    )
    .slice(0, 8);
  const averageResolutionMinutes = resolvedRows.length
    ? Math.round(
        resolvedRows.reduce(
          (total, incident) =>
            total +
            (new Date(incident.resolved_at).getTime() -
              new Date(incident.reported_at).getTime()) /
              60000,
          0,
        ) / resolvedRows.length,
      )
    : null;

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-primary">
            Platform administration
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-text sm:text-[28px]">
            Good day, {profile.full_name.split(" ")[0]}
          </h2>
          <p className="mt-1 text-sm text-muted-text">
            CampusCare services and role distribution / {date}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[["today", "Today"], ["7", "7 days"], ["30", "30 days"]].map(([value, label]) => (
            <a
              className={`min-h-10 rounded-xl border px-3 py-2 text-xs font-semibold ${
                range === value
                  ? "border-primary bg-primary text-white"
                  : "border-border bg-white text-text"
              }`}
              href={`/admin?range=${value}`}
              key={value}
            >
              {label}
            </a>
          ))}
          <form className="flex items-center gap-2" method="get">
            <input name="range" type="hidden" value="custom" />
            <label className="sr-only" htmlFor="analytics-from">Start date</label>
            <input
              className="min-h-10 rounded-xl border border-border bg-white px-3 text-xs text-text"
              id="analytics-from"
              name="from"
              required
              type="date"
            />
            <label className="sr-only" htmlFor="analytics-to">End date</label>
            <input
              className="min-h-10 rounded-xl border border-border bg-white px-3 text-xs text-text"
              id="analytics-to"
              name="to"
              required
              type="date"
            />
            <button className="min-h-10 rounded-xl border border-border bg-white px-3 text-xs font-semibold text-text" type="submit">
              Apply
            </button>
          </form>
          <a
            className="min-h-10 rounded-xl border border-border bg-white px-3 py-2 text-xs font-semibold text-text"
            href={`/api/admin/incidents.csv?from=${from.toISOString()}&to=${to.toISOString()}`}
          >
            Export incident CSV
          </a>
        </div>
      </header>

      <SimulateIncidentForm submissionKey={randomUUID()} />

      <section aria-labelledby="analytics-heading" id="analytics">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-text" id="analytics-heading">
            Coordination analytics
          </h2>
          <p className="mt-1 text-xs text-muted-text">
            Metrics are calculated in SQL for the selected date range.
          </p>
        </div>
        <AdminAnalytics analytics={analytics} latestIncidents={latestIncidents} />
      </section>

      <section aria-label="Platform overview" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <DashboardMetric
          icon={UsersRound}
          label="Registered users"
          value={totalUsers}
          helper="Campus accounts"
        />
        <DashboardMetric
          icon={CalendarDays}
          label="Appointments"
          value={appointmentsTotal.count ?? 0}
          helper={`${appointmentsBooked.count ?? 0} currently booked`}
        />
        <DashboardMetric
          icon={Clock3}
          label="Waiting in OPD"
          value={queueWaiting.count ?? 0}
          helper={`${queueServing.count ?? 0} currently in consultation`}
          tone="amber"
        />
        <DashboardMetric
          icon={ShieldAlert}
          label="Active emergencies"
          value={incidentsActive.count ?? 0}
          helper={`${incidentsResolved.count ?? 0} resolved / ${incidentsTotal.count ?? 0} total`}
          tone="urgent"
        />
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.2fr)]">
        <article className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
          <h2 className="text-base font-semibold text-text">User distribution</h2>
          <p className="mt-1 text-xs text-muted-text">
            Accounts by their database-assigned role.
          </p>
          <RoleDistribution counts={roleCounts} total={totalUsers} />
        </article>
        <article className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6" id="services">
          <h2 className="text-base font-semibold text-text">Service statistics</h2>
          <p className="mt-1 text-xs text-muted-text">
            Current appointment, queue, and response coordination measures.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-[#f7faf8] p-4">
              <p className="text-xs text-muted-text">Appointments completed</p>
              <p className="mt-1 text-xl font-semibold text-text">{appointmentsCompleted.count ?? 0}</p>
            </div>
            <div className="rounded-xl bg-[#f7faf8] p-4">
              <p className="text-xs text-muted-text">OPD visits completed today</p>
              <p className="mt-1 text-xl font-semibold text-text">{queueDone.count ?? 0}</p>
            </div>
            <div className="rounded-xl bg-[#f7faf8] p-4" id="incidents">
              <p className="text-xs text-muted-text">Resolved emergencies</p>
              <p className="mt-1 text-xl font-semibold text-text">{incidentsResolved.count ?? 0}</p>
            </div>
            <div className="rounded-xl bg-[#f7faf8] p-4">
              <p className="text-xs text-muted-text">Average response duration</p>
              <p className="mt-1 text-xl font-semibold text-text">
                {averageResolutionMinutes == null
                  ? "Not available"
                  : `${averageResolutionMinutes} min`}
              </p>
              <p className="mt-1 text-[10px] text-muted-text">
                Latest {resolvedRows.length} resolved reports
              </p>
            </div>
          </div>
        </article>
      </section>

      <section aria-labelledby="officer-management-heading" className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6" id="people">
        <div className="mb-5 flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
            <CheckCircle2 aria-hidden="true" size={18} />
          </span>
          <div>
            <h2 className="text-base font-semibold text-text" id="officer-management-heading">
              Medical officer management
            </h2>
            <p className="mt-1 text-xs leading-5 text-muted-text">
              Assign officer roles and maintain department, designation, and room details.
            </p>
          </div>
        </div>
        <div className="mb-5 flex flex-wrap gap-2">
          <span className="rounded-full bg-primary-soft px-3 py-1.5 text-xs font-semibold text-primary">
            {roleCounts.medical_officer} medical officers
          </span>
          <span className="rounded-full bg-[#f3f6f4] px-3 py-1.5 text-xs font-semibold text-[#65756f]">
            {officers.length} configured profiles
          </span>
        </div>
        {!usersResult.data?.length ? (
          <EmptyState
            className="min-h-40"
            description="Newly registered campus accounts will appear here."
            icon={UsersRound}
            title="No user accounts"
          />
        ) : (
          <>
            <UserManagement
              currentUserId={profile.id}
              departments={departmentsResult.data ?? []}
              officerByProfileId={officerByProfileId}
              users={usersResult.data}
            />
          </>
        )}
      </section>

      <section aria-labelledby="activity-heading" className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6" id="activity">
        <div className="mb-4 flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary">
            <Activity aria-hidden="true" size={18} />
          </span>
          <div>
            <h2 className="text-base font-semibold text-text" id="activity-heading">
              Platform activity
            </h2>
            <p className="mt-1 text-xs text-muted-text">
              Recent service coordination events; no clinical data is displayed.
            </p>
          </div>
        </div>
        <ActivityList events={activityEvents} />
      </section>
    </div>
  );
}

export default function AdminPage({ searchParams }) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <AdminDashboard searchParams={searchParams} />
    </Suspense>
  );
}
