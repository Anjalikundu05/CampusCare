import { z } from "zod";
import { sanitizeCoordinationText } from "../text-sanitization.js";

function isClockTime(value) {
  if (!/^\d{2}:\d{2}$/.test(value)) return false;
  const [hours, minutes] = value.split(":").map(Number);
  return hours <= 23 && minutes <= 59;
}

function isDateKey(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const campusRoles = [
  "patient",
  "medical_officer",
  "opd_desk",
  "responder",
  "admin",
];

export const updateAppointmentStatusSchema = z.object({
  appointmentId: z.string().uuid(),
  targetStatus: z.enum(["completed", "no_show"]),
});

export const checkInAppointmentSchema = z.object({
  appointmentId: z.string().uuid(),
});

export const queueStatusSchema = z.object({
  entryId: z.string().uuid(),
  targetStatus: z.enum(["called", "in_consult", "done", "skipped"]),
});

export const reorderQueueSchema = z.object({
  entryId: z.string().uuid(),
  direction: z.enum(["up", "down"]),
});

export const availabilitySlotSchema = z.object({
  startAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  durationMinutes: z.enum(["15", "30", "45", "60"]),
});

export const weeklyAvailabilitySchema = z
  .object({
    startDate: z.string().refine(isDateKey),
    weekdays: z
      .array(z.coerce.number().int().min(0).max(6))
      .min(1)
      .max(7)
      .refine((weekdays) => new Set(weekdays).size === weekdays.length),
    startTime: z.string().refine(isClockTime),
    endTime: z.string().refine(isClockTime),
    slotMinutes: z.enum(["10", "15", "20"]),
    breakStart: z.preprocess(
      (value) => value || "",
      z.string().refine((value) => !value || isClockTime(value)),
    ),
    breakEnd: z.preprocess(
      (value) => value || "",
      z.string().refine((value) => !value || isClockTime(value)),
    ),
  })
  .refine(
    ({ startTime, endTime }) =>
      isClockTime(startTime) && isClockTime(endTime) && endTime > startTime,
    { message: "End time must be after start time.", path: ["endTime"] },
  )
  .refine(
    ({ breakStart, breakEnd, startTime, endTime }) =>
      (!breakStart && !breakEnd) ||
      (isClockTime(breakStart) &&
        isClockTime(breakEnd) &&
        breakStart < breakEnd &&
        breakStart >= startTime &&
        breakEnd <= endTime),
    { message: "Enter a valid break window.", path: ["breakEnd"] },
  );

export const blockAvailabilityDaySchema = z.object({
  date: z.string().refine(isDateKey),
});

export const updateUserRoleSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(campusRoles),
});

export const officerProfileSchema = z.object({
  profileId: z.string().uuid(),
  departmentId: z.string().uuid(),
  designation: z.string().trim().min(2).max(80),
  roomLabel: z.string().trim().max(40),
});

export const setProfileActiveSchema = z.object({
  profileId: z.string().uuid(),
  active: z.enum(["true", "false"]).transform((value) => value === "true"),
});

export const responderRosterSchema = z.object({
  dutyId: z.preprocess(
    (value) => (typeof value === "string" && value ? value : null),
    z.string().uuid().nullable(),
  ),
  responderId: z.string().uuid(),
  shiftStart: z.string().datetime({ offset: true }),
  shiftEnd: z.string().datetime({ offset: true }),
  priorityOrder: z.coerce.number().int().min(1).max(99),
});

export const departmentSchema = z.object({
  departmentId: z.preprocess(
    (value) => (typeof value === "string" && value ? value : null),
    z.string().uuid().nullable(),
  ),
  name: z.string().trim().min(2).max(80),
  active: z.enum(["true", "false"]).transform((value) => value === "true"),
});

export const locationSchema = z.object({
  locationId: z.preprocess(
    (value) => (typeof value === "string" && value ? value : null),
    z.string().uuid().nullable(),
  ),
  name: z.string().trim().min(2).max(100),
  zone: z.string().trim().min(2).max(100),
  latitude: z.preprocess(
    (value) => (typeof value === "string" && value.trim() ? Number(value) : null),
    z.number().min(-90).max(90).nullable(),
  ),
  longitude: z.preprocess(
    (value) => (typeof value === "string" && value.trim() ? Number(value) : null),
    z.number().min(-180).max(180).nullable(),
  ),
});

export const bookAppointmentSchema = z.object({
  slotId: z.string().uuid(),
  reasonCategory: z.enum([
    "General consultation",
    "Follow-up",
    "Certificate or fitness",
    "Counselling",
    "Other",
    "Dental services",
    "Physiotherapy",
    "Campus wellness",
    "Other campus health service",
  ]),
  note: z.preprocess(
    (value) => sanitizeCoordinationText(value),
    z
      .string()
      .max(200)
      .refine(
        (value) =>
          !/\b(diagnos\w*|prescri\w*|medicat\w*|treat\w*|symptom\w*|illness\w*|disease\w*|condition\w*|dosage\w*)\b/i.test(
            value,
          ),
        "Use this note only for non-clinical coordination.",
      )
      .nullable(),
  ),
});

export const reportIncidentSchema = z.object({
  submissionKey: z.string().uuid(),
  incidentType: z.enum(["medical", "injury", "fire_related", "other"]),
  locationId: z.string().uuid(),
  coordinationNote: z.enum([
    "",
    "Need help reaching this location",
    "Please meet at the nearest entrance",
    "A campus member is with me",
  ]),
});
