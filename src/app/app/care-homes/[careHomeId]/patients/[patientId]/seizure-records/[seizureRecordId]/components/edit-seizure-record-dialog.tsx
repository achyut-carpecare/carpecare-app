"use client";

import { useEffect, useState } from "react";
import { Pencil, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SEIZURE_TYPES } from "@/features/seizure-records/constants";
import { VideoTrimmer } from "@/features/seizure-records/components/video-trimmer";
import { UploadProgressDialog } from "@/features/seizure-records/components/upload-progress-dialog";
import { useSimulatedUploadProgress } from "@/features/seizure-records/lib/use-upload-progress";
import { updateSeizureRecordAction } from "../lib/actions";
import { uploadVideo } from "@/features/storage/lib/upload-video";
import { MAX_VIDEO_FILE_SIZE_MB } from "@/features/storage/constants";
import { toast } from "@/components/ui/sonner";

function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

interface EditSeizureRecordDialogProps {
  careHomeId: string;
  patientId: string;
  seizureRecordId: string;
  initial: {
    recordedAt: string | null;
    durationSeconds: number | null;
    seizureType: string | null;
    notes: string | null;
    hasVideo: boolean;
  };
}

function getSeizureTypeSelectValue(initialType: string | null): string {
  if (!initialType) return "";
  if (SEIZURE_TYPES.includes(initialType as (typeof SEIZURE_TYPES)[number])) {
    return initialType;
  }
  return "Other";
}

