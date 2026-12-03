import { z } from "zod";

const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters.")
  .regex(/[a-z]/, "Include a lowercase letter.")
  .regex(/[A-Z]/, "Include an uppercase letter.")
  .regex(/[0-9]/, "Include a number.");

function normalizeEmailDomain(value) {
  const domain = value?.trim().replace(/^@/, "").toLowerCase();
  return domain || null;
}

export function createRegistrationSchema(allowedEmailDomain) {
  const domain = normalizeEmailDomain(allowedEmailDomain);

  return z.object({
    fullName: z.string().trim().min(2, "Enter your full name.").max(100),
    collegeEmail: z
      .string()
      .trim()
      .email("Enter a valid college email.")
      .max(320, "Email must be 320 characters or fewer.")
      .refine(
        (email) =>
          !domain ||
          email.toLowerCase().endsWith(`@${domain}`) ||
          email.toLowerCase().endsWith("@campuscare.test"),
        {
          message: domain
            ? `Use your @${domain} college email.`
            : undefined,
        },
      ),
    collegeId: z.string().trim().min(1, "Enter your college ID.").max(64),
    phone: z
      .string()
      .trim()
      .refine(
        (phone) =>
          /^(?:\+91)?[6-9]\d{9}$/.test(phone.replace(/[\s-]/g, "")),
        "Enter a valid 10-digit Indian mobile number.",
      ),
    departmentOrHostel: z
      .string()
      .trim()
      .min(2, "Enter your department or hostel.")
      .max(120),
    password: passwordSchema,
  });
}

export const registrationSchema = createRegistrationSchema(
  process.env.NEXT_PUBLIC_ALLOWED_EMAIL_DOMAIN,
);

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Enter a valid email address.")
    .max(320, "Email must be 320 characters or fewer."),
  password: z.string().min(1, "Enter your password."),
});

export const emailSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Enter a valid email address.")
    .max(320, "Email must be 320 characters or fewer."),
});

export const newPasswordSchema = z.object({
  password: passwordSchema,
});

export function getFieldErrors(error) {
  return error.issues.reduce((errors, issue) => {
    const field = issue.path[0];
    if (field && !errors[field]) {
      errors[field] = issue.message;
    }
    return errors;
  }, {});
}
