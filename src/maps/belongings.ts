import { furnitureCatalog } from "../design/catalog.ts";
import type { ApartmentMap, Belonging, MapFurnitureItem } from "./schema.ts";

/** Coordinates are local to the usable top, excluding bundled chairs. */
export function furnitureSurface(item: MapFurnitureItem) {
  const definition = furnitureCatalog[item.kind];
  const scale = item.scale ?? 1;
  let width = (item.width ?? definition?.w ?? (item.kind === "desk" ? 1.4 : 1.2)) * scale;
  let depth = (item.depth ?? definition?.d ?? (item.kind === "desk" ? 0.7 : 0.8)) * scale;
  let offsetZ = 0;
  let round = false;
  if (definition?.form === "desk") {
    offsetZ = -0.18 * depth;
    depth = 0.6 * scale;
  } else if (item.kind === "tulip" || item.kind === "bistro") {
    width = depth = 0.92 * Math.min(width, depth);
    round = true;
  } else if (definition?.form === "dining") {
    width *= 0.72;
    depth *= 0.88;
  } else if (item.kind === "drum") {
    depth = width;
    round = true;
  }
  const supportsTop = definition?.form !== "lighting" && definition?.form !== "green" && !definition?.wall;
  return { width, depth, offsetZ, round, supportsTop };
}

export function furnitureLabel(item: MapFurnitureItem) {
  return item.label || furnitureCatalog[item.kind]?.label || (item.kind === "desk" ? "Desk" : "Furniture");
}

function inventoryEntries(map: Pick<ApartmentMap, "furniture">) {
  return map.furniture.flatMap(piece => [piece, ...(piece.belongings ?? [])]);
}

type PhotoMap = Pick<ApartmentMap, "furniture"> & Partial<Pick<ApartmentMap, "rooms">>;

export function photoReferences(map: PhotoMap): { photoIds?: string[] }[] {
  return [...(map.rooms ?? []), ...map.furniture.flatMap(piece =>
    [piece, ...(piece.compartments ?? []), ...(piece.belongings ?? [])]
  )].filter(entry => entry.photoIds?.length);
}

export function modelReferences(map: ApartmentMap) {
  return inventoryEntries(map).filter(entry => entry.modelId);
}

export function attachmentIds(map: PhotoMap) {
  const ids = { photos: new Set<string>(), models: new Set<string>() };
  for (const entry of photoReferences(map)) for (const id of entry.photoIds!) ids.photos.add(id);
  for (const entry of inventoryEntries(map)) {
    if (entry.modelId) ids.models.add(entry.modelId);
  }
  return ids;
}

export function halfExtents(item: Belonging) {
  const cos = Math.abs(Math.cos(item.angle)), sin = Math.abs(Math.sin(item.angle));
  return {
    x: (cos * item.width + sin * item.depth) / 2,
    z: (sin * item.width + cos * item.depth) / 2,
  };
}

export function fitsSurface(item: Belonging, width: number, depth: number, round = false) {
  if (round) {
    // Rotate the center into the item's axes to find its farthest corner.
    const cos = Math.cos(item.angle), sin = Math.sin(item.angle);
    const x = Math.abs(item.x * cos - item.z * sin) + item.width / 2;
    const z = Math.abs(item.z * cos + item.x * sin) + item.depth / 2;
    return Math.hypot(x, z) <= width / 2 + 1e-8;
  }
  const half = halfExtents(item);
  return Math.abs(item.x) + half.x <= width / 2 + 1e-8 &&
    Math.abs(item.z) + half.z <= depth / 2 + 1e-8;
}

export function constrainToSurface(item: Belonging, width: number, depth: number, round = false) {
  const half = halfExtents(item);
  const x = Math.max(0, width / 2 - half.x), z = Math.max(0, depth / 2 - half.z);
  item.x = Math.min(x, Math.max(-x, item.x));
  item.z = Math.min(z, Math.max(-z, item.z));
  if (!round || fitsSurface(item, width, depth, true)) return;
  const targetX = item.x, targetZ = item.z;
  let low = 0, high = 1;
  for (let i = 0; i < 16; i++) {
    const mid = (low + high) / 2;
    item.x = mid * targetX;
    item.z = mid * targetZ;
    if (fitsSurface(item, width, depth, true)) low = mid;
    else high = mid;
  }
  item.x = low * targetX;
  item.z = low * targetZ;
}

export function onSurface(item: Belonging, spaceId?: string) {
  return spaceId === undefined ? item.location === "top" : item.location === "inside" && item.compartmentId === spaceId;
}

/** Sample the union of rotated footprints. Bound work by each item's extent, even on large desks. */
export function surfaceCoverage(items: Belonging[], width: number, depth: number, round = false, spaceId?: string) {
  if (!items.length || width <= 0 || depth <= 0) return 0;
  const size = 160;
  const occupied = new Uint8Array(size * size);
  let count = 0;
  for (const item of items) {
    if (!onSurface(item, spaceId)) continue;
    const cos = Math.cos(item.angle), sin = Math.sin(item.angle);
    const half = halfExtents(item);
    const left = Math.max(0, Math.floor(((item.x - half.x) / width + 0.5) * size));
    const right = Math.min(size, Math.ceil(((item.x + half.x) / width + 0.5) * size));
    const back = Math.max(0, Math.floor(((item.z - half.z) / depth + 0.5) * size));
    const front = Math.min(size, Math.ceil(((item.z + half.z) / depth + 0.5) * size));
    for (let row = back; row < front; row++) {
      const z = ((row + 0.5) / size - 0.5) * depth;
      for (let col = left; col < right; col++) {
        const index = row * size + col;
        if (occupied[index]) continue;
        const x = ((col + 0.5) / size - 0.5) * width;
        if (round && x * x + z * z > width * width / 4) continue;
        const dx = x - item.x, dz = z - item.z;
        if (Math.abs(dx * cos - dz * sin) <= item.width / 2 &&
            Math.abs(dx * sin + dz * cos) <= item.depth / 2) {
          occupied[index] = 1;
          count++;
        }
      }
    }
  }
  return Math.min(1, count / (size * size * (round ? Math.PI / 4 : 1)));
}
