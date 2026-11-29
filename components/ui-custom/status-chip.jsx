import { cn } from "@/lib/utils";

const statusLabels = {
  scheduled: "Scheduled",
  waiting: "Waiting",
  in_consult: "In consult",
  done: "Done",
  cancelled: "Cancelled",
  urgent: "Urgent",
  acknowledged: "Acknowledged",
  en_route: "En route",
  on_scene: "On scene",
  resolved: "Resolved",
};

const statusStyles = {
  scheduled: "bg-[#edf2f0] text-[#52655e]",
  waiting: "bg-[#fff4df] text-[#9a650f]",
  in_consult: "bg-primary-soft text-primary",
  done: "bg-primary-soft text-primary",
  cancelled: "bg-[#f1eeee] text-[#786c6c]",
  urgent: "bg-[#fdecec] text-danger",
  acknowledged: "bg-[#edf2f0] text-[#52655e]",
  en_route: "bg-[#fff4df] text-[#9a650f]",
  on_scene: "bg-primary-soft text-primary",
  resolved: "bg-primary-soft text-primary",
};

export function StatusChip({ status, className }) {
  const label = statusLabels[status];

  if (!label) {
    throw new Error(`Unknown status chip variant: ${status}`);
  }

  return (
    <span
      className={cn(
        "inline-flex min-h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold",
        statusStyles[status],
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {label}
    </span>
  );
}
