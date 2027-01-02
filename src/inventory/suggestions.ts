import { belongingKinds, createBlankMap, type Belonging, type Compartment, type MapFurnitureItem } from "../maps/schema.ts";
import { addFromPreset, placeInSpace } from "./presets.ts";

export interface Suggestion {
  label: string;
  kind: Belonging["kind"];
  confidence: "high" | "medium" | "low";
  width?: number;
  depth?: number;
  height?: number;
  x?: number;
  z?: number;
  angle?: number;
  color?: string;
  material?: string;
  note?: string;
}

export interface Suggestions {
  version: 1;
  apartmentId: string;
  furnitureId: string;
  items: Suggestion[];
}

/** An agent can add candidates, never set local attachment IDs or change existing belongings. */
export function parseSuggestions(raw: unknown): Suggestions {
  const data = raw as Partial<Suggestions> | null;
  if (data?.version !== 1 || typeof data.apartmentId !== "string" || !data.apartmentId.trim() ||
      typeof data.furnitureId !== "string" || !data.furnitureId.trim() ||
      !Array.isArray(data.items) || !data.items.length || data.items.length > 100) {
    throw new Error("Choose a Furnis suggestions file with 1 to 100 items.");
  }
  const items = data.items.map((entry, index) => {
    const invalid = (field: string) => new Error(`Check ${field} on suggestion ${index + 1}.`);
    if (!entry || !belongingKinds.includes(entry.kind)) throw invalid("the object type");
    if (typeof entry.label !== "string" || !entry.label.trim() || entry.label.length > 120) throw invalid("the name");
    if (!["high", "medium", "low"].includes(entry.confidence)) throw invalid("confidence");
    const result: Suggestion = { label: entry.label.trim(), kind: entry.kind, confidence: entry.confidence };
    if (entry.note !== undefined) {
      if (typeof entry.note !== "string" || entry.note.length > 300) throw invalid("the note");
      result.note = entry.note.trim();
    }
    if (entry.material !== undefined) {
      if (typeof entry.material !== "string" || entry.material.length > 60) throw invalid("the material");
      if (entry.material.trim()) result.material = entry.material.trim();
    }
    if (entry.color !== undefined) {
      if (typeof entry.color !== "string" || !/^#[a-f0-9]{6}$/i.test(entry.color)) throw invalid("the color");
      result.color = entry.color;
    }
    if ((entry.x === undefined) !== (entry.z === undefined)) throw invalid("both coordinates");
    for (const key of ["width", "depth", "height", "x", "z", "angle"] as const) {
      const n = entry[key];
      if (n === undefined) continue;
      const limit = key === "angle" ? 2 * Math.PI : key === "x" || key === "z" ? 100 : null;
      if (!Number.isFinite(n) || (limit === null ? n < 0.001 || n > 10 : Math.abs(n) > limit)) throw invalid(key);
      result[key] = n;
    }
    return result;
  });
  return { version: 1, apartmentId: data.apartmentId, furnitureId: data.furnitureId, items };
}

/** Keep unrelated rooms, positions, models and photos out of the selected piece's export. */
export function agentSnapshot(mapId: string, item: MapFurnitureItem) {
  const map = createBlankMap("Furniture reference");
  map.id = mapId; // Used to look up this apartment’s local photos.
  const piece = structuredClone(item);
  piece.x = piece.z = piece.angle = 0;
  delete piece.y;
  delete piece.modelId;
  for (const entry of piece.belongings ?? []) delete entry.modelId;
  map.furniture.push(piece);
  return { ...map, purpose: "furniture-reference" as const };
}

export function proposedBelongings(
  suggestions: Suggestion[], existing: Belonging[], width: number, depth: number, round = false, space?: Compartment,
) {
  const placed = [...existing];
  return suggestions.map(suggestion => {
    const { note, confidence, kind, ...properties } = suggestion;
    const item = addFromPreset(kind, placed, space ? 0 : width, depth, round, properties);
    if (space) {
      if (suggestion.x !== undefined && suggestion.z !== undefined) {
        item.x = suggestion.x;
        item.z = suggestion.z;
      }
      placeInSpace(item, space, placed, suggestion.x !== undefined);
    }
    placed.push(item);
    return item;
  });
}
