export type FloorMaterial = "oak" | "tile" | "concrete" | "carpet";
export type OpeningKind = "door" | "window";

export interface MapWall {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  thickness: number;
}

export interface MapOpening {
  id: string;
  wallId: string;
  kind: OpeningKind;
  /** Distance in meters from wall start (x1, z1) to opening center. */
  offset: number;
  width: number;
  sillHeight: number;
  height: number;
  panels?: number;
  /** Door swing side: 1 or -1 relative to wall normal. */
  swing?: 1 | -1;
}

export interface MapRoom {
  id: string;
  name: string;
  floor: FloorMaterial;
  /** Ordered 2D polygon vertices [x, z] in meters. */
  points: [number, number][];
}

export interface MapFurnitureItem {
  id: string;
  kind: string;
  label?: string;
  x: number;
  z: number;
  y?: number;
  angle: number;
  scale?: number;
  color?: string;
  /** Optional custom proxy dimensions (meters) when kind === "custom". */
  width?: number;
  depth?: number;
  height?: number;
}

export interface ApartmentMap {
  version: 1;
  id: string;
  name: string;
  subtitle?: string;
  updatedAt: number;
  ceilingHeight: number;
  defaultWallThickness: number;
  palette: string;
  walls: MapWall[];
  openings: MapOpening[];
  rooms: MapRoom[];
  furniture: MapFurnitureItem[];
}

export const FLOOR_MATERIALS: Record<FloorMaterial, { label: string; swatch: string }> = {
  oak: { label: "Oak wood", swatch: "#cbb597" },
  tile: { label: "Light tile", swatch: "#dfddd7" },
  concrete: { label: "Warm concrete", swatch: "#c8c5be" },
  carpet: { label: "Soft weave", swatch: "#d7d0c4" },
};

export function createId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  const stamp = Date.now().toString(36).slice(-4);
  return `${prefix}-${stamp}${random}`;
}

export function createBlankMap(name = "My apartment"): ApartmentMap {
  return {
    version: 1,
    id: createId("apt"),
    name,
    subtitle: "Custom floor plan",
    updatedAt: Date.now(),
    ceilingHeight: 2.7,
    defaultWallThickness: 0.15,
    palette: "pearl",
    walls: [],
    openings: [],
    rooms: [],
    furniture: [],
  };
}

export function cloneMap(map: ApartmentMap): ApartmentMap {
  return structuredClone(map);
}

