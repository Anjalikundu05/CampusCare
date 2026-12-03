import {
  Activity,
  Ambulance,
  Bell,
  CalendarDays,
  ClipboardList,
  FileText,
  HeartPulse,
  LayoutDashboard,
  LifeBuoy,
  MessageSquareText,
  ShieldCheck,
  Users,
} from "lucide-react";

export const navigationByRole = {
  patient: [
    {
      label: "MAIN",
      items: [{ label: "Dashboard", href: "/patient", icon: LayoutDashboard }],
    },
    {
      label: "APPLICATIONS",
      items: [
        {
          label: "Appointments",
          href: "/patient/appointments",
          icon: CalendarDays,
        },
        { label: "OPD queue", href: "/patient/queue", icon: ClipboardList },
        {
          label: "Emergency help",
          href: "/emergency",
          icon: Ambulance,
        },
      ],
    },
    {
      label: "OTHERS",
      items: [{ label: "Notifications", href: "/notifications", icon: Bell }],
    },
    {
      label: "SUPPORT",
      items: [
        {
          label: "Campus health services",
          href: "/patient#availability",
          icon: LifeBuoy,
        },
      ],
    },
  ],
  medical_officer: [
    {
      label: "MAIN",
      items: [{ label: "Dashboard", href: "/officer", icon: LayoutDashboard }],
    },
    {
      label: "APPLICATIONS",
      items: [
        { label: "Appointments", href: "/officer#appointments", icon: CalendarDays },
        { label: "Live queue", href: "/officer/queue", icon: ClipboardList },
        { label: "Availability", href: "/officer/schedule", icon: ClipboardList },
      ],
    },
    {
      label: "OTHERS",
      items: [
        { label: "Patient appointments", href: "/officer#appointments", icon: Users },
        { label: "Notifications", href: "/notifications", icon: Bell },
      ],
    },
  ],
  opd_desk: [
    {
      label: "MAIN",
      items: [{ label: "Dashboard", href: "/desk", icon: LayoutDashboard }],
    },
    {
      label: "APPLICATIONS",
      items: [
        { label: "Live OPD queue", href: "/desk#queue", icon: ClipboardList },
        { label: "Appointments", href: "/desk#appointments", icon: CalendarDays },
      ],
    },
    {
      label: "OTHERS",
      items: [
        { label: "Check-in", href: "/desk#appointments", icon: CalendarDays },
        { label: "Notifications", href: "/notifications", icon: Bell },
      ],
    },
  ],
  responder: [
    {
      label: "MAIN",
      items: [{ label: "Dashboard", href: "/responder", icon: LayoutDashboard }],
    },
    {
      label: "APPLICATIONS",
      items: [{ label: "Incidents", href: "/responder#incidents", icon: Ambulance }],
    },
    {
      label: "OTHERS",
      items: [
        { label: "Duty status", href: "/responder#support", icon: ShieldCheck },
        { label: "Activity log", href: "/responder#activity", icon: Activity },
        { label: "Notifications", href: "/notifications", icon: Bell },
      ],
    },
  ],
  admin: [
    {
      label: "MAIN",
      items: [{ label: "Dashboard", href: "/admin", icon: LayoutDashboard }],
    },
    {
      label: "APPLICATIONS",
      items: [
        { label: "Service overview", href: "/admin#services", icon: HeartPulse },
        { label: "Incident reports", href: "/admin#incidents", icon: FileText },
        { label: "Users", href: "/admin/users", icon: Users },
        { label: "Responder roster", href: "/admin/roster", icon: CalendarDays },
        { label: "Departments", href: "/admin/departments", icon: ClipboardList },
        { label: "Campus locations", href: "/admin/locations", icon: LifeBuoy },
        { label: "Audit log", href: "/admin/audit", icon: ShieldCheck },
      ],
    },
    {
      label: "OTHERS",
      items: [
        { label: "People & roles", href: "/admin#people", icon: Users },
        { label: "Audit activity", href: "/admin#activity", icon: ShieldCheck },
        {
          label: "Escalation rules",
          href: "/admin/escalation-rules",
          icon: ShieldCheck,
        },
        {
          label: "Simulated SMS log",
          href: "/admin/simulated-sms",
          icon: MessageSquareText,
        },
        { label: "Notifications", href: "/notifications", icon: Bell },
      ],
    },
  ],
};
