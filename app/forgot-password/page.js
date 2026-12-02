import Link from "next/link";
import { AuthLayout } from "@/components/auth/auth-layout";
import { ForgotPasswordForm } from "@/components/auth/auth-forms";

export const metadata = {
  title: "Reset your password | CampusCare",
  description: "Request a secure CampusCare password-reset link.",
};

export default function ForgotPasswordPage() {
  return (
    <AuthLayout
      description="Enter the email address linked to your campus account. We’ll send a reset link if it matches an account."
      eyebrow="Account recovery"
      title="Forgot your password?"
      footer={
        <>
          Remembered it?{" "}
          <Link
            className="font-semibold text-[#1f9d74] hover:text-[#187f5e]"
            href="/login"
          >
            Back to sign in
          </Link>
        </>
      }
    >
      <ForgotPasswordForm />
    </AuthLayout>
  );
}
