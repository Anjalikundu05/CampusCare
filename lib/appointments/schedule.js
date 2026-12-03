import { campusLocalDateTimeToIso } from "../campus-time.js";

const CAMPUS_TIME_ZONE = "Asia/Kolkata";
const CAMPUS_UTC_OFFSET = "+05:30";
const DAYS_IN_GENERATION_WINDOW = 28;

function parseDateKey(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value
    ? null
    : date;
}

function formatDateKey(date) {
  return date.toISOString().slice(0, 10);
}

function parseTime(value) {
  if (!/^\d{2}:\d{2}$/.test(value)) return null;
  const [hours, minutes] = value.split(":").map(Number);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function formatTime(minutes) {
  const hours = Math.floor(minutes / 60).toString().padStart(2, "0");
  const remainder = (minutes % 60).toString().padStart(2, "0");
  return `${hours}:${remainder}`;
}

export function getCampusDateKey(value = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: CAMPUS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const part = (type) => parts.find((item) => item.type === type)?.value;

  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function getCampusWeekStartDate(value = new Date()) {
  const dateKey = typeof value === "string" ? value : getCampusDateKey(value);
  const date = parseDateKey(dateKey);
  if (!date) return null;

  const daysSinceMonday = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - daysSinceMonday);
  return formatDateKey(date);
}

export function getCampusNextMonday(value = new Date()) {
  const dateKey = getCampusDateKey(value);
  const date = parseDateKey(dateKey);
  const daysUntilMonday = (8 - date.getUTCDay()) % 7;
  date.setUTCDate(date.getUTCDate() + daysUntilMonday);
  return formatDateKey(date);
}

export function getCampusWeekWindow(weekStart) {
  const startDate = getCampusWeekStartDate(weekStart);
  if (!startDate) return null;

  const dates = Array.from({ length: 7 }, (_item, index) => {
    const date = parseDateKey(startDate);
    date.setUTCDate(date.getUTCDate() + index);
    return formatDateKey(date);
  });
  const endDate = parseDateKey(startDate);
  endDate.setUTCDate(endDate.getUTCDate() + 7);
  const start = campusLocalDateTimeToIso(`${startDate}T00:00`);
  const end = campusLocalDateTimeToIso(`${formatDateKey(endDate)}T00:00`);

  return { startDate, dates, start, end };
}

export function generateWeeklyAvailabilitySlots({
  startDate,
  weekdays,
  startTime,
  endTime,
  slotMinutes,
  breakStart = "",
  breakEnd = "",
}) {
  const firstDay = parseDateKey(startDate);
  const startMinute = parseTime(startTime);
  const endMinute = parseTime(endTime);
  const breakStartMinute = breakStart ? parseTime(breakStart) : null;
  const breakEndMinute = breakEnd ? parseTime(breakEnd) : null;
  const duration = Number(slotMinutes);

  if (
    !firstDay ||
    startMinute === null ||
    endMinute === null ||
    !Number.isInteger(duration) ||
    duration <= 0 ||
    endMinute <= startMinute ||
    !Array.isArray(weekdays) ||
    !weekdays.length ||
    weekdays.some((day) => !Number.isInteger(day) || day < 0 || day > 6) ||
    (breakStart || breakEnd) &&
      (breakStartMinute === null ||
        breakEndMinute === null ||
        breakEndMinute <= breakStartMinute ||
        breakStartMinute < startMinute ||
        breakEndMinute > endMinute)
  ) {
    throw new Error("Invalid weekly availability details.");
  }

  const slots = [];
  for (let offset = 0; offset < DAYS_IN_GENERATION_WINDOW; offset += 1) {
    const date = new Date(firstDay);
    date.setUTCDate(firstDay.getUTCDate() + offset);
    if (!weekdays.includes(date.getUTCDay())) continue;

    const dateKey = formatDateKey(date);
    for (
      let slotStart = startMinute;
      slotStart + duration <= endMinute;
      slotStart += duration
    ) {
      const slotEnd = slotStart + duration;
      if (
        breakStartMinute !== null &&
        slotStart < breakEndMinute &&
        slotEnd > breakStartMinute
      ) {
        continue;
      }

      const localStart = `${dateKey}T${formatTime(slotStart)}`;
      const localEnd = `${dateKey}T${formatTime(slotEnd)}`;
      slots.push({
        slot_start: new Date(`${localStart}:00${CAMPUS_UTC_OFFSET}`).toISOString(),
        slot_end: new Date(`${localEnd}:00${CAMPUS_UTC_OFFSET}`).toISOString(),
      });
    }
  }

  return slots;
}
