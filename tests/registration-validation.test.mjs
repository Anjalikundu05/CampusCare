import assert from "node:assert/strict";
import test from "node:test";

const { createRegistrationSchema } = await import(
  "../lib/auth/validation.js"
);

const validRegistration = {
  fullName: "Ananya Sharma",
  collegeEmail: "ananya@campus.edu.in",
  collegeId: "BTECH-2026-143",
  phone: "+91 98765 43210",
  departmentOrHostel: "Computer Science",
  password: "CampusCare1",
};

test("unrestricted email registration accepts any syntactically valid email", () => {
  const schema = createRegistrationSchema();
  const result = schema.safeParse({
    ...validRegistration,
    collegeEmail: "ananya@gmail.com",
  });

  assert.equal(result.success, true);
});

test("empty email domain configuration accepts any syntactically valid email", () => {
  const schema = createRegistrationSchema("  ");
  const result = schema.safeParse(validRegistration);

  assert.equal(result.success, true);
});

test("restricted email registration accepts the configured domain", () => {
  const schema = createRegistrationSchema("@campus.edu.in");
  const result = schema.safeParse(validRegistration);

  assert.equal(result.success, true);
});

test("restricted email registration rejects a different domain", () => {
  const schema = createRegistrationSchema("campus.edu.in");
  const result = schema.safeParse({
    ...validRegistration,
    collegeEmail: "ananya@gmail.com",
  });

  assert.equal(result.success, false);
  assert.equal(
    result.error.issues.some((issue) =>
      issue.message.includes("@campus.edu.in"),
    ),
    true,
  );
});

test("configured campus domain keeps demo account emails valid", () => {
  const schema = createRegistrationSchema("campus.edu.in");
  const result = schema.safeParse({
    ...validRegistration,
    collegeEmail: "patient01@campuscare.test",
  });

  assert.equal(result.success, true);
});
