"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import { escalationRulesFormSchema } from "@/lib/admin/escalation-validation";

export async function saveEscalationRules(previousState, formData) {
  const rawIncidentType = formData.get("incident_type");
  const rawRules = formData.get("rules_json");
  let rules;

  try {
    rules = JSON.parse(rawRules);
  } catch {
    return {
      status: "error",
      message: "The submitted escalation rules could not be read.",
    };
  }

  const result = escalationRulesFormSchema.safeParse({
    incidentType: rawIncidentType === "all" ? null : rawIncidentType,
    rules,
  });

  if (!result.success) {
    return {
      status: "error",
      message: result.error.issues[0]?.message ?? "Check the escalation rules and try again.",
    };
  }

  const { role } = await getCurrentUser();
  if (role !== "admin") {
    return {
      status: "error",
      message: "Administrator access is required to manage escalation rules.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_escalation_rules", {
    p_incident_type: result.data.incidentType,
    p_rules: result.data.rules.map(({ ack_timeout_seconds, escalate_to_role }) => ({
      ack_timeout_seconds,
      escalate_to_role,
    })),
  });

  if (error) {
    console.error("[CampusCare escalation rules] Save failed", {
      code: error.code,
      message: error.message,
    });
    return {
      status: "error",
      message: "The rules could not be saved. Check your access and try again.",
    };
  }

  revalidatePath("/admin/escalation-rules");
  return {
    status: "success",
    message: "Escalation rules saved.",
  };
}
