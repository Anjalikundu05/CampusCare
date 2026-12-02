"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Building2,
  CircleAlert,
  Clock3,
  MapPin,
  RefreshCw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

function QueueUnavailable({ message, onRetry, refreshing }) {
  return (
    <div
      className="flex items-start gap-3 rounded-xl border border-[#f0d7d7] bg-[#fffafa] p-4"
      role="alert"
    >
      <CircleAlert aria-hidden="true" className="mt-0.5 shrink-0 text-danger" size={17} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-text">Queue details unavailable</p>
        <p className="mt-1 text-xs leading-5 text-muted-text">{message}</p>
      </div>
      <button
        className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border border-border bg-white px-3 text-xs font-semibold text-text hover:bg-[#f7f9f8] disabled:cursor-wait disabled:opacity-60"
        disabled={refreshing}
        onClick={onRetry}
        type="button"
      >
        <RefreshCw
          aria-hidden="true"
          className={refreshing ? "animate-spin" : ""}
          size={15}
        />
        {refreshing ? "Retrying" : "Retry"}
      </button>
    </div>
  );
}

export function DashboardQueue({ initialEntry, initialError, patientId }) {
  const [entry, setEntry] = useState(initialEntry);
  const [error, setError] = useState(initialError);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [liveUpdatesUnavailable, setLiveUpdatesUnavailable] = useState(false);
  const hasEntry = useRef(Boolean(initialEntry));

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setLoading(!hasEntry.current);
    setError(null);
    try {
      const supabase = createClient();
      const { data, error: requestError } = await supabase.rpc(
        "get_patient_dashboard_queue",
      );
      if (requestError) {
        console.error("[CampusCare dashboard queue] RPC failed", {
          code: requestError.code,
          message: requestError.message,
          details: requestError.details,
          hint: requestError.hint,
        });
        setError("Queue details are temporarily unavailable. Please try again.");
        return;
      }

      const nextEntry = data?.[0] ?? null;
      hasEntry.current = Boolean(nextEntry);
      setEntry(nextEntry);
    } catch (requestError) {
      console.error("[CampusCare dashboard queue] Refresh failed", {
        message:
          requestError instanceof Error
            ? requestError.message
            : String(requestError),
      });
      setError("Queue details are temporarily unavailable. Please try again.");
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const supabase = createClient();
    let active = true;
    const channel = supabase
      .channel(`patient-dashboard-queue-${patientId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "opd_queue_entries",
          filter: `patient_id=eq.${patientId}`,
        },
        () => {
          if (active) refresh();
        },
      )
      .subscribe((status) => {
        if (active && status === "SUBSCRIBED") {
          setLiveUpdatesUnavailable(false);
          refresh();
        }
        if (
          active &&
          ["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)
        ) {
          setLiveUpdatesUnavailable(true);
        }
      });

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [patientId, refresh]);

  if (error) {
    return (
      <QueueUnavailable
        message={error}
        onRetry={refresh}
        refreshing={refreshing}
      />
    );
  }

  if (loading) {
    return (
      <div
        aria-label="Loading OPD queue"
        aria-busy="true"
        className="space-y-3"
      >
        <div className="h-8 w-24 animate-pulse rounded-lg bg-[#edf4f1]" />
        <div className="h-20 animate-pulse rounded-xl bg-[#f7faf8]" />
      </div>
    );
  }

  if (!entry) {
    return (
      <div className="rounded-xl bg-[#f7faf8] px-4 py-5 text-center">
        <p className="text-sm font-semibold text-text">
          You are not currently in the OPD queue.
        </p>
        <p className="mt-1 text-xs leading-5 text-muted-text">
          Your token details will appear here after you join the queue.
        </p>
        {liveUpdatesUnavailable ? (
          <p className="mt-2 text-xs text-muted-text" role="status">
            Live updates are temporarily unavailable.
          </p>
        ) : null}
      </div>
    );
  }

  const beingSeen = entry.status === "called" || entry.status === "in_consult";
  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-text">Token</p>
          <p className="mt-1 text-3xl font-semibold tracking-tight text-text">{entry.token_number}</p>
        </div>
        <span className="rounded-full bg-primary-soft px-3 py-1.5 text-xs font-semibold text-primary">
          {beingSeen ? "Now serving" : "Waiting"}
        </span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4">
        <div>
          <p className="text-[11px] text-muted-text">Position</p>
          <p className="mt-1 text-sm font-semibold text-text">
            {beingSeen ? "Now serving" : `#${entry.queue_position}`}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-muted-text">Estimated wait</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-text">
            <Clock3 aria-hidden="true" size={14} />
            {beingSeen
              ? "Now"
              : entry.estimated_wait_minutes == null
                ? "Not available"
                : `${entry.estimated_wait_minutes} min`}
          </p>
        </div>
      </div>
      <div className="mt-3 space-y-2 text-xs text-muted-text">
        {entry.department ? (
          <p className="flex items-center gap-2">
            <Building2 aria-hidden="true" size={14} />
            {entry.department}
          </p>
        ) : null}
        {entry.room_location ? (
          <p className="flex items-center gap-2">
            <MapPin aria-hidden="true" size={14} />
            {entry.room_location}
          </p>
        ) : null}
      </div>
      {liveUpdatesUnavailable ? (
        <p className="mt-3 text-xs text-muted-text" role="status">
          Live updates are temporarily unavailable.
        </p>
      ) : null}
      <Link
        className="mt-4 inline-flex min-h-10 items-center text-xs font-semibold text-primary hover:underline"
        href="/patient/queue"
      >
        View live queue
      </Link>
      {refreshing ? <span className="sr-only">Refreshing queue</span> : null}
    </div>
  );
}
