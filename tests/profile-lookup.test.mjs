import assert from "node:assert/strict";
import test from "node:test";
import {
  lookupProfileByUserId,
  lookupAuthenticatedProfile,
  ProfileLookupError,
  PROFILE_COLUMNS,
} from "../lib/auth/profile.js";

function createProfileSupabase({ userId, profile = null, error = null }) {
  return {
    from(table) {
      assert.equal(table, "profiles");
      return {
        select(columns) {
          assert.equal(columns, PROFILE_COLUMNS);
          return {
            eq(column, value) {
              assert.equal(column, "id");
              assert.equal(value, userId);
              return {
                async maybeSingle() {
                  return { data: profile, error };
                },
              };
            },
          };
        },
      };
    },
  };
}

test("successful patient lookup uses auth user id and returns the patient profile", async () => {
  const userId = "d52ca850-2f57-48ee-b27a-38d4ac8cb416";
  const patient = {
    id: userId,
    full_name: "Ananya Sharma",
    role: "patient",
  };
  const supabase = createProfileSupabase({ userId, profile: patient });

  const result = await lookupProfileByUserId(supabase, userId);

  assert.equal(result.error, null);
  assert.deepEqual(result.profile, patient);
  assert.equal(result.profile.role, "patient");
});

test("genuine missing profile returns null profile without an error", async () => {
  const userId = "d52ca850-2f57-48ee-b27a-38d4ac8cb416";
  const supabase = createProfileSupabase({ userId, profile: null });

  const result = await lookupProfileByUserId(supabase, userId);

  assert.equal(result.error, null);
  assert.equal(result.profile, null);
});

test("authenticated profile lookup uses the verified auth user id", async () => {
  const userId = "d52ca850-2f57-48ee-b27a-38d4ac8cb416";
  const patient = { id: userId, role: "patient" };
  const profileSupabase = createProfileSupabase({
    userId,
    profile: patient,
  });
  const supabase = {
    auth: {
      async getUser() {
        return {
          data: { user: { id: userId } },
          error: null,
        };
      },
    },
    from: profileSupabase.from.bind(profileSupabase),
  };

  const result = await lookupAuthenticatedProfile(supabase);

  assert.equal(result.error, null);
  assert.equal(result.user.id, userId);
  assert.equal(result.profile.id, userId);
  assert.equal(result.profile.role, "patient");
});

test("profile query error preserves Supabase code and message", async () => {
  const userId = "d52ca850-2f57-48ee-b27a-38d4ac8cb416";
  const supabaseError = {
    code: "42501",
    message: "new row violates row-level security policy",
    details: "Insufficient privileges",
    hint: null,
  };
  const supabase = createProfileSupabase({
    userId,
    error: supabaseError,
  });

  const result = await lookupProfileByUserId(supabase, userId);
  const wrapped = result.error
    ? new ProfileLookupError(result.error)
    : null;

  assert.equal(result.profile, null);
  assert.equal(wrapped.code, "42501");
  assert.match(wrapped.message, /42501/);
  assert.match(wrapped.message, /row-level security policy/);
});
