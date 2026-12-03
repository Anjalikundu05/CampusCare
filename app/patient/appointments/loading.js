export default function PatientAppointmentsLoading() {
  return (
    <div aria-busy="true" className="mx-auto max-w-5xl space-y-6 pb-8">
      <div className="h-44 animate-pulse rounded-2xl border border-border bg-white" />
      <div className="h-96 animate-pulse rounded-2xl border border-border bg-white" />
    </div>
  );
}
