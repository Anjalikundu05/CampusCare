export default function Loading() {
  return (
    <div aria-busy="true" className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-6">
      <div className="h-32 animate-pulse rounded-2xl border border-border bg-white" />
      <div className="h-10 w-64 animate-pulse rounded-xl bg-white" />
      <div className="h-48 animate-pulse rounded-2xl border border-border bg-white" />
    </div>
  );
}
