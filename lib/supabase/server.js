import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseConfig } from "./config";

export async function createClient() {
  const { url, key } = getSupabaseConfig();
  const cookieStore = await cookies();
  let supabaseHost = null;
  try {
    supabaseHost = new URL(url).host;
  } catch {
    supabaseHost = null;
  }
  console.info(
    "[CampusCare auth diagnostic]",
    JSON.stringify({
      event: "server_supabase_client",
      supabaseHost,
      cookieCount: cookieStore.getAll().length,
      publishableKeyConfigured: Boolean(key),
    }),
  );

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch (error) {
          if (
            error instanceof Error &&
            error.message.includes(
              "Cookies can only be modified in a Server Action or Route Handler",
            )
          ) {
            return;
          }

          throw error;
        }
      },
    },
  });
}
