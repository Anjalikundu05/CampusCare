import Link from "next/link";
import { AuthLayout } from "@/components/auth/auth-layout";
import { RegistrationForm } from "@/components/auth/auth-forms";

export const metadata = {
  title: "Create an account | CampusCare",
  description: "Register for campus health-service coordination.",
};

export default function RegisterPage() {
  return (
    <AuthLayout
      description="Use your campus details to create a secure student or staff account."
      eyebrow="Campus access"
      title="Create your account"
      footer={
        <>
          Already registered?{" "}
          <Link
            className="font-semibold text-[#1f9d74] hover:text-[#187f5e]"
            href="/login"
          >
            Sign in
          </Link>
        </>
      }
    >
      <RegistrationForm />
    </AuthLayout>
  );
}
