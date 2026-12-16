"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileText,
  Scissors,
  Video,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { VideoTrimmer } from "@/features/seizure-records/components/video-trimmer";
import { UploadProgressDialog } from "@/features/seizure-records/components/upload-progress-dialog";
import { useSimulatedUploadProgress } from "@/features/seizure-records/lib/use-upload-progress";
import { SEIZURE_TYPES } from "@/features/seizure-records/constants";
import { createSeizureRecordAction } from "../lib/actions";
import { uploadVideo } from "@/features/storage/lib/upload-video";
import { MAX_VIDEO_FILE_SIZE_MB } from "@/features/storage/constants";
import { toast } from "@/components/ui/sonner";
import { formatDuration } from "@/features/dashboard/lib/format";

function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

interface NewSeizureRecordFormProps {
  careHomeId: string;
  patientId: string;
  patientName: string;
}

export function NewSeizureRecordForm({
  careHomeId,
  patientId,
  patientName,
}: NewSeizureRecordFormProps) {
  const router = useRouter();

  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [trimmedFile, setTrimmedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadAttempt, setUploadAttempt] = useState(0);
  const [uploadRetryMessage, setUploadRetryMessage] = useState<string | null>(
    null,
  );
  const [videoDurationSeconds, setVideoDurationSeconds] = useState<
    number | null
  >(null);
  const uploadProgress = useSimulatedUploadProgress(
    isUploading,
    trimmedFile?.size,
    uploadAttempt,
  );

  // Refreshing or closing the tab mid-upload loses the whole event, not
  // just the video - a focus-group tester hit exactly this. The browser's
  // own confirmation prompt is the one thing that can actually stop it,
  // not just a warning label.
  useEffect(() => {
    if (!isUploading) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isUploading]);
  const [formData, setFormData] = useState({
    recordedAt: toLocalDateTimeInputValue(new Date()),
    durationSeconds: "",
    seizureType: "",
    seizureTypeOther: "",
    notes: "",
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

  function handleTrimComplete(
    file: File,
    durationSeconds: number,
    videoStartDate: Date | null,
    trimStartSeconds: number,
  ) {
    const clipLength = Math.max(1, Math.round(durationSeconds));
    setTrimmedFile(file);
    setVideoDurationSeconds(clipLength);
    setFormData((prev) => ({
      ...prev,
      // Pre-fill the event duration from the clip length as a starting
      // point only - only if the carer hasn't already entered one, since
      // the actual seizure is often shorter than the trimmed clip.
      durationSeconds: prev.durationSeconds || clipLength.toString(),
      recordedAt:
        videoStartDate != null
          ? toLocalDateTimeInputValue(
              new Date(videoStartDate.getTime() + trimStartSeconds * 1000),
            )
          : prev.recordedAt,
    }));
    toast.success("Video trimmed and ready");
  }

  function handleRemoveVideo() {
    setTrimmedFile(null);
    setVideoDurationSeconds(null);
  }

  async function handleSubmit() {
    setIsSubmitting(true);
    setIsUploading(true);
    setUploadAttempt(1);
    setUploadRetryMessage(null);

    let videoId: string | undefined;

    if (trimmedFile) {
      if (trimmedFile.size > MAX_VIDEO_FILE_SIZE_MB * 1024 * 1024) {
        setIsUploading(false);
        setIsSubmitting(false);
        toast.error(
          `Trimmed video is over ${MAX_VIDEO_FILE_SIZE_MB} MB - trim it shorter and try again.`,
        );
        return;
      }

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
      setIsUploading(false);

      if (uploadResult.error) {
        setIsSubmitting(false);
        toast.error(uploadResult.error);
        return;
      }

      videoId = uploadResult.fileId;
    } else {
      setIsUploading(false);
    }

    const result = await createSeizureRecordAction({
      patientId,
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

    if (result.record) {
      toast.success("Seizure event recorded");
      router.push(
        `/app/care-homes/${careHomeId}/patients/${patientId}/seizure-records/${result.record.id}`,
      );
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <Link
        href={`/app/care-homes/${careHomeId}/patients/${patientId}`}
        className="inline-flex items-center text-sm font-semibold text-primary-text hover:underline"
      >
        <ArrowLeft className="w-4 h-4 mr-1" />
        Back to resident
      </Link>

      <div className="space-y-1">
        <h1 className="text-2xl font-bold">Record event for {patientName}</h1>
        <p className="text-muted-foreground">Step {step} of 3</p>
      </div>

      {step === 1 && (
        <Card className="rounded-2xl">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Scissors className="w-5 h-5 text-primary-text" />
              Pick and trim video
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <VideoTrimmer
              onTrimComplete={handleTrimComplete}
              onClear={handleRemoveVideo}
            />
            {trimmedFile && (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-muted px-3 py-2 text-sm">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Video className="w-4 h-4" />
                  Video attached
                  {videoDurationSeconds != null &&
                    ` · ${formatDuration(videoDurationSeconds)}`}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleRemoveVideo}
                  className="rounded-lg text-destructive hover:text-destructive"
                >
                  <X className="w-4 h-4 mr-1" />
                  Remove video
                </Button>
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setTrimmedFile(null);
                  setVideoDurationSeconds(null);
                  setStep(2);
                }}
                className="rounded-xl"
              >
                Continue without video
              </Button>
              <Button
                onClick={() => setStep(2)}
                disabled={!trimmedFile}
                className="rounded-xl"
              >
                Continue
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 2 && (
        <Card className="rounded-2xl">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <FileText className="w-5 h-5 text-primary-text" />
              Event details for {patientName}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="recordedAt">Date & time</Label>
                <Input
                  id="recordedAt"
                  type="datetime-local"
                  value={formData.recordedAt}
                  onChange={(e) => updateField("recordedAt", e.target.value)}
                  className="rounded-xl"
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
                />
                <p className="text-xs text-muted-foreground">
                  How long the seizure itself lasted - this can be shorter than
                  the video clip.
                </p>
              </div>
            </div>

            {videoDurationSeconds != null && (
              <div className="text-sm text-muted-foreground bg-muted rounded-xl px-3 py-2">
                Video clip length: {formatDuration(videoDurationSeconds)}
              </div>
            )}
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
            <div className="flex justify-between">
              <Button
                variant="outline"
                onClick={() => setStep(1)}
                className="rounded-xl"
              >
                Back
              </Button>
              <Button
                onClick={() => setStep(3)}
                disabled={!resolvedSeizureType}
                className="rounded-xl"
              >
                Review
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 3 && (
        <Card className="rounded-2xl">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Check className="w-5 h-5 text-primary-text" />
              Review and save
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="bg-muted rounded-xl p-4 space-y-2 text-sm">
              <div>
                <span className="font-semibold">Resident:</span> {patientName}
              </div>
              <div>
                <span className="font-semibold">Date & time:</span>{" "}
                {new Date(formData.recordedAt).toLocaleString("en-GB")}
              </div>
              <div>
                <span className="font-semibold">Event duration:</span>{" "}
                {formData.durationSeconds
                  ? formatDuration(Number(formData.durationSeconds))
                  : "—"}
              </div>
              {videoDurationSeconds != null && (
                <div>
                  <span className="font-semibold">Video length:</span>{" "}
                  {formatDuration(videoDurationSeconds)}
                </div>
              )}
              <div>
                <span className="font-semibold">Type:</span>{" "}
                {resolvedSeizureType || "—"}
              </div>
              <div>
                <span className="font-semibold">Notes:</span>{" "}
                {formData.notes || "—"}
              </div>
              <div>
                <span className="font-semibold">Video:</span>{" "}
                {trimmedFile ? trimmedFile.name : "No video attached"}
              </div>
            </div>
            <div className="flex justify-between">
              <Button
                variant="outline"
                onClick={() => setStep(2)}
                className="rounded-xl"
              >
                Back
              </Button>
              <Button
                onClick={handleSubmit}
                disabled={isSubmitting || isUploading}
                className="rounded-xl"
              >
                {isUploading
                  ? "Uploading video..."
                  : isSubmitting
                    ? "Saving..."
                    : "Save event"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <UploadProgressDialog
        open={isUploading}
        progress={uploadProgress}
        retryMessage={uploadRetryMessage}
      />
    </div>
  );
}
