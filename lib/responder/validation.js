import { z } from "zod";
import { sanitizeCoordinationText } from "../text-sanitization.js";

export const resolutionCategories = [
  "handled_on_site",
  "referred_to_opd",
  "referred_to_hospital",
  "false_alarm",
];

export const responderDutySchema = z
  .object({
    onDuty: z.boolean(),
    shiftEndAt: z.string().datetime({ offset: true }).nullable(),
  })
  .refine(
    ({ onDuty, shiftEndAt }) =>
      (onDuty && shiftEndAt !== null) || (!onDuty && shiftEndAt === null),
    {
      path: ["shiftEndAt"],
      message: "Choose an end time when starting a duty shift.",
    },
  );

export const responderIncidentActionSchema = z.object({
  incidentId: z.string().uuid(),
  targetStatus: z.enum(["acknowledged", "en_route", "on_scene", "resolved"]),
  resolutionCategory: z.enum(resolutionCategories).nullable(),
  resolutionNote: z.preprocess(
    (value) => sanitizeCoordinationText(value),
    z.string().max(200).nullable(),
  ),
});
