"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, Radio } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  addWalkIn,
  callNextPatient,
  checkInAppointment,
  recallQueueEntry,
  reorderQueueEntry,
  updateQueueStatus,
} from "./actions";

export function QueueRealtime({ children }) {
  const router = useRouter();
  const [connection, setConnection] = useState("connecting");

  useEffect(() => {
    const supabase = createClient();
    let active = true;
    const channel = supabase
      .channel("opd-desk-live-queue")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "opd_queue_entries" },
        () => {
          if (active) router.refresh();
        },
      )
      .subscribe((status) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          setConnection("connected");
          router.refresh();
        } else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) {
          setConnection("error");
        }
      });

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [router]);

  return (
    <>
      <p className="mb-4 inline-flex min-h-9 items-center gap-2 rounded-full bg-white px-3 text-xs font-medium text-muted-text">
        {connection === "connected" ? (
          <Radio aria-hidden="true" className="text-primary" size={15} />
        ) : connection === "error" ? (
          <CircleAlert aria-hidden="true" className="text-warning" size={15} />
        ) : (
          <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-warning" />
        )}
        {connection === "connected"
          ? "Live queue updates on"
          : connection === "error"
            ? "Live updates unavailable; refresh to sync"
            : "Connecting to live queue"}
      </p>
      {children}
    </>
  );
}

export function CheckInAction({ appointmentId }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(checkInAppointment, null);

  useEffect(() => {
    if (state?.success) router.refresh();
  }, [router, state]);

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input name="appointmentId" type="hidden" value={appointmentId} />
      <button
        className="min-h-11 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-[#187f5e] disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Checking in..." : "Check in"}
      </button>
      {state?.error ? (
        <span className="text-xs text-danger" role="alert">{state.error}</span>
      ) : null}
      {state?.success ? (
        <span className="text-xs text-primary" role="status">{state.success}</span>
      ) : null}
    </form>
  );
}

export function QueueEntryActions({ entryId, status }) {
  const router = useRouter();
  const [statusState, statusAction, statusPending] = useActionState(
    updateQueueStatus,
    null,
  );
  const [orderState, orderAction, orderPending] = useActionState(
    reorderQueueEntry,
    null,
  );
  const nextStatus =
    status === "waiting"
      ? "called"
      : status === "called"
        ? "in_consult"
        : status === "in_consult"
          ? "done"
          : null;
  const nextLabel =
    status === "waiting"
      ? "Call patient"
      : status === "called"
        ? "Start consultation"
        : "Complete";

  useEffect(() => {
    if (statusState?.success || orderState?.success) router.refresh();
  }, [orderState, router, statusState]);

  return (
    <div className="mt-4 border-t border-border pt-3">
      <div className="flex flex-wrap gap-2">
        {nextStatus ? (
          <form action={statusAction}>
            <input name="entryId" type="hidden" value={entryId} />
            <input name="targetStatus" type="hidden" value={nextStatus} />
            <button
              className="min-h-11 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-[#187f5e] disabled:opacity-60"
              disabled={statusPending}
              type="submit"
            >
              {statusPending ? "Updating..." : nextLabel}
            </button>
          </form>
        ) : null}
        {status !== "done" && status !== "skipped" ? (
          <form action={statusAction}>
            <input name="entryId" type="hidden" value={entryId} />
            <input name="targetStatus" type="hidden" value="skipped" />
            <button
              className="min-h-11 rounded-xl border border-border px-4 text-xs font-semibold text-[#65756f] hover:bg-[#f7f9f8] disabled:opacity-60"
              disabled={statusPending}
              type="submit"
            >
              Skip
            </button>
          </form>
        ) : null}
        {status === "waiting" ? (
          <>
            <form action={orderAction}>
              <input name="entryId" type="hidden" value={entryId} />
              <input name="direction" type="hidden" value="up" />
              <button
                aria-label="Move one position earlier"
                className="min-h-11 rounded-xl border border-border px-3 text-xs font-semibold text-[#65756f] hover:bg-[#f7f9f8] disabled:opacity-60"
                disabled={orderPending}
                type="submit"
              >
                Move earlier
              </button>
            </form>
            <form action={orderAction}>
              <input name="entryId" type="hidden" value={entryId} />
              <input name="direction" type="hidden" value="down" />
              <button
                aria-label="Move one position later"
                className="min-h-11 rounded-xl border border-border px-3 text-xs font-semibold text-[#65756f] hover:bg-[#f7f9f8] disabled:opacity-60"
                disabled={orderPending}
                type="submit"
              >
                Move later
              </button>
            </form>
          </>
        ) : null}
      </div>
      {statusState?.error || orderState?.error ? (
        <p className="mt-2 text-xs text-danger" role="alert">
          {statusState?.error || orderState?.error}
        </p>
      ) : null}
      {statusState?.success || orderState?.success ? (
        <p className="mt-2 text-xs text-primary" role="status">
          {statusState?.success || orderState?.success}
        </p>
      ) : null}
    </div>
  );
}

