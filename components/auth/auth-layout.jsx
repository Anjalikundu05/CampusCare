import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  ShieldCheck,
} from "lucide-react";
import { FloatingChip } from "@/components/ui-custom/floating-chip";

export function AuthLayout({ eyebrow, title, description, children, footer }) {
  return (
    <main className="min-h-screen bg-[#f3faf7] px-4 py-6 sm:px-8 sm:py-10">
      <div className="mx-auto grid min-h-[calc(100vh-3rem)] max-w-6xl overflow-hidden rounded-[2rem] border border-[#e2ebe7] bg-white shadow-[0_20px_70px_rgba(34,73,58,0.08)] lg:min-h-[min(760px,calc(100vh-5rem))] lg:grid-cols-[0.92fr_1.08fr]">
        <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#eff8f4] p-10 lg:flex xl:p-14">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-32 -top-32 size-96 rounded-full border border-[#dcefe6]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-20 size-72 rounded-full border border-[#dcefe6]"
          />
          <Link
            className="relative z-10 inline-flex w-fit items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1f9d74]"
            href="/"
          >
            <span className="grid size-11 place-items-center rounded-2xl bg-[#1f9d74] text-white">
              <Activity aria-hidden="true" size={22} strokeWidth={2} />
            </span>
            <span className="text-lg font-bold tracking-tight text-[#20332e]">
              CampusCare
            </span>
          </Link>

          <div className="relative z-10 max-w-md py-10">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#1f9d74]">
              Campus health, connected
            </p>
            <h2 className="mt-5 text-4xl font-semibold leading-[1.14] tracking-[-0.045em] text-[#20332e]">
              Care coordination that keeps campus moving.
            </h2>
            <p className="mt-5 text-sm leading-7 text-[#64756e]">
              Find campus health services, keep track of appointments, and
              coordinate a timely response when help is needed.
            </p>
            <FloatingChip
              className="mt-7"
              detail="Today, 2:30 PM"
              icon={CalendarDays}
              title="Next available"
            />
            <div className="mt-4 flex items-start gap-3 rounded-2xl border border-[#dfece6] bg-white/80 p-4">
              <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-[#e6f5ef] text-[#1f9d74]">
                <ShieldCheck aria-hidden="true" size={18} />
              </span>
              <p className="text-xs leading-5 text-[#64756e]">
                Your campus role and access are verified securely with
                CampusCare.
              </p>
            </div>
          </div>

          <div className="relative z-10 flex items-center justify-between border-t border-[#dce9e3] pt-5 text-xs text-[#71817b]">
            <span>Campus services, in sync</span>
            <span className="inline-flex items-center gap-1">
              Secure access
              <ArrowUpRight aria-hidden="true" size={14} />
            </span>
          </div>
        </aside>

        <section className="flex min-w-0 flex-col px-5 py-7 sm:px-10 sm:py-10 lg:px-14 lg:py-12">
          <Link
            className="inline-flex w-fit items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1f9d74] lg:hidden"
            href="/"
          >
            <span className="grid size-10 place-items-center rounded-xl bg-[#1f9d74] text-white">
              <Activity aria-hidden="true" size={20} strokeWidth={2} />
            </span>
            <span className="text-base font-bold tracking-tight text-[#20332e]">
              CampusCare
            </span>
          </Link>

          <div className="my-auto w-full max-w-md self-center py-9 sm:py-12">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#1f9d74]">
              {eyebrow}
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-[#20332e] sm:text-[2.1rem]">
              {title}
            </h1>
            <p className="mt-3 text-sm leading-6 text-[#71817b]">
              {description}
            </p>
            <div className="mt-8">{children}</div>
            {footer ? (
              <div className="mt-7 border-t border-[#e6eeea] pt-5 text-center text-sm text-[#71817b]">
                {footer}
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </main>
  );
}
