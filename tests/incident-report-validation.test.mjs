import assert from "node:assert/strict";
import test from "node:test";

const { cancelPatientIncidentSchema, incidentReportSchema } = await import(
  "../lib/incidents/report-validation.js"
);

const validReport = {
  type: "medical",
  locationId: "a7fd7e63-12d1-47d8-a995-e60ab7d0ac01",
  locationNote: "  ",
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

test("incident validation accepts 200-character notes and normalizes manual landmarks", () => {
  const result = incidentReportSchema.safeParse({
    ...validReport,
    locationNote: "  Near the north entrance  ",
    shortNote: "x".repeat(200),
  });

  assert.equal(result.success, true);
  assert.equal(result.data.locationNote, "Near the north entrance");
  assert.equal(result.data.shortNote.length, 200);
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
  const oversizedLandmark = incidentReportSchema.safeParse({
    ...validReport,
    locationNote: "x".repeat(201),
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
  assert.equal(oversizedLandmark.success, false);
  assert.equal(incompleteGps.success, false);
  assert.equal(invalidGps.success, false);
});

test("incident validation accepts paired GPS coordinates and absent optional notes", () => {
  const result = incidentReportSchema.safeParse({
    ...validReport,
    locationNote: undefined,
    shortNote: undefined,
    latitude: "0",
    longitude: "0",
  });

  assert.equal(result.success, true);
  assert.equal(result.data.locationNote, null);
  assert.equal(result.data.shortNote, null);
  assert.equal(result.data.latitude, 0);
  assert.equal(result.data.longitude, 0);
});

test("false-alarm cancellation validation requires an incident UUID", () => {
  assert.equal(
    cancelPatientIncidentSchema.safeParse({
      incidentId: "9f3d4c11-1621-4d38-b16d-29f0c94bf131",
    }).success,
    true,
  );
  assert.equal(
    cancelPatientIncidentSchema.safeParse({ incidentId: "not-an-id" }).success,
    false,
  );
});

test("incident note validation removes HTML and control characters", () => {
  const result = incidentReportSchema.safeParse({
    ...validReport,
    locationNote: "  Near <b>Library</b>\u0000 entrance  ",
    shortNote: "<script>alert(1)</script> Please meet at the east gate",
  });

  assert.equal(result.success, true);
  assert.equal(result.data.locationNote, "Near Library entrance");
  assert.equal(result.data.shortNote, "Please meet at the east gate");
});
