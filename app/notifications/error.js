"use client";

import { useEffect } from "react";
import { CircleAlert } from "lucide-react";

export default function NotificationsError({ error, reset }) {
  useEffect(() => {
    console.error("Notifications page failed to load", error);
  }, [error]);

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div
        className="rounded-2xl border border-[#f0d7d7] bg-white p-6 shadow-card"
        role="alert"
      >
        <CircleAlert aria-hidden="true" className="text-danger" size={22} />
        <h1 className="mt-3 text-lg font-semibold text-text">
          Notifications could not be loaded
        </h1>
        <p className="mt-1 text-sm leading-6 text-muted-text">
          Please try again. Your notifications remain private to your account.
        </p>
        <button
          className="mt-4 min-h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-[#187f5e]"
          onClick={reset}
          type="button"
        >
          Try again
        </button>
      </div>
    </main>
  );
}
