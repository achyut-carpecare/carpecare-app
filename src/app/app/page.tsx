import Link from "next/link";
import { redirect } from "next/navigation";
import { Briefcase, Building2, Users, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { db } from "@/features/database";
import { createClient } from "@/features/auth/server";
import { getEffectiveMemberships } from "@/features/auth/guards";
import {
  getCareHomeCounts,
  getOrganisationsForUser,
} from "@/features/database/queries";

export default async function AppPage() {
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

  const { profile, memberships, userId } = result;

  if (profile.isSystemAdmin) {
    redirect("/app/admin");
  }

  if (memberships.length === 0) {
    const organisations = await getOrganisationsForUser(db, userId);

    if (organisations.length === 1) {
      redirect(`/app/organisations/${organisations[0].id}`);
    }

    if (organisations.length > 1) {
      return (
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="space-y-2">
            <h1 className="text-2xl font-bold">Your organisations</h1>
            <p className="text-muted-foreground">
              Choose an organisation to continue.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {organisations.map((org) => (
              <Card key={org.id} className="rounded-2xl">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Briefcase className="w-5 h-5 text-primary-text" />
                    {org.name ?? "Unnamed organisation"}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Button asChild className="w-full rounded-xl">
                    <Link href={`/app/organisations/${org.id}`}>
                      Open organisation
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-xl mx-auto py-12 text-center space-y-4">
        <h1 className="text-2xl font-bold">No establishment yet</h1>
        <p className="text-muted-foreground">
          You are not assigned to any establishment. Contact your administrator.
        </p>
      </div>
    );
  }

  if (memberships.length === 1) {
    redirect(`/app/care-homes/${memberships[0].careHome.id}`);
  }

  const careHomesWithCounts = await Promise.all(
    memberships.map(async (membership) => {
      const counts = await getCareHomeCounts(db, membership.careHome.id);
      return {
        ...membership.careHome,
        role: membership.role,
        ...counts,
      };
    }),
  );

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold">Your establishments</h1>
        <p className="text-muted-foreground">
          Choose an establishment to continue.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {careHomesWithCounts.map((home) => (
          <Card key={home.id} className="rounded-2xl">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Building2 className="w-5 h-5 text-primary-text" />
                {home.name ?? "Unnamed establishment"}
              </CardTitle>
              <CardDescription className="capitalize">
                {home.role.toLowerCase().replace("_", " ")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <Users className="w-4 h-4" />
                  {home.patientCount} residents
                </div>
                <div>{home.eventsThisMonth} events this month</div>
              </div>
              <Button asChild className="w-full rounded-xl">
                <Link href={`/app/care-homes/${home.id}`}>
                  Open establishment
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
