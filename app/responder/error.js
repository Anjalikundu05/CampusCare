"use client";

import { useEffect } from "react";
import { DashboardSectionError } from "@/components/dashboard/section-error";

export default function ResponderDashboardError({ error, reset }) {
  useEffect(() => {
    console.error("Responder dashboard failed to load", error);
  }, [error]);

  return (
    <div className="space-y-4">
      <DashboardSectionError>
        Emergency assignments could not be loaded. Contact campus coordination
        support if the issue continues.
      </DashboardSectionError>
      <button
        className="min-h-12 rounded-xl border-2 border-[#503434] bg-[#2f2929] px-4 text-sm font-bold text-white"
        onClick={reset}
        type="button"
      >
        Try again
      </button>
    </div>
  );
}
