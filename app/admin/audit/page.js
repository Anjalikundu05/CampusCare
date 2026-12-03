import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import Loading from "../loading";

async function AdminAuditContent({ searchParams }) {
  await connection();
  const params = await searchParams;
  const action = typeof params?.action === "string" ? params.action.trim() : "";
  const entity = typeof params?.entity === "string" ? params.entity.trim() : "";
  const supabase = await createClient();
  let query = supabase
    .from("audit_logs")
    .select("id, actor_id, action, entity, entity_id, meta, created_at, profiles(full_name, email)")
    .order("created_at", { ascending: false })
    .limit(200);
  if (action) query = query.ilike("action", `%${action}%`);
  if (entity) query = query.ilike("entity", `%${entity}%`);

  const { data: logs, error } = await query;
  if (error) throw error;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
        <h2 className="text-xl font-semibold text-text">Audit log</h2>
        <p className="mt-1 text-sm text-muted-text">Filter administrator changes and incident operations.</p>
        <form className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]" method="get">
          <label className="grid gap-1 text-xs font-medium text-muted-text">
            Action
            <input className="min-h-11 rounded-xl border border-border px-3 text-sm text-text" defaultValue={action} name="action" placeholder="role_changed" />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-text">
            Entity
            <input className="min-h-11 rounded-xl border border-border px-3 text-sm text-text" defaultValue={entity} name="entity" placeholder="profile" />
          </label>
          <button className="min-h-11 self-end rounded-xl bg-primary px-4 text-sm font-semibold text-white" type="submit">Filter</button>
        </form>
      </section>

      <section className="overflow-hidden rounded-2xl border border-border bg-white shadow-card">
        {logs?.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-border bg-[#f7faf8] text-muted-text">
                <tr>
                  <th className="px-5 py-3">When</th>
                  <th className="px-5 py-3">Who</th>
                  <th className="px-5 py-3">Action</th>
                  <th className="px-5 py-3">Entity</th>
                  <th className="px-5 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-5 py-4 text-muted-text">{new Date(log.created_at).toLocaleString("en-IN")}</td>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-text">{log.profiles?.full_name ?? "Administrator"}</p>
                      <p className="mt-1 text-muted-text">{log.profiles?.email ?? ""}</p>
                    </td>
                    <td className="px-5 py-4 font-medium text-text">{log.action.replaceAll("_", " ")}</td>
                    <td className="px-5 py-4 text-text">{log.entity}{log.entity_id ? ` / ${log.entity_id.slice(0, 8)}` : ""}</td>
                    <td className="max-w-72 px-5 py-4 text-muted-text">{Object.keys(log.meta ?? {}).length ? JSON.stringify(log.meta) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-12 text-center text-sm text-muted-text">No audit records match these filters.</p>
        )}
      </section>
    </div>
  );
}

export default function AdminAuditPage({ searchParams }) {
  return (
    <Suspense fallback={<Loading />}>
      <AdminAuditContent searchParams={searchParams} />
    </Suspense>
  );
}
