"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function Error({ error, reset }) {
  useEffect(() => {
    console.error("[CampusCare] Route error", error);
  }, [error]);

  return (
    <main className="grid min-h-screen place-items-center bg-[#f3faf7] px-4">
      <section className="w-full max-w-lg rounded-2xl border border-[#e2ebe7] bg-white p-6 text-center shadow-card">
        <span className="mx-auto grid size-12 place-items-center rounded-xl bg-[#fdecec] text-[#d64545]">
          <AlertTriangle aria-hidden="true" size={22} />
        </span>
        <h1 className="mt-4 text-xl font-bold text-[#20332e]">CampusCare could not load this page</h1>
        <p className="mt-2 text-sm leading-6 text-[#71817b]">
          Please try again. If it continues, return to the dashboard or contact campus staff.
        </p>
        <button
          className="mt-5 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#1f9d74] px-5 text-sm font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#20332e]"
          onClick={reset}
          type="button"
        >
          <RefreshCw aria-hidden="true" size={17} />
          Try again
        </button>
      </section>
    </main>
  );
}