export function WalkInAction({ officers, patients }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(addWalkIn, null);
  useEffect(() => {
    if (state?.success) router.refresh();
  }, [router, state]);

  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
      <label className="sr-only" htmlFor="walk-in-patient">Patient</label>
      <select
        className="min-h-12 rounded-xl border border-border bg-white px-3 text-sm text-text"
        defaultValue=""
        id="walk-in-patient"
        name="patientId"
        required
      >
        <option disabled value="">Choose patient</option>
        {(patients ?? []).map((patient) => (
          <option key={patient.id} value={patient.id}>
            {patient.full_name}{patient.college_id ? ` / ${patient.college_id}` : ""}
          </option>
        ))}
      </select>
      <label className="sr-only" htmlFor="walk-in-officer">Medical officer</label>
      <select
        className="min-h-12 rounded-xl border border-border bg-white px-3 text-sm text-text"
        defaultValue=""
        id="walk-in-officer"
        name="officerId"
        required
      >
        <option disabled value="">Choose officer</option>
        {(officers ?? []).map((officer) => (
          <option key={officer.id} value={officer.id}>
            {officer.full_name || officer.designation}
          </option>
        ))}
      </select>
      <button
        className="min-h-12 rounded-xl border border-primary px-4 text-sm font-semibold text-primary hover:bg-primary-soft disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Adding..." : "Add walk-in"}
      </button>
      {state?.error ? <p className="text-xs text-danger sm:col-span-3" role="alert">{state.error}</p> : null}
      {state?.success ? <p className="text-xs text-primary sm:col-span-3" role="status">{state.success}</p> : null}
    </form>
  );
}

export function CallNextAction({ officerId }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(callNextPatient, null);
  useEffect(() => {
    if (state?.success) router.refresh();
  }, [router, state]);
  return (
    <form action={formAction}>
      <input name="officerId" type="hidden" value={officerId} />
      <button
        className="min-h-11 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-[#187f5e] disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Calling..." : "Call next"}
      </button>
      {state?.error ? <p className="mt-2 text-xs text-danger" role="alert">{state.error}</p> : null}
    </form>
  );
}

export function RecallAction({ entryId }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(recallQueueEntry, null);
  useEffect(() => {
    if (state?.success) router.refresh();
  }, [router, state]);
  return (
    <form action={formAction}>
      <input name="entryId" type="hidden" value={entryId} />
      <button
        className="min-h-11 rounded-xl border border-border px-3 text-xs font-semibold text-text hover:bg-[#f7f9f8] disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Recalling..." : "Recall"}
      </button>
      {state?.error ? <p className="mt-2 text-xs text-danger" role="alert">{state.error}</p> : null}
    </form>
  );
}

export function QueueRefreshButton() {
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);

  const refresh = () => {
    setRefreshing(true);
    router.refresh();
    window.setTimeout(() => setRefreshing(false), 700);
  };

  return (
    <button
      className="min-h-11 rounded-xl border border-border bg-white px-4 text-xs font-semibold text-text hover:bg-[#f7f9f8]"
      onClick={refresh}
      type="button"
    >
      {refreshing ? "Refreshing..." : "Refresh"}
    </button>
  );
}
