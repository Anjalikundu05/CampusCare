import test from "node:test";
import assert from "node:assert/strict";
import {
  departmentSchema,
  locationSchema,
  responderRosterSchema,
  setProfileActiveSchema,
} from "../lib/dashboard/validation.js";

test("Prompt 13 account and roster mutations validate bounded inputs", () => {
  assert.equal(setProfileActiveSchema.safeParse({
    profileId: "d52ca850-2f57-48ee-b27a-38d4ac8cb416",
    active: "false",
  }).success, true);
  assert.equal(responderRosterSchema.safeParse({
    dutyId: null,
    responderId: "d52ca850-2f57-48ee-b27a-38d4ac8cb416",
    shiftStart: "2026-12-03T09:00:00.000Z",
    shiftEnd: "2026-12-03T17:00:00.000Z",
    priorityOrder: "1",
  }).success, true);
});

test("Prompt 13 department and location CRUD validate names and coordinates", () => {
  assert.equal(departmentSchema.safeParse({
    departmentId: null,
    name: "General Medicine",
    active: "true",
  }).success, true);
  assert.equal(locationSchema.safeParse({
    locationId: null,
    name: "Academic Block 2",
    zone: "Central Campus",
    latitude: "28.6146",
    longitude: "77.2087",
  }).success, true);
  assert.equal(locationSchema.safeParse({
    locationId: null,
    name: "Invalid coordinate",
    zone: "Central Campus",
    latitude: "91",
    longitude: "77",
  }).success, false);
});
