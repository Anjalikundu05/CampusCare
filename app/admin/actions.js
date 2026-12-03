"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { forbidden } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import { incidentSimulationSchema } from "@/lib/incidents/report-validation";
import {
  officerProfileSchema,
  updateUserRoleSchema,
} from "@/lib/dashboard/validation";

async function getAdminClient() {
  const { session, profile, role } = await getCurrentUser();
  if (!session) return { error: "Your session has ended. Sign in again." };
  if (!profile || role !== "admin") forbidden();
  return { profile, supabase: await createClient() };
}

export async function updateUserRole(_previousState, formData) {
  const parsed = updateUserRoleSchema.safeParse({
    userId: formData.get("userId"),
    role: formData.get("role"),
  });
  if (!parsed.success) return { error: "Choose a valid account and role." };

  const context = await getAdminClient();
  if (context.error) return context;
  if (parsed.data.userId === context.profile.id) {
    return { error: "You cannot change your own administrator role here." };
  }

  const { data, error } = await context.supabase
    .from("profiles")
    .update({ role: parsed.data.role })
    .eq("id", parsed.data.userId)
    .select("id, role")
    .maybeSingle();

  if (error) {
    console.error("[CampusCare admin] Role update failed", {
      code: error.code,
      message: error.message,
    });
    return { error: "The account role could not be updated." };
  }
  if (!data) return { error: "The account no longer exists or is unavailable." };

  revalidatePath("/admin");
  revalidatePath("/admin/users");
  const auditResult = await context.supabase.rpc("log_admin_audit", {
    p_action: "user_role_changed",
    p_entity: "profile",
    p_entity_id: parsed.data.userId,
    p_meta: { role_before: data.role, role_after: parsed.data.role },
  });
  if (auditResult.error) {
    return { error: "The role changed, but the audit record could not be created." };
  }
  return { success: "Account role updated." };
}

export async function saveOfficerProfile(_previousState, formData) {
  const parsed = officerProfileSchema.safeParse({
    profileId: formData.get("profileId"),
    departmentId: formData.get("departmentId"),
    designation: formData.get("designation"),
    roomLabel: formData.get("roomLabel"),
  });
  if (!parsed.success) {
    return { error: "Enter a designation, department, and optional room." };
  }

  const context = await getAdminClient();
  if (context.error) return context;

  const [{ data: target, error: targetError }, { data: department, error: departmentError }] =
    await Promise.all([
      context.supabase
        .from("profiles")
        .select("id, role")
        .eq("id", parsed.data.profileId)
        .maybeSingle(),
      context.supabase
        .from("departments")
        .select("id")
        .eq("id", parsed.data.departmentId)
        .eq("active", true)
        .maybeSingle(),
    ]);

  if (targetError || departmentError) {
    console.error("[CampusCare admin] Officer profile validation failed", {
      targetCode: targetError?.code,
      departmentCode: departmentError?.code,
    });
    return { error: "Account and department details could not be verified." };
  }
  if (!target || target.role !== "medical_officer") {
    return { error: "Assign the medical officer role before configuring this profile." };
  }
  if (!department) return { error: "Choose an active campus department." };

  const { error } = await context.supabase.from("officer_profiles").upsert(
    {
      profile_id: target.id,
      department_id: department.id,
      designation: parsed.data.designation,
      room_label: parsed.data.roomLabel || null,
    },
    { onConflict: "profile_id" },
  );

  if (error) {
    console.error("[CampusCare admin] Officer profile save failed", {
      code: error.code,
      message: error.message,
    });
    return { error: "Medical officer details could not be saved." };
  }

  await context.supabase.rpc("log_admin_audit", {
    p_action: "officer_profile_saved",
    p_entity: "officer_profile",
    p_entity_id: target.id,
    p_meta: {
      department_id: department.id,
      designation: parsed.data.designation,
      room_label: parsed.data.roomLabel || null,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/officer");
  revalidatePath("/patient");
  return { success: "Medical officer details saved." };
}

export async function simulateIncidentAction(_previousState, formData) {
  const parsed = incidentSimulationSchema.safeParse({
    submissionKey: formData.get("submissionKey"),
  });
  if (!parsed.success) {
    return { error: "Refresh the admin page before starting a simulation." };
  }

  const context = await getAdminClient();
  if (context.error) return context;

  const { data, error } = await context.supabase.rpc(
    "simulate_admin_incident",
    { p_submission_key: parsed.data.submissionKey },
  );
  if (error) {
    console.error("[CampusCare admin] Incident simulation failed", {
      code: error.code,
      message: error.message,
    });
    return {
      error:
        "The simulated incident could not be created. Check the incident list before retrying.",
    };
  }

  const incident = Array.isArray(data) ? data[0] : data;
  if (!incident?.incident_id) {
    console.error("[CampusCare admin] Incident simulation returned no incident identifier");
    return {
      error:
        "The simulation could not be confirmed. Check the incident list before retrying.",
    };
  }

  revalidatePath("/admin");
  revalidatePath("/responder");
  revalidatePath(`/emergency/${incident.incident_id}`);
  return {
    success:
      "A simulated alert was created using the normal assignment and notification workflow.",
    incidentId: incident.incident_id,
    nextSubmissionKey: randomUUID(),
  };
}
