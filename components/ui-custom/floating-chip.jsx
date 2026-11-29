import { cn } from "@/lib/utils";

export function FloatingChip({ icon: Icon, title, detail, className }) {
  return (
    <div
      className={cn(
        "inline-flex max-w-full items-center gap-3 rounded-2xl border border-border/80 bg-white px-4 py-3 shadow-float",
        className,
      )}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
        <Icon aria-hidden="true" size={19} strokeWidth={1.8} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs font-semibold text-text">
          {title}
        </span>
        <span className="mt-1 block truncate text-xs text-muted-text">
          {detail}
        </span>
      </span>
    </div>
  );
}
