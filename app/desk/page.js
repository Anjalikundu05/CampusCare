import { Suspense } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  UsersRound,
} from "lucide-react";
import { forbidden, redirect } from "next/navigation";
import { connection } from "next/server";
import { DashboardMetric } from "@/components/dashboard/metric-card";
import { EmptyState } from "@/components/ui-custom/empty-state";
import { StatusChip } from "@/components/ui-custom/status-chip";
import { getCurrentUser } from "@/lib/auth/current-user";
import { formatCampusDateTime, getCampusDayWindow } from "@/lib/campus-time";
import { createClient } from "@/lib/supabase/server";
import {
  CallNextAction,
  CheckInAction,
  QueueEntryActions,
  QueueRealtime,
  QueueRefreshButton,
  RecallAction,
  WalkInAction,
} from "./queue-live";

function DeskLoading() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div className="h-24 animate-pulse rounded-2xl bg-white" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div className="h-32 animate-pulse rounded-2xl bg-white" key={item} />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-2xl bg-white" />
    </div>
  );
}

function QueueCard({ entry, patient, position }) {
  const officer = entry.officer_profiles;
  const appointment = entry.appointments;
  const statusVariant = {
    waiting: "waiting",
    called: "scheduled",
    in_consult: "in_consult",
    done: "done",
    skipped: "cancelled",
  }[entry.status];

  return (
    <li className="rounded-2xl border border-border bg-white p-4 shadow-card sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-text">
            Token {entry.token_number}
            {position ? ` / position ${position}` : ""}
          </p>
          <h3 className="mt-1 text-sm font-semibold text-text">
            {patient?.full_name ?? "Campus member"}
          </h3>
          <p className="mt-1 text-xs text-muted-text">
            {appointment?.reason_category ?? "OPD visit"}
            {officer?.departments?.name ? ` / ${officer.departments.name}` : ""}
          </p>
        </div>
        <StatusChip status={statusVariant} />
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-text">
        <Clock3 aria-hidden="true" size={14} />
        Checked in {formatCampusDateTime(entry.checked_in_at, {
          hour: "numeric",
          minute: "2-digit",
        })}
        {officer?.room_label ? ` / ${officer.room_label}` : ""}
      </p>
      <QueueEntryActions entryId={entry.id} status={entry.status} />
      {["called", "in_consult", "skipped"].includes(entry.status) ? (
        <div className="mt-2">
          <RecallAction entryId={entry.id} />
        </div>
      ) : null}
    </li>
  );
}

function CheckInCard({ appointment, patient }) {
  const slot = appointment.availability_slots;
  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-4 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div>
        <p className="text-sm font-semibold text-text">
          {patient?.full_name ?? "Campus member"}
        </p>
        <p className="mt-1 text-xs text-muted-text">
          {appointment.reason_category}
          {appointment.officer_profiles?.departments?.name
            ? ` / ${appointment.officer_profiles.departments.name}`
            : ""}
        </p>
        <p className="mt-1 text-xs text-muted-text">
          {formatCampusDateTime(slot.slot_start, {
            hour: "numeric",
            minute: "2-digit",
          })}
        </p>
      </div>
      <CheckInAction appointmentId={appointment.id} />
    </li>
  );
}

