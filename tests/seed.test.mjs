import assert from "node:assert/strict";
import test from "node:test";
import seed from "../scripts/seed.js";

const { buildSeedAccounts, buildSeedManifest, validateSeedTarget } = seed;

test("seed manifest contains the required role and workflow data", () => {
  const now = new Date("2026-12-03T02:00:00.000Z");
  const manifest = buildSeedManifest(now);
  const roleCounts = Object.fromEntries(
    ["patient", "medical_officer", "opd_desk", "responder", "admin"].map(
      (role) => [
        role,
        manifest.accounts.filter((account) => account.role === role).length,
      ],
    ),
  );

  assert.deepEqual(roleCounts, {
    patient: 40,
    medical_officer: 8,
    opd_desk: 3,
    responder: 3,
    admin: 3,
  });
  assert.equal(manifest.accounts.filter((account) => account.isDemo).length, 15);
  assert.equal(manifest.locations.length, 30);
  assert.equal(manifest.officerProfiles.length, 8);
  assert.equal(manifest.responderDuty.length, 75);
  assert.equal(manifest.appointments.length, 71);
  assert.ok(manifest.queueEntries.length > 0);
  assert.equal(manifest.incidents.length, 60);
  assert.ok(manifest.incidents.some((incident) => incident.status === "escalated"));
  assert.ok(manifest.incidentEvents.length > manifest.incidents.length);

  const campusDate = (value) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(value);
  const today = campusDate(now);
  const scheduledDays = new Set(
    manifest.availabilitySlots
      .filter((slot) => {
        const slotDate = campusDate(new Date(slot.slot_start));
        const daysFromToday =
          (Date.parse(`${slotDate}T00:00:00Z`) -
            Date.parse(`${today}T00:00:00Z`)) /
          (24 * 60 * 60 * 1000);
        return daysFromToday >= 0 && daysFromToday <= 14;
      })
      .map((slot) => campusDate(new Date(slot.slot_start))),
  );
  assert.equal(scheduledDays.size, 15);
  assert.equal(
    manifest.availabilitySlots.filter((slot) => {
      const slotDate = campusDate(new Date(slot.slot_start));
      const daysFromToday =
        (Date.parse(`${slotDate}T00:00:00Z`) -
          Date.parse(`${today}T00:00:00Z`)) /
        (24 * 60 * 60 * 1000);
      return daysFromToday >= 0 && daysFromToday <= 14;
    }).length,
    8 * 15 * 2,
  );
  assert.equal(
    manifest.appointments.filter(
      (appointment) =>
        campusDate(
          new Date(
            manifest.availabilitySlots.find(
              (slot) => slot.id === appointment.slot_id,
            ).slot_start,
          ),
        ) === today,
    ).length,
    8,
  );
  assert.ok(manifest.queueEntries.some((entry) => entry.queue_date === today));
});

test("seed identifiers and dated records are stable for a rerun on the same day", () => {
  const now = new Date("2026-12-03T02:00:00.000Z");
  const first = buildSeedManifest(now);
  const second = buildSeedManifest(now);

  for (const collection of [
    "accounts",
    "locations",
    "officerProfiles",
    "responderDuty",
    "availabilitySlots",
    "appointments",
    "queueEntries",
    "incidents",
    "incidentEvents",
  ]) {
    assert.deepEqual(
      first[collection].map((record) => record.id),
      second[collection].map((record) => record.id),
      `${collection} identifiers should be stable`,
    );
  }
  assert.deepEqual(first.incidents, second.incidents);
  assert.deepEqual(first.appointments, second.appointments);
});

test("seed target validation accepts loopback only with explicit local opt-in", () => {
  assert.equal(
    validateSeedTarget({
      url: "http://localhost:54321",
      serviceRoleKey: "local-key",
      localOnly: "true",
    }),
    "http://localhost:54321",
  );
  assert.equal(
    validateSeedTarget({
      url: "http://[::1]:54321/",
      serviceRoleKey: "local-key",
      localOnly: "true",
    }),
    "http://[::1]:54321",
  );
  assert.throws(
    () =>
      validateSeedTarget({
        url: "https://campuscare.supabase.co",
        serviceRoleKey: "local-key",
        localOnly: "true",
      }),
    /Remote seeding is disabled/,
  );
  assert.throws(
    () =>
      validateSeedTarget({
        url: "http://localhost:54321",
        serviceRoleKey: "local-key",
        localOnly: "false",
      }),
    /explicitly/,
  );
});

test("remote seed targets require explicit opt-in and the exact project ref", () => {
  const remoteTarget = {
    url: "https://mqxwhlhesrqacrajiqws.supabase.co",
    serviceRoleKey: "service-role-key",
    allowRemote: "true",
    expectedProjectRef: "mqxwhlhesrqacrajiqws",
  };

  assert.equal(
    validateSeedTarget(remoteTarget),
    "https://mqxwhlhesrqacrajiqws.supabase.co",
  );
  assert.throws(
    () => validateSeedTarget({ ...remoteTarget, allowRemote: undefined }),
    /Remote seeding is disabled/,
  );
  assert.throws(
    () =>
      validateSeedTarget({
        ...remoteTarget,
        expectedProjectRef: "anotherprojectref1234",
      }),
    /does not match the explicitly approved project ref/,
  );
});
