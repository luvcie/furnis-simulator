import { pruneModels } from "../models/storage.ts";
import { prunePhotos } from "../photos/storage.ts";
import { attachmentIds } from "./belongings.ts";
import { getCustomMap } from "./storage.ts";

export function attachmentLockName(mapId: string) {
  return `furnis.attachments.${mapId}`;
}

/** Another open tab may still need a removed file for its draft or undo history. */
export function openAttachmentSession(mapId: string) {
  const name = attachmentLockName(mapId);
  let release: () => void;
  const lifetime = new Promise<void>(resolve => { release = resolve; });
  const held = navigator.locks?.request(name, { mode: "shared" }, () => lifetime)
    .then(() => true, () => false);

  async function close() {
    release();
    // Without cross-tab coordination, leave files for explicit apartment deletion.
    if (!await held) return;
    await navigator.locks.request(name, { ifAvailable: true }, async lock => {
      if (!lock) return;
      const stored = getCustomMap(mapId);
      if (!stored) return;
      // The last view also reclaims uploads discarded in tabs that closed earlier.
      const keep = attachmentIds(stored);
      await Promise.all([prunePhotos(mapId, [...keep.photos]), pruneModels(mapId, [...keep.models])]);
    });
  }
  return () => void close().catch(error => console.warn("Attachment cleanup failed", error));
}
