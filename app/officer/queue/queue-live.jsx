"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, Radio, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { callNextOfficerQueue, recallOfficerQueueEntry } from "../actions";

const labels = {
  waiting: "Waiting",
  called: "Called",
  in_consult: "In consultation",
  done: "Completed",
  skipped: "Skipped",
};

export function OfficerQueueActions({ entries, patientById, officerId }) {
  const router = useRouter();
  const [connection, setConnection] = useState("CONNECTING");
  const [callState, callAction, calling] = useActionState(callNextOfficerQueue, null);
  const [recallState, recallAction, recalling] = useActionState(recallOfficerQueueEntry, null);

  useEffect(() => {
    if (callState?.success || recallState?.success) router.refresh();
  }, [callState, recallState, router]);

  useEffect(() => {
    const supabase = createClient();
    let active = true;
    const channel = supabase
      .channel(`officer-queue-${officerId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "opd_queue_entries",
          filter: `officer_id=eq.${officerId}`,
        },
        () => router.refresh(),
      )
      .subscribe((status) => {
        if (active) setConnection(status);
      });
    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [officerId, router]);

  const waiting = entries.filter((entry) => entry.status === "waiting");
  const serving = entries.filter((entry) => ["called", "in_consult"].includes(entry.status));
  const completed = entries.filter((entry) => ["done", "skipped"].includes(entry.status));
  const liveUnavailable = ["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(connection);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="inline-flex min-h-10 items-center gap-2 rounded-full bg-white px-3 text-xs font-semibold text-muted-text">
          {liveUnavailable ? <CircleAlert aria-hidden="true" className="text-warning" size={15} /> : <Radio aria-hidden="true" className="text-primary" size={15} />}
          {liveUnavailable ? "Live updates unavailable" : "Live queue connected"}
        </p>
        <form action={callAction}>
          <button
            className="min-h-12 rounded-xl bg-primary px-5 text-sm font-semibold text-white hover:bg-[#187f5e] disabled:opacity-60"
            disabled={calling}
            type="submit"
          >
            {calling ? "Calling..." : "Call next patient"}
          </button>
        </form>
      </div>
      {callState?.error ? <p className="text-sm text-danger" role="alert">{callState.error}</p> : null}

      <div className="grid gap-5 xl:grid-cols-3">
        {[
          ["Waiting", waiting],
          ["Now serving", serving],
          ["Completed", completed],
        ].map(([title, list]) => (
          <section className="rounded-2xl border border-border bg-white p-5 shadow-card" key={title}>
            <h2 className="text-base font-semibold text-text">{title}</h2>
            {!list.length ? (
              <p className="mt-6 text-sm text-muted-text">No entries in this section.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {list.map((entry) => (
                  <li className="rounded-xl border border-border p-4" key={entry.id}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-muted-text">Token {entry.token_number}</p>
                        <p className="mt-1 text-sm font-semibold text-text">
                          {patientById[entry.patient_id]?.full_name || "Campus member"}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-primary">{labels[entry.status]}</span>
                    </div>
                    {["called", "in_consult", "skipped"].includes(entry.status) ? (
                      <form action={recallAction} className="mt-3">
                        <input name="entryId" type="hidden" value={entry.id} />
                        <button
                          className="min-h-11 rounded-xl border border-border px-3 text-xs font-semibold text-text disabled:opacity-60"
                          disabled={recalling}
                          type="submit"
                        >
                          Recall
                        </button>
                      </form>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
      {recallState?.error ? <p className="text-sm text-danger" role="alert">{recallState.error}</p> : null}
      {liveUnavailable ? (
        <button
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-text"
          onClick={() => router.refresh()}
          type="button"
        >
          <RefreshCw aria-hidden="true" size={16} />
          Refresh queue
        </button>
      ) : null}
    </div>
  );
}
