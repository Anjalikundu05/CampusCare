"use server";

import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";

const notificationIdSchema = z.string().uuid();

export async function markNotificationRead(notificationId) {
  const parsedId = notificationIdSchema.safeParse(notificationId);
  if (!parsedId.success) {
    return { error: "This notification could not be identified." };
  }

  const { session, profile } = await getCurrentUser();
  if (!session || !profile) {
    return { error: "Your session has ended. Sign in again to continue." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", parsedId.data)
    .eq("user_id", profile.id)
    .is("read_at", null);

  if (error) {
    console.error("Mark notification read failed", { code: error.code });
    return { error: "The notification could not be marked as read." };
  }

  return { success: true };
}

export async function markAllNotificationsRead() {
  const { session, profile } = await getCurrentUser();
  if (!session || !profile) {
    return { error: "Your session has ended. Sign in again to continue." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", profile.id)
    .is("read_at", null);

  if (error) {
    console.error("Mark all notifications read failed", { code: error.code });
    return { error: "Notifications could not be marked as read." };
  }

  return { success: true };
}
