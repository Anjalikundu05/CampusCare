"use server";

import { revalidatePath } from "next/cache";
import { forbidden } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import { campusLocalDateTimeToIso } from "@/lib/campus-time";
import {
  blockAvailabilityDaySchema,
  weeklyAvailabilitySchema,
} from "@/lib/dashboard/validation";
import {
  generateWeeklyAvailabilitySlots,
  getCampusDateKey,
} from "@/lib/appointments/schedule";
import {
  availabilitySlotSchema,
  updateAppointmentStatusSchema,
} from "@/lib/dashboard/validation";

async function getOfficerUser() {
  const { session, profile, role } = await getCurrentUser();
  if (!session) return { error: "Your session has ended. Sign in again." };
  if (!profile || role !== "medical_officer") forbidden();

  const supabase = await createClient();
  const { data: officer, error } = await supabase
    .from("officer_profiles")
    .select("id")
    .eq("profile_id", profile.id)
    .maybeSingle();

  if (error) {
    console.error("[CampusCare officer dashboard] Profile lookup failed", {
      code: error.code,
      message: error.message,
    });
    return { error: "Your officer schedule could not be loaded." };
  }
  if (!officer) {
    return { error: "Your officer profile is not configured. Contact an administrator." };
  }

  return { supabase, officer };
}

export async function updateOfficerAppointmentStatus(_previousState, formData) {
  const parsed = updateAppointmentStatusSchema.safeParse({
    appointmentId: formData.get("appointmentId"),
    targetStatus: formData.get("targetStatus"),
  });
  if (!parsed.success) {
    return { error: "Choose a valid appointment status and try again." };
  }

  const context = await getOfficerUser();
  if (context.error) return context;

  const { error } = await context.supabase.rpc(
    "update_officer_appointment_status",
    {
      p_appointment_id: parsed.data.appointmentId,
      p_target_status: parsed.data.targetStatus,
    },
  );
  if (error) {
    console.error("[CampusCare officer dashboard] Status update failed", {
      code: error.code,
      message: error.message,
    });
    return {
      error: "The appointment status could not be updated. Refresh and try again.",
    };
  }

  revalidatePath("/officer");
  revalidatePath("/officer/schedule");
  revalidatePath("/patient");
  revalidatePath("/desk");
  return { success: "Appointment status updated." };
}

export async function createAvailabilitySlot(_previousState, formData) {
  const parsed = availabilitySlotSchema.safeParse({
    startAt: formData.get("startAt"),
    durationMinutes: formData.get("durationMinutes"),
  });
  if (!parsed.success) {
    return { error: "Enter a valid start time and appointment duration." };
  }

  const start = campusLocalDateTimeToIso(parsed.data.startAt);
  if (!start) return { error: "Enter a valid campus-local start time." };
  const startDate = new Date(start);
  const now = new Date();
  if (
    startDate <= now ||
    startDate.getTime() > now.getTime() + 90 * 24 * 60 * 60 * 1000
  ) {
    return { error: "Choose a start time within the next 90 days." };
  }

  const endDate = new Date(
    startDate.getTime() + Number(parsed.data.durationMinutes) * 60 * 1000,
  );
  const context = await getOfficerUser();
  if (context.error) return context;

  const { data: overlapping, error: overlapError } = await context.supabase
    .from("availability_slots")
    .select("id")
    .eq("officer_id", context.officer.id)
    .lt("slot_start", endDate.toISOString())
    .gt("slot_end", startDate.toISOString())
    .limit(1);

  if (overlapError) {
    console.error("[CampusCare officer dashboard] Slot check failed", {
      code: overlapError.code,
      message: overlapError.message,
    });
    return { error: "Existing availability could not be checked. Try again." };
  }
  if (overlapping?.length) {
    return { error: "This time overlaps an existing appointment slot." };
  }

  const { error } = await context.supabase.from("availability_slots").insert({
    officer_id: context.officer.id,
    slot_start: startDate.toISOString(),
    slot_end: endDate.toISOString(),
  });
  if (error) {
    console.error("[CampusCare officer dashboard] Slot creation failed", {
      code: error.code,
      message: error.message,
    });
    return { error: "Availability could not be saved. Refresh and try again." };
  }

  revalidatePath("/officer");
  revalidatePath("/patient");
  revalidatePath("/patient/appointments");
  revalidatePath("/patient/book-appointment");
  return { success: "Availability added." };
}

export async function deleteAvailabilitySlot(_previousState, formData) {
  const slotId = formData.get("slotId");
  if (typeof slotId !== "string" || !/^[0-9a-f-]{36}$/i.test(slotId)) {
    return { error: "Choose a valid availability slot." };
  }

  const context = await getOfficerUser();
  if (context.error) return context;

  const { data, error } = await context.supabase
    .from("availability_slots")
    .delete()
    .eq("id", slotId)
    .eq("officer_id", context.officer.id)
    .eq("is_booked", false)
    .gt("slot_start", new Date().toISOString())
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[CampusCare officer dashboard] Slot removal failed", {
      code: error.code,
      message: error.message,
    });
    return { error: "Availability could not be removed. Refresh and try again." };
  }
  if (!data) {
    return { error: "This slot is booked, has passed, or no longer exists." };
  }

  revalidatePath("/officer");
  revalidatePath("/patient");
  revalidatePath("/patient/appointments");
  revalidatePath("/patient/book-appointment");
  return { success: "Availability removed." };
}

function revalidateSchedulePaths() {
  revalidatePath("/officer");
  revalidatePath("/officer/schedule");
  revalidatePath("/patient");
  revalidatePath("/patient/appointments");
  revalidatePath("/patient/book-appointment");
}

