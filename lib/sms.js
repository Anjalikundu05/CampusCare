import "server-only";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  formatSimulatedSmsRecord,
  maskSimulatedSmsRecipient,
} from "@/lib/sms-validation";

export async function sendSimulatedSms(input) {
  const { session, profile, role } = await getCurrentUser();
  if (!session || !profile) {
    throw new Error("Authentication required to create a simulated SMS log.");
  }
  if (role !== "admin") {
    throw new Error("Administrator role required to create a simulated SMS log.");
  }

  const record = formatSimulatedSmsRecord(input);
  console.info(
    "[CampusCare Simulated SMS]",
    JSON.stringify({
      messageType: record.label,
      recipient: maskSimulatedSmsRecipient(record.destination_phone),
      status: "simulation_requested",
      timestamp: new Date().toISOString(),
    }),
  );

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("sent_messages")
    .insert(record)
    .select("id, label, created_at")
    .single();

  if (error) {
    throw new Error(`Simulated SMS log could not be written: ${error.message}`);
  }

  return data;
}
