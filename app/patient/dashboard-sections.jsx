import {
  Bell,
  Building2,
  CalendarDays,
  CircleAlert,
  Clock3,
  MapPin,
} from "lucide-react";
import { connection } from "next/server";
import { EmptyState } from "@/components/ui-custom/empty-state";
import { createClient } from "@/lib/supabase/server";

const appointmentStatusLabels = {
  booked: "Booked",
  checked_in: "Checked in",
};

function formatCampusDate(value, options) {
  return new Intl.DateTimeFormat("en-IN", {
    ...options,
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

function QueryError({ children }) {
  return (
    <div
      className="flex min-h-36 items-start gap-3 rounded-2xl border border-[#f0d7d7] bg-white p-5 text-sm text-text shadow-card"
      role="alert"
    >
      <CircleAlert
        aria-hidden="true"
        className="mt-0.5 shrink-0 text-danger"
        size={18}
      />
      <p className="leading-6">{children}</p>
    </div>
  );
}

export function AppointmentOverviewLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading upcoming appointments"
      className="space-y-3"
    >
      {[0, 1].map((item) => (
        <div
          className="h-28 animate-pulse rounded-2xl border border-border bg-white shadow-card"
          key={item}
        />
      ))}
    </div>
  );
}

export async function AppointmentOverview({ patientId }) {
  await connection();
  const supabase = await createClient();
  const now = new Date().toISOString();
  const { data: appointments, error } = await supabase
    .from("appointments")
    .select(
      "id, reason_category, status, availability_slots!appointments_slot_id_fkey!inner(slot_start, slot_end), officer_profiles!appointments_officer_id_fkey(designation, room_label, departments(name))",
    )
    .eq("patient_id", patientId)
    .in("status", ["booked", "checked_in"])
    .gte("availability_slots.slot_start", now)
    .order("slot_start", {
      referencedTable: "availability_slots",
      ascending: true,
    })
    .limit(5);

  if (error) {
    return (
      <QueryError>
        Upcoming appointments could not be loaded right now. Please try again
        later.
      </QueryError>
    );
  }

  if (!appointments?.length) {
    return (
      <EmptyState
        className="min-h-64"
        description="When you have a scheduled visit, its date and details will appear here."
        icon={CalendarDays}
        title="No upcoming appointments"
      />
    );
  }

  return (
    <ul className="space-y-3">
      {appointments.map((appointment) => {
        const slot = appointment.availability_slots;
        const officer = appointment.officer_profiles;
        const department = officer?.departments?.name;
        const status =
          appointmentStatusLabels[appointment.status] ?? appointment.status;

        return (
          <li
            className="min-w-0 rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6"
            key={appointment.id}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-text">
                  {appointment.reason_category}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-text">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays aria-hidden="true" size={15} />
                    {formatCampusDate(slot.slot_start, {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    })}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock3 aria-hidden="true" size={15} />
                    {formatCampusDate(slot.slot_start, {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                    {" - "}
                    {formatCampusDate(slot.slot_end, {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              </div>
              <span className="inline-flex min-h-7 shrink-0 items-center rounded-full bg-primary-soft px-2.5 text-xs font-semibold text-primary">
                {status}
              </span>
            </div>
            {(officer?.designation || department || officer?.room_label) && (
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-border pt-3 text-xs text-muted-text">
                {officer?.designation && (
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 aria-hidden="true" size={14} />
                    {officer.designation}
                  </span>
                )}
                {department && (
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 aria-hidden="true" size={14} />
                    {department}
                  </span>
                )}
                {officer?.room_label && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin aria-hidden="true" size={14} />
                    {officer.room_label}
                  </span>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function PatientActivityLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading recent activity"
      className="rounded-2xl border border-border bg-white p-5 shadow-card"
    >
      <div className="h-16 animate-pulse rounded-xl bg-[#f3faf7]" />
    </div>
  );
}

export async function PatientActivity({ patientId }) {
  const supabase = await createClient();
  const { data: notifications, error } = await supabase
    .from("notifications")
    .select("id, title, body, created_at")
    .eq("user_id", patientId)
    .order("created_at", { ascending: false })
    .limit(4);

  if (error) {
    return (
      <QueryError>
        Recent activity could not be loaded right now. Please try again later.
      </QueryError>
    );
  }

  if (!notifications?.length) {
    return (
      <EmptyState
        className="min-h-52"
        description="Service updates and account activity will appear here when available."
        icon={Bell}
        title="No recent activity"
      />
    );
  }

  return (
    <ol className="space-y-3">
      {notifications.map((notification) => (
        <li
          className="rounded-2xl border border-border bg-white p-4 shadow-card"
          key={notification.id}
        >
          <p className="text-sm font-semibold text-text">{notification.title}</p>
          <p className="mt-1 break-words text-xs leading-5 text-muted-text">
            {notification.body}
          </p>
          <time
            className="mt-3 block text-[11px] text-muted-text"
            dateTime={notification.created_at}
          >
            {formatCampusDate(notification.created_at, {
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })}
          </time>
        </li>
      ))}
    </ol>
  );
}
