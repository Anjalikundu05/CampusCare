import { Suspense } from "react";
import Link from "next/link";
import {
  Bell,
  CalendarDays,
  Clock3,
  Stethoscope,
  UserRoundCheck,
} from "lucide-react";
import { forbidden, redirect } from "next/navigation";
import { connection } from "next/server";
import { DashboardMetric } from "@/components/dashboard/metric-card";
import { DashboardSectionError } from "@/components/dashboard/section-error";
import { EmptyState } from "@/components/ui-custom/empty-state";
import { StatusChip } from "@/components/ui-custom/status-chip";
import { getCurrentUser } from "@/lib/auth/current-user";
import { formatCampusDateTime, getCampusDayWindow } from "@/lib/campus-time";
import { createClient } from "@/lib/supabase/server";
import { AppointmentStatusActions } from "./appointment-status-actions";
import { AvailabilityForm, RemoveAvailabilityButton } from "./availability-form";

function OfficerLoading() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div className="h-24 animate-pulse rounded-2xl bg-white" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div className="h-36 animate-pulse rounded-2xl bg-white" key={item} />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-2xl bg-white" />
    </div>
  );
}

function Status({ status }) {
  const variants = {
    booked: "scheduled",
    checked_in: "waiting",
    completed: "done",
    no_show: "cancelled",
    cancelled: "cancelled",
  };
  return <StatusChip status={variants[status] ?? "scheduled"} />;
}

