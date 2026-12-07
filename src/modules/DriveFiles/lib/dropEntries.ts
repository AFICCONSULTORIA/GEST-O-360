export interface QueuedUploadFile {
  id: string;
  file: File;
  relativePath: string;
  folderSegments: string[];
}

interface FsEntry {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
}

interface FsFileEntry extends FsEntry {
  isFile: true;
  file: (success: (file: File) => void, error?: (err: unknown) => void) => void;
}

interface FsDirectoryReader {
  readEntries: (success: (entries: FsEntry[]) => void, error?: (err: unknown) => void) => void;
}

interface FsDirectoryEntry extends FsEntry {
  isDirectory: true;
  createReader: () => FsDirectoryReader;
}

type WebkitDataTransferItem = DataTransferItem & {
  webkitGetAsEntry?: () => FsEntry | null;
};

type FileWithRelativePath = File & {
  webkitRelativePath?: string;
};

function makeQueueId(file: File, relativePath: string): string {
  return `${relativePath || file.name}::${file.size}::${file.lastModified}`;
}

function readAllDirectoryEntries(reader: FsDirectoryReader): Promise<FsEntry[]> {
  return new Promise((resolve) => {
    const all: FsEntry[] = [];
    const readBatch = () => {
      reader.readEntries(
        (batch) => {
          if (!batch || batch.length === 0) {
            resolve(all);
            return;
          }
          all.push(...batch);
          readBatch();
        },
        () => resolve(all)
      );
    };
    readBatch();
  });
}

async function traverseEntry(entry: FsEntry, parentSegments: string[]): Promise<QueuedUploadFile[]> {
  if (entry.isFile) {
    const fileEntry = entry as FsFileEntry;
    return new Promise((resolve) => {
      fileEntry.file(
        (file) => {
          const relativePath = [...parentSegments, file.name].join('/');
          resolve([
            {
              id: makeQueueId(file, relativePath),
              file,
              relativePath,
              folderSegments: parentSegments,
            },
          ]);
        },
        () => resolve([])
      );
    });
  }

  if (entry.isDirectory) {
    const dirEntry = entry as FsDirectoryEntry;
    const nextSegments = [...parentSegments, dirEntry.name];
    const children = await readAllDirectoryEntries(dirEntry.createReader());
    const nested: QueuedUploadFile[] = [];
    for (const child of children) {
      const sub = await traverseEntry(child, nextSegments);
      nested.push(...sub);
    }
    return nested;
  }

  return [];
}

/**
 * Extrai arquivos e subpastas recursivamente de um evento de drag-and-drop externo.
 */
export async function extractDroppedFiles(dataTransfer: DataTransfer): Promise<QueuedUploadFile[]> {
  const items = Array.from(dataTransfer.items || []) as WebkitDataTransferItem[];
  const entries = items
    .map((item) =>
      item.kind === 'file' ? ((item.webkitGetAsEntry?.() as FsEntry | null) ?? null) : null
    )
    .filter((entry): entry is FsEntry => Boolean(entry));

  if (entries.length > 0) {
    const collected: QueuedUploadFile[] = [];
    for (const entry of entries) {
      const found = await traverseEntry(entry, []);
      collected.push(...found);
    }
    if (collected.length > 0) return collected;
  }

  return extractInputFiles(dataTransfer.files);
}

/**
 * Converte FileList de `<input type="file" multiple>` ou `<input webkitdirectory>`
 * preservando a hierarquia de pastas quando existir `webkitRelativePath`.
 */
export function extractInputFiles(fileList: FileList | File[]): QueuedUploadFile[] {
  const files = Array.from(fileList || []) as FileWithRelativePath[];
  return files.map((file) => {
    const rawRel = (file.webkitRelativePath || '').replace(/\\/g, '/').trim();
    const parts = rawRel ? rawRel.split('/').filter(Boolean) : [];
    const folderSegments = parts.length > 1 ? parts.slice(0, -1) : [];
    const relativePath = parts.length > 0 ? parts.join('/') : file.name;
    return {
      id: makeQueueId(file, relativePath),
      file,
      relativePath,
      folderSegments,
    };
  });
}

export function mergeQueuedFiles(
  current: QueuedUploadFile[],
  incoming: QueuedUploadFile[]
): QueuedUploadFile[] {
  const seen = new Set(current.map((item) => item.id));
  const merged = [...current];
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

export const INTERNAL_FILE_DRAG_MIME = 'application/x-g360-arquivo-file-id';
