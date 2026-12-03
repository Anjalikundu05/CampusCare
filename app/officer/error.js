"use client";

import { useEffect } from "react";
import { DashboardSectionError } from "@/components/dashboard/section-error";

export default function OfficerDashboardError({ error, reset }) {
  useEffect(() => {
    console.error("Medical officer dashboard failed to load", error);
  }, [error]);

  return (
    <div className="space-y-4">
      <DashboardSectionError>
        The medical officer dashboard could not load its appointment or schedule data.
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
