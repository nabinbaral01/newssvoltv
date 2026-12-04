'use client';

/**
 * next/image loader. Vercel's image optimiser is not used: on the free plan
 * its monthly transformation quota runs out, after which every size it has
 * not cached yet answers 402 and the picture shows as broken.
 *
 * Photos live in Cloudflare R2 at media.thevoltv.com and are served from
 * there. With NEXT_PUBLIC_IMAGE_RESIZE=cloudflare (set once "Transformations"
 * is enabled for the thevoltv.com zone in the Cloudflare dashboard), each
 * size is resized and converted to WebP/AVIF by Cloudflare at the edge;
 * otherwise the stored file is served as it is. Uploads are already shrunk to
 * at most 1600px WebP in the editor, so the plain file is a sensible size.
 *
 * Anything else (local dev uploads, seeded SVG covers, Google avatars) is
 * returned unchanged.
 */
const MEDIA_ORIGIN = 'https://media.thevoltv.com/';
const CLOUDFLARE_RESIZE = process.env.NEXT_PUBLIC_IMAGE_RESIZE === 'cloudflare';

export default function imageLoader({
  src,
  width,
  quality,
}: {
  src: string;
  width: number;
  quality?: number;
}): string {
  if (!src.startsWith(MEDIA_ORIGIN)) return src;

  if (CLOUDFLARE_RESIZE) {
    const path = src.slice(MEDIA_ORIGIN.length);
    return `${MEDIA_ORIGIN}cdn-cgi/image/width=${width},quality=${quality ?? 75},format=auto,fit=scale-down/${path}`;
  }

  // The same file at every width. The query keeps each srcset entry distinct
  // (Next requires the loader to use the width); R2 ignores it.
  return `${src}?w=${width}`;
}
