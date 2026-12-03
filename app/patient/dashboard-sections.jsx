import {
  Bell,
  Building2,
  CalendarDays,
  CircleAlert,
  Clock3,
  MapPin,
} from "lucide-react";
import { EmptyState } from "@/components/ui-custom/empty-state";
import { StatusChip } from "@/components/ui-custom/status-chip";
import { canCheckInAppointment } from "@/lib/queue/rules";
import { AppointmentActions } from "./appointment-actions";

function formatCampusDate(value, options) {
  return new Intl.DateTimeFormat("en-IN", {
    ...options,
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

export function DashboardError({ children }) {
  return (
    <div
      className="flex items-start gap-3 rounded-2xl border border-[#f0d7d7] bg-[#fffafa] p-5"
      role="alert"
    >
      <CircleAlert aria-hidden="true" className="mt-0.5 shrink-0 text-danger" size={18} />
      <p className="text-sm leading-6 text-text">{children}</p>
    </div>
  );
}

export function UpcomingAppointments({ appointments, error, rescheduleError }) {
  if (error) {
    return <DashboardError>Upcoming appointment details could not be loaded. Please try again later.</DashboardError>;
  }
  if (!appointments.length) {
    return (
      <EmptyState
        className="min-h-36 py-5"
        description="A scheduled campus health-service visit will appear here."
        icon={CalendarDays}
        title="No upcoming appointment"
      />
    );
  }

  return (
    <ul className="space-y-3">
      {appointments.map((appointment, index) => {
        const slot = appointment.availability_slots;
        const officer = appointment.officer_profiles;
        const department = officer?.departments?.name;
        const room = officer?.room_label;

        return (
          <li
            className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6"
            id={`appointment-${appointment.id}`}
            key={appointment.id}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">
                  {index === 0 ? "Next appointment" : "Upcoming appointment"}
                </p>
                <h3 className="mt-2 text-base font-semibold text-text">
                  {appointment.reason_category}
                </h3>
                <p className="mt-1 text-xs text-muted-text">
                  {officer?.designation || "Medical officer"}
                  {department ? ` / ${department}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <StatusChip
                  status={appointment.status === "checked_in" ? "waiting" : "scheduled"}
                />
                <span className="grid size-11 place-items-center rounded-xl bg-primary-soft text-primary">
                  <CalendarDays aria-hidden="true" size={19} />
                </span>
              </div>
            </div>

            <div className="mt-5 grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-medium text-muted-text">Date & time</p>
                <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-text">
                  <Clock3 aria-hidden="true" className="shrink-0 text-primary" size={15} />
                  <span>
                    {formatCampusDate(slot.slot_start, {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    })}
                    {" / "}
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
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-muted-text">Room</p>
                <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-text">
                  <MapPin aria-hidden="true" className="shrink-0 text-primary" size={15} />
                  {room || "Room details unavailable"}
                </p>
              </div>
            </div>

            <AppointmentActions
              appointmentId={appointment.id}
              availableSlots={appointment.availableSlots}
              canManage={appointment.canManage}
              canCheckIn={canCheckInAppointment(slot.slot_start)}
              cutoffHours={appointment.cutoffHours}
              rescheduleError={rescheduleError}
              room={room}
              status={appointment.status}
            />
          </li>
        );
      })}
    </ul>
  );
}

export function RecentVisits({ visits, error }) {
  if (error) {
    return <DashboardError>Recent visit history could not be loaded. Please try again later.</DashboardError>;
  }
  if (!visits.length) {
    return (
      <EmptyState
        className="min-h-36 py-5"
        description="Completed, cancelled, and missed visits from this semester will appear here."
        icon={Building2}
        title="No appointment history yet"
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-card">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-left">
          <thead>
            <tr className="border-b border-border bg-[#fafcfb] text-[11px] font-semibold text-muted-text">
              <th className="px-5 py-3">Date</th>
              <th className="px-5 py-3">Department</th>
              <th className="px-5 py-3">Officer</th>
              <th className="px-5 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {visits.map((visit) => (
              <tr className="border-b border-border last:border-0" key={visit.id}>
                <td className="whitespace-nowrap px-5 py-4 text-xs font-medium text-text">
                  {formatCampusDate(visit.availability_slots.slot_start, {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </td>
                <td className="px-5 py-4 text-xs text-text">
                  {visit.officer_profiles?.departments?.name || "Not recorded"}
                </td>
                <td className="px-5 py-4 text-xs text-text">
                  {visit.officer_profiles?.designation || "Medical officer"}
                </td>
                <td className="px-5 py-4">
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                      visit.status === "completed"
                        ? "bg-primary-soft text-primary"
                        : visit.status === "no_show"
                          ? "bg-[#fff4df] text-[#9a650f]"
                          : visit.status === "checked_in"
                            ? "bg-primary-soft text-primary"
                            : "bg-[#f1eeee] text-[#786c6c]"
                    }`}
                  >
                    {visit.status === "no_show"
                      ? "No-show"
                      : visit.status === "cancelled"
                        ? "Cancelled"
                          : visit.status === "checked_in"
                            ? "Checked in"
                            : visit.status === "booked"
                              ? "Booked"
                              : "Completed"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PatientNotifications({ notifications, error }) {
  if (error) {
    return <DashboardError>Notifications could not be loaded. Please try again later.</DashboardError>;
  }
  if (!notifications.length) {
    return (
      <EmptyState
        className="min-h-36 py-5"
        description="Campus service updates will appear here when available."
        icon={Bell}
        title="You're all caught up"
      />
    );
  }

  return (
    <ul className="divide-y divide-border">
      {notifications.map((notification) => (
        <li className="flex gap-3 py-3 first:pt-0 last:pb-0" key={notification.id}>
          <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg ${notification.read_at ? "bg-[#f3f6f4] text-muted-text" : "bg-primary-soft text-primary"}`}>
            <Bell aria-hidden="true" size={15} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="break-words text-xs font-semibold leading-5 text-text">{notification.title}</p>
              {!notification.read_at ? (
                <span aria-label="Unread" className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
              ) : null}
            </div>
            <p className="mt-1 break-words text-xs leading-5 text-muted-text">{notification.body}</p>
            <time className="mt-2 block text-[10px] text-muted-text" dateTime={notification.created_at}>
              {formatCampusDate(notification.created_at, {
                day: "numeric",
                month: "short",
                hour: "numeric",
                minute: "2-digit",
              })}
            </time>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function DashboardSectionLoading({ className = "h-48" }) {
  return (
    <div
      aria-busy="true"
      className={`animate-pulse rounded-2xl border border-border bg-white shadow-card ${className}`}
    />
  );
}
