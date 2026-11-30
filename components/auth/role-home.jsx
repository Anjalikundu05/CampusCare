import { SignOutButton } from "@/components/auth/sign-out-button";

const roleLabels = {
  patient: "Patient",
  medical_officer: "Medical officer",
  opd_desk: "OPD desk",
  responder: "Responder",
  admin: "Administrator",
};

export function RoleHome({ children, profile, role }) {
  return (
    <main className="min-h-screen bg-background">
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight text-text">
              CampusCare
            </p>
            <p className="mt-1 text-xs text-muted-text">
              {roleLabels[role]} workspace
            </p>
          </div>
          <div className="flex min-w-0 items-center gap-3">
            {role === "patient" ? (
              <p className="max-w-28 truncate text-right text-xs font-medium text-text sm:max-w-40">
                {profile.full_name}
              </p>
            ) : null}
            <SignOutButton />
          </div>
        </div>
      </header>
      <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
        {role === "patient" ? null : (
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
            Welcome, {profile.full_name}
          </p>
        )}
        {children}
      </section>
    </main>
  );
}
