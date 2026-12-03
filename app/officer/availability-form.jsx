"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createAvailabilitySlot, deleteAvailabilitySlot } from "./actions";

export function AvailabilityForm() {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(createAvailabilitySlot, null);

  useEffect(() => {
    if (state?.success) router.refresh();
  }, [router, state]);

  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-[1fr_10rem_auto]">
      <label className="grid gap-1.5 text-xs font-medium text-text">
        Start time
        <input
          className="min-h-12 rounded-xl border border-border bg-white px-3 text-sm text-text"
          name="startAt"
          required
          type="datetime-local"
        />
      </label>
      <label className="grid gap-1.5 text-xs font-medium text-text">
        Duration
        <select
          className="min-h-12 rounded-xl border border-border bg-white px-3 text-sm text-text"
          defaultValue="30"
          name="durationMinutes"
        >
          <option value="15">15 minutes</option>
          <option value="30">30 minutes</option>
          <option value="45">45 minutes</option>
          <option value="60">60 minutes</option>
        </select>
      </label>
      <button
        className="mt-auto min-h-12 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-[#187f5e] disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Saving..." : "Add availability"}
      </button>
      {state?.error ? (
        <p className="text-xs text-danger sm:col-span-3" role="alert">{state.error}</p>
      ) : null}
      {state?.success ? (
        <p className="text-xs text-primary sm:col-span-3" role="status">{state.success}</p>
      ) : null}
    </form>
  );
}

export function RemoveAvailabilityButton({ slotId }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(deleteAvailabilitySlot, null);

  useEffect(() => {
    if (state?.success) router.refresh();
  }, [router, state]);

  return (
    <form action={formAction} className="text-right">
      <input name="slotId" type="hidden" value={slotId} />
      <button
        className="min-h-10 rounded-lg border border-border px-3 text-xs font-semibold text-[#65756f] hover:bg-[#f7f9f8] disabled:opacity-50"
        disabled={pending}
        type="submit"
      >
        {pending ? "Removing..." : "Remove"}
      </button>
      {state?.error ? (
        <p className="mt-1 text-xs text-danger" role="alert">{state.error}</p>
      ) : null}
    </form>
  );
}
