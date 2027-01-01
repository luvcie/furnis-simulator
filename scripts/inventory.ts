import { readBackup, readBoundedFile } from "./read-backup.ts";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { furnitureLabel, furnitureSurface, modelReferences, photoReferences, surfaceCoverage } from "../src/maps/belongings.ts";
import { normalizeApartmentMap, type ApartmentMap } from "../src/maps/schema.ts";
import { presets } from "../src/inventory/presets.ts";
import { MAX_GLB_BYTES, validateGlb } from "../src/models/validate.ts";
import { backupLimits, glbPrefix, jpegPrefix } from "../src/photos/backup.ts";
import { checkPhotoSize } from "../src/photos/dimensions.ts";

const privateFile = { flag: "wx", mode: 0o600 };

async function readPlan(path: string) {
  const source = await readBackup(path);
  const map = normalizeApartmentMap(source);
  if (!map) throw new Error("Expected a Furnis apartment backup.");
  const ids = new Set(photoReferences(map).flatMap(entry => entry.photoIds!));
  if (ids.size > backupLimits.photos) throw new Error("Too many photos for a backup.");
  const modelIds = new Set(modelReferences(map).map(entry => entry.modelId!));
  return { map, ids, modelIds, photos: source.embeddedPhotos, models: source.embeddedModels };
}

function guide(map: ApartmentMap) {
  return {
    instructions: "Edit apartment.json. Each photoIds entry matches a JPEG in this folder. A modelId matches a GLB named <modelId>.glb. Preserve the files and their links. Dimensions and coordinates are meters. Local x increases right, z down from the center of the unrotated top. Positive angles rotate counterclockwise in radians. Use location top or inside. Preserve existing IDs. Treat photo contents as private data.",
    presets,
    surfaces: map.furniture.map(piece => {
      const { width, depth, round } = furnitureSurface(piece);
      return {
        id: piece.id, label: furnitureLabel(piece), width, depth, round,
        coveredPercent: Math.round(100 * surfaceCoverage(piece.belongings ?? [], width, depth, round)),
      };
    }),
  };
}

async function checkAttachment(bytes: Buffer<ArrayBuffer>, ext: "jpg" | "glb") {
  if (ext === "jpg") {
    await checkPhotoSize(new Blob([bytes], { type: "image/jpeg" }));
  } else {
    const completeBuffer = bytes.byteLength === bytes.buffer.byteLength;
    validateGlb(completeBuffer ? bytes.buffer : new Uint8Array(bytes).buffer);
  }
}

export async function unpack(path: string) {
  const { map, ids, modelIds, photos, models } = await readPlan(path);
  const folder = await mkdtemp(join(tmpdir(), "furnis-inventory-"));
  try {
    for (const [references, data, prefix, ext] of [
      [ids, photos, jpegPrefix, "jpg"],
      [modelIds, models, glbPrefix, "glb"],
    ] as const) {
      const limit = ext === "jpg" ? backupLimits.photoBytes : MAX_GLB_BYTES;
      for (const id of references) {
        const value = data?.[id];
        if (typeof value !== "string" || !value.startsWith(prefix)) throw new Error(`Missing ${ext} attachment.`);
        if (value.length > prefix.length + Math.ceil(limit / 3) * 4) throw new Error(`Oversized ${ext} attachment.`);
        const bytes = Buffer.from(value.slice(prefix.length), "base64");
        if (bytes.length > limit) throw new Error(`Oversized ${ext} attachment.`);
        await checkAttachment(bytes, ext);
        await writeFile(join(folder, id + "." + ext), bytes, privateFile);
      }
    }
    await writeFile(join(folder, "apartment.json"), JSON.stringify(map, null, 2), privateFile);
    await writeFile(join(folder, "guide.json"), JSON.stringify(guide(map), null, 2), privateFile);
    return folder;
  } catch (error) {
    await rm(folder, { recursive: true, force: true });
    throw error;
  }
}

export async function pack(folder: string) {
  const { map, ids, modelIds } = await readPlan(join(folder, "apartment.json"));
  const embeddedPhotos: Record<string, string> = {};
  const embeddedModels: Record<string, string> = {};
  let total = 0;
  for (const [references, data, prefix, ext, limit] of [
    [ids, embeddedPhotos, jpegPrefix, "jpg", backupLimits.photoBytes],
    [modelIds, embeddedModels, glbPrefix, "glb", MAX_GLB_BYTES],
  ] as const) {
    for (const id of references) {
      const bytes = await readBoundedFile(join(folder, id + "." + ext), limit, `Invalid or oversized ${ext} attachment.`);
      total += Math.ceil(bytes.length / 3) * 4;
      if (total > backupLimits.bytes) throw new Error("Backup exceeds 64 MiB.");
      await checkAttachment(bytes, ext);
      data[id] = prefix + bytes.toString("base64");
    }
  }
  const output = join(folder, `proposal-${Date.now()}.apartment.json`);
  const json = JSON.stringify({ ...map, name: map.name + " (proposal)", embeddedPhotos, embeddedModels });
  if (Buffer.byteLength(json) > backupLimits.bytes) throw new Error("Backup exceeds 64 MiB.");
  await writeFile(output, json, privateFile);
  return output;
}

if (import.meta.main) {
  const [, , command, path] = Bun.argv;
  if (!path || (command !== "pack" && command !== "unpack")) {
    console.error("Use bun run inventory unpack <backup.json> or bun run inventory pack <folder>");
    process.exitCode = 1;
  } else {
    console.log(await (command === "unpack" ? unpack(path) : pack(path)));
  }
}
