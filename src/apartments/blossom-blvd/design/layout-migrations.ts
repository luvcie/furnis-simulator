import { createDefaultLayout, type LayoutDesign, type LayoutItem } from "./default-layouts.ts";
import { layoutPresets } from "../../../design/finishes.ts";
import { wallPlacement } from "../scene/coordinates.ts";
import { roomAtPosition } from "../scene/rooms.ts";
import { wallSites } from "../scene/shell.ts";
import { degreesToRadians } from "../scene/math.ts";

const sharedPresetOverrides = { windowplant: { x: 0.351, z: 8.978, scale: 0.817 } };
const primaryBedroomOverrides = { bed: { z: 9.237 }, sideA: { z: 8.077 }, sideB: { z: 10.386 } };
const guestBedroomOverrides = { guestLeft: { z: 0.314 }, guestRight: { z: 0.326 } };
const makeDiningPlacement = (angleDegrees = 0, scale = 1): Partial<LayoutItem> => ({
  x: 1.174,
  z: 9.899,
  a: angleDegrees * degreesToRadians,
  scale,
});
const presetOverrides: Record<string, Record<string, Partial<LayoutItem>>> = {
  original: {
    ...primaryBedroomOverrides,
    ...guestBedroomOverrides,
    dining: makeDiningPlacement(),
    cameo: wallPlacement(6, -1.213, 1.339),
    painting: wallPlacement(6, 1.271, 1.385),
  },
  minimal: {
    ...sharedPresetOverrides,
    dining: makeDiningPlacement(90),
    guestBed: { x: 1.118, z: 1.169 },
    guestRight: { z: 0.326 },
    writing: { x: 2.901, z: 1.714, a: -90 * degreesToRadians, scale: 0.908 },
  },
  maximal: {
    ...primaryBedroomOverrides,
    ...guestBedroomOverrides,
    dining: makeDiningPlacement(12, 0.944),
    ...Object.fromEntries(
      [-1, 0, 1].map((input) => ["triptych" + input, wallPlacement(6, 0.774 * input, 1.994)]),
    ),
    guestBed: { x: 1.836 },
    guestLeft: { x: 0.695, z: 0.314, scale: 1 },
    guestRight: { x: 2.957, z: 0.326 },
    guestArt: wallPlacement(3, 0, 1.991),
    guestTree: { x: 0.398, z: 2.505, scale: 1 },
  },
  modern: {
    ...primaryBedroomOverrides,
    ...guestBedroomOverrides,
    dining: makeDiningPlacement(),
    painting: wallPlacement(6, 0.017, 1.842),
  },
  office: {
    ...sharedPresetOverrides,
    dining: makeDiningPlacement(0, 0.944),
    lounge: { x: 2.559, z: 2.443, a: -116 * degreesToRadians, scale: 0.926 },
    reader: { x: 2.984, z: 1.423 },
    officeArt: wallPlacement(5, -0.324, 1.646),
  },
};
function applyPresetOverrides(presetId: string): LayoutItem[] {
  return createDefaultLayout(presetId).items.map((item) => ({
    ...item,
    ...presetOverrides[presetId][item.id],
  }));
}
const originalLegacyTweaks: Record<string, Partial<LayoutItem>> = {
  coffee: { x: 2.12, z: 5.73 },
  arm: { x: 0.88, z: 6.84, a: 2.3387411976724017 },
  fern: { x: 0.43, z: 5.975 },
  sideB: { kind: "reed" },
  cameo: { scale: 0.815, ...wallPlacement(6, -1.14, 1.374) },
  painting: { scale: 0.489, ...wallPlacement(6, 1.133, 1.39) },
};
const legacyOriginalLayout = applyPresetOverrides("original")
  .filter((input) => input.id !== "field")
  .map((options) => ({ ...options, ...originalLegacyTweaks[options.id] }));
const itemInRoom = (item: LayoutItem, input: string): boolean =>
  (item.site == null ? roomAtPosition(item.x, item.z) : wallSites[item.site][4]) === input;
const itemsSignature = (input: LayoutItem[]): string =>
  JSON.stringify(
    input
      .map(({ id, kind, x, z, a: angle, scale, site, y, offset }) => [
        id,
        kind,
        x,
        z,
        angle,
        scale,
        site,
        y,
        offset,
      ])
      .sort((first, second) => String(first[0]).localeCompare(String(second[0]))),
  );
const legacyRoomRemap = new Map<string, Map<string, LayoutItem>>();
for (let { id } of layoutPresets) {
  const entries =
    id === "original" ? [applyPresetOverrides(id), legacyOriginalLayout] : [applyPresetOverrides(id)];
  for (let value of ["dining", "primary", "guest"])
    for (let entry of entries) {
      const entry2 = entry.filter((input) => itemInRoom(input, value));
      const items = createDefaultLayout(id).items.filter((item) => itemInRoom(item, value));
      if (itemsSignature(entry2) !== itemsSignature(items)) {
        legacyRoomRemap.set(itemsSignature(entry2), new Map(items.map((item) => [item.id, item])));
      }
    }
}
function migrateLegacyLayout(layout: LayoutDesign): LayoutDesign {
  if (
    layout.key === "original" &&
    !layout.paint &&
    layout.palette === "pearl" &&
    layout.items.every((item) => !item.style && !item.color) &&
    itemsSignature(layout.items) === itemsSignature(legacyOriginalLayout)
  )
    return createDefaultLayout();
  const lookup = new Map<string, LayoutItem>();
  for (let value of ["dining", "primary", "guest"]) {
    const items = layout.items.filter((item) => itemInRoom(item, value));
    const lookup2 = legacyRoomRemap.get(itemsSignature(items));
    if (lookup2)
      for (let item of items) lookup.set(item.id, { ...item, ...lookup2.get(item.id), color: item.color });
  }
  return lookup.size ? { ...layout, items: layout.items.map((item) => lookup.get(item.id) || item) } : layout;
}

export { migrateLegacyLayout };
