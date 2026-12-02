import assert from "node:assert/strict";
import test from "node:test";

import {
  notificationTypes,
  validateNotificationInput,
} from "../lib/notifications/validation.js";
import { subscribeToUnreadCount } from "../lib/notifications/realtime.js";
import {
  formatSimulatedSmsRecord,
  maskSimulatedSmsRecipient,
} from "../lib/sms-validation.js";

const userId = "a7fd7e63-12d1-47d8-a995-e60ab7d0ac01";

test("notification input accepts only approved, privacy-safe event copy", () => {
  assert.deepEqual(
    validateNotificationInput(
      userId,
      "appointment_booked",
      "Appointment booked",
      "Your campus health-service appointment is confirmed.",
      "/patient?appointment=1#appointment-1",
    ),
    {
      userId,
      type: "appointment_booked",
      title: "Appointment booked",
      body: "Your campus health-service appointment is confirmed.",
      link: "/patient?appointment=1#appointment-1",
    },
  );

  assert.throws(
    () =>
      validateNotificationInput(
        userId,
        "incident_reported",
        "Incident assigned",
        "Patient reports a private medical issue.",
        "/emergency/incident-id",
      ),
    /approved privacy-safe/,
  );
});

test("notification input rejects invalid owners, unsupported types, and external links", () => {
  for (const [invalidUser, type, link] of [
    ["not-a-uuid", "appointment_booked", "/patient"],
    [userId, "unknown_type", "/patient"],
    [userId, "appointment_booked", "https://example.invalid"],
    [userId, "appointment_booked", "//example.invalid"],
  ]) {
    assert.throws(() =>
      validateNotificationInput(
        invalidUser,
        type,
        "Appointment booked",
        "Your campus health-service appointment is confirmed.",
        link,
      ),
    );
  }

  assert.ok(notificationTypes.includes("appointment_reminder"));
  assert.ok(notificationTypes.includes("queue_near"));
});

test("Realtime changes refresh the user-scoped unread count", async () => {
  const state = { count: 2, changeHandler: null, statusHandler: null };
  const channel = {
    on(event, filter, handler) {
      state.filter = filter;
      state.changeHandler = handler;
      return this;
    },
    subscribe(handler) {
      state.statusHandler = handler;
      return this;
    },
  };
  const supabase = {
    from(table) {
      assert.equal(table, "notifications");
      return {
        select() {
          return this;
        },
        eq(column, value) {
          assert.equal(column, "user_id");
          assert.equal(value, userId);
          return this;
        },
        is(column, value) {
          assert.equal(column, "read_at");
          assert.equal(value, null);
          return this;
        },
        then(resolve) {
          resolve({ count: state.count, error: null });
        },
      };
    },
    channel(name) {
      assert.equal(name, `notifications-${userId}`);
      return channel;
    },
    removeChannel(value) {
      assert.equal(value, channel);
      state.removed = true;
    },
  };
  const counts = [];
  const errors = [];
  const stop = subscribeToUnreadCount({
    supabase,
    userId,
    onCount: (count) => counts.push(count),
    onError: (error) => errors.push(error),
  });

  assert.equal(state.filter.filter, `user_id=eq.${userId}`);
  state.statusHandler("SUBSCRIBED");
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(counts, [2]);

  state.count = 1;
  state.changeHandler();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(counts, [2, 1]);
  assert.deepEqual(errors, [null, null]);

  stop();
  assert.equal(state.removed, true);
});

test("simulated SMS records are explicitly labelled and validated", () => {
  assert.equal(maskSimulatedSmsRecipient("+919876543210"), "***3210");

  assert.deepEqual(
    formatSimulatedSmsRecord({
      recipientUserId: userId,
      phone: "+919876543210",
      message: "Campus coordination test message.",
    }),
    {
      recipient_user_id: userId,
      destination_phone: "+919876543210",
      message: "Campus coordination test message.",
      label: "Simulated SMS",
    },
  );

  assert.throws(
    () =>
      formatSimulatedSmsRecord({
        recipientUserId: userId,
        phone: " ",
        message: "   ",
      }),
    /invalid/,
  );
});
