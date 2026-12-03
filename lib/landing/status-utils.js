export function summarizeQueue(entries) {
  const waitingCount = entries.filter((entry) => entry.status === "waiting").length;
  const servingEntries = entries.filter((entry) =>
    ["called", "in_consult"].includes(entry.status),
  );
  const completedWaits = entries
    .filter((entry) => entry.status !== "skipped" && entry.checked_in_at && entry.called_at)
    .map(
      (entry) =>
        new Date(entry.called_at).getTime() -
        new Date(entry.checked_in_at).getTime(),
    )
    .filter((wait) => Number.isFinite(wait) && wait >= 0);

  return {
    state: waitingCount || servingEntries.length ? "ready" : "empty",
    waitingCount,
    servingTokens: servingEntries.map((entry) => entry.token_number),
    averageWaitMinutes: completedWaits.length
      ? Math.round(
          completedWaits.reduce((total, wait) => total + wait, 0) /
            completedWaits.length /
            60_000,
        )
      : null,
  };
}

export function summarizeAvailability(slots, now) {
  const currentTime = new Date(now).getTime();
  const availableNow = new Set();
  const nextSlotByOfficer = new Map();

  for (const slot of slots) {
    const officer = slot.officer_profiles;
    if (!officer || !slot.officer_id) continue;

    const start = new Date(slot.slot_start).getTime();
    const end = new Date(slot.slot_end).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;

    if (start <= currentTime && end > currentTime) {
      availableNow.add(slot.officer_id);
    }

    if (!nextSlotByOfficer.has(slot.officer_id)) {
      nextSlotByOfficer.set(slot.officer_id, {
        department: officer.departments?.name ?? "Campus health services",
        designation: officer.designation ?? "Medical officer",
        room: officer.room_label,
        slotStart: start <= currentTime ? null : slot.slot_start,
      });
    }
  }

  return {
    availableNowCount: availableNow.size,
    officers: Array.from(nextSlotByOfficer.values()).slice(0, 4),
  };
}

export function countOnDutyResponders(shifts) {
  return new Set(shifts.map((shift) => shift.responder_id).filter(Boolean)).size;
}
