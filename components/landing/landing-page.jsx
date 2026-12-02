import Link from "next/link";
import {
  Activity,
  ArrowRight,
  CalendarDays,
  Check,
  ClipboardList,
  HeartHandshake,
  MapPin,
  Radio,
  ShieldCheck,
  Stethoscope,
  UsersRound,
} from "lucide-react";
import { LandingNavigation } from "@/components/landing/landing-navigation";

const services = [
  {
    title: "Appointment Management",
    description:
      "See when campus medical officers are available and keep appointment details in one place.",
    icon: CalendarDays,
    features: [
      "View medical officer availability",
      "Book campus health appointments",
      "Manage appointment status",
    ],
  },
  {
    title: "OPD Queue Management",
    description:
      "Follow your place in the campus OPD queue and check progress before you arrive.",
    icon: ClipboardList,
    features: [
      "Access queue tokens",
      "View queue progress",
      "Reduce unnecessary waiting",
    ],
  },
  {
    title: "Emergency Coordination",
    description:
      "Help campus teams coordinate incident reports, responder assignments, and updates.",
    icon: Radio,
    features: [
      "Raise campus emergency incidents",
      "Coordinate responder assignments",
      "Track acknowledgement and resolution",
    ],
  },
];

const steps = [
  {
    number: "01",
    title: "Access CampusCare",
    description:
      "Sign in with your account to reach the campus services available to you.",
    icon: UsersRound,
  },
  {
    number: "02",
    title: "Choose a service",
    description:
      "Start an appointment, check the OPD queue, or raise a coordination request.",
    icon: HeartHandshake,
  },
  {
    number: "03",
    title: "Follow each update",
    description:
      "Keep track of appointment status, queue progress, or emergency response steps.",
    icon: Activity,
  },
];

const roles = [
  {
    title: "Patients",
    description:
      "Access campus services and follow personal appointments or queue updates.",
    icon: UsersRound,
  },
  {
    title: "Medical Officers",
    description:
      "Coordinate availability and scheduled campus health appointments.",
    icon: Stethoscope,
  },
  {
    title: "OPD Desk",
    description:
      "Support queue flow and keep service updates organized for visitors.",
    icon: ClipboardList,
  },
  {
    title: "Emergency Responders",
    description:
      "Receive incident assignments and record acknowledgement and resolution.",
    icon: Radio,
  },
];

