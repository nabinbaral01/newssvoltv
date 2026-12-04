import { NextResponse, type NextRequest } from 'next/server';
import { Prisma } from '@prisma/client';

import { cleanFolderName, listFolders } from '@/lib/media-folders';
import { assertCapability } from '@/lib/permissions';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';

async function authorise() {
  try {
    await assertCapability('media.upload');
    return null;
  } catch {
    return NextResponse.json({ error: 'Not authorised' }, { status: 403 });
  }
}

function duplicate(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

export async function GET() {
  const denied = await authorise();
  if (denied) return denied;
  return NextResponse.json({ folders: await listFolders() });
}

/** Create a folder. */
export async function POST(request: NextRequest) {
  const denied = await authorise();
  if (denied) return denied;

  const body = (await request.json().catch(() => null)) as { name?: string } | null;
  const name = cleanFolderName(body?.name);
  if (!name) return NextResponse.json({ error: 'Give the folder a name.' }, { status: 400 });

  try {
    const folder = await prisma.mediaFolder.create({ data: { name }, select: { id: true, name: true } });
    return NextResponse.json({ folder });
  } catch (error) {
    if (duplicate(error)) {
      return NextResponse.json({ error: `A folder called "${name}" already exists.` }, { status: 409 });
    }
    throw error;
  }
}

/** Rename a folder. */
export async function PATCH(request: NextRequest) {
  const denied = await authorise();
  if (denied) return denied;

  const body = (await request.json().catch(() => null)) as { id?: string; name?: string } | null;
  const name = cleanFolderName(body?.name);
  if (!body?.id || !name) return NextResponse.json({ error: 'Give the folder a name.' }, { status: 400 });

  try {
    const folder = await prisma.mediaFolder.update({
      where: { id: body.id },
      data: { name },
      select: { id: true, name: true },
    });
    return NextResponse.json({ folder });
  } catch (error) {
    if (duplicate(error)) {
      return NextResponse.json({ error: `A folder called "${name}" already exists.` }, { status: 409 });
    }
    return NextResponse.json({ error: 'That folder no longer exists.' }, { status: 404 });
  }
}

/**
 * Delete a folder. Only the folder goes: its files stay in the library,
 * unfiled, and every article using them is untouched.
 */
export async function DELETE(request: NextRequest) {
  const denied = await authorise();
  if (denied) return denied;

  const body = (await request.json().catch(() => null)) as { id?: string } | null;
  if (!body?.id) return NextResponse.json({ error: 'No folder given.' }, { status: 400 });

  const result = await prisma.$transaction([
    prisma.mediaAsset.updateMany({ where: { folderId: body.id }, data: { folderId: null } }),
    prisma.mediaFolder.deleteMany({ where: { id: body.id } }),
  ]);
  return NextResponse.json({ unfiled: result[0].count, deleted: result[1].count });
}