/** Validate and normalize parsed JSON into a safe ApartmentMap. */
export function normalizeApartmentMap(raw: unknown): ApartmentMap | null {
  if (!raw || typeof raw !== "object") return null;
  const input = raw as Record<string, unknown>;
  if (!Array.isArray(input.walls)) return null;

  const ceilingHeight = clampNumber(input.ceilingHeight, 2.0, 5.0, 2.7);
  const defaultWallThickness = clampNumber(input.defaultWallThickness, 0.05, 0.6, 0.15);

  const walls: MapWall[] = [];
  const wallIds = new Set<string>();
  for (const entry of input.walls) {
    if (!entry || typeof entry !== "object") continue;
    const w = entry as Record<string, unknown>;
    const x1 = Number(w.x1);
    const z1 = Number(w.z1);
    const x2 = Number(w.x2);
    const z2 = Number(w.z2);
    if (![x1, z1, x2, z2].every(Number.isFinite)) continue;
    if (Math.hypot(x2 - x1, z2 - z1) < 0.05) continue;
    const id = typeof w.id === "string" && w.id ? w.id : createId("wall");
    if (wallIds.has(id)) continue;
    wallIds.add(id);
    walls.push({
      id,
      x1,
      z1,
      x2,
      z2,
      thickness: clampNumber(w.thickness, 0.05, 0.6, defaultWallThickness),
    });
  }

  const openings: MapOpening[] = [];
  if (Array.isArray(input.openings)) {
    for (const entry of input.openings) {
      if (!entry || typeof entry !== "object") continue;
      const o = entry as Record<string, unknown>;
      if (typeof o.wallId !== "string" || !wallIds.has(o.wallId)) continue;
      const kind: OpeningKind = o.kind === "window" ? "window" : "door";
      const width = clampNumber(o.width, 0.35, 6.0, kind === "door" ? 0.85 : 1.4);
      const sillHeight = clampNumber(o.sillHeight, 0, ceilingHeight - 0.3, kind === "door" ? 0 : 0.9);
      const height = clampNumber(
        o.height,
        0.3,
        ceilingHeight - sillHeight,
        kind === "door" ? Math.min(2.1, ceilingHeight - 0.15) : Math.min(1.4, ceilingHeight - sillHeight - 0.1),
      );
      const offset = Number(o.offset);
      if (!Number.isFinite(offset)) continue;
      openings.push({
        id: typeof o.id === "string" && o.id ? o.id : createId(kind),
        wallId: o.wallId,
        kind,
        offset,
        width,
        sillHeight,
        height,
        panels: kind === "window" ? Math.round(clampNumber(o.panels, 1, 5, 2)) : undefined,
        swing: o.swing === -1 ? -1 : 1,
      });
    }
  }

  const rooms: MapRoom[] = [];
  if (Array.isArray(input.rooms)) {
    for (const entry of input.rooms) {
      if (!entry || typeof entry !== "object") continue;
      const r = entry as Record<string, unknown>;
      if (!Array.isArray(r.points) || r.points.length < 3) continue;
      const points: [number, number][] = [];
      for (const pt of r.points) {
        if (!Array.isArray(pt) || pt.length < 2) continue;
        const x = Number(pt[0]);
        const z = Number(pt[1]);
        if (Number.isFinite(x) && Number.isFinite(z)) points.push([x, z]);
      }
      if (points.length < 3) continue;
      const floor: FloorMaterial =
        r.floor === "tile" || r.floor === "concrete" || r.floor === "carpet" ? r.floor : "oak";
      rooms.push({
        id: typeof r.id === "string" && r.id ? r.id : createId("room"),
        name: typeof r.name === "string" && r.name.trim() ? r.name.trim() : "Room",
        floor,
        points,
      });
    }
  }

  const furniture: MapFurnitureItem[] = [];
  if (Array.isArray(input.furniture)) {
    for (const entry of input.furniture) {
      if (!entry || typeof entry !== "object") continue;
      const f = entry as Record<string, unknown>;
      const x = Number(f.x);
      const z = Number(f.z);
      const angle = Number(f.angle ?? 0);
      if (typeof f.kind !== "string" || !Number.isFinite(x) || !Number.isFinite(z)) continue;
      furniture.push({
        id: typeof f.id === "string" && f.id ? f.id : createId("item"),
        kind: f.kind,
        label: typeof f.label === "string" ? f.label : undefined,
        x,
        z,
        y: Number.isFinite(Number(f.y)) ? Number(f.y) : undefined,
        angle: Number.isFinite(angle) ? angle : 0,
        scale: clampNumber(f.scale, 0.35, 2.5, 1),
        color: typeof f.color === "string" ? f.color : undefined,
        width: Number.isFinite(Number(f.width)) ? Number(f.width) : undefined,
        depth: Number.isFinite(Number(f.depth)) ? Number(f.depth) : undefined,
        height: Number.isFinite(Number(f.height)) ? Number(f.height) : undefined,
      });
    }
  }

  return {
    version: 1,
    id: typeof input.id === "string" && input.id ? input.id : createId("apt"),
    name: typeof input.name === "string" && input.name.trim() ? input.name.trim() : "Custom apartment",
    subtitle: typeof input.subtitle === "string" ? input.subtitle : undefined,
    updatedAt: Number.isFinite(Number(input.updatedAt)) ? Number(input.updatedAt) : Date.now(),
    ceilingHeight,
    defaultWallThickness,
    palette: typeof input.palette === "string" && input.palette ? input.palette : "pearl",
    walls,
    openings,
    rooms,
    furniture,
  };
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}
