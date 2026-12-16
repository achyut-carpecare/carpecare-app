// Plain, synchronous access-rule helpers shared by server components. Kept
// out of guards.ts because that file is "use server" - every export from a
// Server Actions file must be async, which a pure boolean check isn't.

/**
 * True if this membership should be blocked from clinical data (seizure
 * records, resident roster) because their only standing at this care home
 * is IT Admin - logins and access scoping, not clinical data. `isAdmin`
 * (an org-cascade admin, or a direct admin role) always overrides this,
 * since the cascade grants full establishment-admin rights regardless of
 * the member's own direct role. Centralized here, like every other access
 * rule in the app, rather than re-derived inline per clinical page.
 */
export function isClinicalDataBlockedForItAdmin(
  membership: { role: string } | undefined,
  isAdmin: boolean,
): boolean {
  return membership?.role === "it_admin" && !isAdmin;
}
