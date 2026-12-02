import { Suspense } from "react";
import { connection } from "next/server";
import { forbidden, redirect } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { NotificationsPageClient } from "@/components/notifications/notification-center";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";

function NotificationsLoading() {
  return (
    <div aria-busy="true" className="space-y-5">
      <div className="h-32 animate-pulse rounded-2xl border border-border bg-white" />
      <div className="h-10 w-64 animate-pulse rounded-xl bg-white" />
      <div className="h-48 animate-pulse rounded-2xl border border-border bg-white" />
    </div>
  );
}

async function NotificationsContent() {
  await connection();
  const { session, profile, role } = await getCurrentUser();
  if (!session) redirect("/login");
  if (!profile || !role) forbidden();

  const supabase = await createClient();
  const [notificationsResult, countResult] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, type, title, body, link, read_at, created_at")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", profile.id)
      .is("read_at", null),
  ]);

  if (notificationsResult.error) throw notificationsResult.error;
  if (countResult.error) throw countResult.error;

  return (
    <AppShell
      initialNotifications={(notificationsResult.data ?? []).slice(0, 5)}
      initialNotificationsError={false}
      notificationCountError={false}
      profile={{
        id: profile.id,
        full_name: profile.full_name,
        email: profile.email,
      }}
      role={role}
      unreadCount={countResult.count ?? 0}
    >
      <NotificationsPageClient
        initialNotifications={notificationsResult.data ?? []}
        userId={profile.id}
      />
    </AppShell>
  );
}

export default function NotificationsPage() {
  return (
    <Suspense fallback={<NotificationsLoading />}>
      <NotificationsContent />
    </Suspense>
  );
}
