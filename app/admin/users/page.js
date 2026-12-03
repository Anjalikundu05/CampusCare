import { Suspense } from "react";
import { connection } from "next/server";
import { UserManagement } from "@/components/admin/user-management";
import { createClient } from "@/lib/supabase/server";

async function AdminUsersContent({ searchParams }) {
  await connection();
  const params = await searchParams;
  const search = typeof params?.q === "string" ? params.q.trim() : "";
  const supabase = await createClient();
  let usersQuery = supabase
    .from("profiles")
    .select("id, full_name, email, role, active, created_at", { count: "exact" })
    .order("created_at", { ascending: false });
  if (search) {
    usersQuery = usersQuery.or(`full_name.ilike.%${search}%,email.ilike.%${search}%`);
  }
  const [{ data: users, error: usersError, count }, { data: departments }, { data: officers }] =
    await Promise.all([
      usersQuery,
      supabase
        .from("departments")
        .select("id, name")
        .eq("active", true)
        .order("name"),
      supabase
        .from("officer_profiles")
        .select("profile_id, department_id, designation, room_label"),
    ]);
  if (usersError) throw usersError;

  const officerByProfileId = Object.fromEntries(
    (officers ?? []).map((officer) => [officer.profile_id, officer]),
  );

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-primary">Access management</p>
        <h2 className="mt-2 text-xl font-semibold text-text">Campus users</h2>
        <p className="mt-1 text-sm text-muted-text">{count ?? users?.length ?? 0} registered accounts</p>
        <form className="mt-4 flex max-w-xl gap-2" method="get">
          <label className="sr-only" htmlFor="user-search">Search users</label>
          <input
            className="min-h-11 flex-1 rounded-xl border border-border px-3 text-sm text-text"
            defaultValue={search}
            id="user-search"
            name="q"
            placeholder="Search name or email"
          />
          <button className="min-h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-white" type="submit">
            Search
          </button>
        </form>
      </section>
      {users?.length ? (
        <section className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
          <UserManagement
            currentUserId={(await supabase.auth.getUser()).data.user?.id}
            departments={departments ?? []}
            officerByProfileId={officerByProfileId}
            users={users}
          />
        </section>
      ) : (
        <section className="rounded-2xl border border-border bg-white px-5 py-12 text-center shadow-card">
          <p className="text-sm font-semibold text-text">No user accounts</p>
          <p className="mt-1 text-xs text-muted-text">Registered campus accounts will appear here.</p>
        </section>
      )}
    </div>
  );
}

function UsersLoading() {
  return (
    <div aria-busy="true" className="rounded-2xl border border-border bg-white p-5 text-sm text-muted-text shadow-card sm:p-6">
      Loading campus accounts...
    </div>
  );
}

export default function AdminUsersPage({ searchParams }) {
  return (
    <Suspense fallback={<UsersLoading />}>
      <AdminUsersContent searchParams={searchParams} />
    </Suspense>
  );
}
