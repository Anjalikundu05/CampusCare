import assert from "node:assert/strict";
import test from "node:test";
import { getAuthCallbackDestination } from "../lib/auth/redirects.js";

test("auth callback sends users to the route for their database role", () => {
  assert.equal(getAuthCallbackDestination("/login", "patient"), "/patient");
  assert.equal(
    getAuthCallbackDestination("/login", "medical_officer"),
    "/officer",
  );
  assert.equal(getAuthCallbackDestination("/login", "opd_desk"), "/desk");
  assert.equal(getAuthCallbackDestination("/login", "responder"), "/responder");
  assert.equal(getAuthCallbackDestination("/login", "admin"), "/admin");
});

test("auth callback permits only the password-reset continuation", () => {
  assert.equal(
    getAuthCallbackDestination("/reset-password", "patient"),
    "/reset-password",
  );
  assert.equal(
    getAuthCallbackDestination("//attacker.example", "patient"),
    "/patient",
  );
  assert.equal(
    getAuthCallbackDestination("/admin", null),
    "/login?error=profile",
  );
});
