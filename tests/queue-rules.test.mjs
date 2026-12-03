import assert from "node:assert/strict";
import test from "node:test";

import {
  APPOINTMENT_CHECK_IN_AFTER_MINUTES,
  APPOINTMENT_CHECK_IN_BEFORE_MINUTES,
  canCheckInAppointment,
  estimateQueueWaitMinutes,
} from "../lib/queue/rules.js";

test("appointment check-in opens before the slot and closes after the allowed grace period", () => {
  const slot = new Date("2026-12-03T05:30:00.000Z");
  assert.equal(APPOINTMENT_CHECK_IN_BEFORE_MINUTES, 30);
  assert.equal(APPOINTMENT_CHECK_IN_AFTER_MINUTES, 15);
  assert.equal(
    canCheckInAppointment(slot.toISOString(), new Date(slot.getTime() - 30 * 60_000)),
    true,
  );
  assert.equal(
    canCheckInAppointment(slot.toISOString(), new Date(slot.getTime() - 31 * 60_000)),
    false,
  );
  assert.equal(
    canCheckInAppointment(slot.toISOString(), new Date(slot.getTime() + 15 * 60_000)),
    true,
  );
  assert.equal(
    canCheckInAppointment(slot.toISOString(), new Date(slot.getTime() + 16 * 60_000)),
    false,
  );
});

test("invalid check-in values fail closed", () => {
  assert.equal(canCheckInAppointment(null), false);
  assert.equal(canCheckInAppointment("not-a-date"), false);
  assert.equal(canCheckInAppointment("2026-12-03T05:30:00Z", "not-a-date"), false);
});

test("estimated queue wait excludes the patient being counted", () => {
  assert.equal(estimateQueueWaitMinutes(1, 12), 0);
  assert.equal(estimateQueueWaitMinutes(4, 12), 36);
  assert.equal(estimateQueueWaitMinutes(0, 12), null);
  assert.equal(estimateQueueWaitMinutes(2, null), null);
});
