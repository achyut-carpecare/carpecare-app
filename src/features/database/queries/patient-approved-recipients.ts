import { eq } from "drizzle-orm";
import { schema, type DB } from "..";
import type { DBInsertTables, DBTables } from "../types";

export async function getApprovedRecipientsForPatient(
  db: DB,
  patientId: string,
): Promise<DBTables["patientApprovedRecipients"][]> {
  return await db
    .select()
    .from(schema.patientApprovedRecipients)
    .where(eq(schema.patientApprovedRecipients.patientId, patientId))
    .orderBy(schema.patientApprovedRecipients.email);
}

export async function upsertApprovedRecipient(
  db: DB,
  data: DBInsertTables["patientApprovedRecipients"],
): Promise<void> {
  await db
    .insert(schema.patientApprovedRecipients)
    .values(data)
    .onConflictDoNothing();
}
