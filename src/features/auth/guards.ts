"use server";

import { db } from "@/features/database";
import {
  getCareHomeById,
  getCareHomesForOrganisation,
  getOrganisationMemberByUserIdAndOrganisationId,
  getOrganisationsForUser,
  getPatientAccessGrant,
  getPatientById,
  getUserWithMemberships,
} from "@/features/database/queries";
import { createClient } from "./server";

type UserWithMemberships = NonNullable<
  Awaited<ReturnType<typeof getUserWithMemberships>>
>;

export interface GuardOk {
  error?: undefined;
  userId: string;
  profile: UserWithMemberships["profile"];
  memberships: UserWithMemberships["memberships"];
}

export interface GuardErr {
  error: string;
  userId?: undefined;
  profile?: undefined;
  memberships?: undefined;
}

export type GuardResult = GuardOk | GuardErr;

const PERMISSION_ERROR = "You do not have permission to perform this action";

export async function requireAuthenticatedUser(): Promise<GuardResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "You must be signed in" };
  }

  const result = await getUserWithMemberships(db, user.id);
  if (!result) {
    return { error: "You must be signed in" };
  }

  return {
    userId: user.id,
    profile: result.profile,
    memberships: result.memberships,
  };
}

/**
 * Has this session completed MFA step-up (aal2)? Every guard's System Admin
 * bypass requires this in addition to the isSystemAdmin flag - the proxy
 * already forces aal2 for any authenticated request on a non-public path,
 * but Next's own docs warn against relying on that alone (a matcher change
 * or a route moving could silently drop that coverage), so each Server
 * Function re-checks it directly. Fails closed: any error or unreadable
 * response is treated as not verified.
 */
async function hasStepUpMfa(): Promise<boolean> {
  const supabase = await createClient();
  const { data: aal, error } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || !aal) return false;
  return aal.currentLevel === "aal2";
}

/**
 * True if the user holds an admin grant on the care home's parent
 * organisation. An org-level grant always carries full establishment-admin
 * rights at every home underneath it - this is the cascade from the access
 * model, enforced here once rather than per-action.
 */
export async function hasOrgCascadeAdmin(
  userId: string,
  careHomeId: string,
): Promise<boolean> {
  const careHome = await getCareHomeById(db, careHomeId);
  if (!careHome?.organisationId) return false;

  const orgMembership = await getOrganisationMemberByUserIdAndOrganisationId(
    db,
    userId,
    careHome.organisationId,
  );
  return !!orgMembership;
}

/** Any role (admin, member, or it_admin) within the given care home, or a system admin. */
export async function requireCareHomeMember(
  careHomeId: string,
): Promise<GuardResult> {
  const auth = await requireAuthenticatedUser();
  if (auth.error || !auth.profile) return auth;

  if (auth.profile.isSystemAdmin && (await hasStepUpMfa())) return auth;

  const membership = auth.memberships.find((m) => m.careHome.id === careHomeId);
  if (membership) return auth;

  if (await hasOrgCascadeAdmin(auth.userId, careHomeId)) return auth;

  return { error: PERMISSION_ERROR };
}

/** Admin role within the given care home, an org-cascade admin, or a system admin. */
export async function requireCareHomeAdmin(
  careHomeId: string,
): Promise<GuardResult> {
  const auth = await requireAuthenticatedUser();
  if (auth.error || !auth.profile) return auth;

  if (auth.profile.isSystemAdmin && (await hasStepUpMfa())) return auth;

  const membership = auth.memberships.find((m) => m.careHome.id === careHomeId);
  if (membership?.role === "admin") return auth;

  if (await hasOrgCascadeAdmin(auth.userId, careHomeId)) return auth;

  return { error: PERMISSION_ERROR };
}

/**
 * Admin or IT Admin within the given care home, an org-cascade admin, or a
 * system admin. For account-lifecycle actions only (invite/remove a staff
 * login) - never clinical data, and never who-sees-what-resident governance
 * (see requireAccessGovernor for that). IT Admin never satisfies
 * requireCareHomeAdmin or requirePatientAccess.
 */
