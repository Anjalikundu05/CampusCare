import { z } from "zod";

export const escalationIncidentTypes = [
  "medical",
  "injury",
  "fire_related",
  "other",
];

export const escalationTargetRoles = ["responder", "admin"];

const escalationRuleSchema = z
  .object({
    level: z.coerce.number().int().min(1),
    ack_timeout_seconds: z.coerce.number().int().min(30).max(900),
    escalate_to_role: z.enum(escalationTargetRoles),
  })
  .strict();

export const escalationRulesFormSchema = z
  .object({
    incidentType: z.enum(escalationIncidentTypes).nullable(),
    rules: z.array(escalationRuleSchema).min(1, "Add at least one escalation level."),
  })
  .superRefine(({ rules }, context) => {
    rules.forEach((rule, index) => {
      if (rule.level !== index + 1) {
        context.addIssue({
          code: "custom",
          path: ["rules", index, "level"],
          message: "Escalation levels must be consecutive and start at level 1.",
        });
      }
    });
  });
