"use server";

import { revalidatePath } from "next/cache";
import { forbidden } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import {
  departmentSchema,
  locationSchema,
  responderRosterSchema,
  setProfileActiveSchema,
} from "@/lib/dashboard/validation";

async function requireAdmin() {
  const { session, profile, role } = await getCurrentUser();
  if (!session) return { error: "Your session has ended. Sign in again." };
  if (!profile || role !== "admin") forbidden();
  return { supabase: await createClient(), profile };
}

export async function setProfileActive(_previousState, formData) {
  const parsed = setProfileActiveSchema.safeParse({
    profileId: formData.get("profileId"),
    active: formData.get("active"),
  });
  if (!parsed.success) return { error: "Choose a valid account and status." };

  const context = await requireAdmin();
  if (context.error) return context;
  if (parsed.data.profileId === context.profile.id) {
    return { error: "You cannot deactivate or reactivate your own account." };
  }

  const { error } = await context.supabase.rpc("set_profile_active", {
    p_profile_id: parsed.data.profileId,
    p_active: parsed.data.active,
  });
  if (error) return { error: error.message || "The account status could not be changed." };

  revalidatePath("/admin");
  revalidatePath("/admin/users");
  return { success: parsed.data.active ? "Account reactivated." : "Account deactivated." };
}

export async function saveResponderRoster(_previousState, formData) {
  const parsed = responderRosterSchema.safeParse({
    dutyId: formData.get("dutyId"),
    responderId: formData.get("responderId"),
    shiftStart: formData.get("shiftStart")
      ? new Date(formData.get("shiftStart")).toISOString()
      : "",
    shiftEnd: formData.get("shiftEnd")
      ? new Date(formData.get("shiftEnd")).toISOString()
      : "",
    priorityOrder: formData.get("priorityOrder"),
  });
  if (!parsed.success) return { error: "Enter a valid responder and shift time range." };

  const context = await requireAdmin();
  if (context.error) return context;
  const { error } = await context.supabase.rpc("upsert_responder_roster", {
    p_duty_id: parsed.data.dutyId,
    p_responder_id: parsed.data.responderId,
    p_shift_start: parsed.data.shiftStart,
    p_shift_end: parsed.data.shiftEnd,
    p_priority_order: parsed.data.priorityOrder,
  });
  if (error) return { error: error.message || "The roster shift could not be saved." };

  revalidatePath("/admin/roster");
  return { success: "Roster shift saved." };
}

export async function deleteResponderRoster(_previousState, formData) {
  const dutyId = formData.get("dutyId");
  if (!dutyId) return { error: "The roster shift could not be identified." };
  const context = await requireAdmin();
  if (context.error) return context;
  const { error } = await context.supabase.rpc("delete_responder_roster", { p_duty_id: dutyId });
  if (error) return { error: "The roster shift could not be deleted." };
  revalidatePath("/admin/roster");
  return { success: "Roster shift deleted." };
}

export async function saveDepartment(_previousState, formData) {
  const parsed = departmentSchema.safeParse({
    departmentId: formData.get("departmentId"),
    name: formData.get("name"),
    active: formData.get("active"),
  });
  if (!parsed.success) return { error: "Enter a valid department name and status." };
  const context = await requireAdmin();
  if (context.error) return context;

  let savedId = parsed.data.departmentId;
  if (savedId) {
    const { error } = await context.supabase
      .from("departments")
      .update({ name: parsed.data.name, active: parsed.data.active })
      .eq("id", savedId)
      .select("id")
      .maybeSingle();
    if (error) return { error: "The department could not be updated." };
  } else {
    const { data, error } = await context.supabase
      .from("departments")
      .insert({ name: parsed.data.name, active: parsed.data.active })
      .select("id")
      .single();
    if (error) return { error: "The department could not be created." };
    savedId = data.id;
  }

  await context.supabase.rpc("log_admin_audit", {
    p_action: parsed.data.departmentId ? "department_updated" : "department_created",
    p_entity: "department",
    p_entity_id: savedId,
    p_meta: { name: parsed.data.name, active: parsed.data.active },
  });
  revalidatePath("/admin/departments");
  return { success: "Department saved." };
}

export async function deleteDepartment(_previousState, formData) {
  const departmentId = formData.get("departmentId");
  if (!departmentId) return { error: "The department could not be identified." };
  const context = await requireAdmin();
  if (context.error) return context;
  const { error } = await context.supabase
    .from("departments")
    .update({ active: false })
    .eq("id", departmentId);
  if (error) return { error: "The department could not be deactivated." };
  await context.supabase.rpc("log_admin_audit", {
    p_action: "department_deactivated",
    p_entity: "department",
    p_entity_id: departmentId,
    p_meta: { active: false },
  });
  revalidatePath("/admin/departments");
  return { success: "Department deactivated." };
}

export async function saveLocation(_previousState, formData) {
  const parsed = locationSchema.safeParse({
    locationId: formData.get("locationId"),
    name: formData.get("name"),
    zone: formData.get("zone"),
    latitude: formData.get("latitude"),
    longitude: formData.get("longitude"),
  });
  if (!parsed.success) return { error: "Enter a valid campus location." };
  const context = await requireAdmin();
  if (context.error) return context;

  const payload = {
    name: parsed.data.name,
    zone: parsed.data.zone,
    latitude: parsed.data.latitude,
    longitude: parsed.data.longitude,
  };
  let savedId = parsed.data.locationId;
  if (savedId) {
    const { error } = await context.supabase
      .from("campus_locations")
      .update(payload)
      .eq("id", savedId)
      .select("id")
      .maybeSingle();
    if (error) return { error: "The location could not be updated." };
  } else {
    const { data, error } = await context.supabase
      .from("campus_locations")
      .insert(payload)
      .select("id")
      .single();
    if (error) return { error: "The location could not be created." };
    savedId = data.id;
  }

  await context.supabase.rpc("log_admin_audit", {
    p_action: parsed.data.locationId ? "location_updated" : "location_created",
    p_entity: "campus_location",
    p_entity_id: savedId,
    p_meta: payload,
  });
  revalidatePath("/admin/locations");
  return { success: "Campus location saved." };
}

export async function deleteLocation(_previousState, formData) {
  const locationId = formData.get("locationId");
  if (!locationId) return { error: "The location could not be identified." };
  const context = await requireAdmin();
  if (context.error) return context;
  const { error } = await context.supabase
    .from("campus_locations")
    .delete()
    .eq("id", locationId);
  if (error) return { error: "The location could not be deleted. It may be used by existing incident records." };
  await context.supabase.rpc("log_admin_audit", {
    p_action: "location_deleted",
    p_entity: "campus_location",
    p_entity_id: locationId,
    p_meta: {},
  });
  revalidatePath("/admin/locations");
  return { success: "Campus location deleted." };
}

export async function reassignIncident(_previousState, formData) {
  const incidentId = formData.get("incidentId");
  const responderId = formData.get("responderId");
  if (!incidentId || !responderId) {
    return { error: "Choose an incident and active responder." };
  }
  const context = await requireAdmin();
  if (context.error) return context;
  const { error } = await context.supabase.rpc("admin_reassign_incident", {
    p_incident_id: incidentId,
    p_responder_id: responderId,
  });
  if (error) return { error: error.message || "The incident could not be reassigned." };
  revalidatePath("/admin");
  revalidatePath("/admin/audit");
  return { success: "Incident reassigned." };
}
