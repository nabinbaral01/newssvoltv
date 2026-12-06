'use client';

import { Check, Folder, Images, Inbox, Loader2, Search, Upload } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';

import { Dialog, DialogContent } from '@/components/ui/overlay';
import { filesFromInput } from '@/lib/dropped-files';
import type { FolderRow } from '@/lib/media-folders';
import { runLimited, uploadToLibrary, type UploadedAsset } from '@/lib/shrink-image';
import { cn } from '@/lib/utils';

export type PickedMedia = Pick<UploadedAsset, 'url' | 'altText' | 'width' | 'height'> & { id?: string };

type LibraryAsset = UploadedAsset & { folderId: string | null };

/**
 * Choose photos from the media library, or upload new ones, without leaving
 * the editor. Folders, search, multi-select and upload-into-folder, the same
 * as the library page. `multiple` lets an article take several photos in one
 * go; the cover takes one.
 */
export function MediaPicker({
  open,
  onOpenChange,
  onPick,
  multiple = false,
  title = 'Choose a photo',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (items: PickedMedia[]) => void;
  multiple?: boolean;
  title?: string;
}) {
  const [folder, setFolder] = React.useState('all');
  const [query, setQuery] = React.useState('');
  const [assets, setAssets] = React.useState<LibraryAsset[]>([]);
  const [folders, setFolders] = React.useState<FolderRow[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [chosen, setChosen] = React.useState<LibraryAsset[]>([]);
  const [progress, setProgress] = React.useState<{ done: number; total: number } | null>(null);
  const [reload, setReload] = React.useState(0);

  React.useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ folder });
        if (query.trim()) params.set('q', query.trim());
        const res = await fetch(`/api/admin/media?${params}`, { signal: controller.signal });
        const data = await res.json();
        setAssets(data.assets ?? []);
        setFolders(data.folders ?? []);
      } catch {
        /* aborted or offline: keep what is shown */
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, folder, query, reload]);

  // Start fresh each time it opens.
  const handleOpenChange = (next: boolean) => {
    if (next) setChosen([]);
    onOpenChange(next);
  };

  const finish = (items: LibraryAsset[]) => {
    if (!items.length) return;
    onPick(items.map(({ id, url, altText, width, height }) => ({ id, url, altText, width, height })));
    setChosen([]);
    onOpenChange(false);
  };

  const toggle = (asset: LibraryAsset) => {
    if (!multiple) {
      finish([asset]);
      return;
    }
    setChosen((list) =>
      list.some((a) => a.id === asset.id) ? list.filter((a) => a.id !== asset.id) : [...list, asset],
    );
  };

  const upload = async (files: FileList | null) => {
    const items = files ? filesFromInput(files) : [];
    if (!items.length) return;
    const folderId = folder !== 'all' && folder !== 'none' ? folder : null;
    const uploaded: LibraryAsset[] = [];
    setProgress({ done: 0, total: items.length });
    await runLimited(
      items,
      3,
      async (item) => {
        const res = await uploadToLibrary(item.file, { folderId });
        if ('error' in res) {
          toast.error(`${item.file.name}: ${res.error}`);
          return false;
        }
        uploaded.push({ ...res.asset, folderId });
        return true;
      },
      (done) => setProgress({ done, total: items.length }),
    );
    setProgress(null);
    if (!uploaded.length) return;
    // Uploading from the picker means "use these": single mode inserts
    // straight away, multi mode adds them to the selection.
    if (!multiple) {
      finish([uploaded[0]]);
      return;
    }
    setChosen((list) => [...list, ...uploaded]);
    setReload((n) => n + 1);
  };

  const tabs = [
    { id: 'all', name: 'All', icon: Images },
    { id: 'none', name: 'Unfiled', icon: Inbox },
    ...folders.map((f) => ({ id: f.id, name: f.name, icon: Folder })),
  ];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        title={title}
        description={multiple ? 'Click photos to select them, then Insert.' : 'Click a photo to use it.'}
        className="max-h-[92dvh] w-[min(64rem,calc(100vw-2rem))] overflow-hidden p-4 sm:p-6"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-9 min-w-48 flex-1 items-center gap-2 rounded-md border border-border bg-elevated px-3 focus-within:border-accent">
            <Search className="size-4 shrink-0 text-muted" aria-hidden />
            <label className="sr-only" htmlFor="picker-search">Search photos</label>
            <input
              id="picker-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search photos…"
              className="h-full flex-1 bg-transparent text-sm outline-none"
            />
          </div>
          <label
            className={cn(
              'inline-flex h-9 cursor-pointer items-center gap-2 rounded-md bg-accent px-4 text-sm font-semibold text-accent-fg hover:opacity-90',
              progress && 'pointer-events-none opacity-60',
            )}
          >
            {progress ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Upload className="size-4" aria-hidden />}
            {progress ? `${progress.done}/${progress.total}` : 'Upload new'}
            <input
              type="file"
              accept="image/*"
              multiple={multiple}
              hidden
              onChange={(e) => {
                const files = e.target.files;
                void upload(files).finally(() => {
                  e.target.value = '';
                });
              }}
            />
          </label>
        </div>

        <nav aria-label="Folders" className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setFolder(t.id)}
                aria-pressed={folder === t.id}
                className={cn(
                  'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors',
                  folder === t.id ? 'border-accent bg-accent/15 text-accent' : 'border-border text-muted hover:text-fg',
                )}
              >
                <Icon className="size-3.5" aria-hidden />
                {t.name}
              </button>
            );
          })}
        </nav>

        {/* The grid scrolls inside its own box, sized to what is left of the
            screen after the header, folders and footer, so Insert is always
            on screen however many photos there are. (DialogContent wraps
            children in a plain div, so flex sizing cannot reach this.) */}
        <div className="mt-3 h-[calc(92dvh-21rem)] min-h-40 overflow-y-auto overscroll-contain pr-1 sm:h-[calc(92dvh-17rem)]">
          {loading && !assets.length ? (
            <div className="grid h-64 place-items-center text-muted">
              <Loader2 className="size-5 animate-spin" aria-hidden />
            </div>
          ) : assets.length ? (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-5">
              {assets.map((asset) => {
                const picked = chosen.some((a) => a.id === asset.id);
                return (
                  <li key={asset.id}>
                    <button
                      type="button"
                      onClick={() => toggle(asset)}
                      aria-pressed={multiple ? picked : undefined}
                      title={asset.filename}
                      className={cn(
                        'group relative block aspect-[4/3] w-full overflow-hidden rounded-md border-2 bg-elevated transition-colors',
                        picked ? 'border-accent' : 'border-transparent hover:border-accent/60',
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={asset.url} alt={asset.altText ?? ''} loading="lazy" className="size-full object-cover" />
                      {picked ? (
                        <span className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-accent text-accent-fg">
                          <Check className="size-4" aria-hidden />
                        </span>
                      ) : null}
                      <span className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-1.5 py-0.5 text-left text-[10px] text-white opacity-0 transition-opacity group-hover:opacity-100">
                        {asset.filename}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="grid h-64 place-items-center text-sm text-muted">
              {query ? 'No photos match.' : 'No photos here yet. Use Upload new.'}
            </p>
          )}
        </div>

        {multiple ? (
          <div className="mt-3 flex items-center justify-end gap-2 border-t border-border pt-3">
            <span className="mr-auto text-xs text-muted">{chosen.length} selected</span>
            <button
              type="button"
              onClick={() => setChosen([])}
              disabled={!chosen.length}
              className="h-9 rounded-md px-3 text-sm text-muted hover:bg-elevated disabled:opacity-40"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => finish(chosen)}
              disabled={!chosen.length}
              className="h-9 rounded-md bg-accent px-4 text-sm font-semibold text-accent-fg hover:opacity-90 disabled:opacity-40"
            >
              Insert {chosen.length || ''} photo{chosen.length === 1 ? '' : 's'}
            </button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
