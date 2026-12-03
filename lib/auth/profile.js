export const PROFILE_COLUMNS =
  "id, full_name, email, phone, college_id, department_or_hostel, role, active";

export class ProfileLookupError extends Error {
  constructor(error) {
    const code = error?.code ?? "UNKNOWN_PROFILE_ERROR";
    const message = error?.message ?? "The profile query failed.";
    super(`Campus profile lookup failed (${code}: ${message})`);
    this.name = "ProfileLookupError";
    this.code = code;
    this.details = error?.details ?? null;
    this.hint = error?.hint ?? null;
    this.cause = error;
  }
}

function diagnosticError(error) {
  if (!error) {
    return null;
  }

  return {
    code: error.code ?? error.name ?? null,
    message: error.message ?? null,
    details: error.details ?? null,
    hint: error.hint ?? null,
  };
}

function writeDiagnostic(event, details) {
  console.info(
    "[CampusCare auth diagnostic]",
    JSON.stringify({ event, ...details }),
  );
}

export async function lookupProfileByUserId(supabase, userId) {
  if (!userId) {
    writeDiagnostic("profile_query_skipped", {
      case: "authenticated_user_missing",
    });
    return { profile: null, error: null };
  }

  writeDiagnostic("profile_query_execution", {
    table: "profiles",
    key: "id",
    userId,
  });

  const { data, error } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    const diagnostic = diagnosticError(error);
    const permissionError =
      diagnostic.code === "42501" ||
      /permission|rls|row-level security|policy/i.test(
        `${diagnostic.message ?? ""} ${diagnostic.details ?? ""}`,
      );

    writeDiagnostic("profile_query_error", {
      case: permissionError
        ? "profile_query_permission_or_rls_error"
        : "profile_query_error",
      ...diagnostic,
    });
  } else if (data) {
    writeDiagnostic("profile_query_result", {
      case: "profile_query_succeeded",
      profileIdMatchesUser: data.id === userId,
      role: data.role ?? null,
    });

    if (data.id !== userId || !["patient", "medical_officer", "opd_desk", "responder", "admin"].includes(data.role)) {
      writeDiagnostic("profile_query_unexpected", {
        case: "profile_query_unexpected_profile",
        profileIdMatchesUser: data.id === userId,
        role: data.role ?? null,
      });
    }
  } else {
    writeDiagnostic("profile_query_result", {
      case: "profile_query_returned_no_row",
      profileIdMatchesUser: false,
      role: null,
    });
  }

  return { profile: data ?? null, error };
}

export async function lookupAuthenticatedProfile(supabase) {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) {
    writeDiagnostic("verified_auth_user_error", {
      case: "authenticated_user_missing",
      ...diagnosticError(userError),
    });
    throw new ProfileLookupError({
      code: userError.name ?? "AUTH_GET_USER_ERROR",
      message: userError.message,
    });
  }

  if (!user) {
    writeDiagnostic("verified_auth_user", {
      case: "authenticated_user_missing",
      userId: null,
    });
    return { user: null, profile: null, error: null };
  }

  writeDiagnostic("verified_auth_user", {
    case: "authenticated_user_found",
    userId: user.id,
  });

  const { profile, error } = await lookupProfileByUserId(supabase, user.id);
  if (error) {
    throw new ProfileLookupError(error);
  }

  return { user, profile, error: null };
}