export function EditSeizureRecordDialog({
  careHomeId,
  patientId,
  seizureRecordId,
  initial,
}: EditSeizureRecordDialogProps) {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [uploadAttempt, setUploadAttempt] = useState(0);
  const [uploadRetryMessage, setUploadRetryMessage] = useState<string | null>(
    null,
  );
  const [trimmedFile, setTrimmedFile] = useState<File | null>(null);
  const [videoDurationSeconds, setVideoDurationSeconds] = useState<
    number | null
  >(null);
  const uploadProgress = useSimulatedUploadProgress(
    isUploadingVideo,
    trimmedFile?.size,
    uploadAttempt,
  );

  // Refreshing or closing the tab mid-upload loses the whole edit, not
  // just the video - the browser's own confirmation prompt is the one
  // thing that can actually stop it, not just a warning label.
  useEffect(() => {
    if (!isUploadingVideo) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isUploadingVideo]);
  const initialSeizureTypeSelectValue = getSeizureTypeSelectValue(
    initial.seizureType,
  );
  const isOther = initialSeizureTypeSelectValue === "Other";

  const [formData, setFormData] = useState({
    recordedAt: initial.recordedAt
      ? toLocalDateTimeInputValue(new Date(initial.recordedAt))
      : toLocalDateTimeInputValue(new Date()),
    durationSeconds: initial.durationSeconds?.toString() ?? "",
    seizureType: initialSeizureTypeSelectValue,
    seizureTypeOther: isOther ? (initial.seizureType ?? "") : "",
    notes: initial.notes ?? "",
  });

  const resolvedSeizureType =
    formData.seizureType === "Other"
      ? formData.seizureTypeOther.trim()
      : formData.seizureType;

  function updateField<K extends keyof typeof formData>(
    field: K,
    value: (typeof formData)[K],
  ) {
    setFormData((prev) => ({ ...prev, [field]: value }));
  }

  function handleTrimComplete(file: File, durationSeconds: number) {
    const clipLength = Math.max(1, Math.round(durationSeconds));
    setTrimmedFile(file);
    setVideoDurationSeconds(clipLength);
    // Pre-fill the event duration if it isn't set yet, same as the
    // create flow - only a starting point, still editable.
    setFormData((prev) => ({
      ...prev,
      durationSeconds: prev.durationSeconds || clipLength.toString(),
    }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setIsSubmitting(true);

    let videoId: string | undefined;

    if (trimmedFile) {
      if (trimmedFile.size > MAX_VIDEO_FILE_SIZE_MB * 1024 * 1024) {
        setIsSubmitting(false);
        toast.error(
          `Trimmed video is over ${MAX_VIDEO_FILE_SIZE_MB} MB - trim it shorter and try again.`,
        );
        return;
      }

      setIsUploadingVideo(true);
      setUploadAttempt(1);
      setUploadRetryMessage(null);
      const uploadResult = await uploadVideo(trimmedFile, {
        onRetry: (attempt, maxAttempts) => {
          setUploadAttempt(attempt);
          setUploadRetryMessage(
            `Upload interrupted, retrying (${attempt}/${maxAttempts})...`,
          );
          toast.info(
            `Upload interrupted, retrying (${attempt}/${maxAttempts})...`,
          );
        },
      });
      setIsUploadingVideo(false);

      if (uploadResult.error) {
        setIsSubmitting(false);
        toast.error(uploadResult.error);
        return;
      }

      videoId = uploadResult.fileId;
    }

    const result = await updateSeizureRecordAction({
      careHomeId,
      patientId,
      seizureRecordId,
      recordedAt: new Date(formData.recordedAt).toISOString(),
      durationSeconds: Number(formData.durationSeconds),
      videoDurationSeconds: videoDurationSeconds ?? undefined,
      seizureType: resolvedSeizureType,
      notes: formData.notes,
      videoId,
    });

    setIsSubmitting(false);

    if (result.error) {
      toast.error(result.error);
      return;
    }

    toast.success("Seizure record updated");
    setOpen(false);
  }

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setFormData({
        recordedAt: initial.recordedAt
          ? toLocalDateTimeInputValue(new Date(initial.recordedAt))
          : toLocalDateTimeInputValue(new Date()),
        durationSeconds: initial.durationSeconds?.toString() ?? "",
        seizureType: initialSeizureTypeSelectValue,
        seizureTypeOther: isOther ? (initial.seizureType ?? "") : "",
        notes: initial.notes ?? "",
      });
      setTrimmedFile(null);
      setVideoDurationSeconds(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="secondary" className="rounded-xl">
          <Pencil className="w-4 h-4 mr-2" />
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl rounded-2xl max-h-[90vh] overflow-y-auto">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Edit event</DialogTitle>
            <DialogDescription>
              Update the date, duration, type, notes, and video for this seizure
              record.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="recordedAt">Date & time</Label>
                <Input
                  id="recordedAt"
                  type="datetime-local"
                  value={formData.recordedAt}
                  onChange={(e) => updateField("recordedAt", e.target.value)}
                  className="rounded-xl"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="duration">Event duration (seconds)</Label>
                <Input
                  id="duration"
                  type="number"
                  min={1}
                  value={formData.durationSeconds}
                  onChange={(e) =>
                    updateField("durationSeconds", e.target.value)
                  }
                  placeholder="e.g. 83"
                  className="rounded-xl"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="type">Seizure type</Label>
              <Select
                value={formData.seizureType}
                onValueChange={(value) => updateField("seizureType", value)}
              >
                <SelectTrigger id="type" className="w-full rounded-xl">
                  <SelectValue placeholder="Select a seizure type" />
                </SelectTrigger>
                <SelectContent className="rounded-2xl">
                  {SEIZURE_TYPES.map((type) => (
                    <SelectItem key={type} value={type} className="rounded-xl">
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {formData.seizureType === "Other" && (
              <div className="space-y-2">
                <Label htmlFor="typeOther">Other seizure type</Label>
                <Input
                  id="typeOther"
                  value={formData.seizureTypeOther}
                  onChange={(e) =>
                    updateField("seizureTypeOther", e.target.value)
                  }
                  placeholder="Describe the seizure type"
                  className="rounded-xl"
                  required
                />
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="notes">Notes</Label>
              <Textarea
                id="notes"
                value={formData.notes}
                onChange={(e) => updateField("notes", e.target.value)}
                placeholder="What happened? How did recovery go?"
                className="rounded-xl min-h-[120px]"
              />
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <Video className="w-4 h-4" />
                {initial.hasVideo ? "Replace video" : "Add video"}
              </Label>
              <p className="text-xs text-muted-foreground">
                {initial.hasVideo
                  ? "This record already has a video. Pick and trim a new one to replace it, or leave this alone to keep the existing video."
                  : "No video attached yet. Pick and trim one to add it."}
              </p>
              <VideoTrimmer
                onTrimComplete={handleTrimComplete}
                onClear={() => {
                  setTrimmedFile(null);
                  setVideoDurationSeconds(null);
                }}
              />
            </div>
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
              disabled={isSubmitting || !resolvedSeizureType}
              className="rounded-xl"
            >
              {isUploadingVideo
                ? "Uploading video..."
                : isSubmitting
                  ? "Saving..."
                  : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>

      <UploadProgressDialog
        open={isUploadingVideo}
        progress={uploadProgress}
        retryMessage={uploadRetryMessage}
      />
    </Dialog>
  );
}
