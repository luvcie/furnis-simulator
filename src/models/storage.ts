import { deleteBlobs, pruneBlobs, readBlob, saveBlobs } from "../photos/storage.ts";
import { MAX_GLB_BYTES, validateGlb } from "./validate.ts";

export async function saveModel(mapId: string, file: Blob, signal?: AbortSignal): Promise<string> {
  signal?.throwIfAborted();
  if (file.size > MAX_GLB_BYTES) throw new Error("Choose a GLB up to 16 MiB.");
  const bytes = await file.arrayBuffer();
  signal?.throwIfAborted();
  validateGlb(bytes);
  // Check the actual transformed scene before replacing a working attachment.
  const { parseTemplate, disposeTemplate } = await import("./template.ts");
  signal?.throwIfAborted();
  disposeTemplate(await parseTemplate(bytes));
  // Persist the validated bytes, independent of the source file or browser MIME detection.
  const full = new Blob([bytes], { type: "model/gltf-binary" });
  return saveBlobs(["model", mapId], { full }, signal);
}

export function readModel(mapId: string, id: string) {
  return readBlob(["model", mapId], id, "full");
}

export function deleteModels(mapId: string, ids: string[]) {
  return deleteBlobs(["model", mapId], ids);
}

export function pruneModels(mapId: string, keepIds: string[]) {
  return pruneBlobs(["model", mapId], keepIds);
}