export async function requireCareHomeAccountManager(
  careHomeId: string,
): Promise<GuardResult> {
  const auth = await requireAuthenticatedUser();
  if (auth.error || !auth.profile) return auth;

  if (auth.profile.isSystemAdmin && (await hasStepUpMfa())) return auth;

  const membership = auth.memberships.find((m) => m.careHome.id === careHomeId);
  if (membership?.role === "admin" || membership?.role === "it_admin") {
    return auth;
  }

  if (await hasOrgCascadeAdmin(auth.userId, careHomeId)) return auth;

  return { error: PERMISSION_ERROR };
}

/**
 * Admin or IT Admin within the given care home, or an org-cascade admin -
 * same tier as requireCareHomeAccountManager, but deliberately WITHOUT the
 * System Admin bypass. Deciding who can see which resident's clinical data
 * is a clinical-governance call that should stay inside the establishment's
 * own chain of command, not something platform support can reconfigure by
 * default. Used only for assigning/changing a member's person-scoped access.
 */
export async function requireAccessGovernor(
  careHomeId: string,
): Promise<GuardResult> {
  const auth = await requireAuthenticatedUser();
  if (auth.error || !auth.profile) return auth;

  const membership = auth.memberships.find((m) => m.careHome.id === careHomeId);
  if (membership?.role === "admin" || membership?.role === "it_admin") {
    return auth;
  }

  if (await hasOrgCascadeAdmin(auth.userId, careHomeId)) return auth;

  return { error: PERMISSION_ERROR };
}

/**
 * Admin role within the given care home, or an org-cascade admin -
 * deliberately WITHOUT the System Admin bypass that requireCareHomeAdmin
 * has. Adding or editing a resident record is resident-data governance, not
 * platform account administration. Used only for creating a new patient
 * (requirePatientMutationAccess covers an existing one).
 */
export async function requireResidentRosterAdmin(
  careHomeId: string,
): Promise<GuardResult> {
  const auth = await requireAuthenticatedUser();
  if (auth.error || !auth.profile) return auth;

  const membership = auth.memberships.find((m) => m.careHome.id === careHomeId);
  if (membership?.role === "admin") return auth;

  if (await hasOrgCascadeAdmin(auth.userId, careHomeId)) return auth;

  return { error: PERMISSION_ERROR };
}

/**
 * Admin role within the given care home, or an org-cascade admin -
 * deliberately WITHOUT the System Admin bypass that requireCareHomeAdmin
 * has. Approving or declining a staff-submitted share request decides
 * whether a patient's clinical video goes out to an external recipient -
 * the same clinical-governance line requirePatientMutationAccess and
 * requireAccessGovernor already draw, and one a System Admin with no
 * relationship to the establishment should not be able to cross just by
 * holding the platform role and completing MFA step-up.
 */
export async function requireShareApprover(
  careHomeId: string,
): Promise<GuardResult> {
  const auth = await requireAuthenticatedUser();
  if (auth.error || !auth.profile) return auth;

  const membership = auth.memberships.find((m) => m.careHome.id === careHomeId);
  if (membership?.role === "admin") return auth;

  if (await hasOrgCascadeAdmin(auth.userId, careHomeId)) return auth;

  return { error: PERMISSION_ERROR };
}

async function evaluatePatientAccess(
  patientId: string,
  { allowSystemAdminBypass }: { allowSystemAdminBypass: boolean },
): Promise<GuardResult> {
  const auth = await requireAuthenticatedUser();
  if (auth.error || !auth.profile) return auth;

  if (
    allowSystemAdminBypass &&
    auth.profile.isSystemAdmin &&
    (await hasStepUpMfa())
  ) {
    return auth;
  }

  const patient = await getPatientById(db, patientId);
  if (!patient?.careHomeId) {
    return { error: "Resident not found" };
  }

  if (await hasOrgCascadeAdmin(auth.userId, patient.careHomeId)) return auth;

  const membership = auth.memberships.find(
    (m) => m.careHome.id === patient.careHomeId,
  );
  if (!membership || membership.role === "it_admin") {
    return { error: PERMISSION_ERROR };
  }

  if (membership.role === "admin" || membership.accessMode === "home_wide") {
    return auth;
  }

  const grant = await getPatientAccessGrant(db, auth.userId, patientId);
  if (!grant) {
    return { error: PERMISSION_ERROR };
  }

  return auth;
}

