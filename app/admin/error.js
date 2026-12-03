"use client";

import { useEffect } from "react";
import { DashboardSectionError } from "@/components/dashboard/section-error";

export default function AdminDashboardError({ error, reset }) {
  useEffect(() => {
    console.error("Administrator dashboard failed to load", error);
  }, [error]);

  return (
    <div className="space-y-4">
      <DashboardSectionError>
        Platform metrics and account management could not be loaded.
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
