const { createHash } = require("node:crypto");
const { loadEnvConfig } = require("@next/env");
const { createClient } = require("@supabase/supabase-js");
const { DEMO_PASSWORDS_BY_ROLE: PASSWORDS_BY_ROLE } = require("../lib/demo-accounts");

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const UUID_NAMESPACE = Buffer.from("c1a06f84238a4ce3a2aa38ecad9c84e1", "hex");
const PAGE_SIZE = 500;

const PATIENT_NAMES = [
  "Aanya Sharma",
  "Vivaan Mehta",
  "Ishita Kapoor",
  "Arjun Nair",
  "Ananya Iyer",
  "Rohan Deshmukh",
  "Kavya Menon",
  "Aditya Rao",
  "Meera Joshi",
  "Kabir Malhotra",
  "Saanvi Kulkarni",
  "Dev Patel",
  "Nisha Reddy",
  "Aarav Khanna",
  "Diya Banerjee",
  "Siddharth Gupta",
  "Tara Srinivasan",
  "Kunal Verma",
  "Myra Shah",
  "Ishaan Chatterjee",
  "Riya Pillai",
  "Nikhil Bhat",
  "Pooja Sethi",
  "Manav Sood",
  "Sahana Das",
  "Rahul Bansal",
  "Anika Bose",
  "Omkar Patil",
  "Esha Jain",
  "Varun Rao",
  "Trisha Ghosh",
  "Yash Agarwal",
  "Neha Shetty",
  "Anuj Nambiar",
  "Sana Mirza",
  "Dhruv Menon",
  "Preeti Chawla",
  "Harsh Venkatesh",
  "Tanvi Desai",
  "Mohan Iqbal",
];

const OFFICER_NAMES = [
  "Leela Narayanan",
  "Sameer Kulkarni",
  "Kavita Rao",
  "Amit Sinha",
  "Farah Khan",
  "Nitin Menon",
  "Shalini Bose",
  "Rakesh Iyer",
];

const RESPONDER_NAMES = ["Bhavna Naidu", "Gopal Singh", "Imran Sheikh"];
const DESK_NAMES = ["Neelam Tiwari", "Suresh Borkar", "Mitali Sen"];
const ADMIN_NAMES = ["Ritu Choudhary", "Prakash Nair", "Tania D'Souza"];
const PATIENT_LOCATIONS = [
  "Hostel Block A",
  "Hostel Block B",
  "Hostel Block C",
  "Faculty Housing",
  "Staff Quarters",
  "Day Scholar",
];

const LOCATION_DEFINITIONS = [
  { name: "Hostel Block A", zone: "North Campus", latitude: 28.6139, longitude: 77.209 },
  { name: "Main Library", zone: "Central Campus", latitude: 28.6143, longitude: 77.2094 },
  { name: "Sports Complex", zone: "East Campus", latitude: 28.6132, longitude: 77.2101 },
  { name: "Academic Block 2", zone: "Central Campus", latitude: 28.6146, longitude: 77.2087 },
  { name: "Student Centre", zone: "Central Campus" },
  { name: "Auditorium", zone: "Central Campus" },
  { name: "Campus Cafeteria", zone: "Central Campus" },
  { name: "Hostel Block B", zone: "North Campus" },
  { name: "Hostel Block C", zone: "North Campus" },
  { name: "Girls Hostel A", zone: "West Campus" },
  { name: "Boys Hostel B", zone: "West Campus" },
  { name: "Engineering Block", zone: "East Campus" },
  { name: "Science Block", zone: "East Campus" },
  { name: "Management Block", zone: "South Campus" },
  { name: "Arts Block", zone: "South Campus" },
  { name: "Research Centre", zone: "East Campus" },
  { name: "Innovation Lab", zone: "East Campus" },
  { name: "Gymnasium", zone: "East Campus" },
  { name: "Swimming Pool", zone: "East Campus" },
  { name: "Main Gate", zone: "South Campus" },
  { name: "East Gate", zone: "East Campus" },
  { name: "West Gate", zone: "West Campus" },
  { name: "Campus Bus Bay", zone: "South Campus" },
  { name: "Visitor Parking", zone: "South Campus" },
  { name: "Faculty Housing", zone: "North Campus" },
  { name: "Staff Quarters", zone: "North Campus" },
  { name: "Central Courtyard", zone: "Central Campus" },
  { name: "Sports Ground", zone: "East Campus" },
  { name: "Community Hall", zone: "West Campus" },
  { name: "Transport Office", zone: "South Campus" },
];

const REASON_CATEGORIES = [
  "General consultation",
  "Follow-up",
  "Certificate or fitness",
  "Counselling",
  "Dental services",
  "Physiotherapy",
  "Campus wellness",
];

const COORDINATION_NOTES = [
  null,
  "Please meet at the east entrance.",
  "Needs a step-free route to the health centre.",
  "Please call at the campus reception.",
  "Can attend between classes.",
  "Please meet at the nearest entrance.",
];

const INCIDENT_TYPES = ["medical", "injury", "fire_related", "other"];
const INCIDENT_NOTES = [
  "Please meet at the nearest entrance.",
  "A campus member is waiting nearby.",
  "Need help reaching this location.",
  "Please use the east gate.",
  "Campus security can guide the responder.",
];

const HISTORICAL_INCIDENT_STATUSES = [
  "resolved",
  "resolved",
  "on_scene",
  "resolved",
  "acknowledged",
  "resolved",
  "en_route",
  "cancelled",
];

