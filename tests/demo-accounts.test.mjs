import assert from "node:assert/strict";
import test from "node:test";
import demoAccounts from "../lib/demo-accounts.js";
import { incidentSimulationSchema } from "../lib/incidents/report-validation.js";

test("demo page exposes one seeded login for each supported role", () => {
  const { DEMO_ACCOUNTS, DEMO_PASSWORDS_BY_ROLE } = demoAccounts;
  const expectedRoles = [
    "patient",
    "medical_officer",
    "opd_desk",
    "responder",
    "admin",
  ];

  assert.deepEqual(
    DEMO_ACCOUNTS.map(({ role }) => role),
    expectedRoles,
  );
  assert.equal(new Set(DEMO_ACCOUNTS.map(({ email }) => email)).size, 5);
  for (const account of DEMO_ACCOUNTS) {
    assert.equal(account.password, DEMO_PASSWORDS_BY_ROLE[account.role]);
    assert.match(account.email, /^[a-z]+\d{2}@campuscare\.test$/);
  }
});

test("incident simulation accepts only a UUID idempotency key", () => {
  const key = "226f6418-b006-47f3-821f-cfcd91564e83";

  assert.equal(incidentSimulationSchema.safeParse({ submissionKey: key }).success, true);
  assert.equal(
    incidentSimulationSchema.safeParse({ submissionKey: "not-a-uuid" }).success,
    false,
  );
});
