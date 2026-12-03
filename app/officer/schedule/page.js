import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3 } from "lucide-react";
import { forbidden, redirect } from "next/navigation";
import { connection } from "next/server";
import { EmptyState } from "@/components/ui-custom/empty-state";
import { StatusChip } from "@/components/ui-custom/status-chip";
import { getCampusDateKey, getCampusNextMonday, getCampusWeekWindow } from "@/lib/appointments/schedule";
import { getCurrentUser } from "@/lib/auth/current-user";
import { formatCampusDateTime } from "@/lib/campus-time";
import { createClient } from "@/lib/supabase/server";
import { AppointmentStatusActions } from "../appointment-status-actions";
import {
  BlockAvailabilityDayForm,
  WeeklyAvailabilityForm,
} from "./schedule-controls";

function addDays(dateKey, days) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function formatDay(dateKey, options = {}) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    ...options,
  }).format(new Date(`${dateKey}T12:00:00+05:30`));
}

function AppointmentStatus({ status }) {
  return (
    <StatusChip
      status={
        status === "completed"
          ? "done"
          : status === "no_show"
            ? "cancelled"
            : status === "checked_in"
              ? "waiting"
              : "scheduled"
      }
    />
  );
}

export default async function OfficerSchedulePage({ searchParams }) {
  await connection();
  const { session, profile, role } = await getCurrentUser();
  if (!session) redirect("/login");
  if (!profile || role !== "medical_officer") forbidden();

  const params = await searchParams;
  const requestedWeek = Array.isArray(params?.week) ? params.week[0] : params?.week;
  const weekWindow =
    getCampusWeekWindow(requestedWeek || getCampusDateKey()) ??
    getCampusWeekWindow(getCampusDateKey());
  const supabase = await createClient();
  const { data: officer, error: officerError } = await supabase
    .from("officer_profiles")
    .select("id, designation, room_label, departments(name)")
    .eq("profile_id", profile.id)
    .maybeSingle();

  if (officerError) throw officerError;

  let slots = [];
  let appointments = [];
  let patientById = {};

  if (officer) {
    const { data, error } = await supabase
      .from("availability_slots")
      .select("id, slot_start, slot_end, is_booked")
      .eq("officer_id", officer.id)
      .gte("slot_start", weekWindow.start)
      .lt("slot_start", weekWindow.end)
      .order("slot_start", { ascending: true });
    if (error) throw error;
    slots = data ?? [];

    const slotIds = slots.map((slot) => slot.id);
    if (slotIds.length) {
      const { data: appointmentData, error: appointmentError } = await supabase
        .from("appointments")
        .select("id, slot_id, patient_id, reason_category, status")
        .in("slot_id", slotIds)
        .neq("status", "cancelled");
      if (appointmentError) throw appointmentError;
      appointments = appointmentData ?? [];

      const patientIds = [...new Set(appointments.map((appointment) => appointment.patient_id))];
      if (patientIds.length) {
        const { data: patients, error: patientError } = await supabase
          .from("profile_directory")
          .select("id, full_name")
          .in("id", patientIds);
        if (patientError) throw patientError;
        patientById = Object.fromEntries(
          (patients ?? []).map((patient) => [patient.id, patient]),
        );
      }
    }
  }

  const appointmentBySlotId = Object.fromEntries(
    appointments.map((appointment) => [appointment.slot_id, appointment]),
  );
  const now = new Date();
  const currentWeek = getCampusWeekWindow(getCampusDateKey());
  const previousWeek = addDays(weekWindow.startDate, -7);
  const nextWeek = addDays(weekWindow.startDate, 7);

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-primary">
            Medical officer
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-text">
            Weekly schedule
          </h1>
          <p className="mt-1 text-sm text-muted-text">
            {officer
              ? `${officer.designation} / ${officer.departments?.name ?? "Campus health services"}${officer.room_label ? ` / ${officer.room_label}` : ""}`
              : "Manage your appointment availability"}
          </p>
        </div>
        <Link
          className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-primary hover:bg-primary-soft"
          href="/officer"
        >
          Officer dashboard
        </Link>
      </header>

      {!officer ? (
        <div className="rounded-2xl border border-[#f0d7d7] bg-[#fffafa] p-5 text-sm text-text" role="alert">
          Your medical officer role is active, but no officer profile is configured.
          Ask an administrator to add your department and room.
        </div>
      ) : (
        <>
          <section className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
            <div className="mb-5">
              <h2 className="text-base font-semibold text-text">Create weekly availability</h2>
              <p className="mt-1 text-xs leading-5 text-muted-text">
                Choose working days, shift hours, appointment length, and a break window.
              </p>
            </div>
            <WeeklyAvailabilityForm startDate={getCampusNextMonday()} />
          </section>

          <section className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(17rem,0.7fr)]">
            <div className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-text">Weekly calendar</h2>
                  <p className="mt-1 text-xs text-muted-text">
                    {formatDay(weekWindow.startDate, { day: "numeric", month: "short" })}
                    {" - "}
                    {formatDay(weekWindow.dates[6], {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Link
                    aria-label="Previous week"
                    className="grid size-10 place-items-center rounded-lg border border-border text-text hover:bg-[#f7f9f8]"
                    href={`/officer/schedule?week=${previousWeek}`}
                  >
                    <ChevronLeft aria-hidden="true" size={17} />
                  </Link>
                  <Link
                    className="inline-flex min-h-10 items-center rounded-lg border border-border px-3 text-xs font-semibold text-text hover:bg-[#f7f9f8]"
                    href={`/officer/schedule?week=${currentWeek.startDate}`}
                  >
                    This week
                  </Link>
                  <Link
                    aria-label="Next week"
                    className="grid size-10 place-items-center rounded-lg border border-border text-text hover:bg-[#f7f9f8]"
                    href={`/officer/schedule?week=${nextWeek}`}
                  >
                    <ChevronRight aria-hidden="true" size={17} />
                  </Link>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {weekWindow.dates.map((dateKey) => {
                  const daySlots = slots.filter(
                    (slot) => getCampusDateKey(new Date(slot.slot_start)) === dateKey,
                  );
                  return (
                    <section
                      aria-label={formatDay(dateKey, {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                      })}
                      className="min-w-0 rounded-xl border border-border p-3"
                      key={dateKey}
                    >
                      <h3 className="text-xs font-semibold text-text">
                        {formatDay(dateKey, {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                        })}
                      </h3>
                      {!daySlots.length ? (
                        <p className="mt-3 text-xs text-muted-text">No availability</p>
                      ) : (
                        <ul className="mt-2 space-y-2">
                          {daySlots.map((slot) => {
                            const appointment = appointmentBySlotId[slot.id];
                            const patient = appointment
                              ? patientById[appointment.patient_id]
                              : null;
                            return (
                              <li
                                className="rounded-lg bg-[#f7f9f8] p-3"
                                key={slot.id}
                              >
                                <p className="flex items-center gap-1.5 text-xs font-semibold text-text">
                                  <Clock3 aria-hidden="true" className="text-primary" size={14} />
                                  {formatCampusDateTime(slot.slot_start, {
                                    hour: "numeric",
                                    minute: "2-digit",
                                  })}
                                  {" - "}
                                  {formatCampusDateTime(slot.slot_end, {
                                    hour: "numeric",
                                    minute: "2-digit",
                                  })}
                                </p>
                                {appointment ? (
                                  <div className="mt-2 space-y-1.5">
                                    <p className="text-xs font-medium text-text">
                                      {patient?.full_name ?? "Patient profile unavailable"}
                                    </p>
                                    <p className="text-xs text-muted-text">
                                      {appointment.reason_category}
                                    </p>
                                    <AppointmentStatus status={appointment.status} />
                                    <AppointmentStatusActions
                                      appointmentId={appointment.id}
                                      canMarkNoShow={
                                        ["booked", "checked_in"].includes(appointment.status) &&
                                        new Date(slot.slot_start).getTime() <= now.getTime()
                                      }
                                      status={appointment.status}
                                    />
                                  </div>
                                ) : (
                                  <p className="mt-2 text-xs text-muted-text">
                                    {slot.is_booked ? "Reserved" : "Available"}
                                  </p>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </section>
                  );
                })}
              </div>
              {!slots.length ? (
                <EmptyState
                  className="mt-4 min-h-36"
                  description="Weekly availability and booked visits will appear here."
                  icon={CalendarDays}
                  title="No schedule this week"
                />
              ) : null}
            </div>

            <aside className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
              <h2 className="text-base font-semibold text-text">Block a day</h2>
              <p className="mt-1 text-xs leading-5 text-muted-text">
                Use this for leave or a day away from campus.
              </p>
              <div className="mt-5">
                <BlockAvailabilityDayForm defaultDate={getCampusDateKey()} />
              </div>
            </aside>
          </section>
        </>
      )}
    </div>
  );
}
