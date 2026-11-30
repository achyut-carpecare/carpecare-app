import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { Activity, ArrowRight, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { createClient } from "@/features/auth/server";
import {
  requireCareHomeAdmin,
  requireCareHomeMember,
} from "@/features/auth/guards";
import { db } from "@/features/database";
import {
  getCareHomeById,
  getPatientAccessGrantsForUser,
  getPatientsWithLastSeizure,
} from "@/features/database/queries";
import { AccessDenied } from "@/features/dashboard/components/access-denied";
import { AddPatientDialog } from "./components/add-patient-dialog";
import { PageHeader } from "@/features/dashboard/components/page-header";
import { formatDate } from "@/features/dashboard/lib/format";
import { daysSince, formatName, patientStatus } from "./lib/helpers";

interface PatientsPageProps {
  params: Promise<{ careHomeId: string }>;
  searchParams: Promise<{ q?: string }>;
}

export default async function PatientsPage({
  params,
  searchParams,
}: PatientsPageProps) {
  const { careHomeId } = await params;
  const { q } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    redirect("/auth/login");
  }

  const auth = await requireCareHomeMember(careHomeId);
  if (auth.error || !auth.memberships) {
    return <AccessDenied />;
  }

  const membership = auth.memberships.find((m) => m.careHome.id === careHomeId);

  const adminCheck = await requireCareHomeAdmin(careHomeId);
  const isAdmin = !adminCheck.error;

  // IT Admin manages logins and access scoping, not clinical data - this
  // roster (names, DOB, event history) isn't theirs to see, same line the
  // clinical guards already draw. An org-cascade admin (reflected in
  // isAdmin) overrides this even if their direct role here is IT Admin.
  if (membership?.role === "it_admin" && !isAdmin) {
    return <AccessDenied />;
  }

  const careHome = await getCareHomeById(db, careHomeId);
  if (!careHome) {
    notFound();
  }

  let patients = await getPatientsWithLastSeizure(db, careHomeId);

  const isPersonScoped =
    !isAdmin &&
    !!membership &&
    membership.role !== "admin" &&
    membership.accessMode === "person_scoped";

  if (isPersonScoped && auth.userId) {
    const grants = await getPatientAccessGrantsForUser(
      db,
      auth.userId,
      careHomeId,
    );
    const grantedPatientIds = new Set(grants.map((g) => g.patientId));
    patients = patients.filter((p) => grantedPatientIds.has(p.id));
  }

  const filteredPatients = q
    ? patients.filter((p) =>
        formatName(p.firstName, p.lastName)
          .toLowerCase()
          .includes(q.toLowerCase()),
      )
    : patients;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Residents"
        subtitle={`Everyone at ${careHome.name ?? "this establishment"}`}
        actions={
          <>
            <Button asChild variant="secondary" className="rounded-xl">
              <Link href={`/app/care-homes/${careHomeId}/events`}>
                <Activity className="w-4 h-4 mr-2" />
                All events
              </Link>
            </Button>
            {isAdmin && <AddPatientDialog careHomeId={careHomeId} />}
          </>
        }
      />

      <form
        action={`/app/care-homes/${careHomeId}/patients`}
        method="GET"
        className="max-w-md"
      >
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            name="q"
            defaultValue={q}
            placeholder="Search residents..."
            className="pl-9 rounded-xl"
          />
        </div>
      </form>

      <div className="space-y-3">
        {filteredPatients.length === 0 ? (
          <Card className="rounded-2xl">
            <CardContent className="p-8 text-center">
              <Users className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">
                {q ? "No residents match your search." : "No residents yet."}
              </p>
            </CardContent>
          </Card>
        ) : (
          filteredPatients.map((patient) => {
            const ds = daysSince(patient.lastRecordedAt);
            const status = patientStatus(ds);

            return (
              <Card
                key={patient.id}
                className="rounded-2xl hover:border-primary/30 transition-colors"
              >
                <CardContent className="p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-lg">
                          {formatName(patient.firstName, patient.lastName)}
                        </span>
                        <Badge
                          variant={status.variant}
                          className="rounded-full capitalize"
                        >
                          {status.label}
                        </Badge>
                      </div>
                      <div className="text-sm text-muted-foreground">
                        DOB {formatDate(patient.dateOfBirth)} ·{" "}
                        {patient.totalEvents} records · Last event{" "}
                        {patient.lastRecordedAt
                          ? formatDate(patient.lastRecordedAt)
                          : "never"}
                      </div>
                    </div>
                    <Button asChild variant="default" className="rounded-xl">
                      <Link
                        href={`/app/care-homes/${careHomeId}/patients/${patient.id}`}
                      >
                        View resident
                        <ArrowRight className="w-4 h-4 ml-2" />
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
