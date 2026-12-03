"use server";

import { revalidatePath } from "next/cache";
import { forbidden, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import {
  cancelPatientIncidentSchema,
  incidentReportSchema,
} from "@/lib/incidents/report-validation";
import { createClient } from "@/lib/supabase/server";

export async function reportIncidentAction(_previousState, formData) {
  const parsed = incidentReportSchema.safeParse({
    submissionKey: formData.get("submissionKey"),
    type: formData.get("incidentType"),
    locationId: formData.get("locationId"),
    locationNote: formData.get("locationNote"),
    shortNote: formData.get("shortNote"),
    latitude: formData.get("latitude"),
    longitude: formData.get("longitude"),
  });
  if (!parsed.success) {
    const noteTooLong = parsed.error.issues.some(
      (issue) =>
        ["locationNote", "shortNote"].includes(issue.path[0]) &&
        issue.code === "too_big",
    );
    return {
      error: noteTooLong
        ? "Each note must be 200 characters or fewer."
        : "Check the incident type, campus location, and GPS details.",
    };
  }

  const { session, profile, role } = await getCurrentUser();
  if (!session) return { error: "Your session has ended. Sign in again." };
  if (!profile || role !== "patient") forbidden();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("report_patient_incident", {
    p_type: parsed.data.type,
    p_location_id: parsed.data.locationId,
    p_location_note: parsed.data.locationNote,
    p_short_note: parsed.data.shortNote,
    p_latitude: parsed.data.latitude,
    p_longitude: parsed.data.longitude,
    p_submission_key: parsed.data.submissionKey,
  });

  if (error) {
    console.error("[CampusCare patient] Incident report failed", {
      code: error.code,
      message: error.message,
    });
    const message = error.message ?? "";
    return {
      error: message.includes("Open incident limit reached")
        ? "You already have the maximum number of open reports. Check your response status or contact campus staff."
        : "Your report could not be submitted. Please try again or contact campus staff directly.",
    };
  }

  const incident = Array.isArray(data) ? data[0] : data;
  if (!incident?.incident_id) {
    console.error("[CampusCare patient] Incident report returned no incident identifier");
    return { error: "Your report could not be confirmed. Please check your dashboard before retrying." };
  }

  revalidatePath("/patient");
  revalidatePath("/responder");
  revalidatePath("/admin");
  redirect(`/emergency/${incident.incident_id}`);
}

export async function cancelPatientIncidentAction(_previousState, formData) {
  const parsed = cancelPatientIncidentSchema.safeParse({
    incidentId: formData.get("incidentId"),
  });
  if (!parsed.success) {
    return { error: "This incident could not be identified. Refresh and try again." };
  }
  const incidentId = parsed.data.incidentId;

  const { session, profile, role } = await getCurrentUser();
  if (!session) return { error: "Your session has ended. Sign in again." };
  if (!profile || role !== "patient") forbidden();

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_patient_incident", {
    p_incident_id: incidentId,
  });

  if (error) {
    console.error("[CampusCare patient] False-alarm cancellation failed", {
      code: error.code,
      message: error.message,
    });
    return {
      error: error.message?.includes("no longer eligible")
        ? "This report can no longer be cancelled because a responder has started handling it."
        : "The report could not be cancelled. Refresh to check its current status.",
    };
  }

  revalidatePath(`/emergency/${incidentId}`);
  revalidatePath("/patient");
  revalidatePath("/responder");
  revalidatePath("/admin");
  return { success: "The report was cancelled as a false alarm." };
}