function deterministicUuid(value) {
  const hash = createHash("sha1")
    .update(UUID_NAMESPACE)
    .update(String(value))
    .digest();
  const bytes = Buffer.from(hash.subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function accountEmail(role, index) {
  const prefixes = {
    patient: "patient",
    medical_officer: "officer",
    opd_desk: "desk",
    responder: "responder",
    admin: "admin",
  };
  return `${prefixes[role]}${String(index + 1).padStart(2, "0")}@campuscare.test`;
}

function buildSeedAccounts() {
  const roleGroups = [
    ["patient", PATIENT_NAMES],
    ["medical_officer", OFFICER_NAMES],
    ["opd_desk", DESK_NAMES],
    ["responder", RESPONDER_NAMES],
    ["admin", ADMIN_NAMES],
  ];

  return roleGroups.flatMap(([role, names]) =>
    names.map((fullName, index) => {
      const email = accountEmail(role, index);
      const department =
        role === "medical_officer"
          ? index < 4
            ? "General Medicine"
            : "Dental"
          : role === "opd_desk"
            ? index % 2 === 0
              ? "General Medicine"
              : "Dental"
            : null;
      const departmentOrHostel =
        role === "patient"
          ? PATIENT_LOCATIONS[index % PATIENT_LOCATIONS.length]
          : department;

      return {
        id: deterministicUuid(`account:${role}:${index + 1}`),
        role,
        fullName,
        email,
        password: PASSWORDS_BY_ROLE[role],
        index,
        isDemo: index < 3,
        department,
        profile: {
          id: deterministicUuid(`account:${role}:${index + 1}`),
          full_name: fullName,
          email,
          phone: null,
          role,
          college_id:
            role === "patient"
              ? `CC-${index < 30 ? "STU" : "STF"}-${String(index + 1).padStart(4, "0")}`
              : null,
          department_or_hostel: departmentOrHostel,
          active: true,
        },
        userMetadata: {
          full_name: fullName,
          college_id:
            role === "patient"
              ? `CC-${index < 30 ? "STU" : "STF"}-${String(index + 1).padStart(4, "0")}`
              : null,
          department_or_hostel: departmentOrHostel,
        },
      };
    }),
  );
}

function campusDateKey(date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function campusDateAtOffset(now, dayOffset, hour = 0, minute = 0) {
  const baseKey = campusDateKey(now);
  const campusMidnight = Date.parse(`${baseKey}T00:00:00.000+05:30`);
  return new Date(
    campusMidnight +
      dayOffset * DAY_MS +
      hour * HOUR_MS +
      minute * MINUTE_MS,
  );
}

function dateOrdinal(dateKey) {
  return Math.floor(Date.parse(`${dateKey}T00:00:00.000+05:30`) / DAY_MS);
}

function positiveModulo(value, divisor) {
  return ((value % divisor) + divisor) % divisor;
}

function seedLocationDefinitions() {
  return LOCATION_DEFINITIONS.map((definition, index) => {
    const latitude =
      definition.latitude ??
      Number((28.6133 + Math.floor((index - 4) / 6) * 0.00031).toFixed(6));
    const longitude =
      definition.longitude ??
      Number((77.2088 + ((index - 4) % 6) * 0.00034).toFixed(6));
    return {
      id: deterministicUuid(`location:${definition.name.toLowerCase()}`),
      ...definition,
      latitude,
      longitude,
    };
  });
}

function buildSeedManifest(now = new Date(), references = {}) {
  const accounts = buildSeedAccounts();
  const patients = accounts.filter((account) => account.role === "patient");
  const officers = accounts.filter(
    (account) => account.role === "medical_officer",
  );
  const responders = accounts.filter((account) => account.role === "responder");
  const admins = accounts.filter((account) => account.role === "admin");
  const departmentIds = references.departmentIds ?? {};
  const existingLocations = references.locationsByName ?? {};
  const existingOfficerIds = references.officerProfileIds ?? {};
  const locations = seedLocationDefinitions().map((location) => ({
    ...location,
    ...(existingLocations[location.name] ?? {}),
  }));
  const locationByName = Object.fromEntries(
    locations.map((location) => [location.name, location]),
  );
  const officerProfiles = officers.map((officer, index) => ({
    id:
      existingOfficerIds[officer.id] ??
      deterministicUuid(`officer-profile:${officer.id}`),
    profile_id: officer.id,
    department_id:
      departmentIds[officer.department] ??
      deterministicUuid(`required-department:${officer.department}`),
    designation: "Medical Officer",
    room_label: `Health Centre - Room ${101 + index}`,
  }));
  const officerProfileByAccount = new Map(
    officerProfiles.map((profile) => [profile.profile_id, profile]),
  );

  const responderDuty = [];
  for (let dayOffset = -22; dayOffset <= 2; dayOffset += 1) {
    const dateKey = campusDateKey(campusDateAtOffset(now, dayOffset));
    const ordinal = dateOrdinal(dateKey);
    for (let shiftIndex = 0; shiftIndex < 3; shiftIndex += 1) {
      const shiftStart = campusDateAtOffset(
        now,
        dayOffset,
        shiftIndex * 8,
      );
      const responder = responders[
        positiveModulo(ordinal + shiftIndex, responders.length)
      ];
      responderDuty.push({
        id: deterministicUuid(
          `responder-duty:${responder.id}:${shiftStart.toISOString()}`,
        ),
        responder_id: responder.id,
        shift_start: shiftStart.toISOString(),
        shift_end: new Date(shiftStart.getTime() + 8 * HOUR_MS).toISOString(),
        priority_order: 1,
      });
    }
  }

  const availabilitySlots = [];
  const appointments = [];
  const queueEntries = [];
  const queueOrderByOfficerDate = new Map();
  const todaySlotsByOfficer = new Map();
  const historyHours = [9, 11, 14];

  for (let dayOffset = -21; dayOffset <= -1; dayOffset += 1) {
    const dateKey = campusDateKey(campusDateAtOffset(now, dayOffset));
    const ordinal = dateOrdinal(dateKey);
    for (let sessionIndex = 0; sessionIndex < historyHours.length; sessionIndex += 1) {
      const officer = officers[
        positiveModulo(ordinal + sessionIndex * 3, officers.length)
      ];
      const officerProfile = officerProfileByAccount.get(officer.id);
      const patient = patients[
        positiveModulo(ordinal * 3 + sessionIndex, patients.length)
      ];
      const slotStart = campusDateAtOffset(
        now,
        dayOffset,
        historyHours[sessionIndex],
      );
      const slotId = deterministicUuid(
        `availability:${officerProfile.id}:${slotStart.toISOString()}`,
      );
      const appointmentId = deterministicUuid(
        `appointment:${dateKey}:${sessionIndex}`,
      );
      const statusMarker = positiveModulo(ordinal + sessionIndex * 5, 12);
      const status =
        statusMarker === 0
          ? "no_show"
          : statusMarker === 1
            ? "cancelled"
            : "completed";
      const booked = status !== "cancelled";

      availabilitySlots.push({
        id: slotId,
        officer_id: officerProfile.id,
        slot_start: slotStart.toISOString(),
        slot_end: new Date(slotStart.getTime() + 30 * MINUTE_MS).toISOString(),
        is_booked: booked,
      });
      appointments.push({
        id: appointmentId,
        patient_id: patient.id,
        officer_id: officerProfile.id,
        slot_id: slotId,
        reason_category:
          REASON_CATEGORIES[positiveModulo(ordinal + sessionIndex, REASON_CATEGORIES.length)],
        note:
          COORDINATION_NOTES[
            positiveModulo(ordinal + sessionIndex * 2, COORDINATION_NOTES.length)
          ],
        status,
        created_at: new Date(
          slotStart.getTime() - (1 + positiveModulo(ordinal, 4)) * DAY_MS,
        ).toISOString(),
      });

      if (status === "completed") {
        const key = `${officerProfile.id}:${dateKey}`;
        const token = (queueOrderByOfficerDate.get(key) ?? 0) + 1;
        queueOrderByOfficerDate.set(key, token);
        queueEntries.push({
          id: deterministicUuid(`queue:${appointmentId}`),
          appointment_id: appointmentId,
          patient_id: patient.id,
          officer_id: officerProfile.id,
          queue_date: dateKey,
          token_number: token,
          queue_order: token,
          status: "done",
          checked_in_at: new Date(slotStart.getTime() - 15 * MINUTE_MS).toISOString(),
          called_at: new Date(slotStart.getTime() + 5 * MINUTE_MS).toISOString(),
          completed_at: new Date(slotStart.getTime() + 25 * MINUTE_MS).toISOString(),
        });
      }
    }
  }

  for (let officerIndex = 0; officerIndex < officers.length; officerIndex += 1) {
    const officerProfile = officerProfileByAccount.get(officers[officerIndex].id);
    for (let dayOffset = 0; dayOffset <= 14; dayOffset += 1) {
      for (const hour of [10, 14]) {
        const slotStart = campusDateAtOffset(now, dayOffset, hour);
        const slot = {
          id: deterministicUuid(
            `availability:${officerProfile.id}:${slotStart.toISOString()}`,
          ),
          officer_id: officerProfile.id,
          slot_start: slotStart.toISOString(),
          slot_end: new Date(slotStart.getTime() + 30 * MINUTE_MS).toISOString(),
          is_booked: false,
        };
        availabilitySlots.push(slot);
        if (dayOffset === 0 && hour === 10) {
          todaySlotsByOfficer.set(officerProfile.id, slot);
        }
      }
    }
  }

  const todayAppointmentStatuses = [
    "completed",
    "completed",
    "no_show",
    "cancelled",
  ];
  for (let officerIndex = 0; officerIndex < officers.length; officerIndex += 1) {
    const officer = officers[officerIndex];
    const officerProfile = officerProfileByAccount.get(officer.id);
    const slot = todaySlotsByOfficer.get(officerProfile.id);
    const status = todayAppointmentStatuses[officerIndex % todayAppointmentStatuses.length];
    const patient = patients[officerIndex % patients.length];
    slot.is_booked = status !== "cancelled";

    const appointmentId = deterministicUuid(`appointment:today:${officerIndex}`);
    appointments.push({
      id: appointmentId,
      patient_id: patient.id,
      officer_id: officerProfile.id,
      slot_id: slot.id,
      reason_category:
        REASON_CATEGORIES[officerIndex % REASON_CATEGORIES.length],
      note: COORDINATION_NOTES[officerIndex % COORDINATION_NOTES.length],
      status,
      created_at: new Date(
        new Date(slot.slot_start).getTime() - 2 * HOUR_MS,
      ).toISOString(),
    });

    if (status === "completed") {
      queueEntries.push({
        id: deterministicUuid(`queue:${appointmentId}`),
        appointment_id: appointmentId,
        patient_id: patient.id,
        officer_id: officerProfile.id,
        queue_date: campusDateKey(now),
        token_number: 1,
        queue_order: 1,
        status: "done",
        checked_in_at: new Date(
          new Date(slot.slot_start).getTime() - 15 * MINUTE_MS,
        ).toISOString(),
        called_at: new Date(
          new Date(slot.slot_start).getTime() + 5 * MINUTE_MS,
        ).toISOString(),
        completed_at: new Date(
          new Date(slot.slot_start).getTime() + 25 * MINUTE_MS,
        ).toISOString(),
      });
    }
  }

  const dutyFor = (date) => {
    const instant = new Date(date).getTime();
    return responderDuty.find(
      (shift) =>
        new Date(shift.shift_start).getTime() <= instant &&
        new Date(shift.shift_end).getTime() > instant,
    );
  };

  const incidentRows = [];
  const incidentEvents = [];
  const eventTypesForStatus = {
    acknowledged: "status_changed",
    en_route: "status_changed",
    on_scene: "status_changed",
    resolved: "status_changed",
    cancelled: "status_changed",
  };

  for (let index = 0; index < 60; index += 1) {
    const reporter = patients[index % patients.length];
    let status;
    let reportedAt;
    if (index < 6) {
      status = "reported";
      reportedAt = new Date(now.getTime() - (25 + index * 14) * 1000);
    } else if (index < 12) {
      status = "escalated";
      reportedAt = new Date(
        now.getTime() - (5 + positiveModulo(index, 3) * 3) * MINUTE_MS,
      );
    } else {
      status = HISTORICAL_INCIDENT_STATUSES[
        (index - 12) % HISTORICAL_INCIDENT_STATUSES.length
      ];
      const daysAgo = 1 + positiveModulo(index * 13, 21);
      const minuteOfDay = positiveModulo(index * 37, 600);
      reportedAt = campusDateAtOffset(
        now,
        -daysAgo,
        9 + Math.floor(minuteOfDay / 60),
        minuteOfDay % 60,
      );
    }

    const escalated =
      status === "escalated" || (index >= 12 && index % 4 === 0);
    const originalDuty = dutyFor(reportedAt);
    if (!originalDuty) {
      throw new Error("Generated responder roster does not cover an incident time.");
    }
    const escalationAt = new Date(reportedAt.getTime() + 2 * MINUTE_MS);
    const acknowledgedAt = escalated
      ? new Date(escalationAt.getTime() + 3 * MINUTE_MS)
      : new Date(reportedAt.getTime() + 3 * MINUTE_MS);
    const responseDuty = dutyFor(acknowledgedAt) ?? originalDuty;
    const finalResponderId = responseDuty.responder_id;
    const assignedTo =
      status === "escalated" ? admins[index % admins.length].id : finalResponderId;
    const enRouteAt = new Date(acknowledgedAt.getTime() + 5 * MINUTE_MS);
    const arrivedAt = new Date(enRouteAt.getTime() + 11 * MINUTE_MS);
    const resolvedAt = new Date(arrivedAt.getTime() + 22 * MINUTE_MS);
    const location = locations[index % locations.length];
    const resolutionCategories = [
      "handled_on_site",
      "referred_to_opd",
      "referred_to_hospital",
    ];

    const incident = {
      id: deterministicUuid(`incident:${index + 1}`),
      reporter_id: reporter.id,
      type: INCIDENT_TYPES[index % INCIDENT_TYPES.length],
      location_id: location.id,
      location_note: index % 3 === 0 ? "Near the closest campus entrance." : null,
      latitude: location.latitude,
      longitude: location.longitude,
      short_note: INCIDENT_NOTES[index % INCIDENT_NOTES.length],
      status,
      assigned_to: assignedTo,
      reported_at: reportedAt.toISOString(),
      acknowledged_at:
        ["acknowledged", "en_route", "on_scene", "resolved"].includes(status)
          ? acknowledgedAt.toISOString()
          : null,
      arrived_at: ["on_scene", "resolved"].includes(status)
        ? arrivedAt.toISOString()
        : null,
      resolved_at:
        status === "resolved" ? resolvedAt.toISOString() : null,
      escalation_level: escalated ? 1 : 0,
      resolution_category:
        status === "resolved"
          ? resolutionCategories[index % resolutionCategories.length]
          : status === "cancelled"
            ? "false_alarm"
            : null,
      resolution_note:
        status === "resolved"
          ? "Campus response coordinated and the report was closed."
          : null,
      submission_key: deterministicUuid(`incident-submission:${index + 1}`),
    };
    incidentRows.push(incident);

    let eventIndex = 0;
    const addEvent = (eventType, fromStatus, toStatus, actorId, createdAt, meta = {}) => {
      incidentEvents.push({
        id: deterministicUuid(
          `incident-event:${index + 1}:${eventIndex}:${eventType}`,
        ),
        incident_id: incident.id,
        actor_id: actorId,
        event_type: eventType,
        from_status: fromStatus,
        to_status: toStatus,
        meta,
        created_at: createdAt.toISOString(),
      });
      eventIndex += 1;
    };

    addEvent("reported", null, "reported", reporter.id, reportedAt, {
      source: "seeded_demo",
    });

    let previousStatus = "reported";
    if (escalated) {
      addEvent(
        "escalated",
        previousStatus,
        "escalated",
        null,
        escalationAt,
        {
          previous_assignee_id: originalDuty.responder_id,
          new_assignee_id: admins[index % admins.length].id,
          escalation_level: 1,
        },
      );
      previousStatus = "escalated";

      if (status !== "escalated") {
        addEvent(
          "assignment_changed",
          previousStatus,
          previousStatus,
          admins[index % admins.length].id,
          new Date(escalationAt.getTime() + 1000),
          {
            previous_assignee_id: admins[index % admins.length].id,
            new_assignee_id: finalResponderId,
          },
        );
      }
    }

    if (status === "cancelled") {
      addEvent(
        eventTypesForStatus.cancelled,
        previousStatus,
        "cancelled",
        reporter.id,
        new Date(reportedAt.getTime() + 8 * MINUTE_MS),
      );
      continue;
    }
    if (status === "reported" || status === "escalated") continue;

    addEvent(
      eventTypesForStatus.acknowledged,
      previousStatus,
      "acknowledged",
      finalResponderId,
      acknowledgedAt,
    );
    previousStatus = "acknowledged";

    if (["en_route", "on_scene", "resolved"].includes(status)) {
      addEvent(
        eventTypesForStatus.en_route,
        previousStatus,
        "en_route",
        finalResponderId,
        enRouteAt,
      );
      previousStatus = "en_route";
    }
    if (["on_scene", "resolved"].includes(status)) {
      addEvent(
        eventTypesForStatus.on_scene,
        previousStatus,
        "on_scene",
        finalResponderId,
        arrivedAt,
      );
      previousStatus = "on_scene";
    }
    if (status === "resolved") {
      addEvent(
        eventTypesForStatus.resolved,
        previousStatus,
        "resolved",
        finalResponderId,
        resolvedAt,
      );
    }
  }

  const manifest = {
    accounts,
    locations,
    officerProfiles,
    responderDuty,
    availabilitySlots,
    appointments,
    queueEntries,
    incidents: incidentRows,
    incidentEvents,
  };
  assertManifestIntegrity(manifest);
  return manifest;
}

function assertUnique(values, label) {
  if (new Set(values).size !== values.length) {
    throw new Error(`Seed data contains duplicate ${label}.`);
  }
}

function assertManifestIntegrity(manifest) {
  const { accounts, officerProfiles, locations, availabilitySlots, appointments } =
    manifest;
  const accountIds = new Set(accounts.map((account) => account.id));
  const officerProfileIds = new Set(officerProfiles.map((profile) => profile.id));
  const locationIds = new Set(locations.map((location) => location.id));
  const slotIds = new Set(availabilitySlots.map((slot) => slot.id));
  const appointmentIds = new Set(appointments.map((appointment) => appointment.id));
  const incidentIds = new Set(manifest.incidents.map((incident) => incident.id));

  assertUnique(accounts.map((account) => account.id), "account identifiers");
  assertUnique(accounts.map((account) => account.email.toLowerCase()), "account emails");
  assertUnique(locations.map((location) => location.name), "campus locations");
  assertUnique(locations.map((location) => location.id), "location identifiers");
  assertUnique(
    availabilitySlots.map((slot) => slot.id),
    "availability identifiers",
  );
  assertUnique(
    appointments.map((appointment) => appointment.id),
    "appointment identifiers",
  );
  assertUnique(
    manifest.queueEntries.map((entry) => entry.id),
    "queue identifiers",
  );
  assertUnique(
    manifest.responderDuty.map((shift) => shift.id),
    "responder duty identifiers",
  );
  assertUnique(manifest.incidents.map((incident) => incident.id), "incident identifiers");
  assertUnique(
    manifest.incidents.map((incident) => incident.submission_key),
    "incident submission keys",
  );
  assertUnique(
    manifest.incidentEvents.map((event) => event.id),
    "incident event identifiers",
  );

  for (const officer of officerProfiles) {
    if (!accountIds.has(officer.profile_id)) {
      throw new Error("An officer profile is missing its auth profile.");
    }
  }
  for (const shift of manifest.responderDuty) {
    if (!accountIds.has(shift.responder_id)) {
      throw new Error("A responder duty record is missing its responder profile.");
    }
  }
  for (const slot of availabilitySlots) {
    if (
      !officerProfileIds.has(slot.officer_id) ||
      new Date(slot.slot_end) <= new Date(slot.slot_start)
    ) {
      throw new Error("An availability slot has invalid officer or time data.");
    }
  }
  for (const appointment of appointments) {
    if (
      !accountIds.has(appointment.patient_id) ||
      !officerProfileIds.has(appointment.officer_id) ||
      !slotIds.has(appointment.slot_id)
    ) {
      throw new Error("An appointment is missing a required related record.");
    }
  }
  for (const entry of manifest.queueEntries) {
    if (
      !appointmentIds.has(entry.appointment_id) ||
      !accountIds.has(entry.patient_id) ||
      !officerProfileIds.has(entry.officer_id)
    ) {
      throw new Error("A queue entry is missing a required related record.");
    }
  }
  for (const incident of manifest.incidents) {
    if (
      !accountIds.has(incident.reporter_id) ||
      !locationIds.has(incident.location_id) ||
      !accountIds.has(incident.assigned_to)
    ) {
      throw new Error("An incident is missing a required related record.");
    }
  }
  for (const event of manifest.incidentEvents) {
    if (
      !incidentIds.has(event.incident_id) ||
      (event.actor_id !== null && !accountIds.has(event.actor_id))
    ) {
      throw new Error("An incident event is missing its incident or actor.");
    }
  }
}

function validateSeedTarget({
  url,
  serviceRoleKey,
  localOnly,
  allowRemote,
  expectedProjectRef,
}) {
  if (!url) {
    throw new Error(
      "Missing CAMPUSCARE_SEED_URL or NEXT_PUBLIC_SUPABASE_URL.",
    );
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error("The Supabase seed URL is invalid.");
  }
  const hostname = parsedUrl.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const isLoopback = ["localhost", "127.0.0.1", "::1"].includes(hostname);
  const hasUnsafeUrlParts =
    parsedUrl.username ||
    parsedUrl.password ||
    parsedUrl.search ||
    parsedUrl.hash ||
    (parsedUrl.pathname !== "" && parsedUrl.pathname !== "/");

  if (!serviceRoleKey) {
    throw new Error(
      "Missing CAMPUSCARE_SEED_SERVICE_ROLE_KEY or SUPABASE_SERVICE_ROLE_KEY.",
    );
  }
  if (isLoopback) {
    if (localOnly !== "true") {
      throw new Error(
        "Local seeding is disabled. Set CAMPUSCARE_SEED_LOCAL_ONLY=true explicitly.",
      );
    }
    if (parsedUrl.protocol !== "http:" || hasUnsafeUrlParts) {
      throw new Error("The local Supabase seed URL is invalid.");
    }
  } else {
    if (allowRemote !== "true") {
      throw new Error(
        "Remote seeding is disabled. Set CAMPUSCARE_SEED_ALLOW_REMOTE=true explicitly.",
      );
    }
    if (
      parsedUrl.protocol !== "https:" ||
      hasUnsafeUrlParts ||
      parsedUrl.port ||
      !/^[a-z0-9]{20}$/.test(expectedProjectRef || "") ||
      hostname !== `${expectedProjectRef}.supabase.co`
    ) {
      throw new Error(
        "Refusing to seed a remote Supabase URL that does not match the explicitly approved project ref.",
      );
    }
  }
  return parsedUrl.origin;
}

function chunks(values, size = PAGE_SIZE) {
  const output = [];
  for (let index = 0; index < values.length; index += size) {
    output.push(values.slice(index, index + size));
  }
  return output;
}

function assertSupabaseResult(label, result) {
  if (result.error) {
    const code = result.error.code || result.error.status;
    throw new Error(`${label} failed${code ? ` (${code})` : ""}.`);
  }
  return result.data;
}

async function fetchRowsByIds(supabase, table, columns, ids) {
  const rows = [];
  for (const group of chunks(ids, 40)) {
    const data = assertSupabaseResult(
      `Reading ${table}`,
      await supabase.from(table).select(columns).in("id", group),
    );
    rows.push(...(data ?? []));
  }
  return rows;
}

async function listAllAuthUsers(supabase) {
  const users = [];
  for (let page = 1; ; page += 1) {
    const result = await supabase.auth.admin.listUsers({
      page,
      perPage: PAGE_SIZE,
    });
    if (result.error) {
      const code = result.error.status || result.error.code;
      throw new Error(`Reading Auth users failed${code ? ` (${code})` : ""}.`);
    }
    users.push(...result.data.users);
    if (result.data.users.length < PAGE_SIZE) return users;
  }
}

function assertAuthAccountsAvailable(accounts, users) {
  const usersByEmail = new Map(
    users
      .filter((user) => user.email)
      .map((user) => [user.email.toLowerCase(), user]),
  );
  const usersById = new Map(users.map((user) => [user.id, user]));

  for (const account of accounts) {
    const emailUser = usersByEmail.get(account.email.toLowerCase());
    const idUser = usersById.get(account.id);
    if (emailUser && emailUser.id !== account.id) {
      throw new Error(
        `Seed email ${account.email} already belongs to a different Auth user; refusing to alter it.`,
      );
    }
    if (idUser && idUser.email?.toLowerCase() !== account.email.toLowerCase()) {
      throw new Error(
        `Seed identifier for ${account.email} already belongs to a different Auth user.`,
      );
    }
  }
}

async function upsertAuthAccounts(supabase, accounts, existingUsers) {
  const usersById = new Map(existingUsers.map((user) => [user.id, user]));
  for (const account of accounts) {
    const existing = usersById.get(account.id);
    if (existing) {
      const result = await supabase.auth.admin.updateUserById(account.id, {
        password: account.password,
        email_confirm: true,
        user_metadata: account.userMetadata,
      });
      if (result.error) {
        const code = result.error.status || result.error.code;
        throw new Error(
          `Updating a demo Auth user failed${code ? ` (${code})` : ""}.`,
        );
      }
      continue;
    }

    const result = await supabase.auth.admin.createUser({
      id: account.id,
      email: account.email,
      password: account.password,
      email_confirm: true,
      user_metadata: account.userMetadata,
    });
    if (result.error || result.data?.user?.id !== account.id) {
      const code = result.error?.status || result.error?.code;
      throw new Error(
        `Creating a demo Auth user failed${code ? ` (${code})` : ""}.`,
      );
    }
  }
}

async function readReferenceRows(supabase, manifest) {
  const departmentNames = ["General Medicine", "Dental"];
  const departments = assertSupabaseResult(
    "Reading existing departments",
    await supabase
      .from("departments")
      .select("id,name")
      .in("name", departmentNames),
  );
  const departmentIds = Object.fromEntries(
    departments.map((department) => [department.name, department.id]),
  );
  const missingDepartments = departmentNames.filter(
    (name) => !departmentIds[name],
  );
  if (missingDepartments.length) {
    throw new Error(
      `Required existing departments are missing: ${missingDepartments.join(", ")}. No departments were changed.`,
    );
  }

  const locationNames = manifest.locations.map((location) => location.name);
  const locations = assertSupabaseResult(
    "Reading existing campus locations",
    await supabase
      .from("campus_locations")
      .select("id,name,zone,latitude,longitude")
      .in("name", locationNames),
  );
  const locationsByName = Object.fromEntries(
    locations.map((location) => [location.name, location]),
  );
  const missingLocations = manifest.locations.filter(
    (location) => !locationsByName[location.name],
  );
  const locationIdConflicts = await fetchRowsByIds(
    supabase,
    "campus_locations",
    "id,name",
    missingLocations.map((location) => location.id),
  );
  if (locationIdConflicts.length) {
    throw new Error(
      "A deterministic campus-location identifier is already used by another record.",
    );
  }

  const officerIds = manifest.accounts
    .filter((account) => account.role === "medical_officer")
    .map((account) => account.id);
  const existingOfficerProfiles = assertSupabaseResult(
    "Reading existing officer profiles",
    await supabase
      .from("officer_profiles")
      .select("id,profile_id")
      .in("profile_id", officerIds),
  );

  return {
    departmentIds,
    locationsByName,
    officerProfileIds: Object.fromEntries(
      existingOfficerProfiles.map((profile) => [
        profile.profile_id,
        profile.id,
      ]),
    ),
  };
}

async function preflightSlots(supabase, manifest) {
  const slots = manifest.availabilitySlots;
  const slotIds = slots.map((slot) => slot.id);
  const officerIds = [...new Set(slots.map((slot) => slot.officer_id))];
  const dates = slots.map((slot) => new Date(slot.slot_start).getTime());
  const minDate = new Date(Math.min(...dates)).toISOString();
  const maxDate = new Date(Math.max(...dates)).toISOString();
  const [byId, byNaturalKey] = await Promise.all([
    fetchRowsByIds(
      supabase,
      "availability_slots",
      "id,officer_id,slot_start,is_booked",
      slotIds,
    ),
    (async () =>
      assertSupabaseResult(
        "Checking availability conflicts",
        await supabase
          .from("availability_slots")
          .select("id,officer_id,slot_start")
          .in("officer_id", officerIds)
          .gte("slot_start", minDate)
          .lte("slot_start", maxDate),
      ))(),
  ]);
  const byIdMap = new Map(byId.map((slot) => [slot.id, slot]));
  const naturalMap = new Map(
    byNaturalKey.map((slot) => [
      `${slot.officer_id}:${new Date(slot.slot_start).toISOString()}`,
      slot,
    ]),
  );

  for (const slot of slots) {
    const key = `${slot.officer_id}:${new Date(slot.slot_start).toISOString()}`;
    const idMatch = byIdMap.get(slot.id);
    const naturalMatch = naturalMap.get(key);
    if (
      (idMatch &&
        (idMatch.officer_id !== slot.officer_id ||
          new Date(idMatch.slot_start).toISOString() !==
            new Date(slot.slot_start).toISOString())) ||
      (naturalMatch && naturalMatch.id !== slot.id)
    ) {
      throw new Error(
        "An availability slot conflicts with an existing record; no seed rows were written.",
      );
    }
    if (idMatch) slot.is_booked = idMatch.is_booked;
  }
}

async function preflightAppointments(supabase, manifest) {
  const appointments = manifest.appointments;
  const appointmentIds = appointments.map((appointment) => appointment.id);
  const slotIds = appointments.map((appointment) => appointment.slot_id);
  const [byId, bySlot] = await Promise.all([
    fetchRowsByIds(supabase, "appointments", "id,slot_id", appointmentIds),
    (async () => {
      const rows = [];
      for (const group of chunks(slotIds)) {
        rows.push(
          ...assertSupabaseResult(
            "Checking appointment slot conflicts",
            await supabase
              .from("appointments")
              .select("id,slot_id")
              .in("slot_id", group),
          ),
        );
      }
      return rows;
    })(),
  ]);
  const byIdMap = new Map(byId.map((row) => [row.id, row]));
  const bySlotMap = new Map(bySlot.map((row) => [row.slot_id, row]));
  for (const appointment of appointments) {
    const idMatch = byIdMap.get(appointment.id);
    const slotMatch = bySlotMap.get(appointment.slot_id);
    if (
      (idMatch && idMatch.slot_id !== appointment.slot_id) ||
      (slotMatch && slotMatch.id !== appointment.id)
    ) {
      throw new Error(
        "An appointment conflicts with an existing record; no seed rows were written.",
      );
    }
  }
}

async function preflightQueueEntries(supabase, manifest) {
  const entries = manifest.queueEntries;
  if (!entries.length) return;
  const ids = entries.map((entry) => entry.id);
  const appointmentIds = entries.map((entry) => entry.appointment_id);
  const officerIds = [...new Set(entries.map((entry) => entry.officer_id))];
  const queueDates = entries.map((entry) => entry.queue_date).sort();
  const [byId, byAppointment, byNaturalKey] = await Promise.all([
    fetchRowsByIds(
      supabase,
      "opd_queue_entries",
      "id,appointment_id,officer_id,queue_date,token_number,queue_order",
      ids,
    ),
    (async () => {
      const rows = [];
      for (const group of chunks(appointmentIds)) {
        rows.push(
          ...assertSupabaseResult(
            "Checking queue appointment conflicts",
            await supabase
              .from("opd_queue_entries")
              .select("id,appointment_id")
              .in("appointment_id", group),
          ),
        );
      }
      return rows;
    })(),
    (async () =>
      assertSupabaseResult(
        "Checking queue token conflicts",
        await supabase
          .from("opd_queue_entries")
          .select("id,appointment_id,officer_id,queue_date,token_number,queue_order")
          .in("officer_id", officerIds)
          .gte("queue_date", queueDates[0])
          .lte("queue_date", queueDates[queueDates.length - 1]),
      ))(),
  ]);
  const byIdMap = new Map(byId.map((row) => [row.id, row]));
  const appointmentMap = new Map(
    byAppointment.map((row) => [row.appointment_id, row]),
  );
  const naturalMap = new Map();
  for (const row of byNaturalKey) {
    naturalMap.set(
      `${row.officer_id}:${row.queue_date}:${row.token_number}`,
      row,
    );
    naturalMap.set(
      `${row.officer_id}:${row.queue_date}:order:${row.queue_order}`,
      row,
    );
  }

  for (const entry of entries) {
    const idMatch = byIdMap.get(entry.id);
    const appointmentMatch = appointmentMap.get(entry.appointment_id);
    const tokenMatch = naturalMap.get(
      `${entry.officer_id}:${entry.queue_date}:${entry.token_number}`,
    );
    const orderMatch = naturalMap.get(
      `${entry.officer_id}:${entry.queue_date}:order:${entry.queue_order}`,
    );
    if (
      (idMatch && idMatch.appointment_id !== entry.appointment_id) ||
      (appointmentMatch && appointmentMatch.id !== entry.id) ||
      (tokenMatch && tokenMatch.id !== entry.id) ||
      (orderMatch && orderMatch.id !== entry.id)
    ) {
      throw new Error(
        "An OPD queue entry conflicts with an existing record; no seed rows were written.",
      );
    }
  }
}

async function preflightResponderDuty(supabase, manifest) {
  const shifts = manifest.responderDuty;
  const responderIds = [...new Set(shifts.map((shift) => shift.responder_id))];
  const starts = shifts.map((shift) => new Date(shift.shift_start).getTime());
  const ends = shifts.map((shift) => new Date(shift.shift_end).getTime());
  const [byId, overlapping] = await Promise.all([
    fetchRowsByIds(
      supabase,
      "responder_duty",
      "id,responder_id,shift_start,shift_end",
      shifts.map((shift) => shift.id),
    ),
    (async () =>
      assertSupabaseResult(
        "Checking responder roster conflicts",
        await supabase
          .from("responder_duty")
          .select("id,responder_id,shift_start,shift_end")
          .in("responder_id", responderIds)
          .lt("shift_start", new Date(Math.max(...ends)).toISOString())
          .gt("shift_end", new Date(Math.min(...starts)).toISOString()),
      ))(),
  ]);
  const byIdMap = new Map(byId.map((shift) => [shift.id, shift]));

  for (const shift of shifts) {
    const existing = byIdMap.get(shift.id);
    if (
      existing &&
      (existing.responder_id !== shift.responder_id ||
        new Date(existing.shift_start).toISOString() !==
          new Date(shift.shift_start).toISOString() ||
        new Date(existing.shift_end).toISOString() !==
          new Date(shift.shift_end).toISOString())
    ) {
      throw new Error("A seeded roster identifier belongs to another shift.");
    }
    for (const other of overlapping) {
      const overlaps =
        new Date(other.shift_start).getTime() <
          new Date(shift.shift_end).getTime() &&
        new Date(other.shift_end).getTime() >
          new Date(shift.shift_start).getTime();
      if (
        overlaps &&
        other.responder_id === shift.responder_id &&
        other.id !== shift.id
      ) {
        throw new Error(
          "A responder already has an overlapping roster shift; no seed rows were written.",
        );
      }
    }
  }
}

async function preflightIncidents(supabase, manifest) {
  const incidents = manifest.incidents;
  const ids = incidents.map((incident) => incident.id);
  const submissionKeys = incidents.map((incident) => incident.submission_key);
  const [byId, bySubmissionKey, eventsById] = await Promise.all([
    fetchRowsByIds(
      supabase,
      "incidents",
      "id,reporter_id,submission_key",
      ids,
    ),
    (async () => {
      const rows = [];
      for (const group of chunks(submissionKeys)) {
        rows.push(
          ...assertSupabaseResult(
            "Checking incident submission conflicts",
            await supabase
              .from("incidents")
              .select("id,reporter_id,submission_key")
              .in("submission_key", group),
          ),
        );
      }
      return rows;
    })(),
    fetchRowsByIds(
      supabase,
      "incident_events",
      "id,incident_id",
      manifest.incidentEvents.map((event) => event.id),
    ),
  ]);
  const byIdMap = new Map(byId.map((incident) => [incident.id, incident]));
  const byKeyMap = new Map(
    bySubmissionKey.map((incident) => [incident.submission_key, incident]),
  );
  const eventMap = new Map(eventsById.map((event) => [event.id, event]));

  for (const incident of incidents) {
    const idMatch = byIdMap.get(incident.id);
    const keyMatch = byKeyMap.get(incident.submission_key);
    if (
      (idMatch &&
        (idMatch.reporter_id !== incident.reporter_id ||
          idMatch.submission_key !== incident.submission_key)) ||
      (keyMatch && keyMatch.id !== incident.id)
    ) {
      throw new Error(
        "An incident conflicts with an existing record; no seed rows were written.",
      );
    }
  }
  for (const event of manifest.incidentEvents) {
    const existing = eventMap.get(event.id);
    if (existing && existing.incident_id !== event.incident_id) {
      throw new Error("A seeded incident-event identifier belongs to another incident.");
    }
  }
  return new Set(eventMap.keys());
}

async function upsertRows(supabase, table, rows, conflict = "id") {
  for (const group of chunks(rows, 100)) {
    assertSupabaseResult(
      `Writing ${table}`,
      await supabase.from(table).upsert(group, { onConflict: conflict }),
    );
  }
}

async function insertRows(supabase, table, rows) {
  for (const group of chunks(rows, 100)) {
    assertSupabaseResult(
      `Adding ${table}`,
      await supabase.from(table).insert(group),
    );
  }
}

async function verifyRows(supabase, table, columns, rows, idColumn = "id") {
  const saved = await fetchRowsByIds(
    supabase,
    table,
    columns,
    rows.map((row) => row[idColumn]),
  );
  if (saved.length !== rows.length) {
    throw new Error(
      `Seed verification failed for ${table}: expected ${rows.length}, found ${saved.length}.`,
    );
  }
  return saved;
}

async function verifySeed(supabase, manifest) {
  const authUsers = await listAllAuthUsers(supabase);
  const authUsersById = new Map(authUsers.map((user) => [user.id, user]));
  for (const account of manifest.accounts) {
    const user = authUsersById.get(account.id);
    if (
      user?.email?.toLowerCase() !== account.email.toLowerCase() ||
      !user.email_confirmed_at
    ) {
      throw new Error(`Seed Auth verification failed for ${account.email}.`);
    }
  }

  const profileRows = await verifyRows(
    supabase,
    "profiles",
    "id,email,role,active",
    manifest.accounts.map((account) => account.profile),
  );
  const profileById = new Map(profileRows.map((profile) => [profile.id, profile]));
  for (const account of manifest.accounts) {
    const profile = profileById.get(account.id);
    if (
      profile?.email?.toLowerCase() !== account.email.toLowerCase() ||
      profile.role !== account.role ||
      profile.active !== true
    ) {
      throw new Error(
        `Seed profile verification failed for ${account.email}.`,
      );
    }
  }

  const officerRows = await verifyRows(
    supabase,
    "officer_profiles",
    "id,profile_id,department_id",
    manifest.officerProfiles,
  );
  if (
    officerRows.some(
      (row) =>
        !manifest.officerProfiles.some(
          (profile) =>
            profile.id === row.id &&
            profile.profile_id === row.profile_id &&
            profile.department_id === row.department_id,
        ),
    )
  ) {
    throw new Error("Seed officer-profile verification failed.");
  }

  await verifyRows(supabase, "availability_slots", "id", manifest.availabilitySlots);
  await verifyRows(supabase, "appointments", "id", manifest.appointments);
  await verifyRows(supabase, "opd_queue_entries", "id", manifest.queueEntries);
  await verifyRows(supabase, "responder_duty", "id", manifest.responderDuty);
  await verifyRows(supabase, "incidents", "id", manifest.incidents);
  await verifyRows(supabase, "incident_events", "id", manifest.incidentEvents);
  await verifyRows(
    supabase,
    "campus_locations",
    "id",
    manifest.locations,
  );
}

async function runSeed() {
  loadEnvConfig(process.cwd());
  const url = validateSeedTarget({
    url:
      process.env.CAMPUSCARE_SEED_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.SUPABASE_URL,
    serviceRoleKey:
      process.env.CAMPUSCARE_SEED_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_SERVICE_ROLE_KEY,
    localOnly: process.env.CAMPUSCARE_SEED_LOCAL_ONLY,
    allowRemote: process.env.CAMPUSCARE_SEED_ALLOW_REMOTE,
    expectedProjectRef: process.env.CAMPUSCARE_SEED_PROJECT_REF,
  });
  const serviceRoleKey =
    process.env.CAMPUSCARE_SEED_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabase = createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
  const now = new Date();
  const accountFixtures = buildSeedAccounts();
  const existingAuthUsers = await listAllAuthUsers(supabase);
  assertAuthAccountsAvailable(accountFixtures, existingAuthUsers);

  const references = await readReferenceRows(
    supabase,
    buildSeedManifest(now),
  );
  const manifest = buildSeedManifest(now, references);

  const [, , , , existingIncidentEventIds] = await Promise.all([
    preflightSlots(supabase, manifest),
    preflightAppointments(supabase, manifest),
    preflightQueueEntries(supabase, manifest),
    preflightResponderDuty(supabase, manifest),
    preflightIncidents(supabase, manifest),
  ]);

  const existingLocationNames = new Set(
    Object.keys(references.locationsByName),
  );
  const newLocations = manifest.locations.filter(
    (location) => !existingLocationNames.has(location.name),
  );

  await insertRows(supabase, "campus_locations", newLocations);
  await upsertAuthAccounts(supabase, manifest.accounts, existingAuthUsers);
  await upsertRows(
    supabase,
    "profiles",
    manifest.accounts.map((account) => account.profile),
  );
  await upsertRows(
    supabase,
    "officer_profiles",
    manifest.officerProfiles,
    "profile_id",
  );
  await upsertRows(supabase, "responder_duty", manifest.responderDuty);
  await upsertRows(supabase, "availability_slots", manifest.availabilitySlots);
  await upsertRows(supabase, "appointments", manifest.appointments);
  await upsertRows(supabase, "opd_queue_entries", manifest.queueEntries);
  await upsertRows(supabase, "incidents", manifest.incidents);
  await insertRows(
    supabase,
    "incident_events",
    manifest.incidentEvents.filter(
      (event) => !existingIncidentEventIds.has(event.id),
    ),
  );
  await verifySeed(supabase, manifest);

  console.log("CampusCare seed completed and verified.");
  console.log(
    `Accounts: ${manifest.accounts.length} (${manifest.accounts.filter((account) => account.isDemo).length} documented demo accounts).`,
  );
  console.log(`Preserved or added campus locations: ${manifest.locations.length}.`);
  console.log(`Officer profiles: ${manifest.officerProfiles.length}.`);
  console.log(`Responder duty shifts: ${manifest.responderDuty.length}.`);
  console.log(
    `Availability slots: ${manifest.availabilitySlots.length}; appointments: ${manifest.appointments.length}; OPD queue entries: ${manifest.queueEntries.length}.`,
  );
  console.log(
    `Incidents: ${manifest.incidents.length}; incident events: ${manifest.incidentEvents.length}.`,
  );
}

module.exports = {
  buildSeedAccounts,
  buildSeedManifest,
  deterministicUuid,
  seedLocationDefinitions,
  validateSeedTarget,
};

if (require.main === module) {
  runSeed().catch((error) => {
    console.error(`CampusCare seed failed: ${error.message}`);
    process.exitCode = 1;
  });
}
