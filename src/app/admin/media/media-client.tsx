'use client';

import {
  AlertTriangle, Folder, FolderInput, FolderPlus, FolderUp, Inbox, Images, Loader2, Pencil, Search,
  Trash2, Upload,
} from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Checkbox, Input, Select } from '@/components/ui/field';
import { EmptyState } from '@/components/ui/surface';
import { filesFromDrop, filesFromInput, type PendingUpload } from '@/lib/dropped-files';
import type { FolderRow } from '@/lib/media-folders';
import { runLimited, uploadToLibrary } from '@/lib/shrink-image';
import { cn, formatDate } from '@/lib/utils';

/** What the server sends back when a delete would break something. */
type UsageConflict = {
  id: string;
  filename: string;
  summary: string;
  covers: { title: string; href: string }[];
  inBody: string[];
  avatars: string[];
};

export type MediaRow = {
  id: string;
  url: string;
  filename: string;
  mimeType: string;
  width: number | null;
  height: number | null;
  sizeBytes: number;
  altText: string | null;
  createdAt: string;
  uploadedBy: string | null;
  usedIn: { title: string; href: string }[];
  folderId: string | null;
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Uploads run three at a time: quick, and kind to a phone connection. */
const PARALLEL_UPLOADS = 3;

export function MediaClient({
  assets,
  query,
  folder,
  folders,
  total,
  unfiled,
}: {
  assets: MediaRow[];
  query: string;
  folder: string;
  folders: FolderRow[];
  total: number;
  unfiled: number;
}) {
  const router = useRouter();
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [conflicts, setConflicts] = React.useState<UsageConflict[]>([]);
  const [progress, setProgress] = React.useState<{ done: number; total: number; failed: number } | null>(null);
  const [search, setSearch] = React.useState(query);
  const [dragging, setDragging] = React.useState(false);
  const [detail, setDetail] = React.useState<MediaRow | null>(null);
  const uploading = progress !== null;

  const activeFolder = folders.find((f) => f.id === folder) ?? null;
  const folderName = (id: string | null) => folders.find((f) => f.id === id)?.name ?? null;

  const href = React.useCallback(
    (next: { folder?: string; q?: string }) => {
      const params = new URLSearchParams();
      const f = next.folder ?? folder;
      const q = next.q ?? search;
      if (f && f !== 'all') params.set('folder', f);
      if (q) params.set('q', q);
      const qs = params.toString();
      return qs ? `/admin/media?${qs}` : '/admin/media';
    },
    [folder, search],
  );

  React.useEffect(() => {
    if (search === query) return;
    const timer = window.setTimeout(() => router.push(href({ q: search })), 350);
    return () => window.clearTimeout(timer);
  }, [search, query, router, href]);

  const upload = async (items: PendingUpload[]) => {
    if (!items.length) {
      toast.error('No photos found. Use JPG, PNG, WebP, AVIF or GIF.');
      return;
    }
    // Loose files go into the folder being viewed; files from a folder off
    // the computer go into a folder of the same name.
    const targetId = activeFolder?.id ?? null;
    setProgress({ done: 0, total: items.length, failed: 0 });
    const errors: string[] = [];
    const result = await runLimited(
      items,
      PARALLEL_UPLOADS,
      async (item) => {
        const res = await uploadToLibrary(item.file, item.folderName ? { folderName: item.folderName } : { folderId: targetId });
        if ('error' in res) errors.push(`${item.file.name}: ${res.error}`);
        return 'asset' in res;
      },
      (done, failed) => setProgress({ done, total: items.length, failed }),
    );
    setProgress(null);
    const ok = result.done - result.failed;
    const createdFolders = [...new Set(items.map((i) => i.folderName).filter(Boolean))];
    if (result.failed) {
      toast.error(`${ok} uploaded, ${result.failed} failed.`, { description: errors.slice(0, 3).join('\n') });
    } else {
      toast.success(
        `${ok} photo${ok === 1 ? '' : 's'} uploaded` +
          (createdFolders.length ? ` into ${createdFolders.map((n) => `"${n}"`).join(', ')}` : '') +
          '.',
      );
    }
    router.refresh();
  };

  const createFolder = async () => {
    const name = window.prompt('Folder name (for example: Avengers Doomsday)')?.trim();
    if (!name) return;
    const res = await fetch('/api/admin/media/folders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error ?? 'Could not create the folder.');
      return;
    }
    toast.success(`Folder "${data.folder.name}" created.`);
    router.push(href({ folder: data.folder.id, q: '' }));
    router.refresh();
  };

  const renameFolder = async () => {
    if (!activeFolder) return;
    const name = window.prompt('New folder name', activeFolder.name)?.trim();
    if (!name || name === activeFolder.name) return;
    const res = await fetch('/api/admin/media/folders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: activeFolder.id, name }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) toast.error(data.error ?? 'Could not rename the folder.');
    else toast.success('Folder renamed.');
    router.refresh();
  };

  const deleteFolder = async () => {
    if (!activeFolder) return;
    const ok = window.confirm(
      `Delete the folder "${activeFolder.name}"?\n\nOnly the folder is removed. Its ${activeFolder.count} photo(s) stay in the library under "Unfiled", and every article using them keeps working.`,
    );
    if (!ok) return;
    const res = await fetch('/api/admin/media/folders', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: activeFolder.id }),
    });
    if (!res.ok) {
      toast.error('Could not delete the folder.');
      return;
    }
    toast.success('Folder deleted. Its photos are now in Unfiled.');
    router.push(href({ folder: 'all' }));
    router.refresh();
  };

  const move = async (target: string) => {
    if (!selected.size || !target) return;
    const folderId = target === 'none' ? null : target;
    const res = await fetch('/api/admin/media', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: [...selected], folderId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error ?? 'Could not move the files.');
      return;
    }
    toast.success(`${data.moved} file(s) moved to ${folderId ? `"${folderName(folderId)}"` : 'Unfiled'}.`);
    setSelected(new Set());
    router.refresh();
  };

  const remove = async (force = false) => {
    if (!selected.size) return;
    if (!force && !window.confirm(`Delete ${selected.size} file(s)?`)) return;

    const res = await fetch('/api/admin/media', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: [...selected], force }),
    });
    const data = await res.json();

    // 409: the files are still on the site somewhere. Say where, rather than
    // deleting and letting an editor discover the gap from a reader.
    if (res.status === 409) {
      setConflicts(data.inUse ?? []);
      return;
    }
    if (!res.ok) {
      toast.error(data.error ?? 'Delete failed.');
      return;
    }

    const notes: string[] = [];
    if (data.skipped) notes.push(`${data.skipped} skipped (not yours)`);
    if (data.cleared) notes.push(`${data.cleared} reference(s) cleared`);
    if (data.leftInBody) {
      notes.push(`${data.leftInBody} article(s) still embed it — edit those by hand`);
    }
    toast.success(
      `${data.deleted} file(s) deleted${notes.length ? ` · ${notes.join(' · ')}` : ''}.`,
    );

    setConflicts([]);
    setSelected(new Set());
    router.refresh();
  };

  return (
    <div
      className={cn('space-y-3 rounded-card', dragging && 'outline-2 outline-dashed outline-accent')}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (uploading) return;
        // Read the drop synchronously: the browser empties it after this event.
        void filesFromDrop(e.dataTransfer).then(upload);
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex h-9 min-w-56 flex-1 items-center gap-2 rounded-md border border-border bg-elevated px-3 focus-within:border-accent">
          <Search className="size-4 shrink-0 text-muted" aria-hidden />
          <label className="sr-only" htmlFor="media-search">Search media</label>
          <input
            id="media-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search filenames and alt text…"
            className="h-full flex-1 bg-transparent text-sm outline-none"
          />
        </div>

        <label
          className={cn(
            'inline-flex h-9 cursor-pointer items-center gap-2 rounded-md bg-accent px-4 text-sm font-semibold text-accent-fg hover:opacity-90',
            uploading && 'pointer-events-none opacity-60',
          )}
        >
          {uploading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Upload className="size-4" aria-hidden />}
          Upload photos
          <input
            type="file"
            accept="image/*"
            multiple
            hidden
            disabled={uploading}
            onChange={(e) => {
              const files = e.target.files;
              const items = files ? filesFromInput(files) : [];
              e.target.value = '';
              void upload(items);
            }}
          />
        </label>

        <label
          className={cn(
            'inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-border px-3 text-sm font-medium hover:bg-elevated',
            uploading && 'pointer-events-none opacity-60',
          )}
          title="Pick a folder on your computer: a folder with the same name is made here and every photo in it is uploaded into it"
        >
          <FolderUp className="size-4" aria-hidden />
          Upload folder
          <input
            type="file"
            hidden
            multiple
            disabled={uploading}
            {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
            onChange={(e) => {
              const files = e.target.files;
              const items = files ? filesFromInput(files) : [];
              e.target.value = '';
              void upload(items);
            }}
          />
        </label>

        <Button variant="outline" onClick={() => void createFolder()}>
          <FolderPlus aria-hidden /> New folder
        </Button>
      </div>

      {/* Folders */}
      <nav aria-label="Folders" className="flex flex-wrap items-center gap-1.5">
        {[
          { id: 'all', name: 'All photos', count: total, icon: Images },
          { id: 'none', name: 'Unfiled', count: unfiled, icon: Inbox },
          ...folders.map((f) => ({ ...f, icon: Folder })),
        ].map((f) => {
          const Icon = f.icon;
          const active = folder === f.id;
          return (
            <Link
              key={f.id}
              href={href({ folder: f.id })}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors',
                active ? 'border-accent bg-accent/15 text-accent' : 'border-border text-muted hover:border-accent/60 hover:text-fg',
              )}
            >
              <Icon className="size-3.5" aria-hidden />
              {f.name}
              <span className="tabular-nums opacity-70">{f.count}</span>
            </Link>
          );
        })}
        {activeFolder ? (
          <span className="ml-1 inline-flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => void renameFolder()}>
              <Pencil aria-hidden /> Rename
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void deleteFolder()} className="text-danger hover:text-danger">
              <Trash2 aria-hidden /> Delete folder
            </Button>
          </span>
        ) : null}
      </nav>

      {progress ? (
        <div className="rounded-card border border-border bg-surface p-3" role="status" aria-live="polite">
          <div className="flex items-center justify-between text-xs">
            <span>
              Uploading {Math.min(progress.done + 1, progress.total)} of {progress.total}…
              {progress.failed ? <span className="ml-2 text-danger">{progress.failed} failed</span> : null}
            </span>
            <span className="tabular-nums text-muted">{Math.round((progress.done / progress.total) * 100)}%</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-elevated">
            <div className="h-full bg-accent transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
          </div>
        </div>
      ) : null}

      {assets.length ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              setSelected(selected.size === assets.length ? new Set() : new Set(assets.map((a) => a.id)))
            }
          >
            {selected.size === assets.length ? 'Clear selection' : `Select all ${assets.length}`}
          </Button>
          {selected.size ? (
            <>
              <span className="text-muted">{selected.size} selected</span>
              <label className="inline-flex items-center gap-1.5">
                <FolderInput className="size-4 text-muted" aria-hidden />
                <span className="sr-only">Move selected to folder</span>
                <Select
                  value=""
                  onChange={(e) => void move(e.target.value)}
                  className="h-8 w-auto text-xs"
                >
                  <option value="">Move to folder…</option>
                  <option value="none">Unfiled</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </Select>
              </label>
              <Button variant="danger" size="sm" onClick={() => void remove(false)}>
                <Trash2 aria-hidden /> Delete {selected.size}
              </Button>
            </>
          ) : null}
        </div>
      ) : null}

      {conflicts.length ? (
        <div className="rounded-card border border-warning/50 bg-warning/10 p-4">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold">
                {conflicts.length === 1
                  ? 'This file is still on the site'
                  : `${conflicts.length} of these files are still on the site`}
              </h3>
              <p className="mt-0.5 text-xs text-muted">
                Deleting removes the picture from every page below. Cover images and profile
                pictures are cleared automatically; anything embedded in an article body has to be
                edited by hand.
              </p>

              <ul className="mt-3 space-y-3">
                {conflicts.map((conflict) => (
                  <li key={conflict.id} className="text-xs">
                    <p className="font-medium">
                      {conflict.filename}
                      <span className="ml-2 font-normal text-muted">{conflict.summary}</span>
                    </p>
                    <ul className="mt-1 space-y-0.5 pl-3 text-muted">
                      {conflict.covers.map((cover) => (
                        <li key={cover.href}>
                          cover ·{' '}
                          <Link href={cover.href} target="_blank" className="hover:text-accent">
                            {cover.title}
                          </Link>
                        </li>
                      ))}
                      {conflict.inBody.map((title) => (
                        <li key={title}>in article body · {title}</li>
                      ))}
                      {conflict.avatars.map((name) => (
                        <li key={name}>profile picture · {name}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>

              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="danger" size="sm" onClick={() => void remove(true)}>
                  Delete anyway
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConflicts([])}>
                  Keep them
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <p className="text-xs text-muted">
        Drag photos, or a whole folder, anywhere on this panel to upload.
        {activeFolder ? ` Loose photos go into "${activeFolder.name}".` : ''}
      </p>

      {assets.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {assets.map((asset) => (
            <li key={asset.id} className="group relative overflow-hidden rounded-card border border-border bg-surface">
              <div className="absolute left-2 top-2 z-10">
                <Checkbox
                  checked={selected.has(asset.id)}
                  onCheckedChange={(checked) => {
                    const next = new Set(selected);
                    if (checked) next.add(asset.id);
                    else next.delete(asset.id);
                    setSelected(next);
                  }}
                  aria-label={`Select ${asset.filename}`}
                  className="bg-bg/80"
                />
              </div>

              <button
                type="button"
                onClick={() => setDetail(asset)}
                className="block w-full text-left"
                aria-label={`Details for ${asset.filename}`}
              >
                <div className="aspect-square w-full bg-elevated">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={asset.url} alt={asset.altText ?? ''} className="size-full object-cover" loading="lazy" />
                </div>
                <div className="p-2">
                  <p className="truncate text-xs font-medium">{asset.filename}</p>
                  <p className="truncate text-[11px] text-muted">
                    {asset.width && asset.height ? `${asset.width}×${asset.height} · ` : ''}
                    {formatBytes(asset.sizeBytes)}
                  </p>
                  {folder === 'all' && asset.folderId ? (
                    <p className="flex items-center gap-1 truncate text-[11px] text-muted">
                      <Folder className="size-3 shrink-0" aria-hidden /> {folderName(asset.folderId)}
                    </p>
                  ) : null}
                  {asset.usedIn.length ? (
                    <p className="mt-0.5 text-[11px] text-accent">used in {asset.usedIn.length}</p>
                  ) : (
                    <p className="mt-0.5 text-[11px] text-muted">unused</p>
                  )}
                </div>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title={activeFolder ? `"${activeFolder.name}" is empty` : query ? 'No matches' : 'Nothing here yet'}
          description={
            activeFolder
              ? 'Upload photos while this folder is open, or select photos in All photos and move them here.'
              : 'Upload photos, or drag a few (or a whole folder) onto this panel.'
          }
        />
      )}

      {detail ? (
        <div
          role="dialog"
          aria-label={`Details for ${detail.filename}`}
          className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"
          onClick={() => setDetail(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-card border border-border bg-surface"
            onClick={(e) => e.stopPropagation()}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={detail.url} alt={detail.altText ?? ''} className="max-h-80 w-full bg-elevated object-contain" />
            <div className="space-y-2 p-4 text-sm">
              <p className="font-medium">{detail.filename}</p>
              <dl className="grid grid-cols-2 gap-2 text-xs text-muted">
                <div><dt className="inline">Type: </dt><dd className="inline">{detail.mimeType}</dd></div>
                <div><dt className="inline">Size: </dt><dd className="inline">{formatBytes(detail.sizeBytes)}</dd></div>
                <div><dt className="inline">Dimensions: </dt><dd className="inline">{detail.width ?? '?'}×{detail.height ?? '?'}</dd></div>
                <div><dt className="inline">Uploaded: </dt><dd className="inline">{formatDate(detail.createdAt)}{detail.uploadedBy ? ` by ${detail.uploadedBy}` : ''}</dd></div>
              </dl>
              <p className="text-xs">
                <span className="text-muted">Alt text: </span>
                {detail.altText || <span className="text-warning">none set</span>}
              </p>
              <Input readOnly value={detail.url} onFocus={(e) => e.currentTarget.select()} />
              <div>
                <p className="text-xs font-medium">Used in</p>
                {detail.usedIn.length ? (
                  <ul className="mt-1 space-y-0.5 text-xs">
                    {detail.usedIn.map((use) => (
                      <li key={use.href}>
                        <a href={use.href} className="text-accent hover:underline" target="_blank" rel="noreferrer">
                          {use.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-xs text-muted">Nothing references this file.</p>
                )}
              </div>
              <Button variant="outline" onClick={() => setDetail(null)} className="w-full">
                Close
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
