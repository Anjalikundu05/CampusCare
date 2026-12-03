export default function OfficerScheduleLoading() {
  return (
    <div aria-busy="true" className="space-y-6 pb-8">
      <div className="h-24 animate-pulse rounded-2xl bg-white" />
      <div className="h-80 animate-pulse rounded-2xl bg-white" />
      <div className="h-[34rem] animate-pulse rounded-2xl bg-white" />
    </div>
  );
}
