import { furnitureLabel } from "../maps/belongings.ts";
import { isPointInPolygon } from "../maps/geometry.ts";
import type { ApartmentMap, Belonging, Compartment, MapFurnitureItem } from "../maps/schema.ts";
import type { UnitSystem } from "../maps/units.ts";

export function storageOpening(space: Compartment) {
  return space.opening ?? (space.height > space.depth * 0.6 ? "front" : "top");
}

export function locationLabel(piece: MapFurnitureItem, item: Belonging) {
  if (item.location === "top") return "On top";
  return piece.compartments?.find(space => space.id === item.compartmentId)?.label ?? "Inside";
}

export function removeCompartment(piece: MapFurnitureItem, id: string) {
  const photos = piece.compartments?.find(space => space.id === id)?.photoIds;
  if (photos?.length) piece.photoIds = [...new Set([...(piece.photoIds ?? []), ...photos])];
  piece.compartments = piece.compartments?.filter(space => space.id !== id);
  for (const item of piece.belongings ?? []) {
    if (item.compartmentId === id) delete item.compartmentId;
  }
}

function liters(box: Pick<Compartment, "width" | "depth" | "height">) {
  return box.width * box.depth * box.height * 1000;
}

export function formatVolume(liters: number, units: UnitSystem) {
  const value = units === "metric" ? liters : liters / 28.316846592;
  const suffix = units === "metric" ? "L" : "ft³";
  return `${value > 0 && value < 0.01 ? "<0.01" : Number(value.toFixed(2))} ${suffix}`;
}

// An upright item may turn 90°. Total box volume is an estimate, not a packing guarantee.
export function storageUsage(piece: MapFurnitureItem, items = piece.belongings ?? []) {
  const spaces = (piece.compartments ?? []).map(space => ({
    ...space, capacityLiters: liters(space), usedLiters: 0, freeLiters: 0, count: 0, oversized: 0, overCapacity: false,
  }));
  if (!spaces.length) return spaces;
  const toleranceMeters = 1e-9;
  const byId = new Map(spaces.map(space => [space.id, space]));
  for (const item of items) {
    if (item.location !== "inside" || !item.compartmentId) continue;
    const space = byId.get(item.compartmentId);
    if (!space) continue;
    space.count++;
    space.usedLiters += liters(item);
    if (item.height > space.height + toleranceMeters ||
        Math.min(item.width, item.depth) > Math.min(space.width, space.depth) + toleranceMeters ||
        Math.max(item.width, item.depth) > Math.max(space.width, space.depth) + toleranceMeters) space.oversized++;
  }
  for (const space of spaces) {
    const remaining = space.capacityLiters - space.usedLiters;
    space.overCapacity = remaining < -1e-9;
    space.freeLiters = remaining > 1e-9 ? remaining : 0;
  }
  return spaces;
}

export function furnitureRoom(map: Pick<ApartmentMap, "rooms">, piece: MapFurnitureItem) {
  return map.rooms.find(room => isPointInPolygon(piece.x, piece.z, room.points));
}

export function inventoryIndex(map: Pick<ApartmentMap, "rooms" | "furniture">) {
  return map.furniture.flatMap(piece => {
    if (!piece.belongings?.length) return [];
    const room = furnitureRoom(map, piece);
    const path = [room?.name, furnitureLabel(piece)].filter(Boolean).join(" › ");
    return piece.belongings.map(item => {
      const where = `${path} › ${locationLabel(piece, item)}`;
      return { piece, item, where, text: `${item.label} ${where}`.toLowerCase() };
    });
  });
}
