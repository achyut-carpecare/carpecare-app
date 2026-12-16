"use client";

import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";

interface UploadProgressDialogProps {
  open: boolean;
  progress: number;
  retryMessage?: string | null;
}

export function UploadProgressDialog({
  open,
  progress,
  retryMessage,
}: UploadProgressDialogProps) {
  return (
    <Dialog open={open}>
      <DialogContent
        showCloseButton={false}
        className="sm:max-w-sm text-center"
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <div className="mx-auto mb-1 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <Loader2 className="h-6 w-6 animate-spin text-primary-text" />
          </div>
          <DialogTitle className="text-center">Uploading video</DialogTitle>
          <DialogDescription className="text-center">
            {retryMessage ?? "This can take a moment on a slower connection."}
          </DialogDescription>
        </DialogHeader>

        <Progress value={progress} />

        <p className="text-xs text-muted-foreground">
          Please don&apos;t refresh or close this page until the upload finishes
          - you&apos;ll lose this event if you do.
        </p>
      </DialogContent>
    </Dialog>
  );
}
