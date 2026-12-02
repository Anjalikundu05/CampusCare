
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Building2,
  CircleAlert,
  MapPin,
  RefreshCw,
  Stethoscope,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const statusLabels = {
  waiting: "Waiting",
  called: "Called",
  in_consult: "In consultation",
  done: "Done",
  skipped: "Skipped",
};

function formatQueueDate(value) {
  if (!value) return "Date unavailable";

  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T12:00:00+05:30`));
}

function QueueError({ children, onRefresh }) {
  return (
    <div
      className="flex flex-col gap-4 rounded-2xl border border-[#f0d7d7] bg-white p-5 shadow-card sm:flex-row sm:items-center sm:justify-between"
      role="alert"
    >
      <div className="flex items-start gap-3">
        <CircleAlert
          aria-hidden="true"
          className="mt-0.5 shrink-0 text-danger"
          size={18}
        />
        <p className="text-sm leading-6 text-text">{children}</p>
      </div>

      {onRefresh ? (
        <button
          className="min-h-12 shrink-0 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-text transition-colors hover:bg-[#f7f9f8]"
          onClick={onRefresh}
          type="button"
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}

export function QueueLive({ patientId, initialEntries, initialError }) {
  const [entries, setEntries] = useState(initialEntries);
  const [refreshError, setRefreshError] = useState(initialError);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [isStale, setIsStale] = useState(false);

  const [realtimeConnection, setRealtimeConnection] = useState({
    patientId,
    status: "CONNECTING",
  });

  const realtimeStatus =
    realtimeConnection.patientId === patientId
      ? realtimeConnection.status
      : "CONNECTING";

  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const refreshQueue = useCallback(async () => {
    if (!isMountedRef.current) return;

    setRefreshing(true);
    setRefreshError(null);

    try {
      const supabase = createClient();

      const { data, error } = await supabase.rpc(
        "get_patient_queue_entries"
      );

      if (error) throw error;

      if (!isMountedRef.current) return;

      setEntries(data ?? []);
      setLastUpdated(Date.now());
    } catch {
      if (!isMountedRef.current) return;

      setRefreshError(
        "The latest queue update could not be loaded. Your previous details are shown if available."
      );
    } finally {
      if (isMountedRef.current) {
        setRefreshing(false);
      }
    }
  }, []);

  // Subscribe to changes for this authenticated patient's queue only.
  useEffect(() => {
    const supabase = createClient();
    let isActive = true;

    const channel = supabase
      .channel(`patient-opd-${patientId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "opd_queue_entries",
          filter: `patient_id=eq.${patientId}`,
        },
        () => {
          refreshQueue();
        }
      )
      .subscribe((status) => {
        if (!isActive) return;

        if (status === "SUBSCRIBED") {
          setRealtimeConnection({
            patientId,
            status,
          });

          // Synchronize after subscription to avoid missing
          // changes that happened during initial connection.
          refreshQueue();

          return;
        }

        if (
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT" ||
          status === "CLOSED"
        ) {
          setRealtimeConnection({
            patientId,
            status,
          });
        }
      });

    return () => {
      isActive = false;
      supabase.removeChannel(channel);
    };
  }, [patientId, refreshQueue]);

  // Mark queue data as potentially stale after two minutes.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setIsStale(
        lastUpdated !== null &&
          Date.now() - lastUpdated > 120000
      );
    }, 30000);

    return () => window.clearInterval(timer);
  }, [lastUpdated]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs text-muted-text">
            {lastUpdated
              ? `Last updated ${new Intl.DateTimeFormat("en-IN", {
                  timeZone: "Asia/Kolkata",
                  hour: "numeric",
                  minute: "2-digit",
                }).format(lastUpdated)}`
              : "Queue status not yet refreshed"}
          </p>

          {isStale ? (
            <p className="mt-1 text-xs font-medium text-warning">
              Data may be stale. Refresh to check again.
            </p>
          ) : null}

          {["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(
            realtimeStatus
          ) ? (
            <p className="mt-1 text-xs text-muted-text" role="status">
              Live updates are unavailable. Refresh the queue manually.
            </p>
          ) : null}
        </div>

        <button
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-text transition-colors hover:bg-[#f7f9f8] disabled:cursor-wait disabled:opacity-60"
          disabled={refreshing}
          onClick={refreshQueue}
          type="button"
        >
          <RefreshCw
            aria-hidden="true"
            className={refreshing ? "animate-spin" : ""}
            size={17}
          />

          {refreshing ? "Refreshing" : "Refresh queue"}
        </button>
      </div>

      {refreshError ? (
        <QueueError onRefresh={refreshQueue}>
          {refreshError}
        </QueueError>
      ) : null}

      {!refreshError && !entries?.length ? (
        <div className="rounded-2xl border border-border bg-white px-6 py-14 text-center shadow-card">
          <span className="mx-auto grid size-12 place-items-center rounded-xl bg-primary-soft text-primary">
            <Stethoscope aria-hidden="true" size={21} />
          </span>

          <h2 className="mt-4 text-base font-semibold text-text">
            No queue entry
          </h2>

          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-text">
            You currently have no OPD queue entries.
          </p>
        </div>
      ) : null}

      {entries?.length ? (
        <ul className="space-y-4">
          {entries.map((entry) => (
            <li
              className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6"
              key={entry.entry_id}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-text">
                    Token number
                  </p>

                  <p className="mt-1 text-3xl font-semibold tracking-tight text-text">
                    {entry.token_number}
                  </p>
                </div>

                <span className="inline-flex min-h-8 items-center rounded-full bg-primary-soft px-3 text-xs font-semibold text-primary">
                  {statusLabels[entry.status] ?? entry.status}
                </span>
              </div>

              <dl className="mt-5 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-text">
                    Medical officer
                  </dt>

                  <dd className="mt-1 flex items-center gap-2 text-sm font-semibold text-text">
                    <Stethoscope aria-hidden="true" size={16} />
                    {entry.officer_display_name ||
                      "Officer not assigned"}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs text-muted-text">
                    Department
                  </dt>

                  <dd className="mt-1 flex items-center gap-2 text-sm font-semibold text-text">
                    <Building2 aria-hidden="true" size={16} />
                    {entry.department || "Department unavailable"}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs text-muted-text">
                    Queue date
                  </dt>

                  <dd className="mt-1 text-sm font-medium text-text">
                    {formatQueueDate(entry.queue_date)}
                  </dd>
                </div>

                {entry.room_location ? (
                  <div>
                    <dt className="text-xs text-muted-text">
                      Location
                    </dt>

                    <dd className="mt-1 flex items-center gap-2 text-sm font-medium text-text">
                      <MapPin aria-hidden="true" size={16} />
                      {entry.room_location}
                    </dd>
                  </div>
                ) : null}
              </dl>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
