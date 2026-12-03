export const APPOINTMENT_CHECK_IN_BEFORE_MINUTES = 30;
export const APPOINTMENT_CHECK_IN_AFTER_MINUTES = 15;

export function canCheckInAppointment(slotStart, now = new Date()) {
  const start = new Date(slotStart);
  if (!slotStart || Number.isNaN(start.getTime())) return false;

  const opensAt = start.getTime() - APPOINTMENT_CHECK_IN_BEFORE_MINUTES * 60_000;
  const closesAt = start.getTime() + APPOINTMENT_CHECK_IN_AFTER_MINUTES * 60_000;
  const current = new Date(now).getTime();
  return Number.isFinite(current) && current >= opensAt && current <= closesAt;
}

export function estimateQueueWaitMinutes(queuePosition, averageServiceMinutes) {
  if (
    !Number.isInteger(queuePosition) ||
    queuePosition < 1 ||
    !Number.isFinite(averageServiceMinutes) ||
    averageServiceMinutes < 0
  ) {
    return null;
  }

  return Math.round(Math.max(0, queuePosition - 1) * averageServiceMinutes);
}
