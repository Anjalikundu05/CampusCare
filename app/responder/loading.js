export default function Loading() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div className="h-24 animate-pulse rounded-2xl bg-[#2f2929]" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div className="h-32 animate-pulse rounded-2xl bg-white" key={item} />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-2xl bg-[#2f2929]" />
    </div>
  );
}
