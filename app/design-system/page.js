import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  Check,
  Clock3,
  HeartHandshake,
  MapPin,
  Search,
  UsersRound,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/ui-custom/empty-state";
import { FloatingChip } from "@/components/ui-custom/floating-chip";
import { PageHeader } from "@/components/ui-custom/page-header";
import { SectionHeader } from "@/components/ui-custom/section-header";
import { StatCard } from "@/components/ui-custom/stat-card";
import { StatusChip } from "@/components/ui-custom/status-chip";

const colorTokens = [
  { name: "Background", token: "--background", value: "#F3FAF7" },
  { name: "Surface", token: "--surface", value: "#FFFFFF" },
  { name: "Border", token: "--border", value: "#E2EBE7" },
  { name: "Text", token: "--text", value: "#20332E" },
  { name: "Muted text", token: "--muted-text", value: "#71817B" },
  { name: "Primary", token: "--primary", value: "#1F9D74" },
  { name: "Primary soft", token: "--primary-soft", value: "#E6F5EF" },
  { name: "Danger", token: "--danger", value: "#D64545" },
  { name: "Warning", token: "--warning", value: "#E0A030" },
  { name: "Success", token: "--success", value: "#1F9D74" },
];

const appointmentStatuses = [
  "scheduled",
  "waiting",
  "in_consult",
  "done",
  "cancelled",
];
const responseStatuses = [
  "urgent",
  "acknowledged",
  "en_route",
  "on_scene",
  "resolved",
];

function TokenSwatch({ name, token, value }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3">
      <span
        className="size-10 shrink-0 rounded-lg border border-border/80"
        style={{ backgroundColor: `var(${token})` }}
        role="img"
        aria-label={`${name} color ${value}`}
      />
      <span className="min-w-0">
        <span className="block truncate text-xs font-semibold text-text">
          {name}
        </span>
        <span className="mt-1 block truncate font-mono text-xs text-muted-text">
          {value}
        </span>
      </span>
    </div>
  );
}

