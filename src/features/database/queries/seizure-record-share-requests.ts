import { and, eq, inArray, lt } from "drizzle-orm";
import { schema, type DB } from "..";
import type {
  DBEnums,
  DBInsertTables,
  DBTables,
  DBUpdateTables,
} from "../types";
import { getCareHomeMembersWithProfiles } from "./care-home-members";
import { getOrganisationMembers } from "./organisations";

export interface ShareRequestWithDetails {
  request: DBTables["seizureRecordShareRequests"];
  seizureRecord: DBTables["seizureRecords"];
  patient: DBTables["patients"];
  careHome: DBTables["careHome"];
  requestedByProfile: DBTables["userProfiles"] | null;
}

function shareRequestDetailsQuery(db: DB) {
  return db
    .select({
      request: schema.seizureRecordShareRequests,
      seizureRecord: schema.seizureRecords,
      patient: schema.patients,
      careHome: schema.careHome,
      requestedByProfile: schema.userProfiles,
    })
    .from(schema.seizureRecordShareRequests)
    .innerJoin(
      schema.seizureRecords,
      eq(
        schema.seizureRecordShareRequests.seizureRecordId,
        schema.seizureRecords.id,
      ),
    )
    .innerJoin(
      schema.patients,
      eq(schema.seizureRecords.patientId, schema.patients.id),
    )
    .innerJoin(
      schema.careHome,
      eq(schema.patients.careHomeId, schema.careHome.id),
    )
    .leftJoin(
      schema.userProfiles,
      eq(schema.seizureRecordShareRequests.requestedBy, schema.userProfiles.id),
    );
}

export async function createSeizureRecordShareRequest(
  db: DB,
  data: DBInsertTables["seizureRecordShareRequests"],
): Promise<DBTables["seizureRecordShareRequests"]> {
  const [request] = await db
    .insert(schema.seizureRecordShareRequests)
    .values(data)
    .returning();
  return request;
}

export async function getSeizureRecordShareRequestById(
  db: DB,
  id: string,
): Promise<ShareRequestWithDetails | undefined> {
  const [row] = await shareRequestDetailsQuery(db).where(
    eq(schema.seizureRecordShareRequests.id, id),
  );
  return row as ShareRequestWithDetails | undefined;
}

export async function getPendingShareRequestsForCareHomeIds(
  db: DB,
  careHomeIds: string[],
): Promise<ShareRequestWithDetails[]> {
  if (careHomeIds.length === 0) return [];

  const rows = await shareRequestDetailsQuery(db)
    .where(
      and(
        eq(schema.seizureRecordShareRequests.status, "pending"),
        inArray(schema.careHome.id, careHomeIds),
      ),
    )
    .orderBy(schema.seizureRecordShareRequests.createdAt);
  return rows as ShareRequestWithDetails[];
}

export async function getPendingShareRequestCountForCareHomeIds(
  db: DB,
  careHomeIds: string[],
): Promise<number> {
  if (careHomeIds.length === 0) return 0;
  const rows = await getPendingShareRequestsForCareHomeIds(db, careHomeIds);
  return rows.length;
}

export async function getExpiredPendingShareRequests(
  db: DB,
  asOf: Date,
): Promise<ShareRequestWithDetails[]> {
  const rows = await shareRequestDetailsQuery(db).where(
    and(
      eq(schema.seizureRecordShareRequests.status, "pending"),
      lt(schema.seizureRecordShareRequests.reviewDeadline, asOf.toISOString()),
    ),
  );
  return rows as ShareRequestWithDetails[];
}

export async function updateSeizureRecordShareRequestById(
  db: DB,
  id: string,
  data: DBUpdateTables["seizureRecordShareRequests"],
): Promise<DBTables["seizureRecordShareRequests"] | undefined> {
  const [updated] = await db
    .update(schema.seizureRecordShareRequests)
    .set({ ...data, updatedAt: new Date().toISOString() })
    .where(eq(schema.seizureRecordShareRequests.id, id))
    .returning();
  return updated;
}

/**
 * Atomically moves a request out of "pending" and returns the updated row,
 * or undefined if it's no longer pending - another admin already
 * approved/declined it, or the expiry sweep beat us to it. The UPDATE's
 * WHERE clause is the actual lock: Postgres only lets one concurrent writer
 * win it, so this is what prevents two admins racing to approve/decline the
 * same request (or a review racing the expiry sweep) from both proceeding.
 */
export async function claimPendingShareRequest(
  db: DB,
  id: string,
  data: DBUpdateTables["seizureRecordShareRequests"] & {
    status: DBEnums["shareRequestStatus"];
  },
): Promise<DBTables["seizureRecordShareRequests"] | undefined> {
  const [claimed] = await db
    .update(schema.seizureRecordShareRequests)
    .set({ ...data, updatedAt: new Date().toISOString() })
    .where(
      and(
        eq(schema.seizureRecordShareRequests.id, id),
        eq(schema.seizureRecordShareRequests.status, "pending"),
      ),
    )
    .returning();
  return claimed;
}

/**
 * Who should review a share request raised at this care home: direct admins
 * plus org-cascade admins - the same set that already receives today's
 * "staff shared something" heads-up, per the access model's cascade rule.
 */
export async function getShareRequestReviewerIds(
  db: DB,
  careHome: { id: string; organisationId: string | null },
): Promise<string[]> {
  const membersWithProfiles = await getCareHomeMembersWithProfiles(
    db,
    careHome.id,
  );
  const directAdminIds = membersWithProfiles
    .filter((m) => m.member.role === "admin")
    .map((m) => m.profile.id);

  const orgAdminIds = careHome.organisationId
    ? (await getOrganisationMembers(db, careHome.organisationId)).map(
        (m) => m.userId,
      )
    : [];

  return Array.from(new Set([...directAdminIds, ...orgAdminIds]));
}