function SectionHeading({
  id,
  eyebrow,
  title,
  description,
  centered = false,
}) {
  return (
    <div className={centered ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
        {eyebrow}
      </p>
      <h2
        className="mt-3 text-2xl font-semibold tracking-tight text-text sm:text-3xl"
        id={id}
      >
        {title}
      </h2>
      <p className="mt-3 text-sm leading-6 text-muted-text sm:text-base sm:leading-7">
        {description}
      </p>
    </div>
  );
}

function ServiceCard({ title, description, icon: Icon, features }) {
  return (
    <article className="flex h-full flex-col rounded-2xl border border-border bg-white p-6 shadow-card sm:p-7">
      <span className="grid size-12 place-items-center rounded-2xl bg-primary-soft text-primary">
        <Icon aria-hidden="true" size={23} strokeWidth={1.8} />
      </span>
      <h3 className="mt-5 text-lg font-semibold tracking-tight text-text">
        {title}
      </h3>
      <p className="mt-2 text-sm leading-6 text-muted-text">{description}</p>
      <ul className="mt-5 space-y-3 border-t border-border pt-5">
        {features.map((feature) => (
          <li
            className="flex items-start gap-2.5 text-sm leading-5 text-text"
            key={feature}
          >
            <Check
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-primary"
              size={16}
              strokeWidth={2.2}
            />
            <span>{feature}</span>
          </li>
        ))}
      </ul>
    </article>
  );
}

function RoleCard({ title, description, icon: Icon }) {
  return (
    <article className="rounded-2xl border border-border bg-white p-5 shadow-card">
      <span className="grid size-11 place-items-center rounded-xl bg-primary-soft text-primary">
        <Icon aria-hidden="true" size={21} strokeWidth={1.8} />
      </span>
      <h3 className="mt-4 text-base font-semibold text-text">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-muted-text">{description}</p>
    </article>
  );
}

function CampusCoordinationIllustration() {
  return (
    <div className="relative mx-auto w-full max-w-xl">
      <div
        aria-hidden="true"
        className="absolute -right-7 -top-8 size-36 rounded-full bg-[#E6F5EF]"
      />
      <div
        aria-hidden="true"
        className="absolute -bottom-8 -left-7 size-28 rounded-full border border-[#CBE8DC]"
      />
      <div className="relative rounded-[2rem] border border-border bg-white p-4 shadow-float sm:p-6">
        <div className="flex items-center justify-between gap-3 px-1 pb-4">
          <div>
            <p className="text-sm font-semibold text-text">
              Campus services, connected
            </p>
            <p className="mt-1 text-xs text-muted-text">
              One clear place to coordinate
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary-soft px-3 py-2 text-[11px] font-semibold text-primary">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-primary"
            />
            CampusCare
          </span>
        </div>

        <div className="rounded-2xl bg-background p-4 sm:p-5">
          <div className="flex items-center gap-3 rounded-xl border border-border bg-white p-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-white">
              <HeartHandshake
                aria-hidden="true"
                size={23}
                strokeWidth={1.8}
              />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-text">
                A shared starting point
              </p>
              <p className="mt-1 text-xs leading-5 text-muted-text">
                Connect people with campus service teams.
              </p>
            </div>
          </div>

          <div className="ml-9 h-5 border-l border-dashed border-primary/50" />

          <div className="grid gap-2.5 sm:grid-cols-3">
            {[
              { label: "Appointments", icon: CalendarDays },
              { label: "OPD queue", icon: ClipboardList },
              { label: "Response", icon: Radio },
            ].map(({ label, icon: Icon }) => (
              <div
                className="flex min-h-16 items-center gap-2.5 rounded-xl border border-border bg-white px-3 py-3"
                key={label}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary">
                  <Icon aria-hidden="true" size={18} strokeWidth={1.8} />
                </span>
                <span className="text-xs font-semibold leading-4 text-text">
                  {label}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-xs text-muted-text">
          <span className="inline-flex items-center gap-1.5">
            <MapPin aria-hidden="true" className="text-primary" size={14} />
            Campus-wide coordination
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck aria-hidden="true" className="text-primary" size={14} />
            Protected role workspaces
          </span>
        </div>
      </div>
    </div>
  );
}

function SiteFooter() {
  return (
    <footer className="border-t border-border bg-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-9 sm:px-8 md:grid-cols-[1fr_auto] md:items-center">
        <div>
          <Link
            className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            href="/"
          >
            <span className="grid size-9 place-items-center rounded-xl bg-primary text-white">
              <HeartHandshake
                aria-hidden="true"
                size={19}
                strokeWidth={1.8}
              />
            </span>
            <span className="text-sm font-bold text-text">CampusCare</span>
          </Link>
          <p className="mt-3 max-w-md text-sm leading-6 text-muted-text">
            Campus health services, appointments, queues, and response teams —
            coordinated in one place.
          </p>
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
          <nav aria-label="Footer navigation">
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
              {[
                { label: "Home", href: "#home" },
                { label: "Services", href: "#services" },
                { label: "How It Works", href: "#how-it-works" },
                { label: "About", href: "#about" },
              ].map(({ label, href }) => (
                <li key={href}>
                  <a
                    className="text-xs font-medium text-muted-text hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    href={href}
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <p className="text-xs text-muted-text">
            CampusCare · Campus health coordination
          </p>
        </div>
      </div>
    </footer>
  );
}

export function LandingPage() {
  return (
    <div className="min-h-screen overflow-hidden bg-background">
      <LandingNavigation />

      <main>
        <section
          aria-labelledby="hero-title"
          className="mx-auto grid max-w-7xl items-center gap-12 px-5 pb-16 pt-14 sm:px-8 sm:pb-20 sm:pt-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:pb-24 lg:pt-24"
          id="home"
        >
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#CBE8DC] bg-white px-3.5 py-2 text-xs font-semibold text-primary">
              <HeartHandshake aria-hidden="true" size={15} />
              Campus health, made easier to navigate
            </span>
            <h1
              className="mt-6 text-4xl font-semibold leading-[1.12] tracking-tight text-text sm:text-5xl lg:text-[3.5rem]"
              id="hero-title"
            >
              Campus healthcare, connected and accessible.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-muted-text sm:text-lg sm:leading-8">
              CampusCare simplifies access to campus health services by
              coordinating appointments, OPD queues, and emergency response
              through one unified platform.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-white shadow-card transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none"
                href="/register"
              >
                Get Started
                <ArrowRight aria-hidden="true" size={17} />
              </Link>
              <a
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-border bg-white px-6 text-sm font-semibold text-text transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none"
                href="#services"
              >
                Explore Services
              </a>
              <Link
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#b52e35] px-6 text-sm font-bold text-white transition-colors hover:bg-[#98262c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b52e35] focus-visible:ring-offset-2 motion-reduce:transition-none"
                href="/emergency"
              >
                Report emergency
              </Link>
            </div>
            <p className="mt-5 text-xs leading-5 text-muted-text">
              A coordination platform for campus services, not a medical
              diagnosis or treatment service.
            </p>
          </div>

          <CampusCoordinationIllustration />
        </section>

        <section
          aria-labelledby="services-title"
          className="border-y border-border bg-white py-16 sm:py-20"
          id="services"
        >
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <SectionHeading
              centered
              description="Find the right campus service and stay informed about what happens next."
              eyebrow="Campus services"
              id="services-title"
              title="Support for the moments that matter"
            />
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {services.map((service) => (
                <ServiceCard key={service.title} {...service} />
              ))}
            </div>
            <p className="mt-6 text-center text-xs leading-5 text-muted-text">
              CampusCare coordinates access and communication. It does not
              provide diagnosis or treatment.
            </p>
          </div>
        </section>

        <section
          aria-labelledby="how-title"
          className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20"
          id="how-it-works"
        >
          <SectionHeading
            centered
            description="A straightforward path from finding a service to following its updates."
            eyebrow="How it works"
            id="how-title"
            title="Three steps to stay in the loop"
          />
          <ol className="mt-10 grid gap-4 md:grid-cols-3">
            {steps.map(({ number, title, description, icon: Icon }) => (
              <li
                className="rounded-2xl border border-border bg-white p-6 shadow-card sm:p-7"
                key={number}
              >
                <div className="flex items-center justify-between">
                  <span className="grid size-11 place-items-center rounded-xl bg-primary-soft text-primary">
                    <Icon aria-hidden="true" size={21} strokeWidth={1.8} />
                  </span>
                  <span className="text-xs font-bold tracking-[0.14em] text-primary">
                    STEP {number}
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-semibold text-text">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-muted-text">
                  {description}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section
          aria-labelledby="roles-title"
          className="border-y border-border bg-white py-16 sm:py-20"
          id="roles"
        >
          <div className="mx-auto grid max-w-7xl gap-10 px-5 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:gap-16">
            <div>
              <SectionHeading
                description="People see the tools and information needed for their part in campus service coordination."
                eyebrow="Designed for campus teams"
                id="roles-title"
                title="A dedicated workspace for each role"
              />
              <p className="mt-5 inline-flex items-start gap-2.5 rounded-xl bg-primary-soft px-4 py-3 text-sm leading-6 text-text">
                <ShieldCheck
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 text-primary"
                  size={18}
                />
                Each role accesses its own protected workspace. New accounts
                start with patient access.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {roles.map((role) => (
                <RoleCard key={role.title} {...role} />
              ))}
            </div>
          </div>
        </section>

        <section
          aria-labelledby="about-title"
          className="mx-auto grid max-w-7xl gap-8 px-5 py-16 sm:px-8 sm:py-20 md:grid-cols-[1fr_0.8fr] md:items-center"
          id="about"
        >
          <div>
            <SectionHeading
              description="CampusCare brings routine campus health access and emergency coordination into one clear experience. The goal is to make services easier to find, updates easier to follow, and handoffs easier to coordinate."
              eyebrow="About CampusCare"
              id="about-title"
              title="Better coordination starts with clearer communication"
            />
          </div>
          <div className="rounded-2xl border border-[#CBE8DC] bg-primary-soft p-6 sm:p-8">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
              Built around coordination
            </p>
            <p className="mt-3 text-lg font-semibold leading-7 tracking-tight text-text">
              One shared platform for accessing services and seeing what happens
              next.
            </p>
            <div className="mt-5 flex items-center gap-2 text-sm font-medium text-text">
              <Check aria-hidden="true" className="text-primary" size={17} />
              Accessible service information
            </div>
            <div className="mt-3 flex items-center gap-2 text-sm font-medium text-text">
              <Check aria-hidden="true" className="text-primary" size={17} />
              Clear updates across campus teams
            </div>
          </div>
        </section>

        <section className="px-5 pb-16 sm:px-8 sm:pb-20">
          <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 rounded-3xl bg-[#1B7257] px-6 py-9 text-white sm:px-10 sm:py-11 md:flex-row md:items-center">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-white/80">
                Your campus services, in sync
              </p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
                Make your next campus health step simpler.
              </h2>
              <p className="mt-3 text-sm leading-6 text-white/85">
                Create an account to access the campus coordination tools
                available to you.
              </p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Link
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-[#1B7257] transition-colors hover:bg-[#F3FAF7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#1B7257] motion-reduce:transition-none"
                href="/register"
              >
                Create Account
                <ArrowRight aria-hidden="true" size={17} />
              </Link>
              <Link
                className="inline-flex h-12 items-center justify-center rounded-xl border border-white/50 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white motion-reduce:transition-none"
                href="/login"
              >
                Sign In
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
