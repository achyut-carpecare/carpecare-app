import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { Activity, ArrowRight } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createClient } from "@/features/auth/server";
import {
  requireCareHomeAdmin,
  requireCareHomeMember,
} from "@/features/auth/guards";
import { db } from "@/features/database";
import {
  getCareHomeById,
  getPatientAccessGrantsForUser,
  getPatients,
  getSeizureRecordsForCareHome,
  countSeizureRecordsForCareHome,
  getDistinctSeizureTypesForCareHome,
  getSeizureRecordIdsWithShares,
} from "@/features/database/queries";
import { PageHeader } from "@/features/dashboard/components/page-header";
import { AccessDenied } from "@/features/dashboard/components/access-denied";
import { InfoTooltip } from "@/features/dashboard/components/info-tooltip";
import {
  formatDateTime,
  formatDuration,
  formatName,
} from "@/features/dashboard/lib/format";

const PAGE_SIZE = 25;

interface EventsPageProps {
  params: Promise<{ careHomeId: string }>;
  searchParams: Promise<{
    patientId?: string;
    type?: string;
    from?: string;
    to?: string;
    page?: string;
  }>;
}

function buildQueryString(
  filters: Record<string, string | undefined>,
  overrides: Record<string, string | undefined> = {},
) {
  const params = new URLSearchParams();
  const merged = { ...filters, ...overrides };
  for (const [key, value] of Object.entries(merged)) {
    if (value) params.set(key, value);
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export default async function EventsPage({
  params,
  searchParams,
}: EventsPageProps) {
  const { careHomeId } = await params;
  const rawSearchParams = await searchParams;
  const { from, to, page } = rawSearchParams;
  // Radix's Select can't use an empty string as an item value, so "All
  // residents"/"All types" submit the sentinel "all" instead - normalise it
  // back to "no filter" here, before anything else reads these values.
  const patientId =
    rawSearchParams.patientId === "all" ? undefined : rawSearchParams.patientId;
  const type =
    rawSearchParams.type === "all" ? undefined : rawSearchParams.type;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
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
  // log (seizure type, duration, who recorded it) isn't theirs to see. An
  // org-cascade admin (reflected in isAdmin) overrides this even if their
  // direct role here is IT Admin.
  if (membership?.role === "it_admin" && !isAdmin) {
    return <AccessDenied />;
  }

  const careHome = await getCareHomeById(db, careHomeId);
  if (!careHome) {
    notFound();
  }

  const isPersonScoped =
    !isAdmin &&
    !!membership &&
    membership.role !== "admin" &&
    membership.accessMode === "person_scoped";

  let grantedPatientIds: string[] | null = null;
  if (isPersonScoped && auth.userId) {
    const grants = await getPatientAccessGrantsForUser(
      db,
      auth.userId,
      careHomeId,
    );
    grantedPatientIds = grants.map((g) => g.patientId);
  }

  const currentPage = Math.max(1, Number(page) || 1);
  const filters = {
    patientId,
    seizureType: type,
    from,
    to,
    ...(grantedPatientIds ? { patientIds: grantedPatientIds } : {}),
  };

  // A person-scoped member with zero grants should see nothing - inArray([])
  // is a degenerate case best avoided rather than relied on.
  const hasNoGrants =
    grantedPatientIds !== null && grantedPatientIds.length === 0;

  const [records, totalCount, allPatients, seizureTypes] = hasNoGrants
    ? [[], 0, [], []]
    : await Promise.all([
        getSeizureRecordsForCareHome(db, careHomeId, {
          ...filters,
          offset: (currentPage - 1) * PAGE_SIZE,
          limit: PAGE_SIZE,
        }),
        countSeizureRecordsForCareHome(db, careHomeId, filters),
        getPatients(db, { careHomeId }),
        getDistinctSeizureTypesForCareHome(db, careHomeId),
      ]);

  const patients = grantedPatientIds
    ? allPatients.filter((p) => grantedPatientIds!.includes(p.id))
    : allPatients;

  const sharedRecordIds = await getSeizureRecordIdsWithShares(
    db,
    records.map((r) => r.id),
  );

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const queryFilters = { patientId, type, from, to };

  return (
    <div className="space-y-6">
      <PageHeader
        title="All events"
        subtitle={`Every seizure record logged at ${careHome.name ?? "this establishment"}`}
      />

      <Card className="rounded-2xl">
        <CardContent className="p-5">
          <form
            method="GET"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div className="space-y-2">
              <Label htmlFor="patientId">Resident</Label>
              <Select name="patientId" defaultValue={patientId ?? "all"}>
                <SelectTrigger id="patientId" className="w-full rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All residents</SelectItem>
                  {patients.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {formatName(p.firstName, p.lastName)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="type">Seizure type</Label>
              <Select name="type" defaultValue={type ?? "all"}>
                <SelectTrigger id="type" className="w-full rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  {seizureTypes.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="from">From</Label>
              <Input
                id="from"
                name="from"
                type="date"
                defaultValue={from ?? ""}
                className="rounded-xl"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="to">To</Label>
              <Input
                id="to"
                name="to"
                type="date"
                defaultValue={to ?? ""}
                className="rounded-xl"
              />
            </div>

            <div className="space-y-2">
              <Label className="invisible select-none">Apply</Label>
              <div className="flex gap-2">
                <Button type="submit" className="rounded-xl w-full">
                  Apply filters
                </Button>
                {(patientId || type || from || to) && (
                  <Button asChild variant="outline" className="rounded-xl">
                    <Link href={`/app/care-homes/${careHomeId}/events`}>
                      Clear
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardContent className="p-0">
          {records.length === 0 ? (
            <div className="p-8 text-center">
              <Activity className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">
                No events match these filters.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Resident</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Recorded by</TableHead>
                  <TableHead>
                    <span className="inline-flex items-center gap-1.5">
                      Video
                      <InfoTooltip title="Video">
                        Whether a video was attached when this event was
                        recorded.
                      </InfoTooltip>
                    </span>
                  </TableHead>
                  <TableHead>
                    <span className="inline-flex items-center gap-1.5">
                      Shared with medic
                      <InfoTooltip title="Shared with medic">
                        Whether a secure link to this record has ever been sent
                        to a medic, even if that link has since expired.
                      </InfoTooltip>
                    </span>
                  </TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.map((record) => (
                  <TableRow key={record.id}>
                    <TableCell>{formatDateTime(record.recordedAt)}</TableCell>
                    <TableCell>
                      <Link
                        href={`/app/care-homes/${careHomeId}/patients/${record.patientId}`}
                        className="hover:underline"
                      >
                        {formatName(
                          record.patientFirstName,
                          record.patientLastName,
                        )}
                      </Link>
                    </TableCell>
                    <TableCell>{record.seizureType ?? "—"}</TableCell>
                    <TableCell>
                      {formatDuration(record.durationSeconds)}
                    </TableCell>
                    <TableCell>
                      {formatName(
                        record.recorderFirstName,
                        record.recorderLastName,
                      )}
                    </TableCell>
                    <TableCell>
                      <YesNoBadge value={!!record.videoId} />
                    </TableCell>
                    <TableCell>
                      <YesNoBadge value={sharedRecordIds.has(record.id)} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        className="rounded-lg"
                      >
                        <Link
                          href={`/app/care-homes/${careHomeId}/patients/${record.patientId}/seizure-records/${record.id}`}
                        >
                          View
                          <ArrowRight className="w-4 h-4 ml-1" />
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Page {currentPage} of {totalPages} · {totalCount} events
          </p>
          <div className="flex gap-2">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="rounded-xl"
              disabled={currentPage <= 1}
            >
              <Link
                href={`/app/care-homes/${careHomeId}/events${buildQueryString(
                  queryFilters,
                  { page: String(currentPage - 1) },
                )}`}
              >
                Previous
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="rounded-xl"
              disabled={currentPage >= totalPages}
            >
              <Link
                href={`/app/care-homes/${careHomeId}/events${buildQueryString(
                  queryFilters,
                  { page: String(currentPage + 1) },
                )}`}
              >
                Next
              </Link>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function YesNoBadge({ value }: { value: boolean }) {
  return (
    <Badge variant={value ? "secondary" : "outline"} className="rounded-full">
      {value ? "Yes" : "No"}
    </Badge>
  );
}
