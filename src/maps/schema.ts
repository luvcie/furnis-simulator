import { constrainToSurface, fitsSurface, furnitureSurface } from "./belongings.ts";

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
  photoIds?: string[];
  id: string;
  name: string;
  floor: FloorMaterial;
  /** Ordered 2D polygon vertices [x, z] in meters. */
  points: [number, number][];
}

export const MAX_BELONGINGS_PER_PIECE = 250;
export const belongingKinds = ["box", "book", "mug", "laptop", "keyboard", "bottle", "plant", "phone"] as const;

export const MAX_COMPARTMENTS = 32;

export interface Compartment {
  photoIds?: string[];
  opening?: "top" | "front";
  id: string;
  label: string;
  /** Measured interior dimensions in meters, independent of the furniture's visual scale. */
  width: number;
  depth: number;
  height: number;
}

export interface Belonging {
  id: string;
  label: string;
  kind: (typeof belongingKinds)[number];
  location: "top" | "inside";
  compartmentId?: string;
  /** Center on the furniture surface or measured storage floor, in meters. Rotation around Y in radians. */
  x: number;
  z: number;
  angle: number;
  width: number;
  depth: number;
  height: number;
  color: string;
  material?: string;
  photoIds?: string[];
  modelId?: string;
}

export interface MapFurnitureItem {
  belongings?: Belonging[];
  compartments?: Compartment[];
  photoIds?: string[];
  modelId?: string;
  id: string;
  kind: string;
  label?: string;
  x: number;
  z: number;
  y?: number;
  angle: number;
  scale?: number;
  color?: string;
  /** Optional custom proxy dimensions (meters) for measured desks and custom pieces. */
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
        photoIds: normalizePhotoIds(r.photoIds),
        id: typeof r.id === "string" && r.id ? r.id : createId("room"),
        name: typeof r.name === "string" && r.name.trim() ? r.name.trim() : "Room",
        floor,
        points,
      });
    }
  }

  const furniture: MapFurnitureItem[] = [];
  const furnitureIds = new Set<string>();
  if (Array.isArray(input.furniture)) {
    for (const entry of input.furniture) {
      if (!entry || typeof entry !== "object") continue;
      const f = entry as Record<string, unknown>;
      const x = Number(f.x);
      const z = Number(f.z);
      const angle = Number(f.angle ?? 0);
      if (typeof f.kind !== "string" || !Number.isFinite(x) || !Number.isFinite(z)) continue;
      const id = typeof f.id === "string" && f.id && !furnitureIds.has(f.id) ? f.id : createId("item");
      furnitureIds.add(id);
      const piece: MapFurnitureItem = {
        id,
        photoIds: normalizePhotoIds(f.photoIds),
        modelId: (f.kind === "desk" || f.kind === "custom") && isAssetId(f.modelId) ? f.modelId : undefined,
        kind: f.kind,
        label: typeof f.label === "string" ? f.label : undefined,
        x,
        z,
        y: Number.isFinite(Number(f.y)) ? Number(f.y) : undefined,
        angle: Number.isFinite(angle) ? angle : 0,
        scale: clampNumber(f.scale, 0.35, 2.5, 1),
        color: typeof f.color === "string" ? f.color : undefined,
        width: dimension(f.width),
        depth: dimension(f.depth),
        height: dimension(f.height),
      };
      if (Array.isArray(f.compartments)) piece.compartments = normalizeCompartments(f.compartments);
      if (Array.isArray(f.belongings)) piece.belongings = normalizeBelongings(f.belongings, piece);
      furniture.push(piece);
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

function dimension(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}

function isAssetId(id: unknown): id is string {
  return typeof id === "string" && /^[a-f0-9]{32}$/.test(id);
}

function normalizePhotoIds(raw: unknown) {
  if (!Array.isArray(raw)) return undefined;
  return [...new Set(raw.filter(isAssetId))];
}

export function normalizeCompartmentLabel(raw: unknown, spaces: Compartment[] = [], editing?: Compartment) {
  if (typeof raw !== "string") return;
  const label = raw.trim().slice(0, 80).trimEnd();
  const name = label.toLowerCase();
  if (!name || name === "inside" || name === "on top" ||
      spaces.some(space => space !== editing && space.label.toLowerCase() === name)) return;
  return label;
}

function normalizeCompartments(entries: unknown[]) {
  const spaces: Compartment[] = [];
  for (const entry of entries) {
    if (spaces.length === MAX_COMPARTMENTS) break;
    if (!entry || typeof entry !== "object") continue;
    const { id, label, width, depth, height, opening } = entry as Compartment;
    if (typeof id !== "string" || !id.trim() || id.length > 120 || spaces.some(space => space.id === id) ||
        ![width, depth, height].every(n => Number.isFinite(n) && n >= 0.001 && n <= 10)) continue;
    const normalized = normalizeCompartmentLabel(label, spaces);
    if (normalized) {
      const space: Compartment = { id, label: normalized, width, depth, height };
      const photos = normalizePhotoIds((entry as Compartment).photoIds);
      if (photos?.length) space.photoIds = photos;
      if (opening === "top" || opening === "front") space.opening = opening;
      spaces.push(space);
    }
  }
  return spaces;
}

function normalizeBelongings(entries: unknown[], piece: MapFurnitureItem): Belonging[] {
  const { width, depth, round, supportsTop } = furnitureSurface(piece);
  const ids = new Set<string>();
  const items: Belonging[] = [];
  for (const entry of entries) {
    if (items.length >= MAX_BELONGINGS_PER_PIECE) break;
    if (!entry || typeof entry !== "object") continue;
    const raw = entry as Partial<Belonging>;
    const id = typeof raw.id === "string" && raw.id && !ids.has(raw.id) ? raw.id : createId("object");
    ids.add(id);
    const item: Belonging = {
      id,
      label: typeof raw.label === "string" && raw.label.trim() ? raw.label.trim().slice(0, 120) : "Item",
      kind: raw.kind && belongingKinds.includes(raw.kind) ? raw.kind : "box",
      color: typeof raw.color === "string" && /^#[a-f0-9]{6}$/i.test(raw.color) ? raw.color : "#a08e77",
      location: !supportsTop || raw.location === "inside" ? "inside" : "top",
      width: clampNumber(raw.width, 0.001, 10, 0.1),
      depth: clampNumber(raw.depth, 0.001, 10, 0.1),
      height: clampNumber(raw.height, 0.001, 10, 0.1),
      x: clampNumber(raw.x, -100, 100, 0),
      z: clampNumber(raw.z, -100, 100, 0),
      angle: typeof raw.angle === "number" && Number.isFinite(raw.angle) ? raw.angle : 0,
      photoIds: normalizePhotoIds(raw.photoIds),
      modelId: isAssetId(raw.modelId) ? raw.modelId : undefined,
    };
    if (typeof raw.material === "string" && raw.material.trim()) item.material = raw.material.trim().slice(0, 60);
    const space = piece.compartments?.find(space => space.id === raw.compartmentId);
    if (item.location === "inside" && space) {
      item.compartmentId = space.id;
      constrainToSurface(item, space.width, space.depth);
    }
    if (item.location === "top") {
      constrainToSurface(item, width, depth, round);
      if (!fitsSurface(item, width, depth, round)) item.location = "inside";
    }
    items.push(item);
  }
  return items;
}
