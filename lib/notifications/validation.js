import { z } from "zod";

export const notificationTypes = [
  "appointment_booked",
  "appointment_cancelled",
  "appointment_rescheduled",
  "appointment_reminder",
  "queue_near",
  "queue_called",
  "queue_status_changed",
  "incident_reported",
  "incident_acknowledged",
  "incident_escalated",
  "incident_resolved",
  "system_alert",
];

const notificationCopy = {
  appointment_booked: {
    title: "Appointment booked",
    body: "Your campus health-service appointment is confirmed.",
  },
  appointment_cancelled: {
    title: "Appointment cancelled",
    body: "Your campus health-service appointment was cancelled.",
  },
  appointment_rescheduled: {
    title: "Appointment rescheduled",
    body: "Your campus health-service appointment time has changed.",
  },
  appointment_reminder: {
    title: "Appointment reminder",
    body: "Your campus health-service appointment begins in about one hour.",
  },
  queue_near: {
    title: "You are two queue positions away",
    body: "Two queue positions are ahead of you. Please stay nearby.",
  },
  queue_called: {
    title: "Please proceed to the consultation room",
    body: "Your OPD queue entry has been called. Please follow the campus staff instructions.",
  },
  queue_status_changed: {
    title: "OPD queue update",
    body: "Your campus health-service queue status has changed.",
  },
  incident_reported: [
    {
      title: "New campus incident assigned",
      body: "A campus incident report needs your acknowledgement.",
    },
    {
      title: "Campus incident needs review",
      body: "An unacknowledged campus incident was reassigned.",
    },
    {
      title: "Incident reassigned to you",
      body: "An unacknowledged campus incident was reassigned.",
    },
  ],
  incident_acknowledged: {
    title: "Your campus report has been acknowledged",
    body: "A responder has acknowledged your campus report.",
  },
  incident_escalated: [
    {
      title: "Campus incident escalated to you",
      body: "An unacknowledged campus incident was routed to you.",
    },
    {
      title: "Campus incident escalation requires oversight",
      body: "An unacknowledged campus incident has reached a new escalation level.",
    },
    {
      title: "Campus incident reassigned",
      body: "The unacknowledged campus incident was reassigned after its acknowledgement timeout.",
    },
  ],
  incident_resolved: {
    title: "Your campus report is resolved",
    body: "The response team has marked your campus report as resolved.",
  },
  system_alert: {
    title: "CampusCare update",
    body: "There is a new update about campus health-service coordination.",
  },
};

const notificationInputSchema = z.object({
  userId: z.string().uuid(),
  type: z.enum(notificationTypes),
  title: z.string().trim().min(1).max(100),
  body: z.string().trim().min(1).max(240),
  link: z
    .string()
    .trim()
    .max(300)
    .refine((value) => value.startsWith("/") && !value.startsWith("//"))
    .refine((value) => !/[\u0000-\u001f\\]/.test(value)),
});

export function validateNotificationInput(userId, type, title, body, link) {
  const parsed = notificationInputSchema.safeParse({
    userId,
    type,
    title,
    body,
    link,
  });

  if (!parsed.success) {
    throw new TypeError("Notification details are invalid.");
  }

  const approvedCopy = notificationCopy[parsed.data.type];
  const approvedOptions = Array.isArray(approvedCopy)
    ? approvedCopy
    : [approvedCopy];
  if (
    !approvedOptions.some(
      (copy) =>
        parsed.data.title === copy.title && parsed.data.body === copy.body,
    )
  ) {
    throw new TypeError(
      "Notification content must use an approved privacy-safe message.",
    );
  }

  return parsed.data;
}

export function getNotificationCopy(type) {
  const copy = notificationCopy[type] ?? null;
  return Array.isArray(copy) ? copy[0] : copy;
}
