/**
 * Client-side: shrink a photo before it is uploaded. Anything wider than
 * `maxWidth`, or heavier than `keepBytes`, is redrawn at most `maxWidth`
 * wide as WebP. Photos are served as they are stored, so this is what keeps
 * pages light.
 *
 * Never makes a file worse: the original is kept if the browser cannot
 * decode or encode it, if it is a GIF or SVG (animation and vectors would be
 * lost), or if the WebP comes out no smaller.
 */
export async function shrinkImage(
  file: File,
  { maxWidth = 1600, keepBytes = 400 * 1024 }: { maxWidth?: number; keepBytes?: number } = {},
): Promise<File> {
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxWidth / bitmap.width);
    if (scale === 1 && file.size <= keepBytes) {
      bitmap.close();
      return file;
    }
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', 0.85),
    );
    // Some browsers fall back to PNG when WebP encoding is unsupported; keep
    // whichever is smaller.
    if (!blob || blob.size >= file.size) return file;
    const base = (file.name || 'image').replace(/\.[^.]+$/, '') || 'image';
    const ext = blob.type === 'image/webp' ? 'webp' : 'png';
    return new File([blob], `${base}.${ext}`, { type: blob.type });
  } catch {
    return file;
  }
}

export type UploadedAsset = {
  id: string;
  url: string;
  filename: string;
  altText: string | null;
  width: number | null;
  height: number | null;
};

/** Shrink, then upload to the media library, optionally into a folder. */
export async function uploadToLibrary(
  file: File,
  options: { folderId?: string | null; folderName?: string | null; altText?: string } = {},
): Promise<{ asset: UploadedAsset } | { error: string }> {
  const body = new FormData();
  body.append('file', await shrinkImage(file));
  if (options.folderId) body.append('folderId', options.folderId);
  if (options.folderName) body.append('folderName', options.folderName);
  if (options.altText) body.append('altText', options.altText);
  try {
    const res = await fetch('/api/admin/media', { method: 'POST', body });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { error: data.error ?? `Upload failed (${res.status}).` };
    return { asset: data.asset as UploadedAsset };
  } catch {
    return { error: 'Network error during upload.' };
  }
}

/**
 * Runs `task` over `items`, `limit` at a time, reporting progress. Uploading
 * one by one is slow; all at once trips the upload rate limit and saturates a
 * phone connection.
 */
export async function runLimited<T>(
  items: T[],
  limit: number,
  task: (item: T) => Promise<boolean>,
  onProgress?: (done: number, failed: number) => void,
): Promise<{ done: number; failed: number }> {
  let done = 0;
  let failed = 0;
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++];
      const ok = await task(item).catch(() => false);
      done += 1;
      if (!ok) failed += 1;
      onProgress?.(done, failed);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return { done, failed };
}
