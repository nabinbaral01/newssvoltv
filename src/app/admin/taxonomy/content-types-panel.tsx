'use client';

import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { toast } from 'sonner';

import { deleteContentTypeAction, saveContentTypeAction } from './actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';

export type ContentTypeRow = { id: string; name: string; slug: string; posts: number };

/**
 * Content types (formats): News, Review, Opinion… Add your own, rename any
 * (the address stays the same), and delete one that no article uses.
 */
export function ContentTypesPanel({ types }: { types: ContentTypeRow[] }) {
  const router = useRouter();
  const [name, setName] = React.useState('');
  const [pending, startTransition] = React.useTransition();

  const run = (work: () => Promise<{ ok?: boolean; error?: string }>, success: string) =>
    startTransition(async () => {
      const result = await work();
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      router.refresh();
    });

  const add = () => {
    const value = name.trim();
    if (!value) return;
    run(() => saveContentTypeAction({ name: value }), `"${value}" added.`);
    setName('');
  };

  const rename = (type: ContentTypeRow) => {
    const next = window.prompt('Rename content type', type.name)?.trim();
    if (!next || next === type.name) return;
    run(() => saveContentTypeAction({ id: type.id, name: next }), 'Renamed.');
  };

  const remove = (type: ContentTypeRow) => {
    if (!window.confirm(`Delete the content type "${type.name}"?`)) return;
    run(() => deleteContentTypeAction(type.id), `"${type.name}" deleted.`);
  };

  return (
    <div className="mb-4 rounded-card border border-border bg-surface p-4">
      <div className="flex items-center gap-2">
        <h2 className="text-xs font-bold uppercase tracking-widest text-muted">Content types</h2>
        {pending ? <Loader2 className="size-3.5 animate-spin text-muted" aria-hidden /> : null}
      </div>

      <ul className="mt-3 flex flex-wrap gap-2">
        {types.map((type) => (
          <li
            key={type.id}
            className="group inline-flex items-center gap-1 rounded-full border border-border bg-elevated py-1 pl-3 pr-1 text-xs"
          >
            {type.name}
            <span className="ml-1 tabular-nums text-muted">{type.posts}</span>
            <button
              type="button"
              onClick={() => rename(type)}
              disabled={pending}
              aria-label={`Rename ${type.name}`}
              title="Rename"
              className="ml-1 grid size-6 place-items-center rounded-full text-muted hover:bg-bg hover:text-fg"
            >
              <Pencil className="size-3" aria-hidden />
            </button>
            {type.posts === 0 ? (
              <button
                type="button"
                onClick={() => remove(type)}
                disabled={pending}
                aria-label={`Delete ${type.name}`}
                title="Delete (no articles use it)"
                className="grid size-6 place-items-center rounded-full text-muted hover:bg-danger/10 hover:text-danger"
              >
                <Trash2 className="size-3" aria-hidden />
              </button>
            ) : null}
          </li>
        ))}
      </ul>

      <form
        className="mt-3 flex max-w-md gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label htmlFor="new-content-type" className="sr-only">
          New content type
        </label>
        <Input
          id="new-content-type"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New content type, e.g. Explainer"
          maxLength={30}
        />
        <Button type="submit" disabled={pending || !name.trim()}>
          <Plus aria-hidden /> Add
        </Button>
      </form>

      <p className="mt-3 text-xs text-muted">
        Content types are the kind of article: News, Review, Opinion… Each one gets its own page in
        every section, for example <code>/marvel/news</code>. Renaming keeps that address. A type can
        be deleted once no article uses it. For topics like a character or a film, use tags instead.
      </p>
    </div>
  );
}
