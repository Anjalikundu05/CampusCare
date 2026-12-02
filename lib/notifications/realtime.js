export function subscribeToUnreadCount({
  supabase,
  userId,
  onCount,
  onChange,
  onError,
}) {
  let active = true;
  let latestRequest = 0;

  const refresh = async () => {
    const requestId = ++latestRequest;
    const { count, error } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .is("read_at", null);

    if (!active || requestId !== latestRequest) return;
    if (error) {
      onError(error);
      return;
    }

    onError(null);
    onCount(count ?? 0);
    if (onChange) onChange();
  };

  const channel = supabase
    .channel(`notifications-${userId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "notifications",
        filter: `user_id=eq.${userId}`,
      },
      refresh,
    )
    .subscribe((status) => {
      if (!active) return;
      if (status === "SUBSCRIBED") refresh();
      if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) {
        onError(new Error("Notification updates are unavailable."));
      }
    });

  return () => {
    active = false;
    supabase.removeChannel(channel);
  };
}