/**
 * Can this user VIEW data for this specific patient? System Admin always
 * passes - platform oversight is read access, not hands-on clinical
 * authorship (see requirePatientMutationAccess for that line). Otherwise
 * identical rules: admins and org-cascade admins always pass, a home-wide
 * member passes for any patient at their care home, a person-scoped member
 * only passes with an explicit patient_access_grants row. IT Admin never
 * passes - account management isn't clinical access.
 */
export async function requirePatientAccess(
  patientId: string,
): Promise<GuardResult> {
  return evaluatePatientAccess(patientId, { allowSystemAdminBypass: true });
}

/**
 * Can this user record, edit, delete, or share data for this specific
 * patient? Same rules as requirePatientAccess, but System Admin does NOT
 * bypass - platform admins get oversight visibility, not the ability to
 * author or hand out clinical footage for a patient they have no
 * establishment relationship with.
 */
export async function requirePatientMutationAccess(
  patientId: string,
): Promise<GuardResult> {
  return evaluatePatientAccess(patientId, { allowSystemAdminBypass: false });
}

/**
 * Org Admin for the given organisation, or a system admin. Org Admins can
 * manage each other (add/remove seats, create/rename establishments) - there
 * is no extra restriction here beyond holding the grant.
 */
export async function requireOrganisationAdmin(
  organisationId: string,
): Promise<GuardResult> {
  const auth = await requireAuthenticatedUser();
  if (auth.error || !auth.profile) return auth;

  if (auth.profile.isSystemAdmin && (await hasStepUpMfa())) return auth;

  const membership = await getOrganisationMemberByUserIdAndOrganisationId(
    db,
    auth.userId,
    organisationId,
  );
  if (!membership) {
    return { error: PERMISSION_ERROR };
  }

  return auth;
}

export interface EffectiveMembership {
  careHome: UserWithMemberships["memberships"][number]["careHome"];
  role: "admin" | "member" | "it_admin";
  accessMode: "home_wide" | "person_scoped";
}

export interface EffectiveAccessOk {
  error?: undefined;
  userId: string;
  profile: UserWithMemberships["profile"];
  memberships: EffectiveMembership[];
}

export type EffectiveAccessResult = EffectiveAccessOk | GuardErr;

/**
 * Every care home this user has access to - their direct care_home_members
 * rows, plus every home under an organisation they're an Org Admin of
 * (shown as admin/home_wide, matching what the cascade in
 * requireCareHomeAdmin actually grants). Use this instead of reading
 * `memberships` straight off requireAuthenticatedUser() wherever the UI
 * needs the full list - the care-home switcher, the "your care homes"
 * landing page - rather than a single yes/no check on one care home.
 */
export async function getEffectiveMemberships(): Promise<EffectiveAccessResult> {
  const auth = await requireAuthenticatedUser();
  if (auth.error || !auth.profile) return auth;

  const byId = new Map<string, EffectiveMembership>(
    auth.memberships.map((m) => [
      m.careHome.id,
      { careHome: m.careHome, role: m.role, accessMode: m.accessMode },
    ]),
  );

  const orgs = await getOrganisationsForUser(db, auth.userId);
  for (const org of orgs) {
    const homes = await getCareHomesForOrganisation(db, org.id);
    for (const careHome of homes) {
      const existing = byId.get(careHome.id);
      if (!existing || existing.role !== "admin") {
        byId.set(careHome.id, {
          careHome,
          role: "admin",
          accessMode: "home_wide",
        });
      }
    }
  }

  return {
    userId: auth.userId,
    profile: auth.profile,
    memberships: Array.from(byId.values()),
  };
}

/**
 * Platform-level system admin. Also requires an aal2 (MFA-verified) session
 * - these are the most sensitive actions in the app (delete user, reset
 * another user's MFA, grant admin, delete a care home), and unlike page
 * navigation, Server Actions aren't gated by the proxy's pathname matcher, so
 * that check has to be repeated here.
 */
export async function requireSystemAdmin(): Promise<GuardResult> {
  const auth = await requireAuthenticatedUser();
  if (auth.error || !auth.profile) return auth;

  if (!auth.profile.isSystemAdmin) {
    return { error: "You must be a system admin" };
  }

  if (!(await hasStepUpMfa())) {
    return { error: "MFA verification is required for this action" };
  }

  return auth;
}
