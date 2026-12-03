"use client";

import { useEffect } from "react";
import { DashboardSectionError } from "@/components/dashboard/section-error";

export default function DeskDashboardError({ error, reset }) {
  useEffect(() => {
    console.error("OPD desk dashboard failed to load", error);
  }, [error]);

  return (
    <div className="space-y-4">
      <DashboardSectionError>
        The live queue could not be loaded. Existing queue data has not been changed.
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
