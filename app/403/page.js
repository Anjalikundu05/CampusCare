import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export default function ForbiddenPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f3faf7] px-4">
      <section className="w-full max-w-lg rounded-2xl border border-[#e2ebe7] bg-white p-6 text-center shadow-card">
        <span className="mx-auto grid size-12 place-items-center rounded-xl bg-[#f3faf7] text-[#1f9d74]">
          <ShieldAlert aria-hidden="true" size={22} />
        </span>
        <p className="mt-4 text-xs font-bold uppercase tracking-[0.16em] text-[#1f9d74]">
          403
        </p>
        <h1 className="mt-2 text-xl font-bold text-[#20332e]">
          You don&apos;t have access to this workspace
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#71817b]">
          Your account cannot open this page. Contact a campus administrator if
          you believe you should have access.
        </p>
        <Link
          className="mt-5 inline-flex min-h-12 items-center justify-center rounded-xl bg-[#1f9d74] px-5 text-sm font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#20332e]"
          href="/"
        >
          Go to CampusCare
        </Link>
      </section>
    </main>
  );
}
