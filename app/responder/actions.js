"use server";

import { revalidatePath } from "next/cache";
import { forbidden } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { campusLocalDateTimeToIso } from "@/lib/campus-time";
import {
  responderDutySchema,
  responderIncidentActionSchema,
} from "@/lib/responder/validation";
import { createClient } from "@/lib/supabase/server";

async function getResponderClient() {
  const { session, profile, role } = await getCurrentUser();
  if (!session) return { error: "Your session has ended. Sign in again." };
  if (!profile || role !== "responder") forbidden();
  return { supabase: await createClient() };
}

export async function setResponderDuty(_previousState, formData) {
  const onDuty = formData.get("onDuty") === "true";
  const localShiftEnd = formData.get("shiftEndAt");
  const shiftEndAt =
    onDuty && typeof localShiftEnd === "string"
      ? campusLocalDateTimeToIso(localShiftEnd)
      : null;
  const parsed = responderDutySchema.safeParse({ onDuty, shiftEndAt });
  if (!parsed.success) {
    return { error: "Choose a future shift end time to start duty." };
  }

  const context = await getResponderClient();
  if (context.error) return context;
  const { error } = await context.supabase.rpc("set_responder_duty", {
    p_on_duty: parsed.data.onDuty,
    p_shift_end_at: parsed.data.shiftEndAt,
  });

  if (error) {
    console.error("[CampusCare responder] Duty update failed", {
      code: error.code,
      message: error.message,
    });
    return { error: "Duty status could not be updated. Refresh and try again." };
  }

  revalidatePath("/responder");
  revalidatePath("/admin");
  return {
    success: parsed.data.onDuty
      ? "You are now on duty."
      : "Your duty shift has ended.",
  };
}

export async function updateResponderIncidentStatus(_previousState, formData) {
  const targetStatus = formData.get("targetStatus");
  const parsed = responderIncidentActionSchema.safeParse({
    incidentId: formData.get("incidentId"),
    targetStatus,
    resolutionCategory:
      typeof formData.get("resolutionCategory") === "string"
        ? formData.get("resolutionCategory") || null
        : null,
    resolutionNote:
      typeof formData.get("resolutionNote") === "string"
        ? formData.get("resolutionNote") || null
        : null,
  });
  if (!parsed.success) {
    return { error: "Check the incident action and resolution details." };
  }

  const context = await getResponderClient();
  if (context.error) return context;
  const { error } = await context.supabase.rpc(
    "update_responder_incident_status",
    {
      p_incident_id: parsed.data.incidentId,
      p_target_status: parsed.data.targetStatus,
      p_resolution_category: parsed.data.resolutionCategory,
      p_resolution_note: parsed.data.resolutionNote,
    },
  );

  if (error) {
    console.error("[CampusCare responder] Incident update failed", {
      code: error.code,
      message: error.message,
    });
    return { error: "The incident status changed or could not be updated." };
  }

  revalidatePath("/responder");
  revalidatePath(`/emergency/${parsed.data.incidentId}`);
  revalidatePath("/admin");
  return { success: "Response status updated." };
}
