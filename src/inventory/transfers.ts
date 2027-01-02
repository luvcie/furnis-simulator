import { furnitureLabel, furnitureSurface } from "../maps/belongings.ts";
import { createId, MAX_BELONGINGS_PER_PIECE, type ApartmentMap, type Belonging, type MapFurnitureItem } from "../maps/schema.ts";
import { layoutBase } from "./organization.ts";
import { furnitureRoom, locationLabel, storageUsage } from "./compartments.ts";
import { findSpot, placeInSpace } from "./presets.ts";

export type Destination = { location: "top" } | { location: "inside"; compartmentId?: string };

/** A single inventory edit may span several pieces. Copy only the ones we actually edit. */
export function inventoryDraft(original: ApartmentMap) {
  const map = { ...original, furniture: original.furniture.slice() };
  function edit(id: string) {
    const index = map.furniture.findIndex(piece => piece.id === id);
    if (index < 0) throw new Error("Furniture not found.");
    if (map.furniture[index] === original.furniture[index]) {
      map.furniture[index] = structuredClone(original.furniture[index]);
    }
    return map.furniture[index];
  }
  function move(fromId: string, itemId: string, toId: string, destination: Destination) {
    if (fromId === toId) throw new Error("Choose another piece of furniture.");
    const source = edit(fromId);
    const target = edit(toId);
    const items = source.belongings ?? [];
    const index = items.findIndex(entry => entry.id === itemId);
    if (index < 0) throw new Error("Belonging not found.");
    const moved = addTransfer(items[index], target, destination);
    items.splice(index, 1);
    return moved;
  }
  return { map, edit, move };
}

function addTransfer(item: Belonging, target: MapFurnitureItem, destination: Destination) {
  const moved = placeTransfer(item, target, destination);
  // IDs in imported plans need only be unique within a piece.
  const items = (target.belongings ??= []);
  while (items.some(entry => entry.id === moved.id)) moved.id = createId("object");
  items.push(moved);
  return moved;
}

/** A dry run and a committed move use exactly the same fit checks. */
export function placeTransfer(item: Belonging, target: MapFurnitureItem, destination: Destination) {
  const items = target.belongings ?? [];
  if (items.length >= MAX_BELONGINGS_PER_PIECE) throw new Error(`This piece already holds ${MAX_BELONGINGS_PER_PIECE} items.`);
  const moved = { ...item, location: destination.location, x: 0, z: 0 };
  delete moved.compartmentId;
  if (destination.location === "inside") {
    if (destination.compartmentId === undefined) return moved;
    const space = target.compartments?.find(entry => entry.id === destination.compartmentId);
    if (!space) throw new Error("This storage space doesn’t exist.");
    if (item.height > space.height + 1e-9) throw new Error("This item is taller than the storage space.");
    if (placeInSpace(moved, space, items)) {
      const storage = storageUsage(target, [...items, moved]).find(entry => entry.id === space.id)!;
      if (storage.overCapacity) throw new Error("This move would exceed the available storage volume.");
      return moved;
    }
  } else {
    const { width, depth, round, supportsTop } = furnitureSurface(target);
    if (!supportsTop) throw new Error("This piece has no supporting surface.");
    for (const angle of [item.angle, (item.angle + Math.PI / 2) % (2 * Math.PI)]) {
      moved.angle = angle;
      moved.x = moved.z = 0;
      if (findSpot(moved, items, width, depth, round)) return moved;
    }
  }
  throw new Error("No free spot found. Choose another location or make space first.");
}

export function furnitureChoices(map: ApartmentMap) {
  const groups = new Map<string, { id: string; label: string }[]>();
  for (const piece of map.furniture) {
    const room = furnitureRoom(map, piece)?.name ?? "Outside named rooms";
    const choices = groups.get(room) ?? [];
    choices.push({ id: piece.id, label: furnitureLabel(piece) });
    groups.set(room, choices);
  }
  for (const choices of groups.values()) {
    const totals = new Map<string, number>();
    const seen = new Map<string, number>();
    for (const { label } of choices) totals.set(label, (totals.get(label) ?? 0) + 1);
    for (const choice of choices) {
      const { label } = choice;
      if (totals.get(label)! < 2) continue;
      const number = (seen.get(label) ?? 0) + 1;
      seen.set(label, number);
      choice.label = `${label} (${number})`;
    }
  }
  return groups;
}

type Transfer = Destination & { fromId: string; toId: string; itemId: string; reason: string };
export const MAX_TRANSFER_BYTES = 4 * 1024 * 1024;

export function transferBase(map: ApartmentMap, moves: Transfer[]) {
  const ids = new Set(moves.flatMap(move => [move.fromId, move.toId]));
  return JSON.stringify(map.furniture.filter(piece => ids.has(piece.id)).map(piece => [
    piece.id, furnitureLabel(piece), furnitureRoom(map, piece)?.name, layoutBase(piece),
  ]));
}

export function reviewTransfers(map: ApartmentMap, raw: unknown) {
  const data = raw as { version: number; apartmentId: string; base: string; moves: Transfer[] } | null;
  if (data?.version !== 1 || !Array.isArray(data.moves) || !data.moves.length || data.moves.length > 100) {
    throw new Error("Choose a Furnis .moves.json file with 1 to 100 moves.");
  }
  if (data.apartmentId !== map.id) throw new Error("These moves belong to another apartment.");
  for (const move of data.moves) {
    if (!move || typeof move.fromId !== "string" || typeof move.toId !== "string" || move.fromId === move.toId ||
        typeof move.itemId !== "string" || typeof move.reason !== "string" || !move.reason.trim() || move.reason.length > 300 ||
        (move.location !== "inside" && move.location !== "top") ||
        ("compartmentId" in move && (move.location !== "inside" || typeof move.compartmentId !== "string"))) {
      throw new Error("Invalid move. Check the source, destination and reason.");
    }
  }
  if (data.base !== transferBase(map, data.moves)) throw new Error("The inventory changed. Export the apartment again.");
  const draft = inventoryDraft(map);
  // Remove all outgoing items before fitting incoming ones, so full drawers can swap contents.
  const pending = data.moves.map(move => {
    const source = draft.edit(move.fromId);
    const items = source.belongings ?? [];
    const index = items.findIndex(entry => entry.id === move.itemId);
    if (index < 0) throw new Error("Unknown or repeated belonging in proposal.");
    return { move, source, item: items.splice(index, 1)[0] };
  });
  const path = (piece: MapFurnitureItem, item: Belonging) =>
    [furnitureRoom(map, piece)?.name, furnitureLabel(piece), locationLabel(piece, item)].filter(Boolean).join(" › ");
  const changes = pending.map(({ move, source, item }) => {
    const target = draft.edit(move.toId);
    const moved = addTransfer(item, target, move);
    return { target, moved, from: path(source, item), to: path(target, moved), reason: move.reason };
  });
  return { map: draft.map, changes };
}
