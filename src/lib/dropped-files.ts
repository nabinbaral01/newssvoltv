/**
 * Client-side: turn what a person chose or dropped into a flat list of image
 * files, each with the folder it came from. Dropping or choosing a folder off
 * the computer files its photos (from any depth inside it) under that
 * folder's name; loose files carry no folder.
 */
export type PendingUpload = { file: File; folderName: string | null };

const IMAGE_EXT = /\.(jpe?g|png|webp|avif|gif|svg)$/i;

export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/') || IMAGE_EXT.test(file.name);
}

/** From an <input type="file">, with or without `webkitdirectory`. */
export function filesFromInput(list: FileList): PendingUpload[] {
  return Array.from(list)
    .filter(isImageFile)
    .map((file) => {
      const relative = (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? '';
      const top = relative.includes('/') ? relative.split('/')[0] : null;
      return { file, folderName: top || null };
    });
}

type Entry = {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file?: (ok: (file: File) => void, fail: (error: unknown) => void) => void;
  createReader?: () => { readEntries: (ok: (entries: Entry[]) => void, fail: (e: unknown) => void) => void };
};

function readFile(entry: Entry): Promise<File | null> {
  return new Promise((resolve) => entry.file?.(resolve, () => resolve(null)) ?? resolve(null));
}

/** readEntries hands back at most ~100 entries a call, so it is drained. */
async function readDirectory(entry: Entry): Promise<Entry[]> {
  const reader = entry.createReader?.();
  if (!reader) return [];
  const all: Entry[] = [];
  for (;;) {
    const batch = await new Promise<Entry[]>((resolve) => reader.readEntries(resolve, () => resolve([])));
    if (!batch.length) return all;
    all.push(...batch);
  }
}

async function walk(entry: Entry, folderName: string | null, out: PendingUpload[]) {
  if (entry.isFile) {
    const file = await readFile(entry);
    if (file && isImageFile(file)) out.push({ file, folderName });
    return;
  }
  if (entry.isDirectory) {
    // Everything inside a dropped folder, however deep, goes into one folder
    // named after the folder that was dropped.
    for (const child of await readDirectory(entry)) await walk(child, folderName ?? entry.name, out);
  }
}

/** From a drop event: files and whole folders. */
export async function filesFromDrop(data: DataTransfer): Promise<PendingUpload[]> {
  // Cast through unknown: the DOM library's own FileSystemEntry type differs
  // between TypeScript versions, and only these few members are used.
  const entries: Entry[] = [];
  for (const item of Array.from(data.items ?? [])) {
    const getEntry = (item as unknown as { webkitGetAsEntry?: () => unknown }).webkitGetAsEntry;
    const entry = getEntry?.call(item) as Entry | null | undefined;
    if (entry) entries.push(entry);
  }

  // Browsers without the entries API: plain files only.
  if (!entries.length) return filesFromInput(data.files);

  const out: PendingUpload[] = [];
  for (const entry of entries) await walk(entry, null, out);
  return out;
}
