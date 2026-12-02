import assert from "node:assert/strict";
import test from "node:test";

const { incidentReportSchema } = await import(
  "../lib/incidents/report-validation.js"
);

const validReport = {
  type: "medical",
  locationId: "a7fd7e63-12d1-47d8-a995-e60ab7d0ac01",
  locationNote: "",
  shortNote: "",
  latitude: "",
  longitude: "",
  submissionKey: "9f3d4c11-1621-4d38-b16d-29f0c94bf131",
};

test("incident validation accepts an allowed report and normalizes blank optional fields", () => {
  const result = incidentReportSchema.safeParse(validReport);

  assert.equal(result.success, true);
  assert.equal(result.data.locationNote, null);
  assert.equal(result.data.shortNote, null);
  assert.equal(result.data.latitude, null);
  assert.equal(result.data.longitude, null);
});

test("incident validation rejects a missing location and unsupported incident type", () => {
  const missingLocation = incidentReportSchema.safeParse({
    ...validReport,
    locationId: "",
  });
  const unsupportedType = incidentReportSchema.safeParse({
    ...validReport,
    type: "diagnosis",
  });

  assert.equal(missingLocation.success, false);
  assert.equal(unsupportedType.success, false);
});

test("incident validation rejects oversized notes and incomplete or out-of-range GPS", () => {
  const oversizedNote = incidentReportSchema.safeParse({
    ...validReport,
    shortNote: "x".repeat(201),
  });
  const incompleteGps = incidentReportSchema.safeParse({
    ...validReport,
    latitude: "28.6139",
  });
  const invalidGps = incidentReportSchema.safeParse({
    ...validReport,
    latitude: "91",
    longitude: "77",
  });

  assert.equal(oversizedNote.success, false);
  assert.equal(incompleteGps.success, false);
  assert.equal(invalidGps.success, false);
});
