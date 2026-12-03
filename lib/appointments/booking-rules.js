const configuredCutoffHours = Number(
  process.env.APPOINTMENT_CHANGE_CUTOFF_HOURS,
);

export const APPOINTMENT_CHANGE_CUTOFF_HOURS =
  Number.isInteger(configuredCutoffHours) &&
  configuredCutoffHours >= 1 &&
  configuredCutoffHours <= 24
    ? configuredCutoffHours
    : 2;

export function canChangeAppointment(slotStart, now = new Date()) {
  const slotStartTime = new Date(slotStart).getTime();
  const currentTime = now instanceof Date ? now.getTime() : Number(now);

  return (
    Number.isFinite(slotStartTime) &&
    Number.isFinite(currentTime) &&
    slotStartTime >
      currentTime + APPOINTMENT_CHANGE_CUTOFF_HOURS * 60 * 60 * 1000
  );
}

export function bookingConflictMessage(errorCode) {
  if (["P0001", "23505", "40001"].includes(errorCode)) {
    return "That time is no longer available. Refresh and choose another slot.";
  }

  return "The appointment could not be booked. Please try again.";
}
