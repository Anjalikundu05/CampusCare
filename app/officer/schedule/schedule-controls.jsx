"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  blockAvailabilityDay,
  generateWeeklyAvailability,
} from "../actions";

const weekdays = [
  { value: "1", label: "Monday" },
  { value: "2", label: "Tuesday" },
  { value: "3", label: "Wednesday" },
  { value: "4", label: "Thursday" },
  { value: "5", label: "Friday" },
  { value: "6", label: "Saturday" },
  { value: "0", label: "Sunday" },
];

function Feedback({ state }) {
  if (!state?.error && !state?.success) return null;

  return (
    <p
      className={`text-xs ${state.error ? "text-danger" : "text-primary"}`}
      role={state.error ? "alert" : "status"}
    >
      {state.error || state.success}
    </p>
  );
}

export function WeeklyAvailabilityForm({ startDate }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    generateWeeklyAvailability,
    null,
  );

  useEffect(() => {
    if (state?.success) router.refresh();
  }, [router, state]);

  return (
    <form action={formAction} className="space-y-5">
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-text">Working days</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {weekdays.map((day) => (
            <label
              className="flex min-h-11 items-center gap-2 rounded-xl border border-border px-3 text-xs font-medium text-text"
              key={day.value}
            >
              <input
                className="size-4 accent-[#1F9D74]"
                defaultChecked={Number(day.value) >= 1 && Number(day.value) <= 5}
                name="weekdays"
                type="checkbox"
                value={day.value}
              />
              {day.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="grid gap-1.5 text-xs font-medium text-text">
          Starting date
          <input
            className="min-h-11 rounded-xl border border-border bg-white px-3 text-sm"
            defaultValue={startDate}
            min={startDate}
            name="startDate"
            required
            type="date"
          />
        </label>
        <label className="grid gap-1.5 text-xs font-medium text-text">
          Shift starts
          <input
            className="min-h-11 rounded-xl border border-border bg-white px-3 text-sm"
            defaultValue="09:00"
            name="startTime"
            required
            type="time"
          />
        </label>
        <label className="grid gap-1.5 text-xs font-medium text-text">
          Shift ends
          <input
            className="min-h-11 rounded-xl border border-border bg-white px-3 text-sm"
            defaultValue="13:00"
            name="endTime"
            required
            type="time"
          />
        </label>
        <label className="grid gap-1.5 text-xs font-medium text-text">
          Appointment length
          <select
            className="min-h-11 rounded-xl border border-border bg-white px-3 text-sm"
            defaultValue="15"
            name="slotMinutes"
          >
            <option value="10">10 minutes</option>
            <option value="15">15 minutes</option>
            <option value="20">20 minutes</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-xs font-medium text-text">
          Break starts
          <input
            className="min-h-11 rounded-xl border border-border bg-white px-3 text-sm"
            name="breakStart"
            type="time"
          />
        </label>
        <label className="grid gap-1.5 text-xs font-medium text-text">
          Break ends
          <input
            className="min-h-11 rounded-xl border border-border bg-white px-3 text-sm"
            name="breakEnd"
            type="time"
          />
        </label>
      </div>

      <p className="text-xs leading-5 text-muted-text">
        Matching appointment times will be generated for four weeks from the
        selected date. Times use the campus timezone.
      </p>
      <button
        className="min-h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-[#187f5e] disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Generating times..." : "Generate weekly availability"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

export function BlockAvailabilityDayForm({ defaultDate }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(blockAvailabilityDay, null);

  useEffect(() => {
    if (state?.success) router.refresh();
  }, [router, state]);

  return (
    <form action={formAction} className="space-y-3">
      <label className="grid gap-1.5 text-xs font-medium text-text">
        Date to block
        <input
          className="min-h-11 rounded-xl border border-border bg-white px-3 text-sm"
          defaultValue={defaultDate}
          name="date"
          required
          type="date"
        />
      </label>
      <p className="text-xs leading-5 text-muted-text">
        Open times are removed. Existing booked appointments stay scheduled.
      </p>
      <button
        className="min-h-11 rounded-xl border border-border px-4 text-sm font-semibold text-text hover:bg-[#f7f9f8] disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Blocking day..." : "Block this day"}
      </button>
      <Feedback state={state} />
    </form>
  );
}
