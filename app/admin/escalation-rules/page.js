import { Suspense } from "react";
import { connection } from "next/server";
import { AlertCircle, Clock3 } from "lucide-react";
import { RulesEditor } from "./rules-editor";
import { createClient } from "@/lib/supabase/server";
import { escalationIncidentTypes } from "@/lib/admin/escalation-validation";
import Loading from "../loading";

const incidentTypeLabels = {
  medical: "Medical support",
  injury: "Injury",
  fire_related: "Fire-related incident",
  other: "Other campus incident",
};

const ruleGroups = [
  {
    incidentType: null,
    label: "Default — all incident types",
    description: "Used when an incident type has no matching rule at that level.",
  },
  ...escalationIncidentTypes.map((incidentType) => ({
    incidentType,
    label: incidentTypeLabels[incidentType],
    description: "Overrides the default rule for this incident type.",
  })),
];

async function EscalationRulesContent() {
  await connection();
  const supabase = await createClient();
  const { data: rules, error } = await supabase
    .from("escalation_rules")
    .select("id, incident_type, level, ack_timeout_seconds, escalate_to_role")
    .order("incident_type", { ascending: true })
    .order("level", { ascending: true });

  if (error) {
    throw error;
  }

  const configuredRules = rules ?? [];
  const groupedRules = ruleGroups.map((group) => ({
    group,
    initialRules: configuredRules.filter(
      (rule) => rule.incident_type === group.incidentType,
    ),
  }));

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
            <AlertCircle aria-hidden="true" size={21} />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-text">
              Automatic incident escalation
            </h2>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-text">
              Configure how long each level waits for acknowledgement and who
              receives the incident next. Levels must remain consecutive, and
              each timeout must be between 30 seconds and 15 minutes.
            </p>
            <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-muted-text">
              <Clock3 aria-hidden="true" className="mt-0.5 shrink-0" size={15} />
              The processor checks every 30 seconds. Acknowledged, resolved,
              cancelled, or otherwise ineligible incidents are not escalated.
            </p>
          </div>
        </div>
      </section>

      {configuredRules.length === 0 ? (
        <p className="rounded-xl border border-border bg-white px-4 py-3 text-sm leading-6 text-muted-text">
          No escalation rules are configured yet. Add a first level to the
          default group or create an incident-specific route.
        </p>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-2">
        {groupedRules.map(({ group, initialRules }) => {
          const rulesKey = initialRules
            .map(
              (rule) =>
                `${rule.level}:${rule.ack_timeout_seconds}:${rule.escalate_to_role}`,
            )
            .join(",");

          return (
            <RulesEditor
              group={group}
              initialRules={initialRules}
              key={`${group.incidentType ?? "default"}-${rulesKey}`}
            />
          );
        })}
      </div>
    </div>
  );
}

export default function EscalationRulesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <EscalationRulesContent />
    </Suspense>
  );
}
