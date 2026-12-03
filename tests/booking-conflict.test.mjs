import assert from "node:assert/strict";
import test from "node:test";

import { bookingConflictMessage } from "../lib/appointments/booking-rules.js";

test("database slot-claim conflicts return the same recoverable booking response", () => {
  const expected =
    "That time is no longer available. Refresh and choose another slot.";

  assert.equal(bookingConflictMessage("P0001"), expected);
  assert.equal(bookingConflictMessage("23505"), expected);
  assert.equal(bookingConflictMessage("40001"), expected);
});

test("unexpected booking failures do not look like successful or conflict results", () => {
  assert.equal(
    bookingConflictMessage("XX000"),
    "The appointment could not be booked. Please try again.",
  );
});
