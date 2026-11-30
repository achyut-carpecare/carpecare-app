import { and, isNull, eq } from "drizzle-orm";
import { schema, type DB } from "..";
import type { DBInsertTables, DBTables, DBUpdateTables } from "../types";

/** Establishments not currently part of any organisation - candidates to attach to one. */
export async function getStandaloneCareHomes(
  db: DB,
): Promise<DBTables["careHome"][]> {
  return await db
    .select()
    .from(schema.careHome)
    .where(isNull(schema.careHome.organisationId));
}

/**
 * Standalone establishments a specific user already belongs to - the
 * attach candidate pool for an Org Admin who isn't a System Admin, who can
 * only bring in establishments they already have a relationship with.
 */
export async function getStandaloneCareHomesForUser(
  db: DB,
  userId: string,
): Promise<DBTables["careHome"][]> {
  const rows = await db
    .select({ careHome: schema.careHome })
    .from(schema.careHomeMembers)
    .innerJoin(
      schema.careHome,
      eq(schema.careHomeMembers.careHomeId, schema.careHome.id),
    )
    .where(
      and(
        eq(schema.careHomeMembers.userId, userId),
        isNull(schema.careHome.organisationId),
      ),
    );
  return rows.map((r) => r.careHome);
}

export async function getCareHomes(
  db: DB,
  {
    offset,
    limit,
  }: {
    offset?: number;
    limit?: number;
  } = {},
): Promise<DBTables["careHome"][]> {
  return await db
    .select()
    .from(schema.careHome)
    .limit(limit ?? 100)
    .offset(offset ?? 0);
}

export async function getCareHomeById(
  db: DB,
  id: string,
): Promise<DBTables["careHome"] | undefined> {
  const [careHome] = await db
    .select()
    .from(schema.careHome)
    .where(eq(schema.careHome.id, id));
  return careHome;
}

export async function createCareHome(
  db: DB,
  data: DBInsertTables["careHome"],
): Promise<DBTables["careHome"]> {
  const [careHome] = await db.insert(schema.careHome).values(data).returning();
  return careHome;
}

export async function updateCareHomeById(
  db: DB,
  id: string,
  data: DBUpdateTables["careHome"],
): Promise<DBTables["careHome"] | undefined> {
  const [updatedCareHome] = await db
    .update(schema.careHome)
    .set(data)
    .where(eq(schema.careHome.id, id))
    .returning();
  return updatedCareHome;
}

export async function deleteCareHomeById(
  db: DB,
  id: string,
): Promise<DBTables["careHome"] | undefined> {
  const [deletedCareHome] = await db
    .delete(schema.careHome)
    .where(eq(schema.careHome.id, id))
    .returning();
  return deletedCareHome;
}
