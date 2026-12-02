export const ROLE_DESTINATIONS = {
  patient: "/patient",
  medical_officer: "/officer",
  opd_desk: "/desk",
  responder: "/responder",
  admin: "/admin",
};

export const ROLE_ROUTES = {
  patient: "patient",
  officer: "medical_officer",
  desk: "opd_desk",
  responder: "responder",
  admin: "admin",
};

export function getRoleDestination(role) {
  return ROLE_DESTINATIONS[role] ?? null;
}
