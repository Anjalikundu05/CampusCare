"use server";

import { z } from "zod";
import { forbidden } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";

const appointmentIdSchema = z.string().uuid();

export async function cancelAppointmentAction(_previousState, formData) {
  const parsedAppointmentId = appointmentIdSchema.safeParse(
    formData.get("appointmentId"),
  );
  if (!parsedAppointmentId.success) {
    return { error: "This appointment could not be identified. Refresh and try again." };
  }

  const { session, profile, role } = await getCurrentUser();
  if (!session) {
    return { error: "Your session has ended. Sign in again to continue." };
  }
  if (!profile || role !== "patient") forbidden();

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .update({ status: "cancelled" })
    .eq("id", parsedAppointmentId.data)
    .eq("patient_id", profile.id)
    .in("status", ["booked", "checked_in"])
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Patient appointment cancellation failed", {
      code: error.code,
      message: error.message,
    });
    return { error: "The appointment could not be cancelled. Please try again." };
  }
  if (!data) {
    return {
      error: "This appointment can no longer be cancelled. Refresh to see its latest status.",
    };
  }

  return { success: "Appointment cancelled." };
}

export async function rescheduleAppointmentAction(_previousState, formData) {
  const parsedAppointmentId = appointmentIdSchema.safeParse(
    formData.get("appointmentId"),
  );
  const parsedSlotId = appointmentIdSchema.safeParse(formData.get("slotId"));
  if (!parsedAppointmentId.success || !parsedSlotId.success) {
    return { error: "Choose an available appointment time and try again." };
  }

  const { session, profile, role } = await getCurrentUser();
  if (!session) {
    return { error: "Your session has ended. Sign in again to continue." };
  }
  if (!profile || role !== "patient") forbidden();

  const supabase = await createClient();
  const { error } = await supabase.rpc("reschedule_patient_appointment", {
    p_appointment_id: parsedAppointmentId.data,
    p_new_slot_id: parsedSlotId.data,
  });

  if (error) {
    console.error("Patient appointment rescheduling failed", {
      code: error.code,
    });
    return {
      error:
        "That appointment time is no longer available. Refresh and choose another time.",
    };
  }

  return { success: "Appointment rescheduled." };
}
