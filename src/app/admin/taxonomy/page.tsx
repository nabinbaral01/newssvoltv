import type { Metadata } from 'next';

import { ContentTypesPanel } from './content-types-panel';
import { TaxonomyClient } from './taxonomy-client';
import { PageHeader } from '@/components/admin/page-header';
import { requireCapability } from '@/lib/permissions';
import { prisma } from '@/lib/prisma';

export const metadata: Metadata = { title: 'Categories & tags' };
export const dynamic = 'force-dynamic';

export default async function TaxonomyPage() {
  await requireCapability('taxonomy.manage');

  const [categories, tags, contentTypes] = await Promise.all([
    prisma.category.findMany({
      orderBy: { order: 'asc' },
      select: {
        id: true, name: true, slug: true, description: true, colour: true,
        parentId: true, order: true, isActive: true,
        _count: { select: { posts: true } },
      },
    }),
    prisma.tag.findMany({
      orderBy: [{ useCount: 'desc' }, { name: 'asc' }],
      select: { id: true, name: true, slug: true, useCount: true },
    }),
    prisma.contentType.findMany({
      orderBy: { order: 'asc' },
      select: { id: true, name: true, slug: true, _count: { select: { posts: true } } },
    }),
  ]);

  return (
    <>
      <PageHeader
        title="Categories & tags"
        description="Two axes, not one: a post is Movies × Review. Categories are the verticals, content types are the formats, and tags are the granular topics underneath both."
      />

      <ContentTypesPanel
        types={contentTypes.map((type) => ({
          id: type.id,
          name: type.name,
          slug: type.slug,
          posts: type._count.posts,
        }))}
      />

      <TaxonomyClient
        categories={categories.map((category) => ({
          id: category.id,
          name: category.name,
          slug: category.slug,
          description: category.description,
          colour: category.colour,
          parentId: category.parentId,
          order: category.order,
          isActive: category.isActive,
          postCount: category._count.posts,
        }))}
        tags={tags}
      />
    </>
  );
}
