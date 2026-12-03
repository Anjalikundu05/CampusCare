export default function Loading() {
  return (
    <div aria-busy="true" className="mx-auto max-w-3xl space-y-4">
      <div className="h-12 w-48 animate-pulse rounded-xl bg-white" />
      <div className="h-[34rem] animate-pulse rounded-2xl bg-[#2f2929]" />
    </div>
  );
}
