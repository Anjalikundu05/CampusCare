import { z } from "zod";

const optionalNote = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() || null : value),
  z.string().max(200).nullable(),
);

const optionalCoordinate = (minimum, maximum) =>
  z.preprocess(
    (value) => {
      if (value === null || value === undefined) {
        return null;
      }
      if (typeof value === "number") {
        return value;
      }
      if (typeof value === "string") {
        return value.trim() ? Number(value) : null;
      }
      return value;
    },
    z.number().finite().min(minimum).max(maximum).nullable(),
  );

export const incidentReportSchema = z
  .object({
    type: z.enum(["medical", "injury", "fire_related", "other"]),
    locationId: z.string().uuid("Choose a campus location."),
    locationNote: optionalNote,
    shortNote: optionalNote,
    latitude: optionalCoordinate(-90, 90),
    longitude: optionalCoordinate(-180, 180),
    submissionKey: z.string().uuid("Refresh the page and try again."),
  })
  .refine(
    ({ latitude, longitude }) =>
      (latitude === null && longitude === null) ||
      (latitude !== null && longitude !== null),
    {
      path: ["latitude"],
      message: "GPS location needs both coordinates.",
    },
  );
