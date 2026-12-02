export default function EscalationRulesLoading() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div className="h-28 animate-pulse rounded-2xl border border-border bg-white" />
      <div className="grid gap-5 xl:grid-cols-2">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            className="h-64 animate-pulse rounded-2xl border border-border bg-white"
            key={index}
          />
        ))}
      </div>
    </div>
  );
}
