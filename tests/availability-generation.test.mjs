import assert from "node:assert/strict";
import test from "node:test";

import {
  generateWeeklyAvailabilitySlots,
  getCampusWeekStartDate,
} from "../lib/appointments/schedule.js";

test("weekly slot generation applies selected weekdays, duration, and breaks", () => {
  const slots = generateWeeklyAvailabilitySlots({
    startDate: "2026-12-07",
    weekdays: [1, 3],
    startTime: "09:00",
    endTime: "10:00",
    slotMinutes: "15",
    breakStart: "09:30",
    breakEnd: "09:45",
  });

  assert.equal(slots.length, 24);
  assert.equal(slots[0].slot_start, "2026-12-07T03:30:00.000Z");
  assert.equal(slots[1].slot_start, "2026-12-07T03:45:00.000Z");
  assert.equal(slots[2].slot_start, "2026-12-07T04:15:00.000Z");
  assert.equal(slots[3].slot_start, "2026-12-09T03:30:00.000Z");
  assert.equal(slots[6].slot_start, "2026-12-14T03:30:00.000Z");
  assert.ok(
    slots.every(
      (slot) =>
        new Date(slot.slot_end).getTime() - new Date(slot.slot_start).getTime() ===
        15 * 60 * 1000,
    ),
  );
});

test("weekly slot generation supports the permitted ten-minute duration", () => {
  const slots = generateWeeklyAvailabilitySlots({
    startDate: "2026-12-07",
    weekdays: [1],
    startTime: "09:00",
    endTime: "09:30",
    slotMinutes: "10",
  });

  assert.equal(slots.length, 12);
  assert.equal(slots[2].slot_start, "2026-12-07T03:50:00.000Z");
});

test("campus calendar weeks begin on Monday", () => {
  assert.equal(getCampusWeekStartDate("2026-12-03"), "2026-11-30");
});
