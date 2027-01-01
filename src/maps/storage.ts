import { detectClosedRooms } from "./geometry.ts";
import { cloneMap, createId, normalizeApartmentMap, type ApartmentMap } from "./schema.ts";

export const CUSTOM_MAPS_STORAGE_KEY = "furnis.custom-maps.v1";

function readMapEntries(storage: Pick<Storage, "getItem"> = globalThis.localStorage): unknown[] {
  const raw = storage.getItem(CUSTOM_MAPS_STORAGE_KEY);
  if (raw === null) return [];
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error("Cannot read saved apartments.");
  return parsed;
}

// Cleanup needs to distinguish an absent plan from an unreadable one.
export function readMapForCleanup(id: string, storage?: Pick<Storage, "getItem">): ApartmentMap | null {
  const entry = readMapEntries(storage).find(row => row && typeof row === "object" && "id" in row && row.id === id);
  if (!entry) return null;
  const map = normalizeApartmentMap(entry);
  if (!map) throw new Error("Cannot read saved apartment.");
  return map;
}

export function listCustomMaps(storage?: Pick<Storage, "getItem">): ApartmentMap[] {
  try {
    return readMapEntries(storage)
      .map((entry) => normalizeApartmentMap(entry))
      .filter((entry): entry is ApartmentMap => entry !== null)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function getCustomMap(id: string, storage?: Pick<Storage, "getItem">): ApartmentMap | null {
  return listCustomMaps(storage).find((map) => map.id === id) ?? null;
}

export class MapConflictError extends Error {}

// Every apartment shares one localStorage entry. Lock the whole read/modify/write,
// including imports and deletes that change a different apartment.
async function withMapLock<T>(write: () => T): Promise<T> {
  const locks = globalThis.navigator?.locks;
  return locks ? locks.request(CUSTOM_MAPS_STORAGE_KEY, write) : write();
}

export function saveCustomMap(
  map: ApartmentMap,
  storage?: Pick<Storage, "getItem" | "setItem">,
  expectedUpdatedAt?: number,
): Promise<ApartmentMap> {
  return withMapLock(() => {
    const store = storage ?? globalThis.localStorage;
    const maps = listCustomMaps(store);
    const previous = maps.find(entry => entry.id === map.id);
    if (expectedUpdatedAt !== undefined && previous?.updatedAt !== expectedUpdatedAt) {
      throw new MapConflictError("This apartment changed or was deleted in another tab.");
    }
    // Two consecutive edits can land in the same millisecond.
    const updated = { ...map, updatedAt: Math.max(Date.now(), (previous?.updatedAt ?? 0) + 1) };
    const all = maps.filter(entry => entry.id !== map.id);
    all.unshift(updated);
    store.setItem(CUSTOM_MAPS_STORAGE_KEY, JSON.stringify(all));
    return updated;
  });
}

export function deleteCustomMap(id: string, storage?: Pick<Storage, "getItem" | "setItem">): Promise<void> {
  return withMapLock(() => {
    const store = storage ?? globalThis.localStorage;
    const remaining = listCustomMaps(store).filter(entry => entry.id !== id);
    store.setItem(CUSTOM_MAPS_STORAGE_KEY, JSON.stringify(remaining));
  });
}

/** Queue this view's snapshots against the revision its preceding write actually saved. */
export class MapWriter {
  private pending = Promise.resolve(true);

  constructor(public savedAt: number | undefined, private onError: (error: unknown) => void) {}

  save(map: ApartmentMap) {
    const snapshot = cloneMap(map);
    this.pending = this.pending.then(async () => {
      try {
        const saved = await saveCustomMap(snapshot, undefined, this.savedAt);
        this.savedAt = map.updatedAt = saved.updatedAt;
        return true;
      } catch (error) {
        this.onError(error);
        return false;
      }
    });
    return this.pending;
  }

  async flush() {
    // More edits can arrive while a different tab holds the lock.
    while (true) {
      const current = this.pending;
      const saved = await current;
      if (current === this.pending) return saved;
    }
  }
}

/** A clean French-style 1-bedroom (T2, ~48 m²) starter template. */
export function createStarterOneBedroom(name = "1-Bedroom Starter"): ApartmentMap {
  const t = 0.16;
  const walls = [
    // Outer perimeter (8.0m x 6.0m)
    { id: "w-top", x1: 0, z1: 0, x2: 8, z2: 0, thickness: t },
    { id: "w-right", x1: 8, z1: 0, x2: 8, z2: 6, thickness: t },
    { id: "w-bottom", x1: 8, z1: 6, x2: 0, z2: 6, thickness: t },
    { id: "w-left", x1: 0, z1: 6, x2: 0, z2: 0, thickness: t },
    // Interior partition dividing Living (left, 4.6m) from Bedroom + Bath (right, 3.4m)
    { id: "w-div-v", x1: 4.6, z1: 0, x2: 4.6, z2: 6, thickness: 0.12 },
    // Horizontal divider between Bedroom (top, 3.6m) and Bathroom (bottom, 2.4m)
    { id: "w-div-h", x1: 4.6, z1: 3.6, x2: 8, z2: 3.6, thickness: 0.12 },
  ];
  const rooms = detectClosedRooms(walls);
  if (rooms[0]) {
    rooms[0].name = "Living room";
    rooms[0].floor = "oak";
  }
  if (rooms[1]) {
    rooms[1].name = "Bedroom";
    rooms[1].floor = "oak";
  }
  if (rooms[2]) {
    rooms[2].name = "Bathroom";
    rooms[2].floor = "tile";
  }

  return {
    version: 1,
    id: createId("apt"),
    name,
    subtitle: "Custom floor plan",
    updatedAt: Date.now(),
    ceilingHeight: 2.7,
    defaultWallThickness: 0.15,
    palette: "pearl",
    walls,
    openings: [
      { id: "o-win-1", wallId: "w-left", kind: "window", offset: 3.0, width: 2.2, sillHeight: 0.85, height: 1.55, panels: 3 },
      { id: "o-win-2", wallId: "w-top", kind: "window", offset: 6.3, width: 1.5, sillHeight: 0.85, height: 1.5, panels: 2 },
      { id: "o-door-bed", wallId: "w-div-v", kind: "door", offset: 2.2, width: 0.85, sillHeight: 0, height: 2.1, swing: 1 },
      { id: "o-door-bath", wallId: "w-div-v", kind: "door", offset: 4.8, width: 0.8, sillHeight: 0, height: 2.1, swing: -1 },
      { id: "o-door-entry", wallId: "w-bottom", kind: "door", offset: 5.7, width: 0.9, sillHeight: 0, height: 2.1, swing: 1 },
    ],
    rooms,
    furniture: [
      { id: "f-sofa", kind: "cloud", x: 1.8, z: 2.8, angle: Math.PI / 2, scale: 1 },
      { id: "f-coffee", kind: "drum", x: 2.95, z: 2.8, angle: 0, scale: 1 },
      { id: "f-rug", kind: "fresco", x: 2.4, z: 2.8, angle: 0, scale: 1 },
      { id: "f-bed", kind: "linen", x: 6.45, z: 1.4, angle: 0, scale: 1 },
    ],
  };
}

/** A starter loft featuring angled bay walls so users can see non-90° walls in action. */
export function createStarterAngledLoft(name = "Angled Bay Loft"): ApartmentMap {
  const t = 0.16;
  const walls = [
    { id: "w1", x1: 0, z1: 1.4, x2: 1.6, z2: 0, thickness: t },
    { id: "w2", x1: 1.6, z1: 0, x2: 6.4, z2: 0, thickness: t },
    { id: "w3", x1: 6.4, z1: 0, x2: 8.0, z2: 1.4, thickness: t },
    { id: "w4", x1: 8.0, z1: 1.4, x2: 8.0, z2: 6.2, thickness: t },
    { id: "w5", x1: 8.0, z1: 6.2, x2: 0, z2: 6.2, thickness: t },
    { id: "w6", x1: 0, z1: 6.2, x2: 0, z2: 1.4, thickness: t },
    { id: "w7", x1: 4.8, z1: 2.8, x2: 8.0, z2: 2.8, thickness: 0.12 },
    { id: "w8", x1: 4.8, z1: 2.8, x2: 4.8, z2: 6.2, thickness: 0.12 },
  ];
  const rooms = detectClosedRooms(walls);
  if (rooms[0]) {
    rooms[0].name = "Studio & bay";
    rooms[0].floor = "oak";
  }
  if (rooms[1]) {
    rooms[1].name = "Bedroom nook";
    rooms[1].floor = "oak";
  }

  return {
    version: 1,
    id: createId("apt"),
    name,
    subtitle: "Custom floor plan",
    updatedAt: Date.now(),
    ceilingHeight: 2.8,
    defaultWallThickness: 0.15,
    palette: "linen",
    walls,
    openings: [
      { id: "o1", wallId: "w1", kind: "window", offset: 1.06, width: 1.15, sillHeight: 0.85, height: 1.55, panels: 1 },
      { id: "o2", wallId: "w2", kind: "window", offset: 2.4, width: 2.4, sillHeight: 0.85, height: 1.55, panels: 3 },
      { id: "o3", wallId: "w3", kind: "window", offset: 1.06, width: 1.15, sillHeight: 0.85, height: 1.55, panels: 1 },
      { id: "o4", wallId: "w8", kind: "door", offset: 1.3, width: 0.9, sillHeight: 0, height: 2.1, swing: 1 },
    ],
    rooms,
    furniture: [
      { id: "f1", kind: "velvet", x: 2.2, z: 3.1, angle: Math.PI, scale: 1 },
      { id: "f2", kind: "block", x: 2.2, z: 2.0, angle: 0, scale: 1 },
      { id: "f3", kind: "double", x: 6.5, z: 4.5, angle: 0, scale: 1 },
    ],
  };
}
