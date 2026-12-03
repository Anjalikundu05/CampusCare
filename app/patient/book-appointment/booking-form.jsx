"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Clock3 } from "lucide-react";
import { ActionFeedback } from "@/components/ui/action-feedback";
import { getCampusDateKey } from "@/lib/appointments/schedule";
import { bookAppointmentAction } from "./actions";

const reasonCategories = [
  "General consultation",
  "Follow-up",
  "Certificate or fitness",
  "Counselling",
  "Other",
];

function formatSlot(value) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatDateKey(dateKey) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(`${dateKey}T12:00:00+05:30`));
}

function getNext14DateKeys() {
  const today = getCampusDateKey();
  const start = new Date(`${today}T00:00:00Z`);
  return Array.from({ length: 14 }, (_item, index) => {
    const date = new Date(start);
    date.setUTCDate(date.getUTCDate() + index);
    return date.toISOString().slice(0, 10);
  });
}

export function BookingForm({
  departments,
  officers,
  slots,
  selectedSlotId = "",
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(bookAppointmentAction, null);
  const initialSlot = slots.find((slot) => slot.id === selectedSlotId);
  const firstOfficer =
    officers.find(
      (officer) =>
        officer.department_id === initialSlot?.officer_profiles?.department_id,
    ) ?? officers[0];
  const [departmentId, setDepartmentId] = useState(
    initialSlot?.officer_profiles?.department_id ?? firstOfficer?.department_id ?? "",
  );
  const [officerId, setOfficerId] = useState(
    initialSlot?.officer_id ?? firstOfficer?.id ?? "",
  );
  const [selectedDate, setSelectedDate] = useState(
    initialSlot ? getCampusDateKey(new Date(initialSlot.slot_start)) : getCampusDateKey(),
  );
  const [selectedTimeSlotId, setSelectedTimeSlotId] = useState(
    initialSlot?.id ?? "",
  );
  const dateKeys = getNext14DateKeys();
  const departmentOfficers = officers.filter(
    (officer) => officer.department_id === departmentId,
  );
  const officerSlots = slots.filter((slot) => slot.officer_id === officerId);
  const availableSlots = officerSlots.filter(
    (slot) => getCampusDateKey(new Date(slot.slot_start)) === selectedDate,
  );
  const selectedSlot = slots.find((slot) => slot.id === selectedTimeSlotId);
  const selectedOfficer = officers.find((officer) => officer.id === officerId);

  useEffect(() => {
    if (state?.success) router.refresh();
  }, [router, state]);

  function chooseDepartment(nextDepartmentId) {
    const nextOfficer = officers.find(
      (officer) => officer.department_id === nextDepartmentId,
    );
    const nextSlot = slots.find((slot) => slot.officer_id === nextOfficer?.id);
    setDepartmentId(nextDepartmentId);
    setOfficerId(nextOfficer?.id ?? "");
    setSelectedDate(
      nextSlot ? getCampusDateKey(new Date(nextSlot.slot_start)) : getCampusDateKey(),
    );
    setSelectedTimeSlotId("");
  }

  function chooseOfficer(nextOfficerId) {
    const nextSlot = slots.find((slot) => slot.officer_id === nextOfficerId);
    setOfficerId(nextOfficerId);
    setSelectedDate(
      nextSlot ? getCampusDateKey(new Date(nextSlot.slot_start)) : getCampusDateKey(),
    );
    setSelectedTimeSlotId("");
  }

  return (
    <form action={formAction} className="space-y-6">
      <ActionFeedback state={state} />
      {state?.success ? (
        <p
          className="rounded-xl border border-primary/20 bg-primary-soft px-4 py-3 text-sm font-medium text-primary"
          role="status"
        >
          {state.success}
        </p>
      ) : null}
      {state?.error ? (
        <p
          className="rounded-xl border border-[#f0d7d7] bg-[#fffafa] px-4 py-3 text-sm text-danger"
          role="alert"
        >
          {state.error}
        </p>
      ) : null}

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-text">1. Choose a department</legend>
        <div className="flex flex-wrap gap-2">
          {departments.map((department) => (
            <button
              aria-pressed={department.id === departmentId}
              className={`min-h-11 rounded-xl border px-4 text-sm font-medium transition-colors ${
                department.id === departmentId
                  ? "border-primary bg-primary-soft text-primary"
                  : "border-border bg-white text-text hover:bg-[#f7f9f8]"
              }`}
              key={department.id}
              onClick={() => chooseDepartment(department.id)}
              type="button"
            >
              {department.name}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-text">2. Choose a medical officer</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {departmentOfficers.map((officer) => {
            const nextSlot = slots.find((slot) => slot.officer_id === officer.id);
            return (
              <button
                aria-pressed={officer.id === officerId}
                className={`min-h-24 rounded-2xl border p-4 text-left transition-colors ${
                  officer.id === officerId
                    ? "border-primary bg-primary-soft/60"
                    : "border-border bg-white hover:bg-[#f7f9f8]"
                }`}
                key={officer.id}
                onClick={() => chooseOfficer(officer.id)}
                type="button"
              >
                <span className="block text-sm font-semibold text-text">
                  {officer.designation}
                </span>
                <span className="mt-1 block text-xs text-muted-text">
                  {officer.room_label || "Campus health services"}
                </span>
                <span className="mt-3 block text-xs font-medium text-primary">
                  {nextSlot ? `Next free: ${formatSlot(nextSlot.slot_start)}` : "No upcoming time"}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="space-y-3 [min-inline-size:0]">
        <legend className="text-sm font-semibold text-text">3. Choose a date</legend>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
          {dateKeys.map((dateKey) => {
            const count = officerSlots.filter(
              (slot) => getCampusDateKey(new Date(slot.slot_start)) === dateKey,
            ).length;
            return (
              <button
                aria-pressed={dateKey === selectedDate}
                className={`min-h-14 min-w-20 rounded-xl border px-3 text-center text-xs font-semibold ${
                  dateKey === selectedDate
                    ? "border-primary bg-primary-soft text-primary"
                    : "border-border bg-white text-text hover:bg-[#f7f9f8]"
                }`}
                key={dateKey}
                onClick={() => {
                  setSelectedDate(dateKey);
                  setSelectedTimeSlotId("");
                }}
                type="button"
              >
                <span className="block">{formatDateKey(dateKey)}</span>
                <span className="mt-1 block font-normal text-muted-text">
                  {count ? `${count} available` : "No slots"}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-text">4. Choose an available time</legend>
        {!availableSlots.length ? (
          <p className="rounded-xl bg-[#f7f9f8] px-4 py-3 text-sm text-muted-text">
            No open times for this officer on the selected date. Choose another date or officer.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {availableSlots.map((slot) => (
              <button
                aria-pressed={selectedTimeSlotId === slot.id}
                className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-medium ${
                  selectedTimeSlotId === slot.id
                    ? "border-primary bg-primary-soft text-primary"
                    : "border-border bg-white text-text hover:bg-[#f7f9f8]"
                }`}
                key={slot.id}
                onClick={() => setSelectedTimeSlotId(slot.id)}
                type="button"
              >
                <Clock3 aria-hidden="true" size={15} />
                {new Intl.DateTimeFormat("en-IN", {
                  timeZone: "Asia/Kolkata",
                  hour: "numeric",
                  minute: "2-digit",
                }).format(new Date(slot.slot_start))}
              </button>
            ))}
          </div>
        )}
      </fieldset>

      <div className="grid gap-5 border-t border-border pt-5 sm:grid-cols-2">
        <label className="grid gap-2 text-sm font-semibold text-text">
          5. Reason category
          <select
            className="min-h-12 rounded-xl border border-border bg-white px-3 text-sm font-normal text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            defaultValue=""
            name="reasonCategory"
            required
          >
            <option value="">Choose a category</option>
            {reasonCategories.map((category) => (
              <option key={category} value={category}>{category}</option>
            ))}
          </select>
        </label>

        <label className="grid gap-2 text-sm font-semibold text-text">
          Non-clinical coordination note
          <textarea
            className="min-h-12 resize-y rounded-xl border border-border bg-white px-3 py-2 text-sm font-normal text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            maxLength={200}
            name="note"
            placeholder="Optional logistics or accessibility details"
            rows={2}
          />
          <span className="text-xs font-normal leading-5 text-muted-text">
            Optional, up to 200 characters. Do not include diagnoses, prescriptions,
            symptoms, or treatment information.
          </span>
        </label>
      </div>

      <input name="slotId" type="hidden" value={selectedTimeSlotId} />

      <div className="rounded-2xl border border-border bg-[#f7f9f8] p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-text">
          Booking summary
        </p>
        <p className="mt-2 text-sm font-semibold text-text">
          {selectedSlot
            ? formatSlot(selectedSlot.slot_start)
            : "Select an available time to continue"}
        </p>
        {selectedOfficer ? (
          <p className="mt-1 text-xs text-muted-text">
            {selectedOfficer.designation}
            {selectedOfficer.room_label ? ` / ${selectedOfficer.room_label}` : ""}
          </p>
        ) : null}
      </div>

      <button
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-white transition-colors hover:bg-[#187f5e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait disabled:opacity-60 sm:w-auto sm:min-w-48"
        disabled={pending || !selectedTimeSlotId}
        type="submit"
      >
        <CalendarPlus aria-hidden="true" size={17} />
        {pending ? "Booking..." : "Confirm booking"}
      </button>
    </form>
  );
}
