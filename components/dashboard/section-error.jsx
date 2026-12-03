import { CircleAlert } from "lucide-react";

export function DashboardSectionError({ children }) {
  return (
    <div
      className="flex items-start gap-3 rounded-2xl border border-[#f0d7d7] bg-[#fffafa] p-5"
      role="alert"
    >
      <CircleAlert
        aria-hidden="true"
        className="mt-0.5 shrink-0 text-danger"
        size={18}
      />
      <p className="text-sm leading-6 text-text">{children}</p>
    </div>
  );
}
