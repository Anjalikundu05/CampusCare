"use client";

export default function EscalationRulesError({ reset }) {
  return (
    <section
      className="rounded-2xl border border-border bg-white p-6 shadow-card"
      role="alert"
    >
      <h2 className="text-base font-semibold text-text">
        Escalation rules are unavailable
      </h2>
      <p className="mt-2 text-sm leading-6 text-muted-text">
        We could not load the current rules. Try again in a moment.
      </p>
      <button
        className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-[#18815f]"
        onClick={reset}
        type="button"
      >
        Try again
      </button>
    </section>
  );
}
