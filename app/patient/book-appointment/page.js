import { redirect } from "next/navigation";

export default function BookAppointmentPage() {
  redirect("/patient/appointments?tab=book");
}