export default function DesignSystemPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-surface/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <a href="/design-system" className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-primary text-white">
              <HeartHandshake aria-hidden="true" size={19} strokeWidth={1.8} />
            </span>
            <span className="text-sm font-semibold tracking-tight text-text">
              CampusCare
            </span>
          </a>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs font-medium text-muted-text sm:inline">
              Design system
            </span>
            <Avatar className="size-9 border border-border">
              <AvatarFallback className="bg-primary-soft text-xs font-semibold text-primary">
                CC
              </AvatarFallback>
            </Avatar>
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-6xl px-5 pb-16 pt-9 sm:px-8 sm:pt-12">
        <PageHeader
          eyebrow="CampusCare · Foundations"
          title="A calmer rhythm for campus care."
          description="A practical interface system for coordinating appointments, campus service access and emergency response. Clear, warm, and focused on the next step."
          actions={
            <a
              href="#shared-components"
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-white transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:w-auto"
            >
              Explore components
              <ArrowUpRight aria-hidden="true" size={16} />
            </a>
          }
        />

        <section className="mt-10">
          <SectionHeader
            eyebrow="01 · Color"
            title="Quiet neutrals, one clear accent"
            description="Mint marks the primary path. Urgency colors remain reserved for time-sensitive response states."
          />
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
            {colorTokens.map((token) => (
              <TokenSwatch key={token.token} {...token} />
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#fdecec] px-3 py-2 text-xs font-semibold text-danger">
              <Activity aria-hidden="true" size={15} />
              Urgent response only
            </span>
            <span className="inline-flex items-center gap-2 rounded-full bg-[#fff4df] px-3 py-2 text-xs font-semibold text-[#9a650f]">
              <Clock3 aria-hidden="true" size={15} />
              Time-sensitive
            </span>
            <span className="inline-flex items-center gap-2 rounded-full bg-primary-soft px-3 py-2 text-xs font-semibold text-primary">
              <Check aria-hidden="true" size={15} />
              Confirmed
            </span>
            <span className="ml-auto text-xs text-muted-text">
              No gradients · no extra accent colors
            </span>
          </div>
        </section>

        <section className="mt-12">
          <SectionHeader
            eyebrow="02 · Shape & depth"
            title="Soft edges, gentle elevation"
            description="Rounded surfaces and restrained shadows keep each screen calm without obscuring hierarchy."
          />
          <div className="mt-5 grid gap-4 md:grid-cols-[1.2fr_0.8fr]">
            <Card className="rounded-2xl border-border bg-surface shadow-card">
              <CardContent className="flex flex-col justify-between gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
                <div>
                  <p className="text-xs font-semibold text-text">Card surface</p>
                  <p className="mt-2 text-xs text-muted-text">
                    Radius 16px · 1px soft border · shadow-card
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge className="rounded-full bg-primary-soft px-3 py-1 text-xs text-primary hover:bg-primary-soft">
                    Available
                  </Badge>
                  <Button
                    variant="outline"
                    className="h-9 rounded-xl border-border"
                  >
                    View details
                  </Button>
                </div>
              </CardContent>
            </Card>
            <div className="flex min-h-28 items-center rounded-2xl border border-border bg-surface p-5">
              <FloatingChip
                icon={CalendarDays}
                title="Next available"
                detail="Today · 2:30 PM · Health Centre"
              />
            </div>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
              <p className="text-xs font-semibold text-text">Shadow card</p>
              <p className="mt-2 text-xs text-muted-text">
                0 2px 10px · 5% warm green
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-5 shadow-float">
              <p className="text-xs font-semibold text-text">Shadow float</p>
              <p className="mt-2 text-xs text-muted-text">
                0 14px 36px · 13% warm green
              </p>
            </div>
          </div>
        </section>

        <section className="mt-12">
          <SectionHeader
            eyebrow="03 · Typography"
            title="Plus Jakarta Sans"
            description="Friendly and legible, with a compact type scale and strong contrast for quick scanning."
          />
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-border bg-surface p-5">
              <p className="text-xs font-semibold text-muted-text">Display · 36</p>
              <p className="mt-3 text-3xl font-semibold tracking-tight text-text">
                Campus health
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-5">
              <p className="text-xs font-semibold text-muted-text">Section · 20</p>
              <p className="mt-3 text-xl font-semibold text-text">
                Today&apos;s availability
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-5">
              <p className="text-xs font-semibold text-muted-text">Body · 14</p>
              <p className="mt-3 text-sm leading-6 text-muted-text">
                Clear service information helps everyone know what happens next.
              </p>
            </div>
          </div>
        </section>

        <section className="mt-12" id="shared-components">
          <SectionHeader
            eyebrow="04 · Shared components"
            title="At-a-glance service signals"
            description="Stat cards keep the label, value and short context together for quick, confident scanning."
          />
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard
              icon={UsersRound}
              label="People in today's queue"
              value="18"
              delta="+4 today"
              helperText="Across routine campus appointments"
            />
            <StatCard
              icon={CalendarDays}
              label="Appointments available"
              value="06"
              delta="2 this hour"
              helperText="Next opening at 2:30 PM"
            />
            <StatCard
              icon={Clock3}
              label="Typical wait"
              value="12 min"
              delta="On track"
              helperText="Updated from the live OPD queue"
            />
          </div>
        </section>

        <section className="mt-12">
          <SectionHeader
            eyebrow="05 · Status"
            title="One language across the journey"
            description="Appointment and response states are distinct at a glance and stay readable without color."
          />
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-border bg-surface p-5">
              <p className="text-xs font-semibold text-text">Appointments</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {appointmentStatuses.map((status) => (
                  <StatusChip key={status} status={status} />
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-5">
              <p className="text-xs font-semibold text-text">
                Emergency response
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {responseStatuses.map((status) => (
                  <StatusChip key={status} status={status} />
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="mt-12">
          <SectionHeader
            eyebrow="06 · Patterns"
            title="Helpful by default"
            description="Clear section titles, calm empty states, and approachable controls provide useful context even before data arrives."
          />
          <div className="mt-5 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
              <SectionHeader
                eyebrow="OPD desk"
                title="Today's service queue"
                description="A concise heading can orient a whole screen without adding visual weight."
                action={
                  <Button
                    variant="outline"
                    className="h-10 rounded-xl border-border"
                  >
                    View queue
                  </Button>
                }
              />
              <div className="mt-6 grid gap-3 sm:grid-cols-[1fr_auto]">
                <div className="space-y-2">
                  <Label htmlFor="design-search">Find a service</Label>
                  <div className="relative">
                    <Search
                      aria-hidden="true"
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-text"
                      size={16}
                    />
                    <Input
                      id="design-search"
                      className="h-11 rounded-xl border-border pl-9"
                      placeholder="Search services or buildings"
                    />
                  </div>
                </div>
                <div className="flex items-end">
                  <Button className="h-11 w-full rounded-xl sm:w-auto">
                    Search
                  </Button>
                </div>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-border pt-4 text-xs text-muted-text">
                <span className="inline-flex items-center gap-2">
                  <Clock3 aria-hidden="true" size={15} />
                  Mon-Sat · 9:00 AM-5:00 PM
                </span>
                <span className="inline-flex items-center gap-2">
                  <MapPin aria-hidden="true" size={15} />
                  Student Health Centre
                </span>
              </div>
            </div>
            <EmptyState
              icon={CalendarDays}
              title="No appointments to show"
              description="When a campus service is booked, its time and location will appear here."
              action={
                <Button
                  variant="outline"
                  className="h-10 rounded-xl border-border"
                >
                  Browse availability
                </Button>
              }
            />
          </div>
        </section>

        <footer className="mt-12 flex flex-col gap-2 border-t border-border pt-6 text-xs text-muted-text sm:flex-row sm:items-center sm:justify-between">
          <span>CampusCare · Service coordination, made clearer.</span>
          <span>Tokens and components · Version 1.0</span>
        </footer>
      </main>
    </div>
  );
}
