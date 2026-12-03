import { createClient } from "@/lib/supabase/server";
import {
  lookupProfileByUserId,
  ProfileLookupError,
} from "@/lib/auth/profile";

export async function getCurrentUser() {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError && userError.name !== "AuthSessionMissingError") {
    throw userError;
  }

  if (!user) {
    return { session: null, profile: null, role: null };
  }

  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError) {
    throw sessionError;
  }

  const { profile, error: profileError } = await lookupProfileByUserId(
    supabase,
    user.id,
  );

  if (profileError) {
    throw new ProfileLookupError(profileError);
  }

  if (profile && profile.active === false) {
    return {
      session,
      profile,
      role: null,
    };
  }

  return {
    session,
    profile,
    role: profile?.role ?? null,
  };
}
