"use server";

import { revalidatePath } from "next/cache";
import { forbidden } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { bookingConflictMessage } from "@/lib/appointments/booking-rules";
import { bookAppointmentSchema } from "@/lib/dashboard/validation";
import { createClient } from "@/lib/supabase/server";

export async function bookAppointmentAction(_previousState, formData) {
  const parsed = bookAppointmentSchema.safeParse({
    slotId: formData.get("slotId"),
    reasonCategory: formData.get("reasonCategory"),
    note: formData.get("note"),
  });
  if (!parsed.success) {
    return { error: "Choose an available time and a valid coordination category." };
  }

  const { session, profile, role } = await getCurrentUser();
  if (!session) return { error: "Your session has ended. Sign in again." };
  if (!profile || role !== "patient") forbidden();

  const supabase = await createClient();
  const { error } = await supabase.rpc("book_appointment", {
    p_slot_id: parsed.data.slotId,
    p_reason_category: parsed.data.reasonCategory,
    p_note: parsed.data.note || null,
  });

  if (error) {
    console.error("[CampusCare patient] Appointment booking failed", {
      code: error.code,
      message: error.message,
    });
    return {
      error: bookingConflictMessage(error.code),
    };
  }

  revalidatePath("/patient");
  revalidatePath("/patient/appointments");
  revalidatePath("/patient/book-appointment");
  revalidatePath("/officer");
  revalidatePath("/desk");
  return { success: "Appointment booked. You can review its status on your dashboard." };
}
