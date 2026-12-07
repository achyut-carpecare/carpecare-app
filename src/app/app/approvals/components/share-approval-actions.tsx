"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/sonner";
import {
  approveShareRequestAction,
  declineShareRequestAction,
} from "../lib/actions";

interface ShareApprovalActionsProps {
  requestId: string;
}

export function ShareApprovalActions({ requestId }: ShareApprovalActionsProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [declineOpen, setDeclineOpen] = useState(false);
  const [reason, setReason] = useState("");

  function handleApprove() {
    startTransition(async () => {
      const result = await approveShareRequestAction({ requestId });
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Share approved and sent");
      router.refresh();
    });
  }

  function handleDecline() {
    startTransition(async () => {
      const result = await declineShareRequestAction({ requestId, reason });
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Share request declined");
      setDeclineOpen(false);
      setReason("");
      router.refresh();
    });
  }

  return (
    <div className="flex justify-end gap-2">
      <Button
        size="sm"
        className="rounded-xl"
        disabled={isPending}
        onClick={handleApprove}
      >
        <Check className="w-4 h-4 mr-1" />
        Approve
      </Button>

      <Dialog open={declineOpen} onOpenChange={setDeclineOpen}>
        <DialogTrigger asChild>
          <Button
            size="sm"
            variant="outline"
            className="rounded-xl text-destructive"
            disabled={isPending}
          >
            <X className="w-4 h-4 mr-1" />
            Decline
          </Button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Decline share request</DialogTitle>
            <DialogDescription>
              The link won&apos;t be sent. You can optionally let the submitter
              know why.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="decline-reason">Reason (optional)</Label>
            <Textarea
              id="decline-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Not needed, recipient already has access"
              className="rounded-xl"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="rounded-xl"
              onClick={() => setDeclineOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="rounded-xl"
              disabled={isPending}
              onClick={handleDecline}
            >
              {isPending ? "Declining..." : "Decline request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
