const DEMO_PASSWORDS_BY_ROLE = Object.freeze({
  patient: "CampusCare-Patient-2026!",
  medical_officer: "CampusCare-Officer-2026!",
  opd_desk: "CampusCare-Desk-2026!",
  responder: "CampusCare-Responder-2026!",
  admin: "CampusCare-Admin-2026!",
});

const DEMO_ACCOUNTS = Object.freeze([
  Object.freeze({
    role: "patient",
    label: "Patient",
    email: "patient01@campuscare.test",
    password: DEMO_PASSWORDS_BY_ROLE.patient,
  }),
  Object.freeze({
    role: "medical_officer",
    label: "Medical officer",
    email: "officer01@campuscare.test",
    password: DEMO_PASSWORDS_BY_ROLE.medical_officer,
  }),
  Object.freeze({
    role: "opd_desk",
    label: "OPD desk",
    email: "desk01@campuscare.test",
    password: DEMO_PASSWORDS_BY_ROLE.opd_desk,
  }),
  Object.freeze({
    role: "responder",
    label: "Responder",
    email: "responder01@campuscare.test",
    password: DEMO_PASSWORDS_BY_ROLE.responder,
  }),
  Object.freeze({
    role: "admin",
    label: "Administrator",
    email: "admin01@campuscare.test",
    password: DEMO_PASSWORDS_BY_ROLE.admin,
  }),
]);

module.exports = { DEMO_ACCOUNTS, DEMO_PASSWORDS_BY_ROLE };
