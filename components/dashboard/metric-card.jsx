export function DashboardMetric({ icon: Icon, label, value, helper, tone = "mint" }) {
  const iconClass =
    tone === "urgent"
      ? "bg-[#fff0ef] text-danger"
      : tone === "amber"
        ? "bg-[#fff4df] text-[#805500]"
        : "bg-primary-soft text-primary";

  return (
    <article className="rounded-2xl border border-border bg-white p-4 shadow-card sm:p-5">
      <span className={`grid size-10 place-items-center rounded-xl ${iconClass}`}>
        <Icon aria-hidden="true" size={18} strokeWidth={1.8} />
      </span>
      <p className="mt-4 text-xs font-medium text-muted-text">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-text">
        {value}
      </p>
      <p className="mt-1 text-[11px] leading-5 text-muted-text">{helper}</p>
    </article>
  );
}
