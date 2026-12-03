import Link from "next/link";
import demoAccountData from "@/lib/demo-accounts";
import { DemoLoginOptions } from "@/components/auth/demo-login-options";

export const metadata = {
  title: "CampusCare demo",
  description: "Explore CampusCare using seeded demo accounts for each role.",
};

export default function DemoPage() {
  return (
    <main className="min-h-screen bg-[#f3faf7] px-4 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <Link
              className="inline-flex min-h-11 items-center rounded-lg text-sm font-bold text-[#1f9d74] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1f9d74]"
              href="/"
            >
              CampusCare
            </Link>
            <p className="mt-5 text-xs font-bold uppercase tracking-[0.16em] text-[#1f9d74]">
              Local demonstration
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#20332e] sm:text-4xl">
              Choose a demo role
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[#64756e]">
              Each option signs in through CampusCare authentication and opens
              that account&apos;s role-based workspace.
            </p>
          </div>
          <Link
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#dce7e2] bg-white px-4 text-sm font-semibold text-[#32443e] hover:bg-[#f7faf8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f9d74]"
            href="/login"
          >
            Use a different account
          </Link>
        </header>

        <section aria-labelledby="demo-roles-heading" className="mt-8">
          <h2 className="sr-only" id="demo-roles-heading">
            Demo accounts by role
          </h2>
          <DemoLoginOptions accounts={demoAccountData.DEMO_ACCOUNTS} />
        </section>

        <p className="mt-6 rounded-xl border border-[#dce7e2] bg-white px-4 py-3 text-sm leading-6 text-[#53645e]">
          These shared credentials are for the local demo only. Do not enter
          personal information or use these accounts in production.
        </p>
      </div>
    </main>
  );
}
