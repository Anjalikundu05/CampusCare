import assert from "node:assert/strict";
import test from "node:test";

const {
  formatCountdown,
  formatDuration,
  getAcknowledgementCountdown,
  getResponseTimeStats,
} = await import("../lib/responder/timing.js");

test("acknowledgement countdown tracks remaining and overdue time", () => {
  const startedAt = "2026-12-03T00:00:00.000Z";
  const startedAtMs = new Date(startedAt).getTime();

  assert.deepEqual(
    getAcknowledgementCountdown(startedAt, 120, startedAtMs + 45_000),
    {
      elapsedSeconds: 45,
      remainingSeconds: 75,
      overdueSeconds: 0,
      remainingPercent: 62.5,
    },
  );
  assert.deepEqual(
    getAcknowledgementCountdown(startedAt, 120, startedAtMs + 125_000),
    {
      elapsedSeconds: 125,
      remainingSeconds: 0,
      overdueSeconds: 5,
      remainingPercent: 0,
    },
  );
  assert.equal(getAcknowledgementCountdown(startedAt, null, startedAtMs), null);
});

test("response-time statistics use report-to-resolution durations", () => {
  const stats = getResponseTimeStats([
    {
      reported_at: "2026-12-03T00:00:00.000Z",
      resolved_at: "2026-12-03T00:02:00.000Z",
    },
    {
      reported_at: "2026-12-03T00:00:00.000Z",
      resolved_at: "2026-12-03T00:04:00.000Z",
    },
    {
      reported_at: "2026-12-03T00:00:00.000Z",
      resolved_at: null,
    },
  ]);

  assert.deepEqual(stats, {
    count: 2,
    averageSeconds: 180,
    fastestSeconds: 120,
    slowestSeconds: 240,
  });
  assert.deepEqual(getResponseTimeStats([]), {
    count: 0,
    averageSeconds: null,
    fastestSeconds: null,
    slowestSeconds: null,
  });
});

test("live duration labels update with second precision below an hour", () => {
  assert.equal(formatDuration(125), "2m 5s");
  assert.equal(formatDuration(3600), "1h 0m");
  assert.equal(formatCountdown(75), "01:15");
});
