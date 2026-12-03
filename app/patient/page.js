import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Ambulance,
  Bell,
  CalendarCheck2,
  CalendarDays,
  CalendarPlus,
  ClipboardList,
  HeartPulse,
  ListChecks,
  MapPin,
  Stethoscope,
} from "lucide-react";
import { forbidden, redirect } from "next/navigation";
import { connection } from "next/server";
import { EmptyState } from "@/components/ui-custom/empty-state";
import {
  APPOINTMENT_CHANGE_CUTOFF_HOURS,
  canChangeAppointment,
} from "@/lib/appointments/booking-rules";
import { DashboardQueue } from "./dashboard-queue";
import {
  DashboardError,
  DashboardSectionLoading,
  PatientNotifications,
  RecentVisits,
  UpcomingAppointments,
} from "./dashboard-sections";
import { getCurrentUser } from "@/lib/auth/current-user";
import { formatCampusDateTime } from "@/lib/campus-time";
import { createClient } from "@/lib/supabase/server";

const quickActions = [
  {
    title: "Book an appointment",
    description: "Choose an available campus health-service time.",
    label: "Choose a time",
    icon: CalendarPlus,
    href: "/patient/appointments?tab=book",
  },
  {
    title: "View appointments",
    description: "Review upcoming visits and your appointment history.",
    label: "View appointments",
    icon: CalendarCheck2,
    href: "/patient/appointments?tab=upcoming",
  },
  {
    title: "Check OPD queue",
    description: "View your token, status and assigned medical officer.",
    label: "View queue",
    icon: ListChecks,
    href: "/patient/queue",
  },
  {
    title: "Emergency assistance",
    description: "Send your campus location and request to on-duty responders.",
    label: "Report now",
    icon: Ambulance,
    urgent: true,
    href: "/emergency",
  },
];

function getCalendarSemesterStart(now) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const startMonth = month >= 7 ? "07" : "01";
  return new Date(`${year}-${startMonth}-01T00:00:00+05:30`).toISOString();
}

