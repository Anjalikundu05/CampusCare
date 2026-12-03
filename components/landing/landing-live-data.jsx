"use client";

import { createContext, useContext, useEffect, useState } from "react";
import {
  Activity,
  Ambulance,
  CalendarDays,
  Clock3,
  MapPin,
  Radio,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { FloatingChip } from "@/components/ui-custom/floating-chip";
import { formatCampusDateTime } from "@/lib/campus-time";

const LandingDataContext = createContext(null);

export function LandingLiveDataProvider({ initialData, children }) {
  const [data, setData] = useState(initialData);
  const [refreshError, setRefreshError] = useState(false);

  useEffect(() => {
    let active = true;
    let timer;
    const controller = new AbortController();

    async function refresh() {
      try {
        const response = await fetch("/api/landing-status", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          if (active) setRefreshError(true);
          return;
        }

        const updatedData = await response.json();
        if (active) {
          setData(updatedData);
          setRefreshError(false);
        }
      } catch (error) {
        if (
          error instanceof TypeError ||
          error instanceof SyntaxError
        ) {
          if (active) setRefreshError(true);
        } else if (!(error instanceof Error && error.name === "AbortError")) {
          throw error;
        }
      } finally {
        if (active) timer = window.setTimeout(refresh, 30_000);
      }
    }

    timer = window.setTimeout(refresh, 30_000);
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <LandingDataContext.Provider value={{ data, refreshError }}>
      {children}
    </LandingDataContext.Provider>
  );
}

function useLandingLiveData() {
  const context = useContext(LandingDataContext);
  if (!context) {
    throw new Error(
      "Landing live-data components must be inside LandingLiveDataProvider.",
    );
  }
  return context;
}

function QueueSummary({ queue }) {
  if (queue.state === "unconfigured") return "Live queue data not configured";
  if (queue.state === "error") return "Live queue status unavailable";
  if (queue.state === "empty") return "No active OPD queue entries right now";

  const waitingLabel = `${queue.waitingCount} waiting`;
  if (queue.servingTokens.length === 1) {
    return `Now serving token ${queue.servingTokens[0]} · ${waitingLabel}`;
  }
  if (queue.servingTokens.length > 1) {
    return `${queue.servingTokens.length} visits being served · ${waitingLabel}`;
  }
  return `No one being served · ${waitingLabel}`;
}

function NextAvailability({ availability }) {
  if (availability.state === "unconfigured") {
    return "Live availability data not configured";
  }
  if (availability.state === "error") return "Availability preview unavailable";
  const nextOfficer = availability.officers[0];
  if (!nextOfficer) return "No open slots published";
  if (!nextOfficer.slotStart) return "Available now";

  return formatCampusDateTime(nextOfficer.slotStart, {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function LandingHeroLivePanel() {
  const { data, refreshError } = useLandingLiveData();

  return (
    <aside
      aria-label="Current campus health service information"
      className="relative mx-auto w-full max-w-xl"
    >
      <div
        aria-hidden="true"
        className="absolute -right-5 -top-5 size-32 rounded-full bg-[#E6F5EF]"
      />
      <div
        aria-hidden="true"
        className="absolute -bottom-5 -left-5 size-24 rounded-full border border-[#CBE8DC]"
      />
      <div className="relative rounded-3xl border border-border bg-white p-5 shadow-float sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
              Campus service snapshot
            </p>
            <h2 className="mt-2 text-lg font-semibold tracking-tight text-text">
              Coordination, at a glance
            </h2>
          </div>
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
            <HeartPulseIcon />
          </span>
        </div>

        <div className="mt-6 space-y-3">
          <FloatingChip
            className="w-full"
            detail={<NextAvailability availability={data.availability} />}
            icon={CalendarDays}
            title="Next available"
          />
          <div
            aria-live="polite"
            className="flex min-h-14 items-center gap-3 rounded-xl border border-[#CBE8DC] bg-primary-soft px-4 py-3"
          >
            <Radio
              aria-hidden="true"
              className="shrink-0 text-primary"
              size={19}
            />
            <p className="text-sm font-semibold text-text">
              <QueueSummary queue={data.queue} />
            </p>
          </div>
          <div className="flex min-h-14 items-center gap-3 rounded-xl border border-border px-4 py-3">
            <ShieldIcon />
            <p className="text-sm font-semibold text-text">
              24x7 emergency desk
            </p>
          </div>
        </div>
        {refreshError ? (
          <p className="mt-3 text-xs leading-5 text-muted-text" role="status">
            Live updates could not be refreshed. Displaying the last available
            data.
          </p>
        ) : null}
      </div>
    </aside>
  );
}

function HeartPulseIcon() {
  return <Activity aria-hidden="true" size={21} strokeWidth={1.8} />;
}

function ShieldIcon() {
  return (
    <ShieldCheck
      aria-hidden="true"
      className="shrink-0 text-primary"
      size={19}
    />
  );
}

function StatusValue({ value, state, empty }) {
  if (state === "unconfigured") return "Live data not configured";
  if (state === "error") return "Currently unavailable";
  if (value === null || value === undefined || value === 0) return empty;
  return value;
}

export function LandingLiveStatusStrip() {
  const { data, refreshError } = useLandingLiveData();
  const items = [
    {
      label: "Medical officers available now",
      icon: Stethoscope,
      state: data.availability.state,
      value: data.availability.availableNowCount,
      empty: "None listed",
    },
    {
      label: "Average OPD wait today",
      icon: Clock3,
      state: data.queue.state,
      value:
        data.queue.averageWaitMinutes === null
          ? null
          : `${data.queue.averageWaitMinutes} min`,
      empty: "No completed wait-time records",
    },
    {
      label: "Emergency desk status",
      icon: Ambulance,
      state: data.emergencyDesk.state,
      value: data.emergencyDesk.onDutyCount
        ? `${data.emergencyDesk.onDutyCount} responders on duty`
        : 0,
      empty: "No active shifts listed",
    },
  ];

  return (
    <section
      aria-label="Live campus service status"
      aria-live="polite"
      className="border-y border-border bg-white py-6 sm:py-7"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-text">Live service status</h2>
          <p className="text-xs text-muted-text">
            Refreshes automatically every 30 seconds.
          </p>
        </div>
        <dl className="grid gap-3 md:grid-cols-3">
          {items.map(({ label, icon: Icon, state, value, empty }) => (
            <div
              className="flex min-h-20 items-center gap-3 rounded-2xl border border-border bg-background px-4 py-3"
              key={label}
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-primary">
                <Icon aria-hidden="true" size={19} />
              </span>
              <div>
                <dt className="text-xs text-muted-text">{label}</dt>
                <dd className="mt-1 text-sm font-semibold text-text">
                  <StatusValue
                    empty={empty}
                    state={state}
                    value={value}
                  />
                </dd>
              </div>
            </div>
          ))}
        </dl>
        {refreshError ? (
          <p className="mt-3 text-xs text-muted-text" role="status">
            The latest live refresh failed; values shown are from the last
            successful update.
          </p>
        ) : null}
      </div>
    </section>
  );
}

export function LandingAvailabilityPreview() {
  const { data, refreshError } = useLandingLiveData();
  const { availability } = data;

  return (
    <section
      aria-labelledby="availability-heading"
      className="border-y border-border bg-white py-16 sm:py-20"
      id="doctors"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
            Medical officer availability
          </p>
          <h2
            className="mt-3 text-2xl font-semibold tracking-tight text-text sm:text-3xl"
            id="availability-heading"
          >
            Today&apos;s availability
          </h2>
          <p className="mt-3 text-sm leading-6 text-muted-text sm:text-base sm:leading-7">
            Upcoming appointment times published by campus medical officers.
          </p>
        </div>

        {refreshError ? (
          <p className="mt-5 text-center text-xs text-muted-text" role="status">
            Live updates could not be refreshed; showing the last available
            schedule.
          </p>
        ) : null}

        {availability.state === "error" ||
        availability.state === "unconfigured" ? (
          <p
            className="mt-8 rounded-2xl border border-border bg-background p-6 text-center text-sm text-muted-text"
            role="status"
          >
            {availability.state === "unconfigured"
              ? "Live availability data is not configured. Please check the server-side Supabase setup."
              : "Medical officer availability could not be loaded. Please try again later."}
          </p>
        ) : availability.officers.length === 0 ? (
          <p className="mt-8 rounded-2xl border border-border bg-background p-6 text-center text-sm text-muted-text">
            No open appointment times have been published yet.
          </p>
        ) : (
          <ul className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {availability.officers.map((officer, index) => (
              <li
                className="rounded-2xl border border-border bg-background p-5 shadow-card"
                key={`${officer.department}-${officer.designation}-${officer.room ?? "room-unlisted"}-${index}`}
              >
                <span className="grid size-11 place-items-center rounded-xl bg-primary-soft text-primary">
                  <Stethoscope aria-hidden="true" size={20} />
                </span>
                <h3 className="mt-4 text-base font-semibold text-text">
                  {officer.designation}
                </h3>
                <p className="mt-1 text-sm text-muted-text">
                  {officer.department}
                </p>
                <p className="mt-3 flex items-center gap-2 text-xs text-text">
                  <MapPin
                    aria-hidden="true"
                    className="shrink-0 text-primary"
                    size={15}
                  />
                  {officer.room || "Room not listed"}
                </p>
                <p className="mt-3 border-t border-border pt-3 text-xs leading-5 text-muted-text">
                  Next free slot:{" "}
                  <span className="font-semibold text-text">
                    {officer.slotStart
                      ? formatCampusDateTime(officer.slotStart, {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                          hour: "numeric",
                          minute: "2-digit",
                        })
                      : "Available now"}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export function LandingLiveDataLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading live campus health information"
      className="min-h-64 animate-pulse rounded-3xl border border-border bg-white shadow-card motion-reduce:animate-none"
    />
  );
}
