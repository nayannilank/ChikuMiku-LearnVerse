import * as ImageManipulator from "expo-image-manipulator";

export type PreparedImage = {
  uri: string;
  blob: Blob;
  contentType: string;
};

/**
 * Downscale + JPEG-compress a picked/captured image before upload. This keeps
 * uploads small (cost-effectiveness, Requirement 12.5) while preserving enough
 * resolution for OCR. Returns a blob ready for a presigned-URL PUT.
 */
export async function prepareImageForUpload(uri: string): Promise<PreparedImage> {
  const manipulated = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: 1600 } }],
    { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG },
  );

  const response = await fetch(manipulated.uri);
  const blob = await response.blob();
  return { uri: manipulated.uri, blob, contentType: "image/jpeg" };
}

/** Upload a prepared image blob to S3 via a presigned PUT URL. */
export async function uploadToPresignedUrl(
  uploadUrl: string,
  blob: Blob,
  contentType: string,
): Promise<void> {
  const res = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: blob,
  });
  if (!res.ok) {
    throw new Error(`Image upload failed (${res.status})`);
  }
}
