"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { saveOfficerProfile, updateUserRole } from "@/app/admin/actions";
import { setProfileActive } from "@/app/admin/prompt13-actions";

const roleOptions = [
  ["patient", "Patient"],
  ["medical_officer", "Medical officer"],
  ["opd_desk", "OPD desk"],
  ["responder", "Responder"],
  ["admin", "Administrator"],
];

function ActionMessage({ state }) {
  if (state?.error) {
    return <p className="mt-2 text-xs text-danger" role="alert">{state.error}</p>;
  }
  if (state?.success) {
    return <p className="mt-2 text-xs text-primary" role="status">{state.success}</p>;
  }
  return null;
}

function UserRoleEditor({ user, currentUserId }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(updateUserRole, null);

  useEffect(() => {
    if (state?.success) router.refresh();
  }, [router, state]);

  const isCurrentAdmin = user.id === currentUserId;
  return (
    <form action={formAction} className="mt-3 flex flex-wrap items-end gap-2">
      <input name="userId" type="hidden" value={user.id} />
      <label className="grid min-w-40 flex-1 gap-1 text-[11px] font-medium text-muted-text">
        Role
        <select
          className="min-h-11 rounded-xl border border-border bg-white px-3 text-xs font-medium text-text"
          defaultValue={user.role}
          disabled={isCurrentAdmin || pending}
          name="role"
        >
          {roleOptions.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>
      <button
        className="min-h-11 rounded-xl border border-border px-4 text-xs font-semibold text-text hover:bg-[#f7f9f8] disabled:opacity-50"
        disabled={isCurrentAdmin || pending}
        type="submit"
      >
        {pending ? "Saving..." : "Update role"}
      </button>
      {isCurrentAdmin ? (
        <span className="text-[11px] text-muted-text">Your admin role is protected.</span>
      ) : null}
      <div className="w-full"><ActionMessage state={state} /></div>
    </form>
  );
}

function AccountStatusEditor({ user, currentUserId }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(setProfileActive, null);

  useEffect(() => {
    if (state?.success) router.refresh();
  }, [router, state]);

  const isCurrentAdmin = user.id === currentUserId;
  return (
    <form action={formAction} className="mt-3 flex items-center gap-2">
      <input name="profileId" type="hidden" value={user.id} />
      <input name="active" type="hidden" value={user.active === false ? "true" : "false"} />
      <button
        className="min-h-11 rounded-xl border border-border px-4 text-xs font-semibold text-text hover:bg-[#f7f9f8] disabled:opacity-50"
        disabled={isCurrentAdmin || pending}
        type="submit"
      >
        {pending ? "Saving..." : user.active === false ? "Reactivate account" : "Deactivate account"}
      </button>
      {isCurrentAdmin ? (
        <span className="text-[11px] text-muted-text">Your account is protected.</span>
      ) : null}
      <ActionMessage state={state} />
    </form>
  );
}

function OfficerProfileEditor({ user, departments, officer }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(saveOfficerProfile, null);

  useEffect(() => {
    if (state?.success) router.refresh();
  }, [router, state]);

  return (
    <form action={formAction} className="mt-4 grid gap-2 rounded-xl bg-[#f7faf8] p-3 sm:grid-cols-2">
      <input name="profileId" type="hidden" value={user.id} />
      <label className="grid gap-1 text-[11px] font-medium text-muted-text">
        Department
        <select
          className="min-h-11 rounded-lg border border-border bg-white px-3 text-xs text-text"
          defaultValue={officer?.department_id ?? ""}
          name="departmentId"
          required
        >
          <option value="">Choose a department</option>
          {departments.map((department) => (
            <option key={department.id} value={department.id}>{department.name}</option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-[11px] font-medium text-muted-text">
        Designation
        <input
          className="min-h-11 rounded-lg border border-border bg-white px-3 text-xs text-text"
          defaultValue={officer?.designation ?? ""}
          maxLength={80}
          minLength={2}
          name="designation"
          placeholder="Medical Officer"
          required
        />
      </label>
      <label className="grid gap-1 text-[11px] font-medium text-muted-text">
        Room or clinic
        <input
          className="min-h-11 rounded-lg border border-border bg-white px-3 text-xs text-text"
          defaultValue={officer?.room_label ?? ""}
          maxLength={40}
          name="roomLabel"
          placeholder="Health Centre 2"
        />
      </label>
      <button
        className="min-h-11 self-end rounded-lg bg-primary px-4 text-xs font-semibold text-white hover:bg-[#187f5e] disabled:opacity-50"
        disabled={pending || !departments.length}
        type="submit"
      >
        {pending ? "Saving..." : officer ? "Update officer profile" : "Configure officer"}
      </button>
      <div className="sm:col-span-2"><ActionMessage state={state} /></div>
    </form>
  );
}

export function UserManagement({
  users,
  departments,
  officerByProfileId,
  currentUserId,
}) {
  return (
    <ul className="divide-y divide-border">
      {users.map((user) => {
        const officer = officerByProfileId[user.id];
        return (
          <li className="py-4 first:pt-0 last:pb-0" key={user.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-text">
                  {user.full_name}
                </p>
                <p className="mt-1 break-all text-xs text-muted-text">{user.email}</p>
                {user.created_at ? (
                  <p className="mt-1 text-[11px] text-muted-text">
                    Registered {new Intl.DateTimeFormat("en-IN", {
                      timeZone: "Asia/Kolkata",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    }).format(new Date(user.created_at))}
                  </p>
                ) : null}
              </div>
              <span className="rounded-full bg-primary-soft px-3 py-1 text-[10px] font-semibold text-primary">
                {roleOptions.find(([value]) => value === user.role)?.[1] ?? user.role}
              </span>
            </div>
            <UserRoleEditor currentUserId={currentUserId} user={user} />
            <AccountStatusEditor currentUserId={currentUserId} user={user} />
            {user.role === "medical_officer" ? (
              <OfficerProfileEditor
                departments={departments}
                officer={officer}
                user={user}
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
