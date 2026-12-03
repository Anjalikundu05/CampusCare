import assert from "node:assert/strict";
import test from "node:test";

import {
  availabilitySlotSchema,
  blockAvailabilityDaySchema,
  bookAppointmentSchema,
  checkInAppointmentSchema,
  campusRoles,
  officerProfileSchema,
  queueStatusSchema,
  reportIncidentSchema,
  reorderQueueSchema,
  updateAppointmentStatusSchema,
  updateUserRoleSchema,
  weeklyAvailabilitySchema,
} from "../lib/dashboard/validation.js";

const uuid = "9f3d4c11-1621-4d38-b16d-29f0c94bf131";

test("dashboard mutations validate record identifiers and supported states", () => {
  assert.equal(
    updateAppointmentStatusSchema.safeParse({
      appointmentId: uuid,
      targetStatus: "completed",
    }).success,
    true,
  );
  assert.equal(
    updateAppointmentStatusSchema.safeParse({
      appointmentId: uuid,
      targetStatus: "cancelled",
    }).success,
    false,
  );
  assert.equal(
    checkInAppointmentSchema.safeParse({ appointmentId: uuid }).success,
    true,
  );
  assert.equal(
    queueStatusSchema.safeParse({
      entryId: uuid,
      targetStatus: "called",
    }).success,
    true,
  );
  assert.equal(
    queueStatusSchema.safeParse({
      entryId: uuid,
      targetStatus: "resolved",
    }).success,
    false,
  );
  assert.equal(
    reorderQueueSchema.safeParse({ entryId: uuid, direction: "up" }).success,
    true,
  );
});

test("role and officer-profile forms accept only supported fields", () => {
  assert.deepEqual(campusRoles, [
    "patient",
    "medical_officer",
    "opd_desk",
    "responder",
    "admin",
  ]);
  assert.equal(
    updateUserRoleSchema.safeParse({ userId: uuid, role: "admin" }).success,
    true,
  );
  assert.equal(
    updateUserRoleSchema.safeParse({ userId: uuid, role: "owner" }).success,
    false,
  );
  assert.equal(
    officerProfileSchema.safeParse({
      profileId: uuid,
      departmentId: uuid,
      designation: "Medical Officer",
      roomLabel: "Health Centre 2",
    }).success,
    true,
  );
});

test("availability and appointment forms accept only coordination-safe values", () => {
  assert.equal(
    availabilitySlotSchema.safeParse({
      startAt: "2026-12-03T09:30",
      durationMinutes: "30",
    }).success,
    true,
  );
  assert.equal(
    availabilitySlotSchema.safeParse({
      startAt: "2026-12-03T09:30",
      durationMinutes: "90",
    }).success,
    false,
  );
  assert.equal(
    bookAppointmentSchema.safeParse({
      slotId: uuid,
      reasonCategory: "Follow-up",
      note: "Campus logistics",
    }).success,
    true,
  );
  assert.equal(
    bookAppointmentSchema.safeParse({
      slotId: uuid,
      reasonCategory: "Certificate or fitness",
      note: "Please include a diagnosis",
    }).success,
    false,
  );
  assert.equal(
    bookAppointmentSchema.safeParse({
      slotId: uuid,
      reasonCategory: "General consultation",
      note: "symptoms",
    }).success,
    false,
  );
});

test("weekly availability validates days, working hours, duration, and break windows", () => {
  const validSchedule = {
    startDate: "2026-12-07",
    weekdays: ["1", "3", "5"],
    startTime: "09:00",
    endTime: "13:00",
    slotMinutes: "15",
    breakStart: "11:00",
    breakEnd: "11:30",
  };
  assert.equal(weeklyAvailabilitySchema.safeParse(validSchedule).success, true);
  assert.equal(
    weeklyAvailabilitySchema.safeParse({
      ...validSchedule,
      weekdays: ["1", "1"],
    }).success,
    false,
  );
  assert.equal(
    weeklyAvailabilitySchema.safeParse({
      ...validSchedule,
      breakStart: "12:30",
      breakEnd: "13:30",
    }).success,
    false,
  );
  assert.equal(
    blockAvailabilityDaySchema.safeParse({ date: "2026-12-07" }).success,
    true,
  );
  assert.equal(
    blockAvailabilityDaySchema.safeParse({ date: "2026-02-31" }).success,
    false,
  );
});

test("incident reports accept only valid locations and coordination-only notes", () => {
  const validReport = {
    submissionKey: uuid,
    incidentType: "injury",
    locationId: uuid,
    coordinationNote: "Please meet at the nearest entrance",
  };
  assert.equal(reportIncidentSchema.safeParse(validReport).success, true);
  assert.equal(
    reportIncidentSchema.safeParse({
      ...validReport,
      incidentType: "diagnosis",
    }).success,
    false,
  );
  assert.equal(
    reportIncidentSchema.safeParse({
      ...validReport,
      coordinationNote: "Please treat a broken arm",
    }).success,
    false,
  );
});
