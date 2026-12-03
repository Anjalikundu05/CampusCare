"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Radio } from "lucide-react";
import { simulateIncidentAction } from "@/app/admin/actions";

export function SimulateIncidentForm({ submissionKey }) {
  const [state, formAction, pending] = useActionState(
    simulateIncidentAction,
    null,
  );

  return (
    <article
      aria-labelledby="simulate-incident-heading"
      className="rounded-2xl border border-[#dce7e2] bg-white p-5 shadow-card sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-6"
    >
      <div className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
          <Radio aria-hidden="true" size={22} />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              className="text-base font-semibold text-text"
              id="simulate-incident-heading"
            >
              Incident simulation
            </h2>
            <span className="rounded-full bg-primary-soft px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-primary">
              Demo only
            </span>
          </div>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-text">
            Create a clearly marked test alert at the Sports Complex. It follows
            the normal on-duty assignment and responder notification workflow;
            it is not a real emergency report.
          </p>
        </div>
      </div>

      <div className="mt-5 sm:mt-0 sm:w-64 sm:shrink-0">
        <form action={formAction}>
          <input
            name="submissionKey"
            type="hidden"
            value={state?.nextSubmissionKey ?? submissionKey}
          />
          <button
            className="min-h-12 w-full rounded-xl bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait disabled:opacity-60"
            disabled={pending}
            type="submit"
          >
            {pending ? "Creating simulation..." : "Simulate incident"}
          </button>
        </form>

        {state?.error ? (
          <p
            aria-live="assertive"
            className="mt-3 rounded-xl border border-[#f1d2d2] bg-[#fff7f7] px-3 py-2 text-sm leading-5 text-[#a62d2d]"
            role="alert"
          >
            {state.error}
          </p>
        ) : null}
        {state?.success ? (
          <div aria-live="polite" className="mt-3 text-sm leading-5 text-primary" role="status">
            <p>{state.success}</p>
            <Link
              className="mt-1 inline-flex min-h-10 items-center font-semibold underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              href={`/emergency/${state.incidentId}`}
            >
              View simulated incident
            </Link>
          </div>
        ) : null}
      </div>
    </article>
  );
}
