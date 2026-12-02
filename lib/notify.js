import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateNotificationInput } from "@/lib/notifications/validation";

export async function createNotification(userId, type, title, body, link) {
  const notification = validateNotificationInput(
    userId,
    type,
    title,
    body,
    link,
  );
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("notifications")
    .insert({
      user_id: notification.userId,
      type: notification.type,
      title: notification.title,
      body: notification.body,
      link: notification.link,
    })
    .select("id")
    .single();

  if (error) {
    throw new Error(`Notification could not be created: ${error.message}`);
  }

  return data.id;
}
