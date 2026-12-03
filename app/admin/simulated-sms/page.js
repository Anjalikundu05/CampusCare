import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import Loading from "../loading";

function formatCreatedAt(value) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

async function SimulatedSmsLogContent() {
  await connection();
  const supabase = await createClient();
  const { data: messages, error } = await supabase
    .from("sent_messages")
    .select(
      "id, recipient_user_id, destination_phone, message, label, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) throw error;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
        <p className="inline-flex min-h-8 items-center rounded-full bg-[#fff4df] px-3 text-[11px] font-bold text-[#805500]">
          Simulated SMS
        </p>
        <h2 className="mt-3 text-xl font-semibold tracking-tight text-text">
          Message log
        </h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-text">
          These records are simulations for campus coordination testing. No
          mobile carrier or SMS provider is contacted.
        </p>
      </section>

      {messages?.length ? (
        <ul className="space-y-3">
          {messages.map((entry) => (
            <li
              className="rounded-2xl border border-border bg-white p-4 shadow-card sm:p-5"
              key={entry.id}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <span className="inline-flex min-h-7 items-center rounded-full bg-[#fff4df] px-2.5 text-[10px] font-bold text-[#805500]">
                  {entry.label}
                </span>
                <time
                  className="text-xs text-muted-text"
                  dateTime={entry.created_at}
                >
                  {formatCreatedAt(entry.created_at)}
                </time>
              </div>
              <p className="mt-3 break-all text-xs font-medium text-text">
                To: {entry.destination_phone}
              </p>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-text">
                {entry.message}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <section className="rounded-2xl border border-border bg-white px-5 py-12 text-center shadow-card">
          <h3 className="text-sm font-semibold text-text">
            No simulated messages yet
          </h3>
          <p className="mt-1 text-xs leading-5 text-muted-text">
            Simulated SMS records will appear here when generated.
          </p>
        </section>
      )}
    </div>
  );
}

export default function SimulatedSmsLogPage() {
  return (
    <Suspense fallback={<Loading />}>
      <SimulatedSmsLogContent />
    </Suspense>
  );
}
