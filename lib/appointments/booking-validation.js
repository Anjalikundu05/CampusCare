import { z } from "zod";
import { bookAppointmentSchema } from "../dashboard/validation.js";
import { sanitizeCoordinationText } from "../text-sanitization.js";

export const bookingSchema = bookAppointmentSchema.extend({
  note: z.preprocess(
    (value) => (value === "" ? null : sanitizeCoordinationText(value)),
    z.union([bookAppointmentSchema.shape.note, z.null()]),
  ),
});
