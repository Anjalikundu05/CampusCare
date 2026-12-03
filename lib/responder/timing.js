export function getAcknowledgementCountdown(startedAt, timeoutSeconds, now) {
  if (!startedAt || !Number.isFinite(timeoutSeconds) || timeoutSeconds <= 0) {
    return null;
  }

  const elapsedSeconds = Math.max(
    0,
    Math.floor((now - new Date(startedAt).getTime()) / 1000),
  );
  const remainingSeconds = Math.max(0, timeoutSeconds - elapsedSeconds);

  return {
    elapsedSeconds,
    remainingSeconds,
    overdueSeconds: Math.max(0, elapsedSeconds - timeoutSeconds),
    remainingPercent: Math.max(
      0,
      Math.min(100, (remainingSeconds / timeoutSeconds) * 100),
    ),
  };
}

export function getResponseTimeStats(incidents) {
  const durations = incidents
    .filter((incident) => incident.reported_at && incident.resolved_at)
    .map((incident) =>
      Math.max(
        0,
        Math.floor(
          (new Date(incident.resolved_at).getTime() -
            new Date(incident.reported_at).getTime()) /
            1000,
        ),
      ),
    );

  if (!durations.length) {
    return {
      count: 0,
      averageSeconds: null,
      fastestSeconds: null,
      slowestSeconds: null,
    };
  }

  const totalSeconds = durations.reduce((total, duration) => total + duration, 0);

  return {
    count: durations.length,
    averageSeconds: Math.round(totalSeconds / durations.length),
    fastestSeconds: Math.min(...durations),
    slowestSeconds: Math.max(...durations),
  };
}

export function formatDuration(seconds) {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const remainingSeconds = safeSeconds % 60;

  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${remainingSeconds}s`;
  return `${remainingSeconds}s`;
}

export function formatCountdown(seconds) {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}
