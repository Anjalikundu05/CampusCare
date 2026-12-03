import { Suspense } from "react";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { connection } from "next/server";
import { forbidden, redirect } from "next/navigation";
import { ArrowLeft, LifeBuoy, MapPin, ShieldAlert } from "lucide-react";
import { EmptyState } from "@/components/ui-custom/empty-state";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import { EmergencyReportForm } from "./report-form";

function getVerifiedEmergencyPhone() {
  const configured = process.env.NEXT_PUBLIC_VERIFIED_CAMPUS_EMERGENCY_PHONE?.trim();
  if (!configured) return null;

  const telephone = configured.replace(/[^\d+]/g, "");
  if (!/^\+?\d{3,15}$/.test(telephone)) return null;

  return { display: configured, href: `tel:${telephone}` };
}

async function EmergencyReportContent() {
  await connection();
  const { session, profile, role } = await getCurrentUser();
  if (!session) redirect("/login");
  if (!profile || role !== "patient") forbidden();

  const supabase = await createClient();
  const { data: locations, error } = await supabase
    .from("campus_locations")
    .select("id, name, zone")
    .order("zone", { ascending: true })
    .order("name", { ascending: true });

  if (error) throw error;

  const emergencyPhone = getVerifiedEmergencyPhone();

  return (
    <main className="mx-auto max-w-3xl bg-white pb-10 text-[#211d1d]">
      <div className="sticky top-0 z-20 border-b-2 border-[#7b2525] bg-[#fff1f1] px-4 py-4 shadow-sm sm:rounded-2xl sm:px-6">
        <div className="flex items-start gap-3">
          <ShieldAlert aria-hidden="true" className="mt-0.5 shrink-0 text-[#9a2626]" size={22} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-extrabold leading-5 text-[#511818]">
              If life-threatening, also call the campus emergency number
            </p>
            {emergencyPhone ? (
              <a
                className="mt-2 inline-flex min-h-12 items-center rounded-lg border-2 border-[#7b2525] bg-white px-4 text-lg font-extrabold text-[#7b2525] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#211d1d]"
                href={emergencyPhone.href}
              >
                {emergencyPhone.display}
              </a>
            ) : (
              <p className="mt-1 text-sm font-semibold leading-5 text-[#511818]">
                A verified campus number is not configured. Follow official campus emergency procedures or contact local emergency services.
              </p>
            )}
          </div>
          <LifeBuoy aria-hidden="true" className="hidden shrink-0 text-[#7b2525] sm:block" size={20} />
        </div>
      </div>

      <Link
        className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[#302a2a] hover:bg-[#f5f2f2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#211d1d]"
        href="/patient"
      >
        <ArrowLeft aria-hidden="true" size={18} />
        Back to dashboard
      </Link>

      <section className="mt-2 rounded-2xl border border-[#b8adad] bg-white p-5 shadow-sm sm:p-8">
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#d64545] text-white">
            <ShieldAlert aria-hidden="true" size={23} />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#7b2525]">
              Campus response coordination
            </p>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#211d1d]">
              Request emergency assistance
            </h1>
            <p className="mt-2 text-sm leading-6 text-[#4c4444]">
              Select what happened and the nearest campus location. The on-duty response team will receive your alert.
            </p>
          </div>
        </div>

        {!locations?.length ? (
          <div className="mt-6">
            <EmptyState
              className="border-[#b8adad] bg-[#f7f5f5] [&_h3]:text-[#211d1d] [&_p]:text-[#4c4444]"
              description="No campus locations are configured. Follow official campus emergency procedures for urgent help."
              icon={MapPin}
              title="Campus location list unavailable"
            />
          </div>
        ) : (
          <div className="mt-6">
            <EmergencyReportForm
              locations={locations}
              submissionKey={randomUUID()}
            />
          </div>
        )}
      </section>
    </main>
  );
}

function EmergencyReportLoading() {
  return (
    <div aria-busy="true" className="mx-auto max-w-3xl space-y-4">
      <div className="h-24 animate-pulse rounded-2xl bg-[#fff1f1]" />
      <div className="h-96 animate-pulse rounded-2xl border border-[#b8adad] bg-white" />
    </div>
  );
}

export default function EmergencyReportPage() {
  return (
    <Suspense fallback={<EmergencyReportLoading />}>
      <EmergencyReportContent />
    </Suspense>
  );
}
