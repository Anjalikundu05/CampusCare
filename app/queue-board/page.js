import { connection } from "next/server";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { QueueBoardLive } from "./queue-board-live";

async function QueueBoardContent() {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("queue_board")
    .select("token_number, status, officer_room")
    .order("officer_room", { ascending: true })
    .order("token_number", { ascending: true });

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-primary">
            Campus Health Centre
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-text">
            Live OPD queue
          </h1>
        </div>
        <p className="text-sm text-muted-text">Today&apos;s public waiting-room display</p>
      </header>
      <div className="mt-7">
        <QueueBoardLive
          initialEntries={error ? [] : (data ?? [])}
          initialError={error ? "The current queue could not be loaded." : null}
        />
      </div>
    </main>
  );
}

export default function QueueBoardPage() {
  return (
    <Suspense fallback={
      <main className="mx-auto min-h-screen max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="h-80 animate-pulse rounded-2xl border border-border bg-white" />
      </main>
    }>
      <QueueBoardContent />
    </Suspense>
  );
}
