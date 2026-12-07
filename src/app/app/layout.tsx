import { redirect } from "next/navigation";
import { createClient } from "@/features/auth/server";
import { getEffectiveMemberships } from "@/features/auth/guards";
import { db } from "@/features/database";
import {
  getOrganisationsForUser,
  getPendingShareRequestCountForCareHomeIds,
  getUnreadNotificationCount,
} from "@/features/database/queries";
import { AppShell } from "@/features/dashboard/components/app-shell";
import { expireOverdueShareRequests } from "./approvals/lib/expire-share-requests";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  const result = await getEffectiveMemberships();

  if (result.error || !result.profile) {
    redirect("/auth/login");
  }

  const { profile, memberships } = result;
  const careHomes = memberships.map((m) => m.careHome);
  const adminCareHomeIds = memberships
    .filter((m) => m.role === "admin")
    .map((m) => m.careHome.id);
  const itAdminCareHomeIds = memberships
    .filter((m) => m.role === "it_admin")
    .map((m) => m.careHome.id);
  const personScopedCareHomeIds = memberships
    .filter((m) => m.role !== "admin" && m.accessMode === "person_scoped")
    .map((m) => m.careHome.id);

  const organisations = await getOrganisationsForUser(db, result.userId);

  await expireOverdueShareRequests();

  const [unreadNotificationCount, pendingApprovalCount] = await Promise.all([
    getUnreadNotificationCount(db, result.userId),
    getPendingShareRequestCountForCareHomeIds(db, adminCareHomeIds),
  ]);

  return (
    <AppShell
      userEmail={user.email}
      userRole={profile.isSystemAdmin}
      careHomes={careHomes}
      adminCareHomeIds={adminCareHomeIds}
      itAdminCareHomeIds={itAdminCareHomeIds}
      personScopedCareHomeIds={personScopedCareHomeIds}
      organisations={organisations}
      unreadNotificationCount={unreadNotificationCount}
      pendingApprovalCount={pendingApprovalCount}
    >
      {children}
    </AppShell>
  );
}
