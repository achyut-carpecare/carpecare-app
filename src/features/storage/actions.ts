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

const BUCKET_NAME = process.env.SUPABASE_STORAGE_BUCKET ?? "videos";

interface UploadVideoResult {
  fileId?: string;
  error?: string;
}

interface SignedVideoUploadResult {
  path?: string;
  token?: string;
  bucket?: string;
  error?: string;
}

/**
 * Issues a short-lived signed upload URL so the browser can send the video
 * straight to Supabase Storage, instead of buffering the whole file through
 * this server first. The old approach (browser -> server action -> Supabase)
 * double-transferred every byte and was unreliable on slow/mobile
 * connections - a focus-group test showed even short clips failing to
 * upload outside a fast office connection.
 */
export async function createSignedVideoUploadUrl(
  filename: string,
): Promise<SignedVideoUploadResult> {
  try {
    const authClient = await createClient();
    const {
      data: { user },
    } = await authClient.auth.getUser();

    if (!user) {
      return { error: "You must be signed in" };
    }

    const path = generateVideoPath(filename);
    const supabase = await createServiceClient();
    const { data, error } = await supabase.storage
      .from(BUCKET_NAME)
      .createSignedUploadUrl(path);

    if (error || !data) {
      console.error("Failed to create signed upload URL:", error);
      return { error: "Failed to prepare upload. Please try again." };
    }

    return { path: data.path, token: data.token, bucket: BUCKET_NAME };
  } catch (error) {
    console.error("createSignedVideoUploadUrl failed:", error);
    return { error: "Unexpected error preparing upload" };
  }
}

/**
 * Records the uploaded video once the browser's direct upload to the
 * signed URL has completed. Confirms the object actually exists in storage
 * first, rather than trusting the client's say-so, so a dropped connection
 * never results in a seizure record pointing at a video that isn't there.
 */
export async function finalizeVideoUpload(input: {
  path: string;
  mimeType: string;
  sizeBytes: number;
}): Promise<UploadVideoResult> {
  try {
    const authClient = await createClient();
    const {
      data: { user },
    } = await authClient.auth.getUser();

    if (!user) {
      return { error: "You must be signed in" };
    }

    if (!input.path) {
      return { error: "Invalid upload" };
    }

    const supabase = await createServiceClient();
    const { data: info, error: infoError } = await supabase.storage
      .from(BUCKET_NAME)
      .info(input.path);

    if (infoError || !info) {
      console.error("Uploaded video could not be verified:", infoError);
      return { error: "Upload could not be verified. Please try again." };
    }

    if (!info.size) {
      return { error: "Uploaded video file is empty. Please try again." };
    }

    const dbFile = await createFile(db, {
      s3Key: input.path,
      mimeType: input.mimeType || "video/mp4",
      sizeBytes: info.size ?? input.sizeBytes,
      uploadedBy: user.id,
    });

    return { fileId: dbFile.id };
  } catch (error) {
    console.error("finalizeVideoUpload failed:", error);
    return { error: "Unexpected error finishing upload" };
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