function getCampusDateBounds(now) {
  const today = getCampusDateKey(now);
  const lastDate = getCampusDateKey(
    new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000),
  );
  return { today, lastDate };
}

export async function generateWeeklyAvailability(_previousState, formData) {
  const parsed = weeklyAvailabilitySchema.safeParse({
    startDate: formData.get("startDate"),
    weekdays: formData.getAll("weekdays"),
    startTime: formData.get("startTime"),
    endTime: formData.get("endTime"),
    slotMinutes: formData.get("slotMinutes"),
    breakStart: formData.get("breakStart"),
    breakEnd: formData.get("breakEnd"),
  });
  if (!parsed.success) {
    return { error: "Review the weekdays, time range, and break window." };
  }

  const now = new Date();
  const { today, lastDate } = getCampusDateBounds(now);
  if (parsed.data.startDate < today || parsed.data.startDate > lastDate) {
    return { error: "Choose a start date within the next 90 days." };
  }

  const context = await getOfficerUser();
  if (context.error) return context;

  const generated = generateWeeklyAvailabilitySlots(parsed.data);
  const latestAllowed = now.getTime() + 90 * 24 * 60 * 60 * 1000;
  const slots = generated.filter((slot) => {
    const startTime = new Date(slot.slot_start).getTime();
    return startTime > now.getTime() && startTime <= latestAllowed;
  });
  if (!slots.length) {
    return { error: "This schedule does not create any future appointment times." };
  }

  const firstSlotStart = slots.reduce(
    (first, slot) => (slot.slot_start < first ? slot.slot_start : first),
    slots[0].slot_start,
  );
  const lastSlotEnd = slots.reduce(
    (last, slot) => (slot.slot_end > last ? slot.slot_end : last),
    slots[0].slot_end,
  );
  const { data: overlaps, error: overlapError } = await context.supabase
    .from("availability_slots")
    .select("id")
    .eq("officer_id", context.officer.id)
    .lt("slot_start", lastSlotEnd)
    .gt("slot_end", firstSlotStart)
    .limit(1);

  if (overlapError) {
    console.error("[CampusCare officer schedule] Existing slots check failed", {
      code: overlapError.code,
      message: overlapError.message,
    });
    return { error: "Existing availability could not be checked. Try again." };
  }
  if (overlaps?.length) {
    return {
      error: "Some generated times overlap existing availability. Adjust the schedule and retry.",
    };
  }

  const { error } = await context.supabase.from("availability_slots").insert(
    slots.map((slot) => ({
      ...slot,
      officer_id: context.officer.id,
    })),
  );
  if (error) {
    console.error("[CampusCare officer schedule] Bulk slot creation failed", {
      code: error.code,
      message: error.message,
    });
    return {
      error:
        error.code === "23505"
          ? "Some generated times were just added by another request. Refresh and retry."
          : "The weekly availability could not be saved. Refresh and try again.",
    };
  }

  revalidateSchedulePaths();
  return { success: `${slots.length} appointment times added for the next four weeks.` };
}

export async function blockAvailabilityDay(_previousState, formData) {
  const parsed = blockAvailabilityDaySchema.safeParse({
    date: formData.get("date"),
  });
  if (!parsed.success) return { error: "Choose a valid campus date." };

  const now = new Date();
  const { today, lastDate } = getCampusDateBounds(now);
  if (parsed.data.date < today || parsed.data.date > lastDate) {
    return { error: "Choose a date within the next 90 days." };
  }

  const dayStart = new Date(`${parsed.data.date}T00:00:00+05:30`).toISOString();
  const nextDate = new Date(`${parsed.data.date}T00:00:00Z`);
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  const dayEnd = new Date(
    `${nextDate.toISOString().slice(0, 10)}T00:00:00+05:30`,
  ).toISOString();
  const context = await getOfficerUser();
  if (context.error) return context;

  const { data, error } = await context.supabase
    .from("availability_slots")
    .delete()
    .eq("officer_id", context.officer.id)
    .eq("is_booked", false)
    .gte("slot_start", dayStart)
    .lt("slot_start", dayEnd)
    .select("id");

  if (error) {
    console.error("[CampusCare officer schedule] Day block failed", {
      code: error.code,
      message: error.message,
    });
    return { error: "Availability for that date could not be blocked. Try again." };
  }

  revalidateSchedulePaths();
  return {
    success: data?.length
      ? `Removed ${data.length} open time${data.length === 1 ? "" : "s"}. Existing appointments remain scheduled.`
      : "No open times needed removal. Existing appointments remain scheduled.",
  };
}

export async function callNextOfficerQueue() {
  const context = await getOfficerUser();
  if (context.error) return context;
  const { error } = await context.supabase.rpc("call_next_opd_queue", {
    p_officer_id: context.officer.id,
  });
  if (error) {
    return { error: "No patient is waiting or the queue could not be updated." };
  }
  revalidatePath("/officer/queue");
  revalidatePath("/officer");
  revalidatePath("/desk");
  revalidatePath("/patient");
  return { success: "The next patient was called." };
}

export async function recallOfficerQueueEntry(_previousState, formData) {
  const entryId = formData.get("entryId");
  if (typeof entryId !== "string" || !/^[0-9a-f-]{36}$/i.test(entryId)) {
    return { error: "Choose a valid queue entry." };
  }
  const context = await getOfficerUser();
  if (context.error) return context;
  const { error } = await context.supabase.rpc("recall_opd_queue_entry", {
    p_entry_id: entryId,
  });
  if (error) return { error: "The patient could not be recalled." };

  revalidatePath("/officer/queue");
  revalidatePath("/officer");
  revalidatePath("/desk");
  revalidatePath("/patient");
  return { success: "Patient recalled." };
}
