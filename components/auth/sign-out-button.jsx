import { signOutAction } from "@/lib/actions/auth";

export function SignOutButton() {
  return (
    <form action={signOutAction}>
      <button
        className="min-h-11 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-text transition-colors hover:bg-[#f7faf8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        type="submit"
      >
        Sign out
      </button>
    </form>
  );
}
