import { ClipboardCheck } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getAuthUserEmailsByIds } from "@/features/auth/admin";
import { getEffectiveMemberships } from "@/features/auth/guards";
import { db } from "@/features/database";
import { getPendingShareRequestsForCareHomeIds } from "@/features/database/queries";
import { PageHeader } from "@/features/dashboard/components/page-header";
import { AccessDenied } from "@/features/dashboard/components/access-denied";
import { InfoTooltip } from "@/features/dashboard/components/info-tooltip";
import { formatDateTime, formatName } from "@/features/dashboard/lib/format";
import { expireOverdueShareRequests } from "./lib/expire-share-requests";
import { ShareApprovalActions } from "./components/share-approval-actions";

export default async function ApprovalsPage() {
  const auth = await getEffectiveMemberships();
  if (auth.error || !auth.profile) {
    return <AccessDenied />;
  }

  const adminCareHomeIds = auth.memberships
    .filter((m) => m.role === "admin")
    .map((m) => m.careHome.id);

  // Matches the nav link's own gating (app-shell.tsx) - someone who isn't
  // an admin anywhere has nothing to review, so treat this the same as any
  // other admin-only page rather than showing an empty list.
  if (adminCareHomeIds.length === 0) {
    return <AccessDenied />;
  }

  await expireOverdueShareRequests();

  const requests = await getPendingShareRequestsForCareHomeIds(
    db,
    adminCareHomeIds,
  );

  const submitterIds = Array.from(
    new Set(
      requests
        .map((r) => r.request.requestedBy)
        .filter((id): id is string => !!id),
    ),
  );
  const submitterEmailById = await getAuthUserEmailsByIds(submitterIds);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Share approvals"
        subtitle="Review share requests raised by staff before the link goes out"
      />

      <Card className="rounded-2xl">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-primary-text" />
            Pending requests
            <InfoTooltip title="Share approvals">
              When a staff member shares a record with a medic, it waits here
              first. Approve sends the link, Decline blocks it, and an
              unreviewed request expires automatically after 7 days.
            </InfoTooltip>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Resident</TableHead>
                <TableHead>Recipient</TableHead>
                <TableHead>Submitted by</TableHead>
                <TableHead>Review by</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {requests.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="text-center text-muted-foreground"
                  >
                    No pending share requests.
                  </TableCell>
                </TableRow>
              )}
              {requests.map(({ request, patient, requestedByProfile }) => (
                <TableRow key={request.id}>
                  <TableCell className="font-medium">
                    {formatName(patient.firstName, patient.lastName)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {request.recipientEmail}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {requestedByProfile
                      ? formatName(
                          requestedByProfile.firstName,
                          requestedByProfile.lastName,
                        )
                      : "—"}
                    {request.requestedBy &&
                      submitterEmailById.get(request.requestedBy) && (
                        <div className="text-xs">
                          {submitterEmailById.get(request.requestedBy)}
                        </div>
                      )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDateTime(request.reviewDeadline)}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize">
                      {request.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <ShareApprovalActions requestId={request.id} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
