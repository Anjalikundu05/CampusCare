function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

export function createBookingConfirmation(appointment, patientId) {
  if (
    !isRecord(appointment) ||
    !isNonEmptyString(patientId) ||
    appointment.patient_id !== patientId ||
    !isNonEmptyString(appointment.reason_category) ||
    !isRecord(appointment.availability_slots) ||
    !isNonEmptyString(appointment.availability_slots.slot_start) ||
    !isNonEmptyString(appointment.availability_slots.slot_end) ||
    !isRecord(appointment.officer_profiles) ||
    !isNonEmptyString(appointment.officer_profiles.designation) ||
    !isRecord(appointment.officer_profiles.departments) ||
    !isNonEmptyString(appointment.officer_profiles.departments.name)
  ) {
    return null;
  }

  return {
    department: appointment.officer_profiles.departments.name,
    designation: appointment.officer_profiles.designation,
    slotStart: appointment.availability_slots.slot_start,
    slotEnd: appointment.availability_slots.slot_end,
    reasonCategory: appointment.reason_category,
  };
}
