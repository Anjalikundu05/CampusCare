"use client";

import { useEffect } from "react";
import { DashboardSectionError } from "@/components/dashboard/section-error";

export default function BookingError({ error, reset }) {
  useEffect(() => {
    console.error("Appointment booking page failed to load", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <DashboardSectionError>
        Available appointment times could not be loaded.
      </DashboardSectionError>
      <button
        className="min-h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-white"
        onClick={reset}
        type="button"
      >
        Try again
      </button>
    </div>
  );
}
