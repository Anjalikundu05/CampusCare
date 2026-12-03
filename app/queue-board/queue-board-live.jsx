"use client";

import { useCallback, useEffect, useState } from "react";
import { CircleAlert, RefreshCw, Radio } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const statusLabels = {
  waiting: "Waiting",
  called: "Called",
  in_consult: "In consultation",
  done: "Completed",
  skipped: "Skipped",
};

export function QueueBoardLive({ initialEntries, initialError }) {
  const [entries, setEntries] = useState(initialEntries);
  const [error, setError] = useState(initialError);
  const [connectionStatus, setConnectionStatus] = useState("CONNECTING");
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    const supabase = createClient();
    const { data, error: requestError } = await supabase
      .from("queue_board")
      .select("token_number, status, officer_room")
      .order("officer_room", { ascending: true })
      .order("token_number", { ascending: true });
    if (requestError) {
      setError("The current queue could not be loaded.");
    } else {
      setEntries(data ?? []);
    }
    setRefreshing(false);
  }, []);

  useEffect(() => {
    const supabase = createClient();
    let active = true;
    const channel = supabase
      .channel("public-opd-board")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "opd_queue_entries" },
        () => refresh(),
      )
      .subscribe((status) => {
        if (!active) return;
        setConnectionStatus(status);
        if (status === "SUBSCRIBED") refresh();
      });

    const polling = window.setInterval(refresh, 30_000);
    return () => {
      active = false;
      window.clearInterval(polling);
      supabase.removeChannel(channel);
    };
  }, [refresh]);

  const liveUnavailable = ["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(connectionStatus);
  const grouped = (entries ?? []).reduce((groups, entry) => {
    const room = entry.officer_room || "OPD room";
    if (!groups[room]) groups[room] = [];
    groups[room].push(entry);
    return groups;
  }, {});

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="inline-flex min-h-10 items-center gap-2 rounded-full bg-primary-soft px-3 text-xs font-semibold text-primary">
          {liveUnavailable ? <CircleAlert aria-hidden="true" size={15} /> : <Radio aria-hidden="true" size={15} />}
          {liveUnavailable ? "Live connection unavailable; auto-refreshing" : "Live waiting-room updates"}
        </p>
        <button
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-text"
          disabled={refreshing}
          onClick={refresh}
          type="button"
        >
          <RefreshCw aria-hidden="true" className={refreshing ? "animate-spin" : ""} size={16} />
          Refresh
        </button>
      </div>
      {error ? (
        <p className="rounded-2xl border border-[#f0d7d7] bg-white p-5 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      {!error && !(entries ?? []).length ? (
        <div className="rounded-2xl border border-border bg-white px-6 py-16 text-center shadow-card">
          <h2 className="text-lg font-semibold text-text">No active OPD queue</h2>
          <p className="mt-2 text-sm text-muted-text">Please wait for the next check-in.</p>
        </div>
      ) : null}
      <div className="grid gap-5 lg:grid-cols-2">
        {Object.entries(grouped).map(([room, roomEntries]) => (
          <section className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6" key={room}>
            <h2 className="text-base font-semibold text-text">{room}</h2>
            <ul className="mt-4 divide-y divide-border">
              {roomEntries.map((entry) => (
                <li className="flex min-h-16 items-center justify-between gap-4 py-3" key={`${room}-${entry.token_number}`}>
                  <div>
                    <p className="text-xs text-muted-text">Token</p>
                    <p className="mt-1 text-3xl font-semibold text-text">{entry.token_number}</p>
                  </div>
                  <span className="rounded-full bg-primary-soft px-3 py-1.5 text-sm font-semibold text-primary">
                    {statusLabels[entry.status] ?? entry.status}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
