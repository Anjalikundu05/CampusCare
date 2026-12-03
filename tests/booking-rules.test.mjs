import assert from "node:assert/strict";
import test from "node:test";

import {
  APPOINTMENT_CHANGE_CUTOFF_HOURS,
  canChangeAppointment,
} from "../lib/appointments/booking-rules.js";

const now = new Date("2026-12-03T03:00:00.000Z");
const cutoff = APPOINTMENT_CHANGE_CUTOFF_HOURS * 60 * 60 * 1000;

test("appointment changes are allowed only before the configured two-hour cutoff", () => {
  assert.equal(APPOINTMENT_CHANGE_CUTOFF_HOURS, 2);
  assert.equal(
    canChangeAppointment(new Date(now.getTime() + cutoff + 1).toISOString(), now),
    true,
  );
  assert.equal(
    canChangeAppointment(new Date(now.getTime() + cutoff).toISOString(), now),
    false,
  );
  assert.equal(
    canChangeAppointment(new Date(now.getTime() + cutoff - 1).toISOString(), now),
    false,
  );
});

test("invalid slot timestamps fail closed for appointment changes", () => {
  assert.equal(canChangeAppointment("not-a-date", now), false);
  assert.equal(canChangeAppointment(null, now), false);
});
