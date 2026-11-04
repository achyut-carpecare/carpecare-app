"use server";

import { db } from "@/features/database";
import {
  createFile,
  deleteFileById,
  getFileById,
} from "@/features/database/queries";
import { createClient } from "@/features/auth/server";
import { createServiceClient } from "./server";
import { generateVideoPath, getVideoExtension, isVideoFile } from "./lib/utils";
import { MAX_VIDEO_FILE_SIZE_MB } from "./constants";

const BUCKET_NAME = process.env.SUPABASE_STORAGE_BUCKET ?? "videos";

interface UploadVideoResult {
  fileId?: string;
  error?: string;
}

export async function uploadVideoFile(
  formData: FormData,
): Promise<UploadVideoResult> {
  try {
    const authClient = await createClient();
    const {
      data: { user },
    } = await authClient.auth.getUser();

    if (!user) {
      return { error: "You must be signed in" };
    }

    const file = formData.get("video") as File | null;

    if (!file || !isVideoFile(file)) {
      return { error: "A valid video file is required" };
    }

    if (file.size === 0) {
      return { error: "Video file is empty" };
    }

    if (file.size > MAX_VIDEO_FILE_SIZE_MB * 1024 * 1024) {
      return { error: `Video must be under ${MAX_VIDEO_FILE_SIZE_MB} MB` };
    }

    const supabase = await createServiceClient();
    const path = generateVideoPath(file);

    const { data, error: uploadError } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(path, file, {
        contentType: file.type || "video/mp4",
        upsert: false,
      });

    if (uploadError || !data?.path) {
      console.error("Storage upload failed:", uploadError);
      return { error: "Failed to upload video. Please try again." };
    }

    const dbFile = await createFile(db, {
      s3Key: data.path,
      mimeType: file.type || "video/mp4",
      sizeBytes: file.size,
      uploadedBy: user.id,
    });

    return { fileId: dbFile.id };
  } catch (error) {
    console.error("Upload video action failed:", error);
    return { error: "Unexpected error uploading video" };
  }
}

/**
 * Verifies the caller actually uploaded the given file (rather than passing
 * an arbitrary id belonging to someone else's video) before it's allowed to
 * be attached to a seizure record.
 */
export async function assertOwnsVideoFile(fileId: string, userId: string) {
  const file = await getFileById(db, fileId);
  if (!file || file.uploadedBy !== userId) {
    return false;
  }
  return true;
}

export async function deleteVideoFile(fileId: string): Promise<void> {
  try {
    const file = await getFileById(db, fileId);
    if (!file) return;

    if (file.s3Key) {
      const supabase = await createServiceClient();
      const { error } = await supabase.storage
        .from(BUCKET_NAME)
        .remove([file.s3Key]);
      if (error) {
        console.error("Failed to remove video from storage:", error);
      }
    }

    await deleteFileById(db, fileId);
  } catch (error) {
    console.error("Failed to delete video file:", error);
  }
}

export async function getSignedVideoUrl(s3Key: string, expiresInSeconds = 300) {
  const supabase = await createServiceClient();

  const { data, error } = await supabase.storage
    .from(BUCKET_NAME)
    .createSignedUrl(s3Key, expiresInSeconds);

  if (error || !data?.signedUrl) {
    console.error("Failed to create signed URL:", error);
    return null;
  }

  return data.signedUrl;
}

export { getVideoExtension, isVideoFile };
