export default function Loading() {
  return (
    <div aria-busy="true" className="mx-auto max-w-3xl space-y-5">
      <div className="h-12 w-48 animate-pulse rounded-xl bg-white" />
      <div className="h-44 animate-pulse rounded-2xl bg-white" />
      <div className="h-72 animate-pulse rounded-2xl bg-white" />
    </div>
  );
}
