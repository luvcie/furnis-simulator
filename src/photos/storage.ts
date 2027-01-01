import { checkPhotoSize } from "./dimensions.ts";

// Legacy photos use [mapId, id, size]. Other media use an array as the
// first key so old tabs cannot prune them as orphaned photos.
type AssetScope = string | ["model", string];
let database: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase> {
  if (!database) {
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("furnis.photos", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("images");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        db.onclose = db.onversionchange = () => {
          db.close();
          database = undefined;
        };
        resolve(db);
      };
    }).catch((error) => {
      database = undefined;
      throw error;
    });
  }
  return database;
}

async function writeAssets(write: (store: IDBObjectStore) => void): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("images", "readwrite");
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    try {
      write(transaction.objectStore("images"));
    } catch (error) {
      transaction.abort();
      reject(error);
    }
  });
}

export async function saveBlobs(scope: AssetScope, blobs: Record<string, Blob>, signal?: AbortSignal) {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, "0")).join("");
  await writeAssets((store) => {
    signal?.throwIfAborted();
    for (const [part, blob] of Object.entries(blobs)) store.put(blob, [scope, id, part]);
  });
  if (signal?.aborted) {
    await deleteBlobs(scope, [id]);
    signal.throwIfAborted();
  }
  return id;
}

export async function readBlob(scope: AssetScope, id: string, part: string): Promise<Blob | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction("images").objectStore("images").get([scope, id, part]);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function readPhoto(mapId: string, id: string, size: "full" | "thumb" = "full") {
  return readBlob(mapId, id, size);
}

function resize(bitmap: ImageBitmap, maxSide: number, quality: number): Promise<Blob> {
  const ratio = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
  canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Cannot resize photos in this browser.");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      canvas.width = canvas.height = 0;
      if (blob) resolve(blob);
      else reject(new Error("Could not encode the photo."));
    }, "image/jpeg", quality);
  });
}

export const photoTypes = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/heic", "image/heif"];

export async function savePhoto(mapId: string, file: Blob, signal?: AbortSignal): Promise<string> {
  signal?.throwIfAborted();
  if (!photoTypes.includes(file.type)) throw new Error("Choose an image such as a JPEG, PNG or WebP.");
  if (file.size > 25 * 1024 * 1024) throw new Error("Choose a photo under 25 MB.");
  await checkPhotoSize(file);
  signal?.throwIfAborted();
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("Cannot decode this image. Try a JPEG or PNG.");
  });
  try {
    signal?.throwIfAborted();
    const full = await resize(bitmap, 1920, 0.9);
    const thumb = await resize(bitmap, 192, 0.8);
    return saveBlobs(mapId, { full, thumb }, signal);
  } finally {
    bitmap.close();
  }
}

/** Run only when the editor closes, after its undo history is discarded. */
export async function pruneBlobs(scope: AssetScope, keepIds: string[]): Promise<void> {
  const keep = new Set(keepIds);
  await writeAssets((store) => {
    // All string asset IDs sort before the array in this upper bound.
    const range = IDBKeyRange.bound([scope], [scope, []]);
    const request = store.openKeyCursor(range);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const [, id] = cursor.key as [AssetScope, string, string];
      if (!keep.has(id)) store.delete(cursor.key);
      cursor.continue();
    };
  });
}

export function prunePhotos(mapId: string, keepIds: string[]) {
  return pruneBlobs(mapId, keepIds);
}

export function deleteBlobs(scope: AssetScope, ids: string[]): Promise<void> {
  if (!ids.length) return Promise.resolve();
  return writeAssets((store) => {
    for (const id of ids) store.delete(IDBKeyRange.bound([scope, id], [scope, id, []]));
  });
}

/** Roll back only the photos added by a failed import. Older photos may still be in undo history. */
export function deletePhotos(mapId: string, ids: string[]): Promise<void> {
  return deleteBlobs(mapId, ids);
}
