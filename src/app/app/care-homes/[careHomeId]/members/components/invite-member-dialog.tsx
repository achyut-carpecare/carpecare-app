"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { inviteMemberAction } from "../lib/actions";
import { toast } from "@/components/ui/sonner";

interface PatientOption {
  id: string;
  firstName: string | null;
  lastName: string | null;
}

interface InviteMemberDialogProps {
  careHomeId: string;
  patients: PatientOption[];
}

const ROLE_DESCRIPTIONS: Record<"admin" | "member" | "it_admin", string> = {
  admin:
    "Full access to residents and records here, plus inviting/removing staff and changing roles.",
  member:
    "Can view, record, and share records for residents they're given access to below.",
  it_admin:
    "Can manage logins and resident access, but can't view or edit clinical records.",
};

function formatPatientName(patient: PatientOption) {
  return (
    [patient.firstName, patient.lastName].filter(Boolean).join(" ") ||
    "Unnamed resident"
  );
}

export function InviteMemberDialog({
  careHomeId,
  patients,
}: InviteMemberDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "member" | "it_admin">("member");
  const [accessMode, setAccessMode] = useState<"home_wide" | "person_scoped">(
    "home_wide",
  );
  const [selectedPatientIds, setSelectedPatientIds] = useState<Set<string>>(
    new Set(),
  );

  function togglePatient(patientId: string, checked: boolean) {
    setSelectedPatientIds((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(patientId);
      } else {
        next.delete(patientId);
      }
      return next;
    });
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setIsSubmitting(true);

    const result = await inviteMemberAction({
      careHomeId,
      email,
      role,
      accessMode: role === "member" ? accessMode : "home_wide",
      patientIds:
        role === "member" && accessMode === "person_scoped"
          ? Array.from(selectedPatientIds)
          : [],
    });

    setIsSubmitting(false);

    if (result.error) {
      toast.error(result.error);
      return;
    }

    toast.success("Invitation sent");
    setEmail("");
    setRole("member");
    setAccessMode("home_wide");
    setSelectedPatientIds(new Set());
    setOpen(false);
    router.refresh();
  }

  const canSubmit = email.trim().includes("@");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" className="rounded-xl">
          <Plus className="w-4 h-4 mr-2" />
          Invite member
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md rounded-2xl">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Invite team member</DialogTitle>
            <DialogDescription>
              Send a secure email invitation to join this establishment. They
              will verify their email with a one-time code before joining.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="colleague@example.com"
                className="rounded-xl"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="role">Role</Label>
              <Select
                value={role}
                onValueChange={(value) =>
                  setRole(value as "admin" | "member" | "it_admin")
                }
              >
                <SelectTrigger id="role" className="rounded-xl">
                  <SelectValue placeholder="Select a role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="member">Member</SelectItem>
                  <SelectItem value="it_admin">IT Admin</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {ROLE_DESCRIPTIONS[role]}
              </p>
            </div>

            {role === "member" && (
              <div className="space-y-2">
                <Label>Access</Label>
                <RadioGroup
                  value={accessMode}
                  onValueChange={(value) =>
                    setAccessMode(value as "home_wide" | "person_scoped")
                  }
                >
                  <div className="flex items-start gap-3 rounded-xl border p-3">
                    <RadioGroupItem value="home_wide" id="invite_home_wide" />
                    <Label htmlFor="invite_home_wide" className="font-normal">
                      <span className="font-medium block">
                        Every resident at this establishment
                      </span>
                      <span className="text-sm text-muted-foreground">
                        The default - matches most staff.
                      </span>
                    </Label>
                  </div>
                  <div className="flex items-start gap-3 rounded-xl border p-3">
                    <RadioGroupItem
                      value="person_scoped"
                      id="invite_person_scoped"
                    />
                    <Label
                      htmlFor="invite_person_scoped"
                      className="font-normal"
                    >
                      <span className="font-medium block">
                        Only specific residents
                      </span>
                      <span className="text-sm text-muted-foreground">
                        Applies as soon as they accept - they never get
                        everyone-access in the meantime.
                      </span>
                    </Label>
                  </div>
                </RadioGroup>

                {accessMode === "person_scoped" && (
                  <div className="space-y-2 max-h-56 overflow-y-auto rounded-xl border p-3">
                    {patients.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No residents yet.
                      </p>
                    ) : (
                      patients.map((patient) => (
                        <div
                          key={patient.id}
                          className="flex items-center gap-2.5"
                        >
                          <Checkbox
                            id={`invite-patient-${patient.id}`}
                            checked={selectedPatientIds.has(patient.id)}
                            onCheckedChange={(checked) =>
                              togglePatient(patient.id, checked === true)
                            }
                          />
                          <Label
                            htmlFor={`invite-patient-${patient.id}`}
                            className="font-normal"
                          >
                            {formatPatientName(patient)}
                          </Label>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || !canSubmit}
              className="rounded-xl"
            >
              {isSubmitting ? "Sending..." : "Send invitation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
