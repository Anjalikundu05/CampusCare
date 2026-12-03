"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { deleteResponderRoster, saveResponderRoster } from "@/app/admin/prompt13-actions";

function Message({ state }) {
  if (!state) return null;
  return (
    <p className={state.error ? "text-xs text-danger" : "text-xs text-primary"} role={state.error ? "alert" : "status"}>
      {state.error ?? state.success}
    </p>
  );
}

export function AdminRoster({ responders = [], shifts = [] }) {
  const router = useRouter();
  const [saveState, saveAction, saving] = useActionState(saveResponderRoster, null);
  const [deleteState, deleteAction, deleting] = useActionState(deleteResponderRoster, null);

  useEffect(() => {
    if (saveState?.success || deleteState?.success) router.refresh();
  }, [router, saveState, deleteState]);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
        <h2 className="text-xl font-semibold text-text">Weekly responder roster</h2>
        <p className="mt-1 text-sm text-muted-text">Assign responder shift blocks and prevent overlapping coverage.</p>
      </section>
      {!shifts.length ? (
        <p className="rounded-2xl border border-[#f0d7d7] bg-[#fffafa] px-5 py-4 text-sm font-semibold text-[#9f3535]" role="alert">
          Coverage gap: no responder shifts are currently scheduled.
        </p>
      ) : null}
      <section className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
        <h3 className="text-base font-semibold text-text">Add or update shift</h3>
        <form action={saveAction} className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <input name="dutyId" type="hidden" value="" />
          <label className="grid gap-1 text-xs font-medium text-muted-text">
            Responder
            <select className="min-h-11 rounded-xl border border-border px-3 text-sm text-text" name="responderId" required>
              <option value="">Choose responder</option>
              {responders.map((responder) => (
                <option key={responder.id} value={responder.id}>{responder.full_name}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-text">
            Shift start
            <input className="min-h-11 rounded-xl border border-border px-3 text-sm text-text" name="shiftStart" type="datetime-local" required />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-text">
            Shift end
            <input className="min-h-11 rounded-xl border border-border px-3 text-sm text-text" name="shiftEnd" type="datetime-local" required />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-text">
            Priority
            <input className="min-h-11 rounded-xl border border-border px-3 text-sm text-text" defaultValue="1" min="1" name="priorityOrder" type="number" />
          </label>
          <button className="min-h-11 self-end rounded-xl bg-primary px-4 text-sm font-semibold text-white disabled:opacity-50" disabled={saving} type="submit">
            {saving ? "Saving..." : "Save shift"}
          </button>
          <div className="md:col-span-2 xl:col-span-5"><Message state={saveState} /></div>
        </form>
      </section>
      <section className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
        <h3 className="text-base font-semibold text-text">Scheduled shifts</h3>
        {shifts.length ? (
          <ul className="mt-4 divide-y divide-border">
            {shifts.map((shift) => (
              <li className="flex flex-wrap items-center justify-between gap-3 py-3" key={shift.id}>
                <div>
                  <p className="text-sm font-semibold text-text">{shift.profiles?.full_name}</p>
                  <p className="text-xs text-muted-text">
                    {new Date(shift.shift_start).toLocaleString("en-IN")} to {new Date(shift.shift_end).toLocaleString("en-IN")}
                  </p>
                </div>
                <form action={deleteAction}>
                  <input name="dutyId" type="hidden" value={shift.id} />
                  <button className="min-h-11 rounded-xl border border-border px-3 text-xs font-semibold text-text" disabled={deleting} type="submit">Delete</button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 rounded-xl bg-[#f7faf8] px-4 py-8 text-center text-xs text-muted-text">No shifts scheduled.</p>
        )}
        <Message state={deleteState} />
      </section>
    </div>
  );
}
