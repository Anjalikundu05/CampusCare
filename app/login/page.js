import Link from "next/link";
import { Suspense } from "react";
import { AuthLayout } from "@/components/auth/auth-layout";
import { LoginForm } from "@/components/auth/auth-forms";

export const metadata = {
  title: "Sign in | CampusCare",
  description: "Sign in to your CampusCare account.",
};

async function LoginContent({ searchParams }) {
  const params = await searchParams;
  const callbackError =
    params?.error === "callback" || params?.error === "profile"
      ? params.error
      : null;

  return <LoginForm callbackError={callbackError} />;
}

export default function LoginPage({ searchParams }) {
  return (
    <AuthLayout
      description="Sign in to manage campus appointments and service updates."
      eyebrow="Welcome back"
      title="Sign in to CampusCare"
      footer={
        <>
          New to CampusCare?{" "}
          <Link
            className="font-semibold text-[#1f9d74] hover:text-[#187f5e]"
            href="/register"
          >
            Create an account
          </Link>
          {" · "}
          <Link
            className="font-semibold text-[#1f9d74] hover:text-[#187f5e]"
            href="/demo"
          >
            Try a demo account
          </Link>
        </>
      }
    >
      <Suspense fallback={<LoginForm />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </AuthLayout>
  );
}
