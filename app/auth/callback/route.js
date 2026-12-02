import { NextResponse } from "next/server";
import {
  getAuthCallbackDestination,
} from "@/lib/auth/redirects";
import { lookupProfileByUserId, ProfileLookupError } from "@/lib/auth/profile";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

function callbackFailure(request, error) {
  const destination = new URL("/login", request.url);
  destination.searchParams.set("error", error);
  return NextResponse.redirect(destination);
}

export async function GET(request) {
  if (!isSupabaseConfigured()) {
    return callbackFailure(request, "callback");
  }

  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const validOtpTypes = [
    "email",
    "email_change",
    "invite",
    "magiclink",
    "recovery",
    "signup",
  ];

  if (
    searchParams.has("error") ||
    (!code && !(tokenHash && validOtpTypes.includes(type)))
  ) {
    return callbackFailure(request, "callback");
  }

  const supabase = await createClient();
  let exchangeError = null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    exchangeError = error;
  } else {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    exchangeError = error;
  }

  if (exchangeError) {
    return callbackFailure(request, "callback");
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError && userError.name !== "AuthSessionMissingError") {
    throw userError;
  }

  if (!user) {
    return callbackFailure(request, "callback");
  }

  const { profile, error: profileError } = await lookupProfileByUserId(
    supabase,
    user.id,
  );

  if (profileError) {
    throw new ProfileLookupError(profileError);
  }

  const destination = getAuthCallbackDestination(
    searchParams.get("next"),
    profile?.role,
  );

  return NextResponse.redirect(new URL(destination, request.url));
}
