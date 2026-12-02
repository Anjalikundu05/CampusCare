export default function Loading() {
  return (
    <div aria-busy="true" className="space-y-5">
      <div className="h-36 animate-pulse rounded-2xl border border-border bg-white" />
      <div className="h-32 animate-pulse rounded-2xl border border-border bg-white" />
    </div>
  );
}
