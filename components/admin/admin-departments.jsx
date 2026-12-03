"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { deleteDepartment, saveDepartment } from "@/app/admin/prompt13-actions";

function Message({ state }) {
  if (!state) return null;
  return <p className={state.error ? "text-xs text-danger" : "text-xs text-primary"} role={state.error ? "alert" : "status"}>{state.error ?? state.success}</p>;
}

export function AdminDepartments({ departments }) {
  const router = useRouter();
  const [saveState, saveAction, saving] = useActionState(saveDepartment, null);
  const [deleteState, deleteAction, deleting] = useActionState(deleteDepartment, null);
  useEffect(() => {
    if (saveState?.success || deleteState?.success) router.refresh();
  }, [router, saveState, deleteState]);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
        <h2 className="text-xl font-semibold text-text">Departments</h2>
        <p className="mt-1 text-sm text-muted-text">Maintain campus health departments and availability.</p>
      </section>
      <section className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
        <h3 className="text-base font-semibold text-text">Add department</h3>
        <form action={saveAction} className="mt-4 grid gap-3 sm:grid-cols-[1fr_180px_auto]">
          <input name="departmentId" type="hidden" value="" />
          <label className="grid gap-1 text-xs font-medium text-muted-text">
            Department name
            <input className="min-h-11 rounded-xl border border-border px-3 text-sm text-text" maxLength={80} name="name" required />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-text">
            Status
            <select className="min-h-11 rounded-xl border border-border px-3 text-sm text-text" name="active" defaultValue="true">
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
          </label>
          <button className="min-h-11 self-end rounded-xl bg-primary px-4 text-sm font-semibold text-white" disabled={saving} type="submit">{saving ? "Saving..." : "Save"}</button>
          <div className="sm:col-span-3"><Message state={saveState} /></div>
        </form>
      </section>
      <section className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
        <h3 className="text-base font-semibold text-text">Configured departments</h3>
        {departments.length ? (
          <ul className="mt-4 divide-y divide-border">
            {departments.map((department) => (
              <li className="flex items-center justify-between gap-3 py-3" key={department.id}>
                <div>
                  <p className="text-sm font-semibold text-text">{department.name}</p>
                  <p className="text-xs text-muted-text">{department.active ? "Active" : "Inactive"}</p>
                </div>
                {department.active ? (
                  <form action={deleteAction}>
                    <input name="departmentId" type="hidden" value={department.id} />
                    <button className="min-h-11 rounded-xl border border-border px-3 text-xs font-semibold text-text" disabled={deleting} type="submit">Deactivate</button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 rounded-xl bg-[#f7faf8] px-4 py-8 text-center text-xs text-muted-text">No departments configured.</p>
        )}
        <Message state={deleteState} />
      </section>
    </div>
  );
}
