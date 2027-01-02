import { constrainToSurface, fitsSurface, halfExtents, onSurface } from "../maps/belongings.ts";
import { createId, type Belonging, type Compartment } from "../maps/schema.ts";

type Preset = Pick<Belonging, "label" | "width" | "depth" | "height" | "color">;

export const presets: Record<Belonging["kind"], Preset> = {
  laptop: { label: "Laptop", width: 0.32, depth: 0.22, height: 0.21, color: "#87959c" },
  keyboard: { label: "Keyboard", width: 0.36, depth: 0.14, height: 0.025, color: "#495459" },
  phone: { label: "Phone", width: 0.075, depth: 0.15, height: 0.009, color: "#48526a" },
  mug: { label: "Mug", width: 0.11, depth: 0.085, height: 0.1, color: "#bb735b" },
  book: { label: "Book", width: 0.15, depth: 0.21, height: 0.028, color: "#55746a" },
  bottle: { label: "Bottle", width: 0.075, depth: 0.075, height: 0.24, color: "#679ba4" },
  plant: { label: "Plant", width: 0.16, depth: 0.16, height: 0.25, color: "#b47d57" },
  box: { label: "Box", width: 0.16, depth: 0.12, height: 0.08, color: "#ac926b" },
};

export function addFromPreset(
  kind: Belonging["kind"],
  items: Belonging[],
  width: number,
  depth: number,
  round = false,
  overrides: Partial<Preset & Pick<Belonging, "angle" | "x" | "z" | "material">> = {},
): Belonging {
  const item: Belonging = {
    ...presets[kind],
    id: createId("object"),
    kind,
    x: 0,
    z: 0,
    angle: 0,
    location: "top",
    ...overrides,
  };
  if (findSpot(item, items, width, depth, round)) return item;
  return { ...item, x: 0, z: 0, location: "inside" };
}

export function findSpot(item: Belonging, items: Belonging[], width: number, depth: number, round = false, tryPosition = !item.compartmentId) {
  constrainToSurface(item, width, depth, round);
  if (fitsSurface(item, width, depth, round)) {
    const half = halfExtents(item);
    // Conservatively leave space for the projected extents of rotated objects.
    const occupied = items.filter(other => other !== item && onSurface(other, item.compartmentId)).map(other => {
      const bounds = halfExtents(other);
      return { x: other.x, z: other.z, dx: bounds.x + half.x, dz: bounds.z + half.z };
    });
    // Fill storage from the back corner so a centered item won't block two exact fits.
    // Explicit positions from a measured photo also get first choice.
    for (let i = tryPosition ? -1 : 0; i < 21 * 21; i++) {
      if (i >= 0) {
        item.x = ((i % 21) / 20 - 0.5) * (width - 2 * half.x);
        item.z = (Math.floor(i / 21) / 20 - 0.5) * (depth - 2 * half.z);
        constrainToSurface(item, width, depth, round);
      }
      if (!occupied.some(o => Math.abs(o.x - item.x) + 1e-9 < o.dx && Math.abs(o.z - item.z) + 1e-9 < o.dz)) {
        return true;
      }
    }
  }
  return false;
}

/** Try both orientations. Manual assignments stay in the space even if they need adjustment. */
export function placeInSpace(item: Belonging, space: Compartment, items: Belonging[], tryPosition = false) {
  item.location = "inside";
  item.compartmentId = space.id;
  const angle = item.angle;
  for (const rotation of [angle, (angle + Math.PI / 2) % (2 * Math.PI)]) {
    if (!tryPosition) item.x = item.z = 0;
    item.angle = rotation;
    if (findSpot(item, items, space.width, space.depth, false, tryPosition)) return true;
  }
  item.x = item.z = 0;
  item.angle = angle;
  return false;
}
