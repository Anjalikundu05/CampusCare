import { z } from "zod";

const simulatedMessageSchema = z.object({
  recipientUserId: z.string().uuid(),
  phone: z.string().trim().min(7).max(32),
  message: z.string().trim().min(1).max(320),
});

export function maskSimulatedSmsRecipient(phone) {
  const digits = phone.replace(/\D/g, "");
  return `***${digits.slice(-4)}`;
}

export function formatSimulatedSmsRecord(input) {
  const parsed = simulatedMessageSchema.safeParse(input);
  if (!parsed.success) {
    throw new TypeError("Simulated SMS details are invalid.");
  }

  return {
    recipient_user_id: parsed.data.recipientUserId,
    destination_phone: parsed.data.phone,
    message: parsed.data.message,
    label: "Simulated SMS",
  };
}
