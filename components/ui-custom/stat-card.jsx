import { cn } from "@/lib/utils";

export function StatCard({
  icon: Icon,
  label,
  value,
  delta,
  helperText,
  trend = "positive",
}) {
  return (
    <article className="rounded-2xl border border-border bg-surface p-5 shadow-card">
      <div className="flex items-start justify-between gap-4">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
          <Icon aria-hidden="true" size={19} strokeWidth={1.8} />
        </div>
        <span
          className={cn(
            "rounded-full px-2.5 py-1 text-xs font-semibold",
            trend === "positive"
              ? "bg-primary-soft text-primary"
              : "bg-[#fff4df] text-warning",
          )}
        >
          {delta}
        </span>
      </div>
      <div className="mt-5 text-xs font-medium text-muted-text">{label}</div>
      <div className="mt-1 text-3xl font-semibold tracking-tight text-text">
        {value}
      </div>
      <p className="mt-2 text-xs leading-5 text-muted-text">{helperText}</p>
    </article>
  );
}