function QueueSection({ title, description, entries, patientById, mode, id }) {
  return (
    <section aria-label={title} className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6" id={id}>
      <div className="mb-4">
        <h2 className="text-base font-semibold text-text">{title}</h2>
        <p className="mt-1 text-xs text-muted-text">{description}</p>
      </div>
      {!entries.length ? (
        <EmptyState
          className="min-h-36"
          description={
            mode === "completed"
              ? "Completed visits for today will appear here."
              : "Queue entries will appear here after check-in."
          }
          icon={mode === "completed" ? CheckCircle2 : UsersRound}
          title={mode === "completed" ? "No completed visits yet" : "No patients waiting"}
        />
      ) : (
        <ul className="space-y-3">
          {entries.map((entry, index) => (
            <QueueCard
              entry={entry}
              key={entry.id}
              patient={patientById[entry.patient_id]}
              position={mode === "waiting" ? index + 1 : null}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

async function DeskDashboard() {
  await connection();
  const { session, profile, role } = await getCurrentUser();
  if (!session) redirect("/login");
  if (!profile || role !== "opd_desk") forbidden();

  const supabase = await createClient();
  const { date, start, end } = getCampusDayWindow();
  const [queueResult, appointmentsResult, officersResult, walkInPatientsResult] = await Promise.all([
    supabase
      .from("opd_queue_entries")
      .select(
        "id, appointment_id, patient_id, officer_id, queue_date, token_number, queue_order, status, checked_in_at, called_at, completed_at, officer_profiles!opd_queue_entries_officer_id_fkey(designation, room_label, departments(name)), appointments(reason_category, status)",
      )
      .eq("queue_date", date)
      .order("queue_order", { ascending: true }),
    supabase
      .from("appointments")
      .select(
        "id, patient_id, reason_category, status, availability_slots!appointments_slot_id_fkey!inner(slot_start), officer_profiles!appointments_officer_id_fkey(departments(name))",
      )
      .eq("status", "booked")
      .gte("availability_slots.slot_start", start)
      .lt("availability_slots.slot_start", end)
      .order("slot_start", {
        referencedTable: "availability_slots",
        ascending: true,
      }),
    supabase
      .from("officer_profiles")
      .select("id, designation, room_label, profiles!officer_profiles_profile_id_fkey(full_name)")
      .order("designation", { ascending: true }),
    supabase
      .from("profile_directory")
      .select("id, full_name, college_id")
      .order("full_name", { ascending: true }),
  ]);
  if (queueResult.error) throw queueResult.error;
  if (appointmentsResult.error) throw appointmentsResult.error;
  if (officersResult.error) throw officersResult.error;
  if (walkInPatientsResult.error) throw walkInPatientsResult.error;

  const entries = queueResult.data ?? [];
  const appointments = appointmentsResult.data ?? [];
  const officers = (officersResult.data ?? []).map((officer) => ({
    ...officer,
    full_name: officer.profiles?.full_name,
  }));
  const walkInPatients = walkInPatientsResult.data ?? [];
  const patientIds = [
    ...new Set([
      ...entries.map((entry) => entry.patient_id),
      ...appointments.map((appointment) => appointment.patient_id),
    ]),
  ];
  let patientById = {};
  if (patientIds.length) {
    const { data: patients, error } = await supabase
      .from("profile_directory")
      .select("id, full_name")
      .in("id", patientIds);
    if (error) throw error;
    patientById = Object.fromEntries(
      (patients ?? []).map((patient) => [patient.id, patient]),
    );
  }

  const waiting = entries.filter((entry) => entry.status === "waiting");
  const serving = entries.filter((entry) =>
    ["called", "in_consult"].includes(entry.status),
  );
  const completed = entries.filter((entry) => entry.status === "done");
  const queuedAppointmentIds = new Set(
    entries.map((entry) => entry.appointment_id).filter(Boolean),
  );
  const needsCheckIn = appointments.filter(
    (appointment) => !queuedAppointmentIds.has(appointment.id),
  );

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-primary">
            OPD desk
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-text sm:text-[28px]">
            Live OPD coordination
          </h2>
          <p className="mt-1 text-sm text-muted-text">
            Check in booked visits and coordinate today&apos;s patient flow.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <p className="text-xs text-muted-text">{date}</p>
          <QueueRefreshButton />
        </div>
      </header>

      <QueueRealtime>
        <section
          aria-label="Today's OPD summary"
          className="grid grid-cols-2 gap-3 xl:grid-cols-4"
        >
          <DashboardMetric
            icon={UsersRound}
            label="Waiting"
            value={waiting.length}
            helper="Active waiting queue"
            tone="amber"
          />
          <DashboardMetric
            icon={Clock3}
            label="Currently serving"
            value={serving.length}
            helper="Called or in consultation"
          />
          <DashboardMetric
            icon={CheckCircle2}
            label="Completed today"
            value={completed.length}
            helper="Visits marked done"
          />
          <DashboardMetric
            icon={CalendarDays}
            label="Appointments to check in"
            value={needsCheckIn.length}
            helper="Booked for today"
          />
        </section>

        <section className="mt-5 grid gap-5 rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6 lg:grid-cols-2">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-text">Walk-in registration</h2>
            <p className="mt-1 text-xs text-muted-text">
              Add a campus patient directly to an officer&apos;s OPD queue.
            </p>
            <div className="mt-4">
              <WalkInAction officers={officers} patients={walkInPatients} />
            </div>
          </div>
          <div className="min-w-0 border-t border-border pt-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
            <h3 className="text-xs font-semibold text-text">Call next by officer</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {officers.map((officer) => (
                <div className="flex items-center gap-2" key={officer.id}>
                  <span className="max-w-36 truncate text-xs text-muted-text">
                    {officer.full_name || officer.designation}
                  </span>
                  <CallNextAction officerId={officer.id} />
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="mt-6 grid gap-5 xl:grid-cols-2">
          <QueueSection
            description="Waiting order updates as patients are called or moved."
            entries={waiting}
            mode="waiting"
            patientById={patientById}
            title="Waiting patients"
            id="queue"
          />
          <QueueSection
            description="Patients called to the room or currently in consultation."
            entries={serving}
            mode="serving"
            patientById={patientById}
            title="Currently serving"
          />
        </div>

        <section aria-labelledby="check-in-heading" className="mt-5 rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6" id="appointments">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-text" id="check-in-heading">
              Appointments to check in
            </h2>
            <p className="mt-1 text-xs text-muted-text">
              Today&apos;s booked appointments that do not yet have a queue entry.
            </p>
          </div>
          {!needsCheckIn.length ? (
            <EmptyState
              className="min-h-36"
              description="No booked appointments need check-in right now."
              icon={CalendarDays}
              title="All caught up"
            />
          ) : (
            <ul className="space-y-3">
              {needsCheckIn.map((appointment) => (
                <CheckInCard
                  appointment={appointment}
                  key={appointment.id}
                  patient={patientById[appointment.patient_id]}
                />
              ))}
            </ul>
          )}
        </section>

        <div className="mt-5">
          <QueueSection
            description="Completed queue visits for the current campus day."
            entries={completed}
            mode="completed"
            patientById={patientById}
            title="Completed appointments"
          />
        </div>
      </QueueRealtime>
    </div>
  );
}

export default function DeskPage() {
  return (
    <Suspense fallback={<DeskLoading />}>
      <DeskDashboard />
    </Suspense>
  );
}