function AppointmentList({
  appointments,
  patientById,
  emptyTitle,
  emptyText,
  currentTime,
}) {
  if (!appointments.length) {
    return (
      <EmptyState
        className="min-h-40"
        description={emptyText}
        icon={CalendarDays}
        title={emptyTitle}
      />
    );
  }

  return (
    <ul className="space-y-3">
      {appointments.map((appointment) => {
        const slot = appointment.availability_slots;
        const patient = patientById[appointment.patient_id];
        return (
          <li
            className="rounded-2xl border border-border bg-white p-4 shadow-card sm:p-5"
            key={appointment.id}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-text">
                  {patient?.full_name ?? "Patient profile unavailable"}
                </p>
                <p className="mt-1 text-xs text-muted-text">
                  {patient?.college_id ? `${patient.college_id} / ` : ""}
                  {patient?.department_or_hostel ?? "Campus profile"}
                </p>
              </div>
              <Status status={appointment.status} />
            </div>
            <dl className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-3">
              <div>
                <dt className="text-[11px] text-muted-text">Scheduled</dt>
                <dd className="mt-1 flex items-center gap-1.5 text-xs font-medium text-text">
                  <Clock3 aria-hidden="true" className="text-primary" size={14} />
                  {formatCampusDateTime(slot.slot_start, {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted-text">Reason category</dt>
                <dd className="mt-1 text-xs font-medium text-text">
                  {appointment.reason_category}
                </dd>
              </div>
              {appointment.note ? (
                <div>
                  <dt className="text-[11px] text-muted-text">Coordination note</dt>
                  <dd className="mt-1 text-xs text-text">{appointment.note}</dd>
                </div>
              ) : null}
            </dl>
            <AppointmentStatusActions
              appointmentId={appointment.id}
              status={appointment.status}
              canMarkNoShow={
                ["booked", "checked_in"].includes(appointment.status) &&
                new Date(slot.slot_start).getTime() <= currentTime
              }
            />
          </li>
        );
      })}
    </ul>
  );
}

async function OfficerDashboard() {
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

  const { date, start, end } = getCampusDayWindow();
  const now = new Date();
  const [notificationsResult, slotsResult] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, title, body, link, created_at, read_at")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(5),
    officer
      ? supabase
          .from("availability_slots")
          .select("id, slot_start, slot_end, is_booked")
          .eq("officer_id", officer.id)
          .gte("slot_start", now.toISOString())
          .order("slot_start", { ascending: true })
          .limit(12)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (notificationsResult.error) throw notificationsResult.error;
  if (slotsResult.error) throw slotsResult.error;

  let todayAppointments = [];
  let upcomingAppointments = [];
  let patientById = {};
  if (officer) {
    const [todayResult, upcomingResult] = await Promise.all([
      supabase
        .from("appointments")
        .select(
          "id, patient_id, reason_category, note, status, availability_slots!appointments_slot_id_fkey!inner(slot_start, slot_end)",
        )
        .eq("officer_id", officer.id)
        .gte("availability_slots.slot_start", start)
        .lt("availability_slots.slot_start", end)
        .neq("status", "cancelled")
        .order("slot_start", {
          referencedTable: "availability_slots",
          ascending: true,
        }),
      supabase
        .from("appointments")
        .select(
          "id, patient_id, reason_category, note, status, availability_slots!appointments_slot_id_fkey!inner(slot_start, slot_end)",
        )
        .eq("officer_id", officer.id)
        .gte("availability_slots.slot_start", end)
        .in("status", ["booked", "checked_in"])
        .order("slot_start", {
          referencedTable: "availability_slots",
          ascending: true,
        })
        .limit(8),
    ]);

    if (todayResult.error) throw todayResult.error;
    if (upcomingResult.error) throw upcomingResult.error;
    todayAppointments = todayResult.data ?? [];
    upcomingAppointments = upcomingResult.data ?? [];

    const patientIds = [
      ...new Set(
        [...todayAppointments, ...upcomingAppointments].map(
          (appointment) => appointment.patient_id,
        ),
      ),
    ];
    if (patientIds.length) {
      const { data: patients, error } = await supabase
        .from("profile_directory")
        .select("id, full_name, college_id, department_or_hostel")
        .in("id", patientIds);
      if (error) throw error;
      patientById = Object.fromEntries(
        (patients ?? []).map((patient) => [patient.id, patient]),
      );
    }
  }

  const slots = slotsResult.data ?? [];
  const openSlots = slots.filter((slot) => !slot.is_booked);
  const pendingCount = todayAppointments.filter(
    (appointment) => appointment.status === "booked",
  ).length;
  const checkedInCount = todayAppointments.filter(
    (appointment) => appointment.status === "checked_in",
  ).length;
  const completedCount = todayAppointments.filter(
    (appointment) => appointment.status === "completed",
  ).length;

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-primary">
            Medical officer
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-text sm:text-[28px]">
            Good day, {profile.full_name.split(" ")[0]}
          </h2>
          <p className="mt-1 text-sm text-muted-text">
            {officer
              ? `${officer.designation} / ${officer.departments?.name ?? "Campus health services"}${officer.room_label ? ` / ${officer.room_label}` : ""}`
              : "Your officer workspace"}
          </p>
        </div>
        <p className="text-xs text-muted-text">
          {formatCampusDateTime(now.toISOString(), {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </p>
      </header>

      {!officer ? (
        <DashboardSectionError>
          Your medical officer role is active, but no officer profile is configured.
          Ask an administrator to add your department and room before managing a schedule.
        </DashboardSectionError>
      ) : null}

      <section
        aria-label="Today's appointment summary"
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
      >
        <DashboardMetric
          icon={CalendarDays}
          label="Appointments today"
          value={todayAppointments.length}
          helper={date}
        />
        <DashboardMetric
          icon={Clock3}
          label="Pending requests"
          value={pendingCount}
          helper="Booked appointments awaiting check-in"
          tone="amber"
        />
        <DashboardMetric
          icon={UserRoundCheck}
          label="Checked in"
          value={checkedInCount}
          helper="Patients ready for consultation"
        />
        <DashboardMetric
          icon={Stethoscope}
          label="Completed today"
          value={completedCount}
          helper="Appointments marked complete"
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(19rem,0.8fr)]">
        <div className="space-y-6">
          <section aria-labelledby="daily-schedule-heading" id="appointments">
            <div className="mb-3">
              <h2 className="text-base font-semibold text-text" id="daily-schedule-heading">
                Today&apos;s schedule
              </h2>
              <p className="mt-1 text-xs text-muted-text">
                Patient details are limited to appointment coordination needs.
              </p>
            </div>
            {officer ? (
              <AppointmentList
                appointments={todayAppointments}
                emptyText="Appointments booked for today will appear here."
                emptyTitle="No appointments today"
                currentTime={now.getTime()}
                patientById={patientById}
              />
            ) : null}
          </section>

          <section aria-labelledby="upcoming-heading">
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-text" id="upcoming-heading">
                  Upcoming appointments
                </h2>
                <p className="mt-1 text-xs text-muted-text">The next scheduled visits</p>
              </div>
              <Link
                className="inline-flex min-h-10 items-center rounded-lg px-3 text-xs font-semibold text-primary hover:bg-primary-soft"
                href="/notifications"
              >
                Notifications
                <Bell aria-hidden="true" className="ml-1.5" size={14} />
              </Link>
            </div>
            {officer ? (
              <AppointmentList
                appointments={upcomingAppointments}
                emptyText="Future booked visits will appear here."
                emptyTitle="No upcoming appointments"
                currentTime={now.getTime()}
                patientById={patientById}
              />
            ) : null}
          </section>
        </div>

        <aside className="space-y-6">
          <section
            aria-labelledby="availability-heading"
            className="rounded-2xl border border-border bg-white p-5 shadow-card"
            id="schedule"
          >
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                <CalendarDays aria-hidden="true" size={18} />
              </span>
              <div>
                <h2 className="text-base font-semibold text-text" id="availability-heading">
                  Availability management
                </h2>
                <p className="mt-1 text-xs leading-5 text-muted-text">
                  Publish appointment times for campus members.
                </p>
              </div>
            </div>
            <Link
              className="mt-4 inline-flex min-h-10 items-center rounded-lg px-3 text-xs font-semibold text-primary hover:bg-primary-soft"
              href="/officer/schedule"
            >
              Open weekly schedule
            </Link>
            {officer ? (
              <>
                <div className="mt-5">
                  <AvailabilityForm />
                </div>
                <div className="mt-5 border-t border-border pt-4">
                  <h3 className="text-xs font-semibold text-text">Upcoming time slots</h3>
                  {!slots.length ? (
                    <p className="mt-3 text-xs leading-5 text-muted-text">
                      No future availability is scheduled.
                    </p>
                  ) : (
                    <ul className="mt-3 divide-y divide-border">
                      {slots.map((slot) => (
                        <li
                          className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                          key={slot.id}
                        >
                          <div>
                            <p className="text-xs font-semibold text-text">
                              {formatCampusDateTime(slot.slot_start, {
                                weekday: "short",
                                day: "numeric",
                                month: "short",
                                hour: "numeric",
                                minute: "2-digit",
                              })}
                            </p>
                            <p className="mt-1 text-[11px] text-muted-text">
                              {slot.is_booked ? "Booked" : "Available"}
                            </p>
                          </div>
                          {!slot.is_booked ? (
                            <RemoveAvailabilityButton slotId={slot.id} />
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            ) : null}
          </section>

          <section
            aria-labelledby="officer-notifications-heading"
            className="rounded-2xl border border-border bg-white p-5 shadow-card"
          >
            <h2 className="text-base font-semibold text-text" id="officer-notifications-heading">
              Recent notifications
            </h2>
            {!notificationsResult.data?.length ? (
              <p className="mt-3 text-xs text-muted-text">No recent service notifications.</p>
            ) : (
              <ul className="mt-3 divide-y divide-border">
                {notificationsResult.data.map((notification) => (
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
    </div>
  );
}

export default function OfficerPage() {
  return (
    <Suspense fallback={<OfficerLoading />}>
      <OfficerDashboard />
    </Suspense>
  );
}
