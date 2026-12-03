"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { deleteLocation, saveLocation } from "@/app/admin/prompt13-actions";

export function AdminLocations({ locations }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(saveLocation, null);
  const [deleteState, deleteAction, deleting] = useActionState(deleteLocation, null);
  useEffect(() => {
    if (state?.success || deleteState?.success) router.refresh();
  }, [router, state, deleteState]);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
        <h2 className="text-xl font-semibold text-text">Campus locations</h2>
        <p className="mt-1 text-sm text-muted-text">Maintain emergency report locations and zones.</p>
      </section>
      <section className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
        <h3 className="text-base font-semibold text-text">Add location</h3>
        <form action={formAction} className="mt-4 grid gap-3 md:grid-cols-2">
          <input name="locationId" type="hidden" value="" />
          <label className="grid gap-1 text-xs font-medium text-muted-text">Location name<input className="min-h-11 rounded-xl border border-border px-3 text-sm text-text" name="name" required /></label>
          <label className="grid gap-1 text-xs font-medium text-muted-text">Zone<input className="min-h-11 rounded-xl border border-border px-3 text-sm text-text" name="zone" required /></label>
          <label className="grid gap-1 text-xs font-medium text-muted-text">Latitude<input className="min-h-11 rounded-xl border border-border px-3 text-sm text-text" name="latitude" step="any" type="number" /></label>
          <label className="grid gap-1 text-xs font-medium text-muted-text">Longitude<input className="min-h-11 rounded-xl border border-border px-3 text-sm text-text" name="longitude" step="any" type="number" /></label>
          <button className="min-h-11 self-end rounded-xl bg-primary px-4 text-sm font-semibold text-white md:col-span-2" disabled={pending} type="submit">{pending ? "Saving..." : "Save location"}</button>
          {state ? <p className={state.error ? "text-xs text-danger" : "text-xs text-primary"} role={state.error ? "alert" : "status"}>{state.error ?? state.success}</p> : null}
        </form>
      </section>
      <section className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
        <h3 className="text-base font-semibold text-text">Configured locations</h3>
        {locations.length ? (
          <ul className="mt-4 divide-y divide-border">
            {locations.map((location) => (
              <li className="flex items-center justify-between gap-3 py-3" key={location.id}>
                <div>
                  <p className="text-sm font-semibold text-text">{location.name}</p>
                  <p className="text-xs text-muted-text">{location.zone}{location.latitude != null && location.longitude != null ? ` / ${location.latitude}, ${location.longitude}` : ""}</p>
                </div>
                <form action={deleteAction}>
                  <input name="locationId" type="hidden" value={location.id} />
                  <button className="min-h-11 rounded-xl border border-border px-3 text-xs font-semibold text-text" disabled={deleting} type="submit">Delete</button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 rounded-xl bg-[#f7faf8] px-4 py-8 text-center text-xs text-muted-text">No campus locations configured.</p>
        )}
        {deleteState ? <p className={deleteState.error ? "mt-3 text-xs text-danger" : "mt-3 text-xs text-primary"} role={deleteState.error ? "alert" : "status"}>{deleteState.error ?? deleteState.success}</p> : null}
      </section>
    </div>
  );
}
