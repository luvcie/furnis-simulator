import { placeInSpace } from "./presets.ts";
import { storageUsage } from "./compartments.ts";
import { fitsSurface, furnitureSurface, halfExtents, surfaceCoverage } from "../maps/belongings.ts";
import { MAX_BELONGINGS_PER_PIECE, type Belonging, type Compartment, type MapFurnitureItem } from "../maps/schema.ts";

// Test both pairs of axes. Touching edges are fine, including on rotated objects.
function separated(a: Belonging, b: Belonging) {
  const dx = a.x - b.x, dz = a.z - b.z;
  const c = Math.cos(a.angle), s = Math.sin(a.angle);
  const cos = Math.abs(Math.cos(a.angle - b.angle)), sin = Math.abs(Math.sin(a.angle - b.angle));
  return Math.abs(dx * c - dz * s) + 1e-8 >= (a.width + b.width * cos + b.depth * sin) / 2 ||
    Math.abs(dx * s + dz * c) + 1e-8 >= (a.depth + b.width * sin + b.depth * cos) / 2;
}

export function countOverlaps(top: Belonging[]) {
  let pairs = 0;
  for (let i = 0; i < top.length; i++) {
    for (let j = 0; j < i; j++) {
      if (!separated(top[i], top[j]) && !separated(top[j], top[i])) pairs++;
    }
  }
  return pairs;
}

export function analyzePiece(piece: MapFurnitureItem, items = piece.belongings ?? []) {
  const { width, depth, round, supportsTop } = furnitureSurface(piece);
  const top = items.filter(item => item.location === "top");
  const area = supportsTop ? width * depth * (round ? Math.PI / 4 : 1) : 0;
  const coverage = area ? surfaceCoverage(top, width, depth, round) : 0;
  const front = top.reduce((clear, item) => Math.min(clear, depth / 2 - item.z - halfExtents(item).z), depth);
  return { piece, area, coverage, front: Math.max(0, front), overlaps: countOverlaps(top),
    onTop: top.length, inside: items.length - top.length };
}

export function analyzeApartment(furniture: MapFurnitureItem[]) {
  const pieces = furniture.filter(piece => piece.belongings?.length).map(piece => analyzePiece(piece))
    .sort((a, b) => b.overlaps - a.overlaps || b.coverage - a.coverage);
  let onTop = 0, inside = 0, area = 0, occupied = 0;
  for (const piece of pieces) {
    onTop += piece.onTop;
    inside += piece.inside;
    area += piece.area;
    occupied += piece.area * piece.coverage;
  }
  return { pieces, onTop, inside, area, coverage: area ? occupied / area : 0 };
}

// Pack deepest first in rows, always preserving the original rotation and storage location.
export function clearFront(piece: MapFurnitureItem) {
  const { width, depth, round, supportsTop } = furnitureSurface(piece);
  const items = (piece.belongings ?? []).map(item => ({ ...item }));
  const top = items.filter(item => item.location === "top").map(item => ({ item, half: halfExtents(item) }))
    .sort((a, b) => b.half.z - a.half.z);
  if (!supportsTop || !top.length) return;
  for (const gap of [0.015, 0]) {
    let left = -width / 2, back = -depth / 2, nextRow = back;
    let placed = 0;
    for (const { item, half } of top) {
      // On a circle both ends of a row must fit within the narrower chord.
      const limit = round ? Math.sqrt(Math.max(0, (width / 2) ** 2 - half.x ** 2)) : depth / 2;
      if (round) back = Math.max(back, -limit);
      const span = () => round
        ? Math.sqrt(Math.max(0, (width / 2) ** 2 - Math.max(back ** 2, (back + 2 * half.z) ** 2)))
        : width / 2;
      let edge = span();
      if (Math.max(left, -edge) + 2 * half.x > edge + 1e-8) {
        back = Math.max(nextRow, -limit);
        edge = span();
        left = -edge;
      }
      item.x = Math.max(left, -edge) + half.x;
      item.z = back + half.z;
      if (!fitsSurface(item, width, depth, round)) break;
      left = item.x + half.x + gap;
      nextRow = Math.max(nextRow, back + 2 * half.z + gap);
      placed++;
    }
    if (placed === top.length) return items;
  }
}

export type LayoutMove = { id: string; reason: string } & (
  { location: "inside"; compartmentId?: string; x?: number; z?: number; angle?: number } | { location: "top"; x: number; z: number; angle: number }
);

