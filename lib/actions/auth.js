"use server";

import { redirect } from "next/navigation";
import {
  emailSchema,
  getFieldErrors,
  loginSchema,
  newPasswordSchema,
  registrationSchema,
} from "@/lib/auth/validation";
import { lookupProfileByUserId, ProfileLookupError } from "@/lib/auth/profile";
import { getRoleDestination } from "@/lib/auth/roles";
import { getAuthCallbackUrl } from "@/lib/auth/redirects";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

function readFormValue(formData, name) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function configurationError() {
  return {
    error:
      "CampusCare sign-in is unavailable until Supabase is configured. Please try again later.",
  };
}

async function getDatabaseRole(supabase, userId) {
  const { profile, error } = await lookupProfileByUserId(supabase, userId);

  if (error) {
    throw new ProfileLookupError(error);
  }

  return profile?.role ?? null;
}

export async function signInAction(_previousState, formData) {
  const parsed = loginSchema.safeParse({
    email: readFormValue(formData, "email"),
    password: readFormValue(formData, "password"),
  });

  if (!parsed.success) {
    return { fieldErrors: getFieldErrors(parsed.error) };
  }

  if (!isSupabaseConfigured()) {
    return configurationError();
  }

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !user) {
    return {
      error:
        "We couldn't sign you in with those details. Check your email and password, and confirm your email address if you just registered.",
    };
  }

  const role = await getDatabaseRole(supabase, user.id);
  const destination = getRoleDestination(role);

  if (!destination) {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      throw signOutError;
    }

    return {
      error:
        "Your campus profile is not ready for sign-in. Please contact campus support.",
    };
  }

  redirect(destination);
}

export async function registerAction(_previousState, formData) {
  const parsed = registrationSchema.safeParse({
    fullName: readFormValue(formData, "fullName"),
    collegeEmail: readFormValue(formData, "collegeEmail"),
    collegeId: readFormValue(formData, "collegeId"),
    phone: readFormValue(formData, "phone"),
    departmentOrHostel: readFormValue(formData, "departmentOrHostel"),
    password: readFormValue(formData, "password"),
  });

  if (!parsed.success) {
    return { fieldErrors: getFieldErrors(parsed.error) };
  }

  if (
    readFormValue(formData, "passwordConfirmation") !== parsed.data.password
  ) {
    return {
      fieldErrors: {
        passwordConfirmation: "The passwords do not match.",
      },
    };
  }

  if (!isSupabaseConfigured()) {
    return configurationError();
  }

  const supabase = await createClient();
  const {
    data: { user, session },
    error,
  } = await supabase.auth.signUp({
    email: parsed.data.collegeEmail,
    password: parsed.data.password,
    options: {
      emailRedirectTo: getAuthCallbackUrl("/login"),
      data: {
        full_name: parsed.data.fullName,
        college_id: parsed.data.collegeId,
        phone: parsed.data.phone.replace(/[\s-]/g, ""),
        department_or_hostel: parsed.data.departmentOrHostel,
      },
    },
  });

  if (error || !user) {
    return {
      error:
        "We couldn't create your account. Check your details or sign in if you've already registered.",
    };
  }

  if (!session) {
    return {
      success: true,
      message:
        "Your registration is ready. Check your college email for a confirmation link before signing in.",
    };
  }

  const role = await getDatabaseRole(supabase, user.id);
  const destination = getRoleDestination(role);

  if (!destination) {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      throw signOutError;
    }

    return {
      error:
        "Your account was created, but its campus profile is not ready. Please contact campus support.",
    };
  }

  redirect(destination);
}

export async function requestPasswordResetAction(_previousState, formData) {
  const parsed = emailSchema.safeParse({
    email: readFormValue(formData, "email"),
  });

  if (!parsed.success) {
    return { fieldErrors: getFieldErrors(parsed.error) };
  }

  if (!isSupabaseConfigured()) {
    return configurationError();
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
    {
      redirectTo: getAuthCallbackUrl("/reset-password"),
    },
  );

  if (error) {
    return {
      error:
        "We couldn't send a recovery email right now. Please try again later.",
    };
  }

  return {
    success: true,
    message:
      "If an account matches that email, a password-reset link will arrive shortly.",
  };
}

export async function updatePasswordAction(_previousState, formData) {
  const parsed = newPasswordSchema.safeParse({
    password: readFormValue(formData, "password"),
  });

  if (!parsed.success) {
    return { fieldErrors: getFieldErrors(parsed.error) };
  }

  if (
    readFormValue(formData, "passwordConfirmation") !== parsed.data.password
  ) {
    return {
      fieldErrors: {
        passwordConfirmation: "The passwords do not match.",
      },
    };
  }

  if (!isSupabaseConfigured()) {
    return configurationError();
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError && userError.name !== "AuthSessionMissingError") {
    throw userError;
  }

  if (!user) {
    return {
      error:
        "This password-reset link is no longer active. Request a new link to continue.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return {
      error:
        "We couldn't update your password. Request a new reset link and try again.",
    };
  }

  const { error: signOutError } = await supabase.auth.signOut();
  if (signOutError) {
    throw signOutError;
  }

  return {
    success: true,
    message: "Your password has been updated. Sign in with your new password.",
  };
}

export async function signOutAction() {
  if (!isSupabaseConfigured()) {
    redirect("/");
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError && userError.name !== "AuthSessionMissingError") {
    throw userError;
  }

  if (user) {
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw error;
    }
  }

  redirect("/");
}
