"use client";

import Link from "next/link";
import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, CalendarClock, X } from "lucide-react";
import {
  cancelAppointmentAction,
  checkInPatientAppointment,
  rescheduleAppointmentAction,
} from "./actions";

function formatSlot(value) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export function AppointmentActions({
  appointmentId,
  room,
  availableSlots,
  rescheduleError,
  canManage = true,
  cutoffHours = 2,
  canCheckIn = false,
  status,
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(cancelAppointmentAction, null);
  const [rescheduleState, rescheduleFormAction, rescheduling] = useActionState(
    rescheduleAppointmentAction,
    null,
  );
  const [checkInState, checkInFormAction, checkingIn] = useActionState(
    checkInPatientAppointment,
    null,
  );

  useEffect(() => {
    if (state?.success) router.refresh();
  }, [router, state]);

  useEffect(() => {
    if (rescheduleState?.success) router.refresh();
  }, [router, rescheduleState]);
  useEffect(() => {
    if (checkInState?.success) router.refresh();
  }, [router, checkInState]);

  const directionsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(room || "campus health services")}`;

  return (
    <div className="mt-4 border-t border-border pt-4">
      <div className="flex flex-wrap gap-2">
        {status === "booked" ? (
          <form action={checkInFormAction}>
            <input name="appointmentId" type="hidden" value={appointmentId} />
            <button
              className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-[#187f5e] disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!canCheckIn || checkingIn}
              type="submit"
            >
              {checkingIn ? "Checking in..." : "Check in"}
            </button>
          </form>
        ) : null}
        <form action={rescheduleFormAction} className="flex flex-wrap gap-2">
          <input name="appointmentId" type="hidden" value={appointmentId} />
          <label className="sr-only" htmlFor={`reschedule-slot-${appointmentId}`}>
            Choose a new appointment time
          </label>
          <select
            className="min-h-10 min-w-48 rounded-xl border border-border bg-white px-3 text-xs text-text focus-visible:outline-2 focus-visible:outline-primary"
            defaultValue=""
            disabled={!canManage || !availableSlots.length || rescheduling}
            id={`reschedule-slot-${appointmentId}`}
            name="slotId"
            required
          >
            <option disabled value="">
              {availableSlots.length ? "Choose another time" : "No other times available"}
            </option>
            {availableSlots.map((slot) => (
              <option key={slot.id} value={slot.id}>
                {formatSlot(slot.slot_start)}
              </option>
            ))}
          </select>
          <button
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border px-3 text-xs font-semibold text-[#65756f] transition-colors hover:bg-[#f4f8f6] disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!canManage || !availableSlots.length || rescheduling}
            type="submit"
          >
            <CalendarClock aria-hidden="true" size={15} />
            {rescheduling ? "Rescheduling..." : "Reschedule"}
          </button>
        </form>
        <form action={formAction}>
          <input name="appointmentId" type="hidden" value={appointmentId} />
          <button
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border px-3 text-xs font-semibold text-[#65756f] transition-colors hover:border-danger/30 hover:bg-[#fff7f7] hover:text-danger disabled:cursor-wait disabled:opacity-60"
            disabled={!canManage || pending}
            type="submit"
          >
            <X aria-hidden="true" size={15} />
            {pending ? "Cancelling..." : "Cancel"}
          </button>
        </form>
        <Link
          className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary-soft"
          href={directionsUrl}
          rel="noreferrer"
          target="_blank"
        >
          Get directions
          <ArrowUpRight aria-hidden="true" size={15} />
        </Link>
      </div>
      {!canManage ? (
        <p className="mt-3 text-xs text-muted-text">
          Rescheduling and cancellation close {cutoffHours} hours before the appointment.
        </p>
      ) : null}
      {state?.error ? (
        <p className="mt-3 text-xs font-medium text-danger" role="alert">
          {state.error}
        </p>
      ) : null}
      {rescheduleError || rescheduleState?.error ? (
        <p className="mt-3 text-xs font-medium text-danger" role="alert">
          {rescheduleState?.error || rescheduleError}
        </p>
      ) : null}
      {rescheduleState?.success ? (
        <p className="mt-3 text-xs font-medium text-primary" role="status">
          {rescheduleState.success}
        </p>
      ) : null}
      {state?.success ? (
        <p className="mt-3 text-xs font-medium text-primary" role="status">
          {state.success}
        </p>
      ) : null}
      {checkInState?.error ? (
        <p className="mt-3 text-xs font-medium text-danger" role="alert">
          {checkInState.error}
        </p>
      ) : null}
      {checkInState?.success ? (
        <p className="mt-3 text-xs font-medium text-primary" role="status">
          {checkInState.success}
        </p>
      ) : null}
    </div>
  );
}
