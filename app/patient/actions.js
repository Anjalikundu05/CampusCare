"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { forbidden } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import {
  APPOINTMENT_CHANGE_CUTOFF_HOURS,
  canChangeAppointment,
} from "@/lib/appointments/booking-rules";
import { canCheckInAppointment } from "@/lib/queue/rules";
import { createClient } from "@/lib/supabase/server";

const appointmentIdSchema = z.string().uuid();
const changeCutoffError = `Appointments can be changed up to ${APPOINTMENT_CHANGE_CUTOFF_HOURS} hours before the scheduled time.`;

async function getPatientAppointment(supabase, appointmentId, patientId) {
  const { data, error } = await supabase
    .from("appointments")
    .select("id, availability_slots!appointments_slot_id_fkey!inner(slot_start)")
    .eq("id", appointmentId)
    .eq("patient_id", patientId)
    .maybeSingle();

  if (error) {
    console.error("Patient appointment lookup failed", {
      code: error.code,
      message: error.message,
    });
    return { error: "Appointment details could not be loaded. Please try again." };
  }
  if (!data) {
    return { error: "This appointment is unavailable. Refresh to see its latest status." };
  }
  if (!canChangeAppointment(data.availability_slots.slot_start)) {
    return { error: changeCutoffError };
  }

  return { appointment: data };
}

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
  const context = await getPatientAppointment(
    supabase,
    parsedAppointmentId.data,
    profile.id,
  );
  if (context.error) return context;

  const { error } = await supabase.rpc("cancel_patient_appointment", {
    p_appointment_id: parsedAppointmentId.data,
  });

  if (error) {
    console.error("Patient appointment cancellation failed", {
      code: error.code,
      message: error.message,
    });
    if (error.message?.includes("cutoff window")) {
      return { error: changeCutoffError };
    }
    return { error: "The appointment could not be cancelled. Please try again." };
  }

  revalidatePath("/patient");
  revalidatePath("/patient/appointments");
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
  const context = await getPatientAppointment(
    supabase,
    parsedAppointmentId.data,
    profile.id,
  );
  if (context.error) return context;

  const { error } = await supabase.rpc("reschedule_patient_appointment", {
    p_appointment_id: parsedAppointmentId.data,
    p_new_slot_id: parsedSlotId.data,
  });

  if (error) {
    console.error("Patient appointment rescheduling failed", {
      code: error.code,
      message: error.message,
    });
    if (error.message?.includes("cutoff window")) {
      return { error: changeCutoffError };
    }
    return {
      error:
        "That appointment time is no longer available. Refresh and choose another time.",
    };
  }

  revalidatePath("/patient");
  revalidatePath("/patient/appointments");
  revalidatePath("/patient/book-appointment");
  revalidatePath("/officer");
  revalidatePath("/desk");
  return { success: "Appointment rescheduled." };
}

export async function checkInPatientAppointment(_previousState, formData) {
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
  const { data: appointment, error: lookupError } = await supabase
    .from("appointments")
    .select("id, patient_id, status, availability_slots!appointments_slot_id_fkey(slot_start)")
    .eq("id", parsedAppointmentId.data)
    .eq("patient_id", profile.id)
    .maybeSingle();

  if (lookupError) {
    return { error: "Appointment details could not be loaded. Please try again." };
  }
  if (!appointment || appointment.status !== "booked") {
    return { error: "This appointment is not available for check-in." };
  }
  if (!canCheckInAppointment(appointment.availability_slots?.slot_start)) {
    return { error: "Check-in opens 30 minutes before the appointment and closes 15 minutes after it starts." };
  }

  const { error } = await supabase.rpc("check_in_opd_appointment", {
    p_appointment_id: parsedAppointmentId.data,
  });
  if (error) {
    return { error: "Check-in could not be completed. Please ask the OPD desk for help." };
  }

  revalidatePath("/patient");
  revalidatePath("/patient/appointments");
  revalidatePath("/patient/queue");
  revalidatePath("/desk");
  revalidatePath("/officer");
  return { success: "Checked in. Your OPD token has been created." };
}
