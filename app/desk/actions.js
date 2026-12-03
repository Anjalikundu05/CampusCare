"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { forbidden } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import {
  checkInAppointmentSchema,
  queueStatusSchema,
  reorderQueueSchema,
} from "@/lib/dashboard/validation";

async function getDeskClient() {
  const { session, profile, role } = await getCurrentUser();
  if (!session) return { error: "Your session has ended. Sign in again." };
  if (!profile || role !== "opd_desk") forbidden();
  return { supabase: await createClient() };
}

function refreshQueueViews() {
  revalidatePath("/desk");
  revalidatePath("/patient");
  revalidatePath("/patient/queue");
  revalidatePath("/officer");
}

export async function checkInAppointment(_previousState, formData) {
  const parsed = checkInAppointmentSchema.safeParse({
    appointmentId: formData.get("appointmentId"),
  });
  if (!parsed.success) return { error: "Choose a valid appointment to check in." };

  const context = await getDeskClient();
  if (context.error) return context;
  const { error } = await context.supabase.rpc("check_in_opd_appointment", {
    p_appointment_id: parsed.data.appointmentId,
  });

  if (error) {
    console.error("[CampusCare OPD desk] Check-in failed", {
      code: error.code,
      message: error.message,
    });
    return { error: "The appointment could not be checked in. Refresh the queue." };
  }

  refreshQueueViews();
  return { success: "Patient checked in and added to the queue." };
}

export async function updateQueueStatus(_previousState, formData) {
  const parsed = queueStatusSchema.safeParse({
    entryId: formData.get("entryId"),
    targetStatus: formData.get("targetStatus"),
  });
  if (!parsed.success) return { error: "Choose a valid queue action." };

  const context = await getDeskClient();
  if (context.error) return context;
  const { error } = await context.supabase.rpc("update_opd_queue_status", {
    p_entry_id: parsed.data.entryId,
    p_target_status: parsed.data.targetStatus,
  });

  if (error) {
    console.error("[CampusCare OPD desk] Queue status update failed", {
      code: error.code,
      message: error.message,
    });
    return { error: "The queue status changed or could not be updated." };
  }

  refreshQueueViews();
  return { success: "Queue status updated." };
}

export async function reorderQueueEntry(_previousState, formData) {
  const parsed = reorderQueueSchema.safeParse({
    entryId: formData.get("entryId"),
    direction: formData.get("direction"),
  });
  if (!parsed.success) return { error: "Choose a valid queue position change." };

  const context = await getDeskClient();
  if (context.error) return context;
  const { error } = await context.supabase.rpc("reorder_opd_queue_entry", {
    p_entry_id: parsed.data.entryId,
    p_direction: parsed.data.direction,
  });

  if (error) {
    console.error("[CampusCare OPD desk] Queue reorder failed", {
      code: error.code,
      message: error.message,
    });
    return { error: "The waiting order could not be changed. Refresh the queue." };
  }

  refreshQueueViews();
  return { success: "Waiting order updated." };
}

export async function addWalkIn(_previousState, formData) {
  const parsed = z.object({
    officerId: z.string().uuid(),
    patientId: z.string().uuid(),
  }).safeParse({
    officerId: formData.get("officerId"),
    patientId: formData.get("patientId"),
  });
  if (!parsed.success) return { error: "Choose a patient and medical officer." };

  const context = await getDeskClient();
  if (context.error) return context;
  const { error } = await context.supabase.rpc("add_walk_in_opd_queue", {
    p_officer_id: parsed.data.officerId,
    p_patient_id: parsed.data.patientId,
  });
  if (error) {
    return { error: "The walk-in could not be added. Refresh the queue." };
  }

  refreshQueueViews();
  return { success: "Walk-in added to the queue." };
}

export async function callNextPatient(_previousState, formData) {
  const officerId = formData.get("officerId");
  const parsed = z.string().uuid().safeParse(officerId);
  if (!parsed.success) return { error: "Choose a valid medical officer." };

  const context = await getDeskClient();
  if (context.error) return context;
  const { error } = await context.supabase.rpc("call_next_opd_queue", {
    p_officer_id: parsed.data,
  });
  if (error) return { error: "No patient is waiting or the queue could not be updated." };

  refreshQueueViews();
  return { success: "The next patient was called." };
}

export async function recallQueueEntry(_previousState, formData) {
  const parsed = z.string().uuid().safeParse(formData.get("entryId"));
  if (!parsed.success) return { error: "Choose a valid queue entry." };

  const context = await getDeskClient();
  if (context.error) return context;
  const { error } = await context.supabase.rpc("recall_opd_queue_entry", {
    p_entry_id: parsed.data,
  });
  if (error) return { error: "The patient could not be recalled." };

  refreshQueueViews();
  return { success: "Patient recalled." };
}
