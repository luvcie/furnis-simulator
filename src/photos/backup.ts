import { modelReferences, photoReferences } from "../maps/belongings.ts";
import { createId, normalizeApartmentMap, type ApartmentMap } from "../maps/schema.ts";
import { deleteModels, readModel, saveModel } from "../models/storage.ts";
import { MAX_GLB_BYTES } from "../models/validate.ts";
import { deletePhotos, readPhoto, savePhoto } from "./storage.ts";

// The browser needs to parse the whole JSON file before attachments can be decoded.
export const backupLimits = { bytes: 64 * 1024 * 1024, photos: 256, photoBytes: 12 * 1024 * 1024 };
export const jpegPrefix = "data:image/jpeg;base64,";
export const glbPrefix = "data:model/gltf-binary;base64,";
const sizeError = "Backups support up to 256 photos and 64 MiB total. Export without photos or models to reduce size.";

function dataUrl(blob: Blob): Promise<string> {
  const reader = new FileReader();
  return new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Could not read an attachment."));
    reader.readAsDataURL(blob);
  });
}

export async function exportApartmentFile(
  map: ApartmentMap,
  includePhotos = false,
  includeModels = true,
): Promise<Blob> {
  const json = JSON.stringify(map, (key, value) => {
    if ((key === "photoIds" && !includePhotos) || (key === "modelId" && !includeModels)) return undefined;
    return value;
  }, 2);
  const photos = new Set(includePhotos ? photoReferences(map).flatMap(entry => entry.photoIds!) : []);
  const models = new Set(includeModels ? modelReferences(map).map(entry => entry.modelId!) : []);
  if (photos.size > backupLimits.photos) throw new Error(sizeError);

  // Avoid one large base64 string containing every attachment.
  const parts: Blob[] = [];
  let size = 0;
  function append(text: string) {
    const part = new Blob([text]);
    size += part.size;
    if (size > backupLimits.bytes) throw new Error(sizeError);
    parts.push(part);
  }
  append(json.slice(0, -1));
  for (const [field, ids, read] of [
    ["embeddedPhotos", photos, readPhoto],
    ["embeddedModels", models, readModel],
  ] as const) {
    if (!ids.size) continue;
    append(`, "${field}": {`);
    let separator = "";
    for (const id of ids) {
      const blob = await read(map.id, id);
      if (!blob) throw new Error("Missing attachment. Remove its link or exclude it from the backup.");
      if (size + Math.ceil(blob.size / 3) * 4 > backupLimits.bytes) throw new Error(sizeError);
      append(separator + JSON.stringify(id) + ":" + JSON.stringify(await dataUrl(blob)));
      separator = ",";
    }
    append("}");
  }
  append("}");
  return new Blob(parts, { type: "application/json" });
}

function decodeAttachment(value: unknown, kind: "photo" | "model"): Blob {
  const invalid = new Error(`The apartment backup contains a missing or invalid ${kind}.`);
  const prefix = kind === "photo" ? jpegPrefix : glbPrefix;
  const maxBytes = kind === "photo" ? backupLimits.photoBytes : MAX_GLB_BYTES;
  if (typeof value !== "string" || !value.startsWith(prefix) ||
      value.length > prefix.length + Math.ceil(maxBytes / 3) * 4) throw invalid;
  let bytes: string;
  try {
    bytes = atob(value.slice(prefix.length));
  } catch {
    throw invalid;
  }
  if (bytes.length > maxBytes || !bytes.startsWith(kind === "photo" ? "\xff\xd8\xff" : "glTF")) throw invalid;
  const array = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) array[i] = bytes.charCodeAt(i);
  return new Blob([array], { type: kind === "photo" ? "image/jpeg" : "model/gltf-binary" });
}

export async function importApartmentFile(file: File, targetId?: string): Promise<ApartmentMap> {
  if (file.size > backupLimits.bytes) throw new Error(sizeError);
  const text = await file.text();
  let raw: { purpose?: string; embeddedPhotos?: Record<string, unknown>; embeddedModels?: Record<string, unknown> };
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("Could not read apartment JSON.");
  }
  if (raw?.purpose === "furniture-reference") {
    throw new Error("This photo reference is for a vision agent. Choose an apartment backup to restore a floor plan.");
  }
  const map = normalizeApartmentMap(raw);
  if (!map) throw new Error("Choose a Furnis apartment JSON file.");
  map.id = targetId ?? createId("apt");
  map.updatedAt = Date.now();

  // An imported ID must never resolve to existing media, even when replacing a map.
  const photos = new Map<string, string>();
  const models = new Map<string, string>();
  try {
    for (const entry of photoReferences(map)) {
      if (raw.embeddedPhotos === undefined) {
        delete entry.photoIds;
        continue;
      }
      const ids: string[] = [];
      for (const key of entry.photoIds!) {
        let id = photos.get(key);
        if (!id) {
          if (photos.size >= backupLimits.photos) throw new Error(sizeError);
          id = await savePhoto(map.id, decodeAttachment(raw.embeddedPhotos?.[key], "photo"));
          photos.set(key, id);
        }
        ids.push(id);
      }
      entry.photoIds = ids;
    }
    for (const entry of modelReferences(map)) {
      if (raw.embeddedModels === undefined) {
        delete entry.modelId;
        continue;
      }
      const key = entry.modelId!;
      let id = models.get(key);
      if (!id) {
        // saveModel validates the GLB and its transformed bounds before writing to IndexedDB.
        id = await saveModel(map.id, decodeAttachment(raw.embeddedModels?.[key], "model"));
        models.set(key, id);
      }
      entry.modelId = id;
    }
  } catch (error) {
    await Promise.all([deletePhotos(map.id, [...photos.values()]), deleteModels(map.id, [...models.values()])]);
    throw error;
  }
  return map;
}
