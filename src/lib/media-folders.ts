import type { Prisma } from '@prisma/client';

import { prisma } from '@/lib/prisma';

export const FOLDER_NAME_MAX = 60;

export type FolderRow = { id: string; name: string; count: number };

/** Folder names are trimmed, single-spaced and capped; empty means none. */
export function cleanFolderName(value: unknown): string | null {
  const name = String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, FOLDER_NAME_MAX);
  return name || null;
}

/** Every folder, alphabetically, with how many files are in each. */
export async function listFolders(): Promise<FolderRow[]> {
  const folders = await prisma.mediaFolder.findMany({
    orderBy: { name: 'asc' },
    select: { id: true, name: true, _count: { select: { assets: true } } },
  });
  return folders.map((f) => ({ id: f.id, name: f.name, count: f._count.assets }));
}

/**
 * The folder filter used by the library and the picker:
 * null or "all" is everything, "none" is unfiled, anything else a folder id.
 */
export function mediaFolderWhere(folder: string | null | undefined): Prisma.MediaAssetWhereInput {
  if (!folder || folder === 'all') return {};
  if (folder === 'none') return { folderId: null };
  return { folderId: folder };
}

/**
 * The folder an upload goes into. An id wins when it exists; otherwise a name
 * (from uploading a folder off the computer) is found or created, so every
 * file of that upload lands together. Neither means unfiled.
 */
export async function resolveFolder(id: unknown, name: unknown): Promise<string | null> {
  if (typeof id === 'string' && id) {
    const found = await prisma.mediaFolder.findUnique({ where: { id }, select: { id: true } });
    if (found) return found.id;
  }
  const clean = cleanFolderName(name);
  if (!clean) return null;
  // Upsert rather than find-then-create: a folder upload sends several files
  // at once, and they must not race into two folders of the same name.
  const folder = await prisma.mediaFolder.upsert({
    where: { name: clean },
    update: {},
    create: { name: clean },
    select: { id: true },
  });
  return folder.id;
}
