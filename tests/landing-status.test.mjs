import assert from "node:assert/strict";
import test from "node:test";

import {
  countOnDutyResponders,
  summarizeAvailability,
  summarizeQueue,
} from "../lib/landing/status-utils.js";

test("queue status uses today's queue rows and measured check-in-to-call waits", () => {
  const summary = summarizeQueue([
    {
      token_number: 14,
      status: "called",
      checked_in_at: "2026-12-03T08:00:00.000Z",
      called_at: "2026-12-03T08:06:00.000Z",
    },
    {
      token_number: 15,
      status: "waiting",
      checked_in_at: "2026-12-03T08:04:00.000Z",
      called_at: null,
    },
    {
      token_number: 13,
      status: "done",
      checked_in_at: "2026-12-03T07:30:00.000Z",
      called_at: "2026-12-03T07:40:00.000Z",
    },
  ]);

  assert.deepEqual(summary, {
    state: "ready",
    waitingCount: 1,
    servingTokens: [14],
    averageWaitMinutes: 8,
  });
});

test("queue status does not invent an average or claim an active queue", () => {
  assert.deepEqual(
    summarizeQueue([
      {
        token_number: 7,
        status: "done",
        checked_in_at: null,
        called_at: null,
      },
    ]),
    {
      state: "empty",
      waitingCount: 0,
      servingTokens: [],
      averageWaitMinutes: null,
    },
  );
});

test("availability preview deduplicates officers and counts currently open slots", () => {
  const summary = summarizeAvailability(
    [
      {
        officer_id: "officer-1",
        slot_start: "2026-12-03T07:50:00.000Z",
        slot_end: "2026-12-03T08:30:00.000Z",
        officer_profiles: {
          designation: "Medical Officer",
          room_label: "Health Centre 1",
          departments: { name: "General Medicine" },
        },
      },
      {
        officer_id: "officer-1",
        slot_start: "2026-12-03T09:00:00.000Z",
        slot_end: "2026-12-03T09:30:00.000Z",
        officer_profiles: {
          designation: "Medical Officer",
          room_label: "Health Centre 1",
          departments: { name: "General Medicine" },
        },
      },
      {
        officer_id: "officer-2",
        slot_start: "2026-12-03T10:00:00.000Z",
        slot_end: "2026-12-03T10:30:00.000Z",
        officer_profiles: {
          designation: "Dental Officer",
          room_label: "Clinic 2",
          departments: { name: "Dental" },
        },
      },
    ],
    "2026-12-03T08:00:00.000Z",
  );

  assert.deepEqual(summary, {
    availableNowCount: 1,
    officers: [
      {
        department: "General Medicine",
        designation: "Medical Officer",
        room: "Health Centre 1",
        slotStart: null,
      },
      {
        department: "Dental",
        designation: "Dental Officer",
        room: "Clinic 2",
        slotStart: "2026-12-03T10:00:00.000Z",
      },
    ],
  });
});

test("on-duty responder summary counts unique responders only", () => {
  assert.equal(
    countOnDutyResponders([
      { responder_id: "responder-1" },
      { responder_id: "responder-1" },
      { responder_id: "responder-2" },
      { responder_id: null },
    ]),
    2,
  );
});