// The agent sees a snapshot. Refuse to apply its plan to a different or subsequently edited surface.
export function layoutBase(piece: MapFurnitureItem) {
  const { width, depth, round, supportsTop } = furnitureSurface(piece);
  const items = (piece.belongings ?? []).map(item =>
    [item.id, item.label, item.kind, item.width, item.depth, item.height, item.location, item.x, item.z, item.angle]);
  const base: unknown[] = [piece.kind, width, depth, round, supportsTop, items];
  // Preserve existing proposal files for pieces without named storage.
  if (piece.compartments?.length) {
    base.push(piece.compartments.map(s => [s.id, s.label, s.width, s.depth, s.height]),
      piece.belongings?.map(item => item.compartmentId));
  }
  return JSON.stringify(base);
}

export function reviewLayout(raw: unknown, mapId: string, piece: MapFurnitureItem) {
  const data = raw as { version: number; apartmentId: string; furnitureId: string; base: string; moves: LayoutMove[] } | null;
  if (data?.version !== 1 || !Array.isArray(data.moves) || !data.moves.length || data.moves.length > MAX_BELONGINGS_PER_PIECE) {
    throw new Error("Choose a Furnis .layout.json file with at least one move.");
  }
  if (data.apartmentId !== mapId || data.furnitureId !== piece.id) throw new Error("This layout belongs to another apartment or piece.");
  if (data.base !== layoutBase(piece)) throw new Error("This inventory has changed. Export it again for a new proposal.");
  const { width, depth, round, supportsTop } = furnitureSurface(piece);
  const items = (piece.belongings ?? []).map(item => ({ ...item }));
  const byId = new Map(items.map(item => [item.id, item]));
  const reasons = new Map<string, string>();
  const destinations = new Set<string>();
  const autoPlace = new Map<Belonging, Compartment>();
  for (const move of data.moves) {
    const item = byId.get(move?.id);
    if (!item || reasons.has(item.id)) throw new Error("Unknown or repeated item in layout.");
    if (typeof move.reason !== "string" || !move.reason.trim() || move.reason.length > 300) throw new Error("Each move needs a short reason.");
    reasons.set(item.id, move.reason.trim());
    delete item.compartmentId;
    if (move.location === "inside") {
      item.location = "inside";
      const positioned = move.x !== undefined || move.z !== undefined || move.angle !== undefined;
      if (move.compartmentId !== undefined) {
        const space = piece.compartments?.find(space => space.id === move.compartmentId);
        if (!space) throw new Error("Unknown storage space.");
        destinations.add(space.id);
        if (positioned) {
          const { x, z, angle } = move;
          if (x === undefined || z === undefined || angle === undefined ||
              ![x, z, angle].every(Number.isFinite) || Math.abs(angle) > Math.PI * 2) {
            throw new Error("Specify x, z and angle for a storage position.");
          }
          Object.assign(item, { compartmentId: space.id, x, z, angle });
          if (!fitsSurface(item, space.width, space.depth)) throw new Error(`${item.label} would be outside ${space.label}.`);
        } else {
          autoPlace.set(item, space);
        }
      } else if (positioned) throw new Error("Choose a measured space for storage coordinates.");
    } else if (move.location === "top" && supportsTop && [move.x, move.z, move.angle].every(Number.isFinite) &&
        Math.abs(move.angle) <= Math.PI * 2) {
      item.location = "top";
      item.x = move.x;
      item.z = move.z;
      item.angle = move.angle;
      if (!fitsSurface(item, width, depth, round)) throw new Error(`${item.label} would be outside the surface.`);
    } else {
      throw new Error("Invalid location, coordinates or rotation.");
    }
  }
  // Reserve explicit positions first so swaps never collide with items about to move away.
  for (const [item, space] of autoPlace) placeInSpace(item, space, items);
  // Check final contents, allowing two items to swap full drawers in a single proposal.
  for (const space of storageUsage(piece, items)) {
    if (!destinations.has(space.id)) continue;
    if (space.oversized) throw new Error(`An item is too large for ${space.label}.`);
    if (space.overCapacity) throw new Error(`${space.label} would be over capacity.`);
    const contents = items.filter(item => item.compartmentId === space.id);
    if (contents.some(item => !fitsSurface(item, space.width, space.depth))) {
      throw new Error(`Adjust item rotations to fit inside ${space.label}.`);
    }
    if (countOverlaps(contents)) throw new Error(`Items would overlap in ${space.label}. Try different positions.`);
  }
  if (countOverlaps(items.filter(item => item.location === "top"))) throw new Error("The proposed layout still has overlapping items.");
  return { items, reasons };
}
