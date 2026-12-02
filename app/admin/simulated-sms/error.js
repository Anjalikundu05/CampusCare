"use client";

import { useEffect } from "react";
import { CircleAlert } from "lucide-react";

export default function SimulatedSmsError({ error, reset }) {
  useEffect(() => {
    console.error("Simulated SMS log failed to load", error);
  }, [error]);

  return (
    <section
      className="rounded-2xl border border-[#f0d7d7] bg-white p-6 shadow-card"
      role="alert"
    >
      <CircleAlert aria-hidden="true" className="text-danger" size={22} />
      <h2 className="mt-3 text-lg font-semibold text-text">
        Simulated SMS log unavailable
      </h2>
      <p className="mt-1 text-sm leading-6 text-muted-text">
        The admin-only log could not be loaded. No actual SMS is sent by this
        page.
      </p>
      <button
        className="mt-4 min-h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-[#187f5e]"
        onClick={reset}
        type="button"
      >
        Try again
      </button>
    </section>
  );
}
