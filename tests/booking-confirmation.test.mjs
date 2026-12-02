import assert from "node:assert/strict";
import test from "node:test";

const { createBookingConfirmation } = await import(
  "../lib/appointments/booking-confirmation.js"
);

const patientId = "a7fd7e63-12d1-47d8-a995-e60ab7d0ac01";
const confirmedAppointment = {
  patient_id: patientId,
  reason_category: "Dental services",
  note: "Client-supplied values are not copied",
  availability_slots: {
    slot_start: "2026-12-01T04:30:00.000Z",
    slot_end: "2026-12-01T05:00:00.000Z",
  },
  officer_profiles: {
    designation: "Medical Officer",
    departments: { name: "Dental" },
  },
};

test("booking confirmation contains only canonical appointment details", () => {
  const result = createBookingConfirmation(confirmedAppointment, patientId);

  assert.deepEqual(result, {
    department: "Dental",
    designation: "Medical Officer",
    slotStart: "2026-12-01T04:30:00.000Z",
    slotEnd: "2026-12-01T05:00:00.000Z",
    reasonCategory: "Dental services",
  });
  assert.equal("note" in result, false);
});

test("booking confirmation rejects an appointment belonging to another patient", () => {
  const result = createBookingConfirmation(confirmedAppointment, "another-patient");

  assert.equal(result, null);
});

test("booking confirmation rejects incomplete canonical join data", () => {
  const result = createBookingConfirmation(
    {
      ...confirmedAppointment,
      officer_profiles: null,
    },
    patientId,
  );

  assert.equal(result, null);
});
