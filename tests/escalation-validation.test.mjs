import assert from "node:assert/strict";
import test from "node:test";

const { escalationRulesFormSchema } = await import(
  "../lib/admin/escalation-validation.js"
);

const validRules = {
  incidentType: null,
  rules: [
    {
      level: 1,
      ack_timeout_seconds: "60",
      escalate_to_role: "responder",
    },
    {
      level: 2,
      ack_timeout_seconds: "120",
      escalate_to_role: "admin",
    },
  ],
};

test("escalation rules accept consecutive levels and supported target roles", () => {
  const result = escalationRulesFormSchema.safeParse(validRules);

  assert.equal(result.success, true);
  assert.equal(result.data.rules[0].ack_timeout_seconds, 60);
});

test("escalation rules reject timeouts outside 30 seconds to 15 minutes", () => {
  for (const timeout of ["29", "901"]) {
    const result = escalationRulesFormSchema.safeParse({
      ...validRules,
      rules: [{ ...validRules.rules[0], ack_timeout_seconds: timeout }],
    });

    assert.equal(result.success, false);
  }
});

test("escalation rules reject gaps, unsupported roles, and an empty configuration", () => {
  assert.equal(
    escalationRulesFormSchema.safeParse({
      ...validRules,
      rules: [{ ...validRules.rules[0], level: 2 }],
    }).success,
    false,
  );
  assert.equal(
    escalationRulesFormSchema.safeParse({
      ...validRules,
      rules: [{ ...validRules.rules[0], escalate_to_role: "patient" }],
    }).success,
    false,
  );
  assert.equal(
    escalationRulesFormSchema.safeParse({
      ...validRules,
      rules: [],
    }).success,
    false,
  );
});
