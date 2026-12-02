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
  MapPinned,
  MessageSquareText,
  Settings,
  ShieldCheck,
  Stethoscope,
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
          disabled: true,
        },
        { label: "OPD queue", href: "/patient/queue", icon: ClipboardList },
        {
          label: "Emergency help",
          href: "/emergency",
          icon: Ambulance,
          disabled: true,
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
          href: "/patient#support",
          icon: LifeBuoy,
          disabled: true,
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
        { label: "OPD queue", href: "/officer#queue", icon: ClipboardList },
      ],
    },
    {
      label: "OTHERS",
      items: [
        { label: "Patient records", href: "/officer#patients", icon: Users },
        { label: "Notifications", href: "/notifications", icon: Bell },
      ],
    },
    {
      label: "SUPPORT",
      items: [{ label: "Help & support", href: "/officer#support", icon: LifeBuoy }],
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
        { label: "Campus locations", href: "/desk#locations", icon: MapPinned },
        { label: "Notifications", href: "/notifications", icon: Bell },
      ],
    },
    {
      label: "SUPPORT",
      items: [{ label: "Help & support", href: "/desk#support", icon: LifeBuoy }],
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
        { label: "Campus locations", href: "/responder#locations", icon: MapPinned },
        { label: "Activity log", href: "/responder#activity", icon: Activity },
        { label: "Notifications", href: "/notifications", icon: Bell },
      ],
    },
    {
      label: "SUPPORT",
      items: [{ label: "Response guidelines", href: "/responder#support", icon: LifeBuoy }],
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
      ],
    },
    {
      label: "OTHERS",
      items: [
        { label: "People & roles", href: "/admin#people", icon: Users },
        { label: "Security", href: "/admin#security", icon: ShieldCheck },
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
        { label: "Settings", href: "/admin#settings", icon: Settings },
      ],
    },
    {
      label: "SUPPORT",
      items: [{ label: "Help & support", href: "/admin#support", icon: LifeBuoy }],
    },
  ],
};
