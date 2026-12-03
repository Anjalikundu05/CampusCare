import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { forbidden, redirect } from "next/navigation";
import { connection } from "next/server";
import { EmptyState } from "@/components/ui-custom/empty-state";
import {
  APPOINTMENT_CHANGE_CUTOFF_HOURS,
  canChangeAppointment,
} from "@/lib/appointments/booking-rules";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import { RecentVisits, UpcomingAppointments } from "../dashboard-sections";
import { BookingForm } from "../book-appointment/booking-form";

const appointmentTabs = [
  { value: "book", label: "Book new" },
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
];

function AppointmentTabs({ activeTab }) {
  return (
    <nav
      aria-label="Appointment sections"
      className="flex gap-2 overflow-x-auto border-b border-border"
    >
      {appointmentTabs.map((tab) => (
        <Link
          aria-current={activeTab === tab.value ? "page" : undefined}
          className={`min-h-12 shrink-0 border-b-2 px-4 pt-1 text-sm font-semibold ${
            activeTab === tab.value
              ? "border-primary text-primary"
              : "border-transparent text-muted-text hover:text-text"
          }`}
          href={`/patient/appointments?tab=${tab.value}`}
          key={tab.value}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

async function getBookingOptions(supabase) {
  const now = new Date();
  const twoWeeksFromNow = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const [departmentsResult, officersResult, slotsResult] = await Promise.all([
    supabase
      .from("departments")
      .select("id, name")
      .eq("active", true)
      .order("name", { ascending: true }),
    supabase
      .from("officer_profiles")
      .select("id, department_id, designation, room_label")
      .order("designation", { ascending: true }),
    supabase
      .from("availability_slots")
      .select(
        "id, officer_id, slot_start, slot_end, officer_profiles!availability_slots_officer_id_fkey!inner(department_id)",
      )
      .eq("is_booked", false)
      .gte("slot_start", now.toISOString())
      .lt("slot_start", twoWeeksFromNow.toISOString())
      .order("slot_start", { ascending: true })
      .limit(1000),
  ]);
  if (departmentsResult.error) throw departmentsResult.error;
  if (officersResult.error) throw officersResult.error;
  if (slotsResult.error) throw slotsResult.error;

  const slotOfficerIds = new Set((slotsResult.data ?? []).map((slot) => slot.officer_id));
  const officers = (officersResult.data ?? []).filter((officer) =>
    slotOfficerIds.has(officer.id),
  );
  const departmentIds = new Set(officers.map((officer) => officer.department_id));
  const departments = (departmentsResult.data ?? []).filter((department) =>
    departmentIds.has(department.id),
  );

  return {
    departments,
    officers,
    slots: (slotsResult.data ?? []).map((slot) => ({
      ...slot,
      department_id: slot.officer_profiles.department_id,
    })),
  };
}

async function getPatientAppointments(supabase, patientId) {
  const { data, error } = await supabase
    .from("appointments")
    .select(
      "id, reason_category, status, availability_slots!appointments_slot_id_fkey!inner(id, slot_start, slot_end), officer_profiles!appointments_officer_id_fkey(id, designation, room_label, departments(name))",
    )
    .eq("patient_id", patientId)
    .order("slot_start", {
      referencedTable: "availability_slots",
      ascending: false,
    })
    .limit(100);

  if (error) throw error;

  const now = new Date();
  const upcoming = (data ?? []).filter(
    (appointment) =>
      ["booked", "checked_in"].includes(appointment.status) &&
      new Date(appointment.availability_slots.slot_start) > now,
  );
  const past = (data ?? []).filter((appointment) => !upcoming.includes(appointment));
  const officerIds = [...new Set(upcoming.map((appointment) => appointment.officer_profiles?.id))];
  const availableSlotsResult = officerIds.length
    ? await supabase
        .from("availability_slots")
        .select("id, officer_id, slot_start, slot_end")
        .in("officer_id", officerIds)
        .eq("is_booked", false)
        .gte("slot_start", now.toISOString())
        .lt(
          "slot_start",
          new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString(),
        )
        .order("slot_start", { ascending: true })
        .limit(1000)
    : { data: [], error: null };

  return {
    upcoming: upcoming.map((appointment) => ({
      ...appointment,
      canManage: canChangeAppointment(appointment.availability_slots.slot_start),
      cutoffHours: APPOINTMENT_CHANGE_CUTOFF_HOURS,
      availableSlots: (availableSlotsResult.data ?? []).filter(
        (slot) =>
          slot.officer_id === appointment.officer_profiles?.id &&
          slot.id !== appointment.availability_slots?.id,
      ),
    })),
    past,
    rescheduleError: availableSlotsResult.error
      ? "Available appointment times could not be loaded."
      : "",
  };
}

export default async function PatientAppointmentsPage({ searchParams }) {
  await connection();
  const { session, profile, role } = await getCurrentUser();
  if (!session) redirect("/login");
  if (!profile || role !== "patient") forbidden();

  const params = await searchParams;
  const requestedTab = Array.isArray(params?.tab) ? params.tab[0] : params?.tab;
  const activeTab = appointmentTabs.some((tab) => tab.value === requestedTab)
    ? requestedTab
    : "book";
  const supabase = await createClient();
  let bookingOptions = null;
  let appointments = null;

  if (activeTab === "book") {
    bookingOptions = await getBookingOptions(supabase);
  } else {
    appointments = await getPatientAppointments(supabase, profile.id);
  }

  const selectedSlotId =
    typeof params?.slot === "string" &&
    bookingOptions?.slots.some((slot) => slot.id === params.slot)
      ? params.slot
      : "";

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-8">
      <header className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-7">
        <span className="grid size-11 place-items-center rounded-xl bg-primary-soft text-primary">
          <CalendarDays aria-hidden="true" size={20} />
        </span>
        <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
          Campus health services
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-text">
          Appointments
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-text">
          Book and manage campus health-service visits. Appointment information is for
          coordination only; clinical records are not collected here.
        </p>
      </header>

      <section className="rounded-2xl border border-border bg-white p-4 shadow-card sm:p-6">
        <AppointmentTabs activeTab={activeTab} />
        <div className="pt-6">
          {activeTab === "book" ? (
            bookingOptions?.slots.length ? (
              <BookingForm
                departments={bookingOptions.departments}
                officers={bookingOptions.officers}
                selectedSlotId={selectedSlotId}
                slots={bookingOptions.slots}
              />
            ) : (
              <EmptyState
                className="min-h-56"
                description="Medical officers have not published an available time in the next 14 days. Please check again later."
                icon={CalendarDays}
                title="No appointment times available"
              />
            )
          ) : activeTab === "upcoming" ? (
            <UpcomingAppointments
              appointments={appointments.upcoming}
              error={false}
              rescheduleError={appointments.rescheduleError}
            />
          ) : (
            <RecentVisits error={false} visits={appointments.past} />
          )}
        </div>
      </section>

      <Link
        className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-primary hover:bg-primary-soft"
        href="/patient"
      >
        Back to dashboard
      </Link>
    </div>
  );
}
