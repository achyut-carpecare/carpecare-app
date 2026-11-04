import { notFound } from "next/navigation";
import { requirePatientMutationAccess } from "@/features/auth/guards";
import { db } from "@/features/database";
import { getPatientById } from "@/features/database/queries";
import { AccessDenied } from "@/features/dashboard/components/access-denied";
import { formatName } from "@/features/dashboard/lib/format";
import { NewSeizureRecordForm } from "./components/new-seizure-record-form";

interface NewSeizureRecordPageProps {
  params: Promise<{ careHomeId: string; patientId: string }>;
}

export default async function NewSeizureRecordPage({
  params,
}: NewSeizureRecordPageProps) {
  const { careHomeId, patientId } = await params;

  const auth = await requirePatientMutationAccess(patientId);
  if (auth.error) {
    return <AccessDenied />;
  }

  const patient = await getPatientById(db, patientId, { careHomeId });
  if (!patient) {
    notFound();
  }

  return (
    <NewSeizureRecordForm
      careHomeId={careHomeId}
      patientId={patientId}
      patientName={formatName(patient.firstName, patient.lastName)}
    />
  );
}
