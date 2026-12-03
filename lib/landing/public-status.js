import { createAdminClient } from "@/lib/supabase/admin";
import { getCampusDayWindow } from "@/lib/campus-time";
import {
  countOnDutyResponders,
  summarizeAvailability,
  summarizeQueue,
} from "./status-utils";

function unavailableLandingStatus(state = "error") {
  return {
    queue: {
      state,
      waitingCount: null,
      servingTokens: [],
      averageWaitMinutes: null,
    },
    availability: {
      state,
      availableNowCount: null,
      officers: [],
    },
    emergencyDesk: {
      state,
      onDutyCount: null,
    },
  };
}

export async function getLandingPublicStatus() {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY
  ) {
    return unavailableLandingStatus("unconfigured");
  }

  const supabase = createAdminClient();
  const now = new Date();
  const nowIso = now.toISOString();
  const { date } = getCampusDayWindow(now);

  // Keep this public payload limited to queue, schedule, and responder counts.
  const [queueResult, availabilityResult, dutyResult] = await Promise.all([
    supabase
      .from("opd_queue_entries")
      .select("token_number, status, checked_in_at, called_at")
      .eq("queue_date", date),
    supabase
      .from("availability_slots")
      .select(
        "officer_id, slot_start, slot_end, officer_profiles!availability_slots_officer_id_fkey(designation, room_label, departments(name))",
      )
      .eq("is_booked", false)
      .gte("slot_end", nowIso)
      .order("slot_start", { ascending: true })
      .limit(100),
    supabase
      .from("responder_duty")
      .select("responder_id")
      .lte("shift_start", nowIso)
      .gt("shift_end", nowIso),
  ]);

  for (const [section, error] of [
    ["queue", queueResult.error],
    ["availability", availabilityResult.error],
    ["emergency_desk", dutyResult.error],
  ]) {
    if (error) {
      console.error(
        "[CampusCare landing status]",
        JSON.stringify({
          event: "public_status_query_error",
          section,
          code: error.code,
          message: error.message,
        }),
      );
    }
  }

  const queue = queueResult.error
    ? unavailableLandingStatus().queue
    : summarizeQueue(queueResult.data ?? []);
  const availability = availabilityResult.error
    ? unavailableLandingStatus().availability
    : {
        state: "ready",
        ...summarizeAvailability(availabilityResult.data ?? [], nowIso),
      };
  const emergencyDesk = dutyResult.error
    ? unavailableLandingStatus().emergencyDesk
    : {
        state: "ready",
        onDutyCount: countOnDutyResponders(dutyResult.data ?? []),
      };

  return { queue, availability, emergencyDesk };
}
