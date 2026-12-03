"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert } from "lucide-react";

export default function EmergencyReportError({ error, reset }) {
  const router = useRouter();

  useEffect(() => {
    console.error("Emergency report page failed to load", error);
  }, [error]);

  return (
    <section className="mx-auto max-w-3xl rounded-2xl border-2 border-[#503434] bg-[#2f2929] p-6 text-white">
      <div className="flex items-start gap-3">
        <CircleAlert aria-hidden="true" className="mt-0.5 shrink-0 text-[#ffc16b]" size={20} />
        <div>
          <h1 className="text-lg font-bold">Emergency reporting is unavailable</h1>
          <p className="mt-2 text-sm leading-6 text-[#e2d7d7]">
            The campus location list could not be loaded. Please contact local emergency services or campus staff directly.
          </p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        <button
          className="min-h-12 rounded-xl bg-danger px-4 text-sm font-bold text-white"
          onClick={reset}
          type="button"
        >
          Try again
        </button>
        <button
          className="min-h-12 rounded-xl border border-[#8a7777] px-4 text-sm font-semibold text-white"
          onClick={() => router.push("/patient")}
          type="button"
        >
          Return to dashboard
        </button>
      </div>
    </section>
  );
}