function QuickActions() {
  return (
    <section aria-labelledby="quick-actions-heading">
      <div className="mb-3">
        <h2 className="text-base font-semibold text-text" id="quick-actions-heading">
          Quick actions
        </h2>
        <p className="mt-1 text-xs text-muted-text">
          Your campus health-service options.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {quickActions.map(({ title, description, label, icon: Icon, urgent, href }) => (
          <article
            className="flex min-w-0 flex-col rounded-2xl border border-border bg-white p-4 shadow-card"
            key={title}
          >
            <span
              className={`grid size-10 place-items-center rounded-xl ${
                urgent ? "bg-[#fdecec] text-danger" : "bg-primary-soft text-primary"
              }`}
            >
              <Icon aria-hidden="true" size={19} strokeWidth={1.8} />
            </span>
            <h3 className="mt-3 text-sm font-semibold text-text">{title}</h3>
            <p className="mt-1 min-h-10 flex-1 text-xs leading-5 text-muted-text">
              {description}
            </p>
            <Link
              className="mt-3 flex min-h-11 w-full items-center justify-center rounded-xl bg-primary px-4 text-xs font-semibold text-white transition-colors hover:bg-[#187f5e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              href={href}
            >
              {label}
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}

function PatientInformation({ profile }) {
  const details = [
    { label: "College email", value: profile.email },
    { label: "College ID", value: profile.college_id },
    { label: "Department or hostel", value: profile.department_or_hostel },
  ].filter(({ value }) => value);

  return (
    <section
      aria-labelledby="patient-information-heading"
      className="rounded-2xl border border-border bg-white p-5 shadow-card"
    >
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary">
          <HeartPulse aria-hidden="true" size={19} strokeWidth={1.8} />
        </span>
        <div>
          <h2 className="text-base font-semibold tracking-tight text-text" id="patient-information-heading">
            Your information
          </h2>
          <p className="mt-0.5 text-xs text-muted-text">
            Details from your campus profile
          </p>
        </div>
      </div>
      <dl className="mt-4 divide-y divide-border">
        <div className="py-3 first:pt-0">
          <dt className="text-xs text-muted-text">Full name</dt>
          <dd className="mt-1 break-words text-sm font-medium text-text">
            {profile.full_name}
          </dd>
        </div>
        {details.map(({ label, value }) => (
          <div className="py-3 last:pb-0" key={label}>
            <dt className="text-xs text-muted-text">{label}</dt>
            <dd className="mt-1 break-words text-sm font-medium text-text">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function MetricCard({
  icon: Icon,
  label,
  value,
  helper,
  error,
  accent = false,
  eyebrow = "OVERVIEW",
}) {
  return (
    <article className="rounded-2xl border border-border bg-white p-4 shadow-card sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <span className={`grid size-10 place-items-center rounded-xl ${accent ? "bg-primary-soft text-primary" : "bg-[#f3f6f4] text-[#65756f]"}`}>
          <Icon aria-hidden="true" size={18} strokeWidth={1.8} />
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-text">{eyebrow}</span>
      </div>
      <p className="mt-4 text-xs font-medium text-muted-text">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-text">
        {error ? "N/A" : value}
      </p>
      <p className="mt-1 text-[11px] leading-5 text-muted-text">
        {error ? "Data could not be loaded" : helper}
      </p>
    </article>
  );
}

function EmergencyCard() {
  return (
    <section
      aria-labelledby="emergency-heading"
      className="flex flex-col gap-5 rounded-2xl border border-[#e9baba] bg-[#fff4f3] p-5 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-6"
    >
      <div className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-danger text-white">
          <Ambulance aria-hidden="true" size={22} strokeWidth={1.9} />
        </span>
        <div>
          <h2 className="text-base font-semibold text-[#6e2525]" id="emergency-heading">
            Need urgent help on campus?
          </h2>
          <p className="mt-1 max-w-xl text-xs leading-5 text-[#8b5050]">
            Report an emergency so the on-duty response team can coordinate assistance.
          </p>
        </div>
      </div>
      <Link
        className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-danger px-5 text-sm font-bold text-white transition-colors hover:bg-[#bd3939] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger"
        href="/emergency"
      >
        Report emergency
        <ArrowUpRight aria-hidden="true" size={17} />
      </Link>
    </section>
  );
}

function MedicalOfficerAvailability({ slots, error }) {
  return (
    <section aria-labelledby="availability-heading" id="availability">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-text" id="availability-heading">
            Medical officer availability
          </h2>
          <p className="mt-1 text-xs text-muted-text">
            Upcoming open times for campus health services.
          </p>
        </div>
        <Link
          className="inline-flex min-h-10 items-center rounded-lg px-3 text-xs font-semibold text-primary hover:bg-primary-soft"
          href="/patient/appointments?tab=book"
        >
          View all times
        </Link>
      </div>
      {error ? (
        <DashboardError>
          Medical officer availability could not be loaded. Please try again later.
        </DashboardError>
      ) : !slots.length ? (
        <EmptyState
          className="min-h-36"
          description="New appointment times will appear here when an officer publishes availability."
          icon={Stethoscope}
          title="No open times available"
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {slots.map((slot) => {
            const officer = slot.officer_profiles;
            return (
              <li
                className="rounded-2xl border border-border bg-white p-4 shadow-card"
                key={slot.id}
              >
                <span className="grid size-9 place-items-center rounded-xl bg-primary-soft text-primary">
                  <Stethoscope aria-hidden="true" size={17} />
                </span>
                <h3 className="mt-3 text-sm font-semibold text-text">
                  {officer?.designation ?? "Medical officer"}
                </h3>
                <p className="mt-1 text-xs text-muted-text">
                  {officer?.departments?.name ?? "Campus health services"}
                </p>
                <p className="mt-3 text-xs font-medium text-text">
                  {formatCampusDateTime(slot.slot_start, {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </p>
                {officer?.room_label ? (
                  <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-text">
                    <MapPin aria-hidden="true" size={13} />
                    {officer.room_label}
                  </p>
                ) : null}
                <Link
                  className="mt-3 inline-flex min-h-10 items-center text-xs font-semibold text-primary hover:underline"
                  href={`/patient/appointments?tab=book&slot=${slot.id}`}
                >
                  Book this time
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function DashboardLoading() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div className="h-24 animate-pulse rounded-2xl bg-white" />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <DashboardSectionLoading className="h-36" key={item} />
        ))}
      </div>
      <DashboardSectionLoading className="h-28" />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.8fr)]">
        <div className="space-y-5">
          <DashboardSectionLoading />
          <DashboardSectionLoading className="h-64" />
        </div>
        <div className="space-y-5">
          <DashboardSectionLoading />
          <DashboardSectionLoading className="h-56" />
        </div>
      </div>
    </div>
  );
}

async function PatientDashboard() {
  await connection();
  const { session, profile, role } = await getCurrentUser();
  if (!session) redirect("/login");
  if (!profile || role !== "patient") forbidden();

  const supabase = await createClient();
  const now = new Date();
  const semesterStart = getCalendarSemesterStart(now);
  const upcomingQuery = supabase
    .from("appointments")
    .select(
      "id, reason_category, status, availability_slots!appointments_slot_id_fkey!inner(id, slot_start, slot_end), officer_profiles!appointments_officer_id_fkey(id, designation, room_label, departments(name))",
    )
    .eq("patient_id", profile.id)
    .in("status", ["booked", "checked_in"])
    .gte("availability_slots.slot_start", now.toISOString())
    .order("slot_start", {
      referencedTable: "availability_slots",
      ascending: true,
    })
    .limit(5);
  const upcomingCountQuery = supabase
    .from("appointments")
    .select("id, availability_slots!appointments_slot_id_fkey!inner(slot_start)", {
      count: "exact",
      head: true,
    })
    .eq("patient_id", profile.id)
    .in("status", ["booked", "checked_in"])
    .gte("availability_slots.slot_start", now.toISOString());
  const visitsQuery = supabase
    .from("appointments")
    .select(
      "id, reason_category, status, availability_slots!appointments_slot_id_fkey!inner(slot_start), officer_profiles!appointments_officer_id_fkey(designation, departments(name))",
    )
    .eq("patient_id", profile.id)
    .in("status", ["completed", "cancelled", "no_show"])
    .gte("availability_slots.slot_start", semesterStart)
    .lte("availability_slots.slot_start", now.toISOString())
    .order("slot_start", {
      referencedTable: "availability_slots",
      ascending: false,
    })
    .limit(6);
  const visitsCountQuery = supabase
    .from("appointments")
    .select("id, availability_slots!appointments_slot_id_fkey!inner(slot_start)", {
      count: "exact",
      head: true,
    })
    .eq("patient_id", profile.id)
    .in("status", ["completed", "cancelled", "no_show"])
    .gte("availability_slots.slot_start", semesterStart)
    .lte("availability_slots.slot_start", now.toISOString());
  const queueQuery = supabase.rpc("get_patient_dashboard_queue");
  const notificationsQuery = supabase
    .from("notifications")
    .select("id, title, body, read_at, created_at")
    .eq("user_id", profile.id)
    .order("created_at", { ascending: false })
    .limit(5);
  const unreadCountQuery = supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", profile.id)
    .is("read_at", null);
  const availabilityQuery = supabase
    .from("availability_slots")
    .select(
      "id, slot_start, slot_end, officer_profiles!availability_slots_officer_id_fkey(designation, room_label, departments(name))",
    )
    .eq("is_booked", false)
    .gte("slot_start", now.toISOString())
    .lt(
      "slot_start",
      new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    )
    .order("slot_start", { ascending: true })
    .limit(4);

  const [
    { data: appointments, error: appointmentsError },
    { count: upcomingCount, error: upcomingCountError },
    { data: visits, error: visitsError },
    { count: visitsCount, error: visitsCountError },
    { data: queue, error: queueError },
    { data: notifications, error: notificationsError },
    { count: unreadCount, error: unreadCountError },
    { data: availabilitySlots, error: availabilityError },
  ] = await Promise.all([
    upcomingQuery,
    upcomingCountQuery,
    visitsQuery,
    visitsCountQuery,
    queueQuery,
    notificationsQuery,
    unreadCountQuery,
    availabilityQuery,
  ]);
  const activeQueue = queue?.[0] ?? null;
  const officerIds = [
    ...new Set(
      (appointments ?? [])
        .map((appointment) => appointment.officer_profiles?.id)
        .filter(Boolean),
    ),
  ];
  const availableSlotsResult = officerIds.length
    ? await supabase
        .from("availability_slots")
        .select("id, officer_id, slot_start")
        .in("officer_id", officerIds)
        .eq("is_booked", false)
        .gte("slot_start", now.toISOString())
        .lt(
          "slot_start",
          new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString(),
        )
        .order("slot_start", { ascending: true })
        .limit(100)
    : { data: [], error: null };
  const appointmentsWithSlots = (appointments ?? []).map((appointment) => ({
    ...appointment,
    canManage: canChangeAppointment(appointment.availability_slots?.slot_start),
    cutoffHours: APPOINTMENT_CHANGE_CUTOFF_HOURS,
    availableSlots: (availableSlotsResult.data ?? []).filter(
      (slot) =>
        slot.officer_id === appointment.officer_profiles?.id &&
        slot.id !== appointment.availability_slots?.id,
    ),
  }));
  if (queueError) {
    console.error("[CampusCare dashboard queue] Initial RPC failed", {
      code: queueError.code,
      message: queueError.message,
      details: queueError.details,
      hint: queueError.hint,
    });
  }

  return (
    <div className="space-y-6 pb-8">
      <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-primary">
            Patient dashboard
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-text sm:text-[28px]">
            Good day, {profile.full_name.split(" ")[0]}
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted-text sm:text-sm">
            Here is your campus health-service overview.
          </p>
        </div>
        <p className="text-xs text-muted-text">
          {new Intl.DateTimeFormat("en-IN", {
            timeZone: "Asia/Kolkata",
            weekday: "long",
            day: "numeric",
            month: "long",
          }).format(now)}
        </p>
      </section>

      <section aria-label="Patient service summary" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard
          accent
          eyebrow="SCHEDULE"
          error={Boolean(upcomingCountError)}
          helper="Scheduled visits ahead"
          icon={CalendarDays}
          label="Upcoming appointments"
          value={upcomingCount ?? 0}
        />
        <MetricCard
          accent={Boolean(activeQueue)}
          eyebrow="LIVE"
          error={Boolean(queueError)}
          helper={
            queueError
              ? "Queue details unavailable"
              : activeQueue
                ? "Live OPD queue"
                : "No active queue entry"
          }
          icon={ClipboardList}
          label="My queue position"
          value={
            queueError
              ? "N/A"
              : activeQueue
                ? activeQueue.status === "waiting"
                  ? `#${activeQueue.queue_position}`
                  : "Now"
                : "-"
          }
        />
        <MetricCard
          eyebrow="THIS TERM"
          error={Boolean(visitsCountError)}
          helper="Calendar semester to date"
          icon={HeartPulse}
          label="Visits this semester"
          value={visitsCount ?? 0}
        />
        <MetricCard
          accent={Boolean(unreadCount)}
          eyebrow="UPDATES"
          error={Boolean(unreadCountError)}
          helper="Campus service updates"
          icon={Bell}
          label="Unread notifications"
          value={unreadCount ?? 0}
        />
      </section>

      <EmergencyCard />
      <QuickActions />
      <MedicalOfficerAvailability
        error={Boolean(availabilityError)}
        slots={availabilitySlots ?? []}
      />

      <div className="grid min-w-0 gap-5 xl:grid-cols-12">
        <div className="min-w-0 space-y-5 xl:col-span-8">
          <section aria-labelledby="appointments-heading" id="appointments">
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-text" id="appointments-heading">
                  Upcoming appointments
                </h2>
                <p className="mt-1 text-xs text-muted-text">Your next scheduled visits</p>
              </div>
              {upcomingCount > 5 ? (
                <span className="text-xs font-medium text-muted-text">Showing 5 of {upcomingCount}</span>
              ) : null}
            </div>
            <UpcomingAppointments
              appointments={appointmentsWithSlots}
              error={Boolean(appointmentsError)}
              rescheduleError={
                availableSlotsResult.error
                  ? "Available appointment times could not be loaded."
                  : ""
              }
            />
          </section>

          <section aria-labelledby="visits-heading">
            <div className="mb-3">
              <h2 className="text-base font-semibold text-text" id="visits-heading">
                Recent visits
              </h2>
              <p className="mt-1 text-xs text-muted-text">
                Appointment history from this calendar semester
              </p>
            </div>
            <RecentVisits error={Boolean(visitsError)} visits={visits ?? []} />
          </section>
        </div>

        <div className="min-w-0 space-y-5 xl:col-span-4">
          <section aria-labelledby="queue-heading">
            <div className="mb-3">
              <h2 className="text-base font-semibold text-text" id="queue-heading">
                Live queue
              </h2>
              <p className="mt-1 text-xs text-muted-text">Current OPD token status</p>
            </div>
            <div className="rounded-2xl border border-border bg-white p-5 shadow-card">
              <DashboardQueue
                initialEntry={activeQueue}
                initialError={queueError ? "Queue details could not be loaded. Please try again." : null}
                patientId={profile.id}
              />
            </div>
          </section>

          <PatientInformation profile={profile} />

          <section aria-labelledby="notifications-heading" className="rounded-2xl border border-border bg-white p-5 shadow-card" id="notifications">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-text" id="notifications-heading">
                  Notifications
                </h2>
                <p className="mt-1 text-xs text-muted-text">Recent service updates</p>
              </div>
              <span className="grid size-9 place-items-center rounded-xl bg-primary-soft text-primary">
                <Bell aria-hidden="true" size={17} />
              </span>
            </div>
            <PatientNotifications
              error={Boolean(notificationsError)}
              notifications={notifications ?? []}
            />
          </section>
        </div>
      </div>
    </div>
  );
}

export default function PatientPage() {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <PatientDashboard />
    </Suspense>
  );
}
