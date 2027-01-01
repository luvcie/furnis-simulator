import { pruneModels } from "../models/storage.ts";
import { prunePhotos } from "../photos/storage.ts";
import { attachmentIds } from "./belongings.ts";
import { createBlankMap, type ApartmentMap } from "./schema.ts";
import { getCustomMap, readMapForCleanup } from "./storage.ts";

export function attachmentLockName(mapId: string) {
  return `furnis.attachments.${mapId}`;
}

export interface ApartmentSession {
  map: ApartmentMap;
  savedAt?: number;
  close: () => void;
}

/** Do not read the plan until any in-progress deletion or cleanup has finished. */
export async function openAttachmentSession(mapId: string | null): Promise<ApartmentSession | null> {
  const blank = mapId === null ? createBlankMap() : null;
  const id = blank?.id ?? mapId!;
  const close = await holdAttachments(id);
  const map = blank ?? getCustomMap(id);
  if (!map) {
    close();
    return null;
  }
  return { map, savedAt: blank ? undefined : map.updatedAt, close };
}

function holdAttachments(mapId: string): Promise<() => void> {
  const locks = navigator.locks;
  // Without cross-tab coordination, leave files for explicit apartment deletion.
  if (!locks) return Promise.resolve(() => {});
  const name = attachmentLockName(mapId);
  return new Promise((acquired, reject) => {
    const held = locks.request(name, { mode: "shared" }, () =>
      new Promise<void>(release => acquired(release)));
    void held.then(() => locks.request(name, { ifAvailable: true }, async lock => {
      if (!lock) return;
      // Only the last view can discard attachments, including uploads to a never-saved plan.
      const stored = readMapForCleanup(mapId);
      const keep = attachmentIds(stored ?? { furniture: [] });
      await Promise.all([prunePhotos(mapId, [...keep.photos]), pruneModels(mapId, [...keep.models])]);
    }), reject).catch(error => console.warn("Attachment cleanup failed", error));
  });
}
