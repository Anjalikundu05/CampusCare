"use client";

import { useEffect } from "react";

export default function PatientAppointmentsError({ error, reset }) {
  useEffect(() => {
    console.error("[CampusCare appointments] Page failed to load", error);
  }, [error]);

  return (
    <section
      className="mx-auto max-w-3xl rounded-2xl border border-[#f0d7d7] bg-[#fffafa] p-6"
      role="alert"
    >
      <h1 className="text-lg font-semibold text-text">Appointments could not be loaded</h1>
      <p className="mt-2 text-sm leading-6 text-muted-text">
        Your appointment information is temporarily unavailable. Try again in a moment.
      </p>
      <button
        className="mt-4 min-h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-white"
        onClick={() => reset()}
        type="button"
      >
        Try again
      </button>
    </section>
  );
}
