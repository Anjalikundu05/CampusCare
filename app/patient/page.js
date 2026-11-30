import { Suspense } from "react";
import {
  Ambulance,
  CalendarCheck2,
  CalendarPlus,
  HeartPulse,
  ListChecks,
} from "lucide-react";
import { forbidden, redirect } from "next/navigation";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import {
  AppointmentOverview,
  AppointmentOverviewLoading,
  PatientActivity,
  PatientActivityLoading,
} from "./dashboard-sections";

const quickActions = [
  {
    title: "Book an appointment",
    description: "Choose a service and a time that works for you.",
    label: "Coming soon",
    icon: CalendarPlus,
  },
  {
    title: "View appointments",
    description: "Appointment management will be available here.",
    label: "Coming soon",
    icon: CalendarCheck2,
  },
  {
    title: "Check OPD queue",
    description: "Queue access will appear when this service is ready.",
    label: "Coming soon",
    icon: ListChecks,
  },
  {
    title: "Emergency assistance",
    description: "Emergency coordination is not available in this dashboard yet.",
    label: "Coming soon",
    icon: Ambulance,
    urgent: true,
  },
];

function QuickActions() {
  return (
    <section aria-labelledby="quick-actions-heading" className="mt-9">
      <div className="mb-4">
        <h2
          className="text-xl font-semibold tracking-tight text-text"
          id="quick-actions-heading"
        >
          Quick actions
        </h2>
        <p className="mt-1 text-sm leading-6 text-muted-text">
          Your campus health-service options, all in one place.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {quickActions.map(({ title, description, label, icon: Icon, urgent }) => (
          <article
            className="flex min-w-0 flex-col rounded-2xl border border-border bg-white p-5 shadow-card"
            key={title}
          >
            <span
              className={`grid size-11 place-items-center rounded-xl ${
                urgent ? "bg-[#fdecec] text-danger" : "bg-primary-soft text-primary"
              }`}
            >
              <Icon aria-hidden="true" size={20} strokeWidth={1.8} />
            </span>
            <h3 className="mt-4 text-sm font-semibold text-text">{title}</h3>
            <p className="mt-2 min-h-10 flex-1 text-xs leading-5 text-muted-text">
              {description}
            </p>
            <button
              className="mt-4 min-h-12 w-full cursor-not-allowed rounded-xl border border-border bg-[#f7f9f8] px-4 text-xs font-semibold text-muted-text"
              disabled
              type="button"
            >
              {label}
            </button>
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
      className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6"
    >
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary">
          <HeartPulse aria-hidden="true" size={19} strokeWidth={1.8} />
        </span>
        <div>
          <h2
            className="text-base font-semibold tracking-tight text-text"
            id="patient-information-heading"
          >
            Your information
          </h2>
          <p className="mt-0.5 text-xs text-muted-text">
            Details from your campus profile
          </p>
        </div>
      </div>
      <dl className="mt-5 divide-y divide-border">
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

function PatientDashboardLoading() {
  return (
    <div aria-busy="true" className="space-y-5">
      <div className="h-40 animate-pulse rounded-2xl border border-border bg-white shadow-card" />
      <div className="h-64 animate-pulse rounded-2xl border border-border bg-white shadow-card" />
    </div>
  );
}

async function PatientDashboardContent() {
  await connection();
  const { session, profile, role } = await getCurrentUser();

  if (!session) {
    redirect("/login");
  }
  if (!profile || role !== "patient") {
    forbidden();
  }

  return (
    <div className="pb-8">
      <section
        aria-labelledby="patient-welcome-heading"
        className="rounded-2xl border border-border bg-white p-6 shadow-card sm:p-8"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
          Patient dashboard
        </p>
        <h1
          className="mt-3 text-2xl font-semibold tracking-[-0.035em] text-text sm:text-3xl"
          id="patient-welcome-heading"
        >
          Welcome back, {profile.full_name}
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-text">
          Use your dashboard to stay connected with campus health services,
          appointments and OPD updates.
        </p>
      </section>

      <QuickActions />

      <div className="mt-9 grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.85fr)]">
        <section aria-labelledby="appointments-heading" className="min-w-0">
          <div className="mb-4">
            <h2
              className="text-xl font-semibold tracking-tight text-text"
              id="appointments-heading"
            >
              Upcoming appointments
            </h2>
            <p className="mt-1 text-sm leading-6 text-muted-text">
              Your scheduled campus health-service visits.
            </p>
          </div>
          <Suspense fallback={<AppointmentOverviewLoading />}>
            <AppointmentOverview patientId={profile.id} />
          </Suspense>
        </section>

        <div className="flex min-w-0 flex-col gap-5">
          <PatientInformation profile={profile} />
          <section aria-labelledby="recent-activity-heading" className="min-w-0">
            <div className="mb-4">
              <h2
                className="text-xl font-semibold tracking-tight text-text"
                id="recent-activity-heading"
              >
                Recent activity
              </h2>
              <p className="mt-1 text-sm leading-6 text-muted-text">
                Updates related to your campus services.
              </p>
            </div>
            <Suspense fallback={<PatientActivityLoading />}>
              <PatientActivity patientId={profile.id} />
            </Suspense>
          </section>
        </div>
      </div>
    </div>
  );
}

export default function PatientPage() {
  return (
    <Suspense fallback={<PatientDashboardLoading />}>
      <PatientDashboardContent />
    </Suspense>
  );
}
