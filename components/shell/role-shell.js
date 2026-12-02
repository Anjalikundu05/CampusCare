import { Suspense } from "react";
import { connection } from "next/server";
import { forbidden, redirect } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";

function RoleShellLoading() {
  return (
    <div aria-busy="true" className="min-h-screen bg-background">
      <div className="h-[76px] border-b border-border bg-white" />
      <main className="mx-auto max-w-[1600px] space-y-5 px-4 py-8 sm:px-6 lg:px-9">
        <div className="h-10 w-48 animate-pulse rounded-xl bg-white" />
        <div className="h-52 animate-pulse rounded-2xl bg-white" />
      </main>
    </div>
  );
}

async function RoleShellContent({ children, requiredRole }) {
  await connection();
  const { session, profile, role } = await getCurrentUser();

  if (!session) redirect("/login");
  if (!profile || role !== requiredRole) forbidden();

  const supabase = await createClient();
  const [countResult, notificationsResult] = await Promise.all([
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", profile.id)
      .is("read_at", null),
    supabase
      .from("notifications")
      .select("id, type, title, body, link, read_at, created_at")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  return (
    <AppShell
      initialNotifications={notificationsResult.data ?? []}
      initialNotificationsError={Boolean(notificationsResult.error)}
      notificationCountError={Boolean(countResult.error)}
      profile={{
        id: profile.id,
        full_name: profile.full_name,
        email: profile.email,
      }}
      role={role}
      unreadCount={countResult.count ?? 0}
    >
      {children}
    </AppShell>
  );
}

export function RoleShell({ children, requiredRole }) {
  return (
    <Suspense fallback={<RoleShellLoading />}>
      <RoleShellContent requiredRole={requiredRole}>{children}</RoleShellContent>
    </Suspense>
  );
}
