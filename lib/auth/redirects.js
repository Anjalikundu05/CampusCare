import { getRoleDestination } from "./roles.js";

export function getAuthCallbackDestination(nextPath, role) {
  if (nextPath === "/reset-password") {
    return nextPath;
  }

  return getRoleDestination(role) ?? "/login?error=profile";
}

export function getAuthCallbackUrl(nextPath) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3001";
  const callbackUrl = new URL("/auth/callback", siteUrl);
  callbackUrl.searchParams.set("next", nextPath);
  return callbackUrl.toString();
}
