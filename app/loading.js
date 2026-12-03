export default function Loading() {
  return (
    <main aria-busy="true" className="min-h-screen bg-[#f3faf7] px-4 py-8">
      <div className="mx-auto max-w-6xl animate-pulse space-y-5">
        <div className="h-10 w-48 rounded-xl bg-white" />
        <div className="h-64 rounded-2xl border border-[#e2ebe7] bg-white" />
      </div>
    </main>
  );
}
