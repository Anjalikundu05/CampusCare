import assert from "node:assert/strict";
import test from "node:test";

const {
  responderDutySchema,
  responderIncidentActionSchema,
} = await import("../lib/responder/validation.js");

const incidentId = "9f3d4c11-1621-4d38-b16d-29f0c94bf131";

test("responder duty validation requires a shift end only when starting duty", () => {
  assert.equal(
    responderDutySchema.safeParse({
      onDuty: true,
      shiftEndAt: "2026-12-01T10:00:00.000Z",
    }).success,
    true,
  );
  assert.equal(
    responderDutySchema.safeParse({
      onDuty: false,
      shiftEndAt: null,
    }).success,
    true,
  );
  assert.equal(
    responderDutySchema.safeParse({
      onDuty: true,
      shiftEndAt: null,
    }).success,
    false,
  );
});

test("responder incident validation accepts a valid resolution outcome and short note", () => {
  const result = responderIncidentActionSchema.safeParse({
    incidentId,
    targetStatus: "resolved",
    resolutionCategory: "referred_to_opd",
    resolutionNote: "OPD desk informed",
  });

  assert.equal(result.success, true);
  assert.equal(result.data.resolutionNote, "OPD desk informed");
});

test("responder incident validation rejects unsupported actions, outcomes, and oversized notes", () => {
  const base = {
    incidentId,
    targetStatus: "resolved",
    resolutionCategory: "handled_on_site",
    resolutionNote: null,
  };

  assert.equal(
    responderIncidentActionSchema.safeParse({
      ...base,
      targetStatus: "cancelled",
    }).success,
    false,
  );
  assert.equal(
    responderIncidentActionSchema.safeParse({
      ...base,
      resolutionCategory: "diagnosis",
    }).success,
    false,
  );
  assert.equal(
    responderIncidentActionSchema.safeParse({
      ...base,
      resolutionNote: "x".repeat(201),
    }).success,
    false,
  );
});
