"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { updateOfficerAppointmentStatus } from "./actions";

export function AppointmentStatusActions({
  appointmentId,
  status,
  canMarkNoShow,
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    updateOfficerAppointmentStatus,
    null,
  );
  const canComplete = status === "checked_in";
  useEffect(() => {
    if (state?.success) router.refresh();
  }, [router, state]);

  if (!canComplete && !canMarkNoShow) {
    return (
      <p className="mt-3 text-xs text-muted-text">
        Status updates are available after check-in or after the appointment time.
      </p>
    );
  }

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {canComplete ? (
        <form action={formAction}>
          <input name="appointmentId" type="hidden" value={appointmentId} />
          <input name="targetStatus" type="hidden" value="completed" />
          <button
            className="min-h-11 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-[#187f5e] disabled:opacity-60"
            disabled={pending}
            type="submit"
          >
            {pending ? "Updating..." : "Mark completed"}
          </button>
        </form>
      ) : null}
      {canMarkNoShow ? (
        <form action={formAction}>
          <input name="appointmentId" type="hidden" value={appointmentId} />
          <input name="targetStatus" type="hidden" value="no_show" />
          <button
            className="min-h-11 rounded-xl border border-border bg-white px-4 text-xs font-semibold text-[#65756f] hover:bg-[#f7f9f8] disabled:opacity-60"
            disabled={pending}
            type="submit"
          >
            Mark no-show
          </button>
        </form>
      ) : null}
      {state?.error ? (
        <p className="w-full text-xs text-danger" role="alert">{state.error}</p>
      ) : null}
      {state?.success ? (
        <p className="w-full text-xs text-primary" role="status">{state.success}</p>
      ) : null}
    </div>
  );
}
