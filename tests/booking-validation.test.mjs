import assert from "node:assert/strict";
import test from "node:test";

const { bookingSchema } = await import(
  "../lib/appointments/booking-validation.js"
);

const validBooking = {
  slotId: "a7fd7e63-12d1-47d8-a995-e60ab7d0ac01",
  reasonCategory: "General consultation",
  note: "",
};

test("booking validation accepts a supported category and coordination note", () => {
  const result = bookingSchema.safeParse({
    ...validBooking,
    note: "Campus logistics",
  });

  assert.equal(result.success, true);
  assert.equal(result.data.note, "Campus logistics");
});

test("booking validation normalizes an empty note to null", () => {
  const result = bookingSchema.safeParse(validBooking);

  assert.equal(result.success, true);
  assert.equal(result.data.note, null);
});

test("booking validation rejects malformed slot IDs and unsupported categories", () => {
  const malformedSlot = bookingSchema.safeParse({
    ...validBooking,
    slotId: "not-a-slot",
  });
  const unsupportedCategory = bookingSchema.safeParse({
    ...validBooking,
    reasonCategory: "Diagnosis",
  });

  assert.equal(malformedSlot.success, false);
  assert.equal(unsupportedCategory.success, false);
});

test("booking validation rejects unstructured note text", () => {
  const result = bookingSchema.safeParse({
    ...validBooking,
    note: "Please see the attached report",
  });

  assert.equal(result.success, false);
});
