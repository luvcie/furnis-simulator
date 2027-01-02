import type { ApartmentMap, MapOpening, MapRoom, MapWall } from "./schema.ts";
import { createId } from "./schema.ts";

export interface Point2D {
  x: number;
  z: number;
}

export interface MapBounds {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  width: number;
  depth: number;
  centerX: number;
  centerZ: number;
}

export interface WallSegmentOBB {
  wallId: string;
  cx: number;
  cz: number;
  halfLen: number;
  halfThick: number;
  /** Unit tangent along the wall. */
  tx: number;
  tz: number;
  /** Unit normal perpendicular to the wall. */
  nx: number;
  nz: number;
  angle: number;
}

export function wallLength(wall: Pick<MapWall, "x1" | "z1" | "x2" | "z2">): number {
  return Math.hypot(wall.x2 - wall.x1, wall.z2 - wall.z1);
}

export function wallAngle(wall: Pick<MapWall, "x1" | "z1" | "x2" | "z2">): number {
  return Math.atan2(wall.z2 - wall.z1, wall.x2 - wall.x1);
}

export function wallBasis(wall: Pick<MapWall, "x1" | "z1" | "x2" | "z2">) {
  const len = wallLength(wall);
  if (len < 1e-6) return { len: 0, tx: 1, tz: 0, nx: 0, nz: 1 };
  const tx = (wall.x2 - wall.x1) / len;
  const tz = (wall.z2 - wall.z1) / len;
  return { len, tx, tz, nx: -tz, nz: tx };
}

/** Project a point onto a wall segment, returning offset along wall and perpendicular distance. */
export function projectPointOnWall(wall: MapWall, x: number, z: number) {
  const { len, tx, tz, nx, nz } = wallBasis(wall);
  const dx = x - wall.x1;
  const dz = z - wall.z1;
  const rawOffset = dx * tx + dz * tz;
  const clamped = Math.max(0, Math.min(len, rawOffset));
  const px = wall.x1 + tx * clamped;
  const pz = wall.z1 + tz * clamped;
  const dist = Math.hypot(x - px, z - pz);
  const signedSide = dx * nx + dz * nz;
  return { offset: clamped, rawOffset, px, pz, dist, signedSide, len };
}

/** Clamp an opening's offset so it stays comfortably inside its host wall. */
export function clampOpeningOffset(wall: MapWall, width: number, offset: number): number {
  const len = wallLength(wall);
  const margin = Math.min(0.08, Math.max(0, (len - width) * 0.5));
  const minOffset = width * 0.5 + margin;
  const maxOffset = len - width * 0.5 - margin;
  if (minOffset >= maxOffset) return len * 0.5;
  return Math.max(minOffset, Math.min(maxOffset, offset));
}

/**
 * Split a wall's [0, len] span around the provided openings.
 * Returns sorted solid [start, end] intervals and sorted clamped openings.
 */
export function partitionWallSpans(wall: MapWall, openings: readonly MapOpening[]) {
  const len = wallLength(wall);
  const onWall = openings
    .filter((o) => o.wallId === wall.id)
    .map((o) => {
      const w = Math.min(o.width, Math.max(0.1, len - 0.08));
      const c = clampOpeningOffset(wall, w, o.offset);
      return { opening: o, start: Math.max(0, c - w * 0.5), end: Math.min(len, c + w * 0.5) };
    })
    .sort((a, b) => a.start - b.start);

  // Prevent overlapping openings from producing negative spans.
  const merged: typeof onWall = [];
  for (const item of onWall) {
    const prev = merged[merged.length - 1];
    if (prev && item.start < prev.end) {
      item.start = prev.end;
    }
    if (item.end - item.start > 0.05) {
      merged.push(item);
    }
  }

  const solids: [number, number][] = [];
  let cursor = 0;
  for (const item of merged) {
    if (item.start - cursor > 0.01) {
      solids.push([cursor, item.start]);
    }
    cursor = Math.max(cursor, item.end);
  }
  if (len - cursor > 0.01) {
    solids.push([cursor, len]);
  }

  return { len, solids, openings: merged };
}

/** Build oriented collision boxes for all solid wall portions (doors stay passable, windows block walking). */
export function buildWallCollisionBoxes(map: ApartmentMap): WallSegmentOBB[] {
  const boxes: WallSegmentOBB[] = [];
  for (const wall of map.walls) {
    const { len, tx, tz, nx, nz } = wallBasis(wall);
    if (len < 0.05) continue;
    const angle = Math.atan2(tz, tx);
    const doors = map.openings.filter((o) => o.wallId === wall.id && o.kind === "door");
    const { solids } = partitionWallSpans(wall, doors);
    for (const [s, e] of solids) {
      const segLen = e - s;
      if (segLen < 0.02) continue;
      const mid = (s + e) * 0.5;
      boxes.push({
        wallId: wall.id,
        cx: wall.x1 + tx * mid,
        cz: wall.z1 + tz * mid,
        halfLen: segLen * 0.5,
        halfThick: wall.thickness * 0.5,
        tx,
        tz,
        nx,
        nz,
        angle,
      });
    }
  }
  return boxes;
}

/** Smoothly resolve circle-vs-OBB collisions for walking against straight or angled walls. */
export function resolveWallCollisions(
  x: number,
  z: number,
  radius: number,
  boxes: readonly WallSegmentOBB[],
): Point2D {
  let px = x;
  let pz = z;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const box of boxes) {
      const dx = px - box.cx;
      const dz = pz - box.cz;
      const localU = dx * box.tx + dz * box.tz;
      const localV = dx * box.nx + dz * box.nz;
      const clampedU = Math.max(-box.halfLen, Math.min(box.halfLen, localU));
      const clampedV = Math.max(-box.halfThick, Math.min(box.halfThick, localV));
      const diffU = localU - clampedU;
      const diffV = localV - clampedV;
      const distSq = diffU * diffU + diffV * diffV;
      if (distSq >= radius * radius) continue;

      moved = true;
      if (distSq > 1e-9) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        const pushU = (diffU / dist) * push;
        const pushV = (diffV / dist) * push;
        px += box.tx * pushU + box.nx * pushV;
        pz += box.tz * pushU + box.nz * pushV;
      } else {
        // Center is inside the box; push out along the shallowest axis.
        const penU = box.halfLen - Math.abs(localU) + radius;
        const penV = box.halfThick - Math.abs(localV) + radius;
        if (penV <= penU) {
          const sign = localV >= 0 ? 1 : -1;
          px += box.nx * sign * penV;
          pz += box.nz * sign * penV;
        } else {
          const sign = localU >= 0 ? 1 : -1;
          px += box.tx * sign * penU;
          pz += box.tz * sign * penU;
        }
      }
    }
    if (!moved) break;
  }
  return { x: px, z: pz };
}

/** Signed polygon area in XZ plane (positive = CCW in screen coordinates where +Z is down). */
export function polygonSignedArea(points: readonly [number, number][]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, z1] = points[i];
    const [x2, z2] = points[(i + 1) % points.length];
    sum += x1 * z2 - x2 * z1;
  }
  return sum * 0.5;
}

export function polygonArea(points: readonly [number, number][]): number {
  return Math.abs(polygonSignedArea(points));
}

export function polygonCentroid(points: readonly [number, number][]): Point2D {
  const signed = polygonSignedArea(points);
  if (Math.abs(signed) < 1e-6) {
    let sx = 0;
    let sz = 0;
    for (const [x, z] of points) {
      sx += x;
      sz += z;
    }
    return { x: sx / Math.max(1, points.length), z: sz / Math.max(1, points.length) };
  }
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, z1] = points[i];
    const [x2, z2] = points[(i + 1) % points.length];
    const cross = x1 * z2 - x2 * z1;
    cx += (x1 + x2) * cross;
    cz += (z1 + z2) * cross;
  }
  const factor = 1 / (6 * signed);
  return { x: cx * factor, z: cz * factor };
}

/** Ray-casting point-in-polygon check. */
export function isPointInPolygon(x: number, z: number, points: readonly [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, zi] = points[i];
    const [xj, zj] = points[j];
    const intersects = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-9) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/** Find a guaranteed interior point (falls back to scanline midpoint for concave L-shaped rooms). */
export function roomLabelPoint(points: readonly [number, number][]): Point2D {
  const centroid = polygonCentroid(points);
  if (isPointInPolygon(centroid.x, centroid.z, points)) return centroid;

  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [, z] of points) {
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  let best: Point2D = centroid;
  let bestSpan = -1;
  for (let s = 1; s <= 7; s++) {
    const z = minZ + ((maxZ - minZ) * s) / 8;
    const xs: number[] = [];
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, zi] = points[i];
      const [xj, zj] = points[j];
      if (zi > z !== zj > z) {
        xs.push(xi + ((z - zi) * (xj - xi)) / (zj - zi));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const span = xs[k + 1] - xs[k];
      if (span > bestSpan) {
        bestSpan = span;
        best = { x: (xs[k] + xs[k + 1]) * 0.5, z };
      }
    }
  }
  return best;
}

export function computeMapBounds(map: ApartmentMap): MapBounds {
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;

  for (const wall of map.walls) {
    const pad = wall.thickness * 0.5;
    minX = Math.min(minX, wall.x1 - pad, wall.x2 - pad);
    minZ = Math.min(minZ, wall.z1 - pad, wall.z2 - pad);
    maxX = Math.max(maxX, wall.x1 + pad, wall.x2 + pad);
    maxZ = Math.max(maxZ, wall.z1 + pad, wall.z2 + pad);
  }
  for (const room of map.rooms) {
    for (const [x, z] of room.points) {
      minX = Math.min(minX, x);
      minZ = Math.min(minZ, z);
      maxX = Math.max(maxX, x);
      maxZ = Math.max(maxZ, z);
    }
  }
  if (!Number.isFinite(minX)) {
    return { minX: 0, minZ: 0, maxX: 8, maxZ: 6, width: 8, depth: 6, centerX: 4, centerZ: 3 };
  }
  return {
    minX,
    minZ,
    maxX,
    maxZ,
    width: Math.max(0.5, maxX - minX),
    depth: Math.max(0.5, maxZ - minZ),
    centerX: (minX + maxX) * 0.5,
    centerZ: (minZ + maxZ) * 0.5,
  };
}

export function totalFloorArea(map: ApartmentMap): number {
  return map.rooms.reduce((sum, room) => sum + polygonArea(room.points), 0);
}

/**
 * Automatically detect minimal closed room polygons from any set of straight or angled walls.
 * Splits crossing/T-junction walls cleanly and extracts bounded interior faces via half-edge traversal.
 */
export function detectClosedRooms(
  walls: readonly MapWall[],
  existingRooms: readonly MapRoom[] = [],
): MapRoom[] {
  if (walls.length < 3) return [];

  const SNAP = 0.04;
  // 1. Collect all split parameters along each wall (endpoints, T-junctions, crossings).
  const splitParams: number[][] = walls.map(() => [0, 1]);
  for (let i = 0; i < walls.length; i++) {
    const a = walls[i];
    const ax = a.x2 - a.x1;
    const az = a.z2 - a.z1;
    const lenA = Math.hypot(ax, az);
    if (lenA < 1e-4) continue;

    for (let j = i + 1; j < walls.length; j++) {
      const b = walls[j];
      const bx = b.x2 - b.x1;
      const bz = b.z2 - b.z1;
      const lenB = Math.hypot(bx, bz);
      if (lenB < 1e-4) continue;

      const denom = ax * bz - az * bx;
      if (Math.abs(denom) > 1e-6) {
        const dx = b.x1 - a.x1;
        const dz = b.z1 - a.z1;
        const t = (dx * bz - dz * bx) / denom;
        const u = (dx * az - dz * ax) / denom;
        const tolA = SNAP / lenA;
        const tolB = SNAP / lenB;
        if (t >= -tolA && t <= 1 + tolA && u >= -tolB && u <= 1 + tolB) {
          const tc = Math.max(0, Math.min(1, t));
          const uc = Math.max(0, Math.min(1, u));
          if (tc > 1e-3 && tc < 1 - 1e-3) splitParams[i].push(tc);
          if (uc > 1e-3 && uc < 1 - 1e-3) splitParams[j].push(uc);
        }
      } else {
        // Collinear overlap: project endpoints onto each other.
        for (const [px, pz] of [
          [b.x1, b.z1],
          [b.x2, b.z2],
        ]) {
          const proj = projectPointOnWall(a, px, pz);
          if (proj.dist < SNAP && proj.offset > SNAP && proj.offset < lenA - SNAP) {
            splitParams[i].push(proj.offset / lenA);
          }
        }
        for (const [px, pz] of [
          [a.x1, a.z1],
          [a.x2, a.z2],
        ]) {
          const proj = projectPointOnWall(b, px, pz);
          if (proj.dist < SNAP && proj.offset > SNAP && proj.offset < lenB - SNAP) {
            splitParams[j].push(proj.offset / lenB);
          }
        }
      }
    }
  }

  // 2. Build merged vertex list and unique undirected segments.
  const vertices: Point2D[] = [];
  function getVertex(x: number, z: number): number {
    for (let i = 0; i < vertices.length; i++) {
      if (Math.hypot(vertices[i].x - x, vertices[i].z - z) <= SNAP) return i;
    }
    vertices.push({ x: Math.round(x * 1000) / 1000, z: Math.round(z * 1000) / 1000 });
    return vertices.length - 1;
  }

  const edgeSet = new Set<string>();
  const edges: [number, number][] = [];
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    const params = splitParams[i].sort((p, q) => p - q);
    const dedup: number[] = [params[0]];
    for (let k = 1; k < params.length; k++) {
      if (params[k] - dedup[dedup.length - 1] > 1e-3) dedup.push(params[k]);
    }
    for (let k = 0; k < dedup.length - 1; k++) {
      const t0 = dedup[k];
      const t1 = dedup[k + 1];
      const v0 = getVertex(w.x1 + (w.x2 - w.x1) * t0, w.z1 + (w.z2 - w.z1) * t0);
      const v1 = getVertex(w.x1 + (w.x2 - w.x1) * t1, w.z1 + (w.z2 - w.z1) * t1);
      if (v0 === v1) continue;
      const key = v0 < v1 ? `${v0}:${v1}` : `${v1}:${v0}`;
      if (!edgeSet.has(key)) {
        edgeSet.add(key);
        edges.push([v0, v1]);
      }
    }
  }

  // 3. Build half-edges sorted counter-clockwise around each vertex.
  interface HalfEdge {
    id: number;
    from: number;
    to: number;
    twin: number;
    angle: number;
  }
  const halfEdges: HalfEdge[] = [];
  const outgoing: number[][] = vertices.map(() => []);
  for (const [u, v] of edges) {
    const idA = halfEdges.length;
    const idB = idA + 1;
    const a = vertices[u];
    const b = vertices[v];
    halfEdges.push({ id: idA, from: u, to: v, twin: idB, angle: Math.atan2(b.z - a.z, b.x - a.x) });
    halfEdges.push({ id: idB, from: v, to: u, twin: idA, angle: Math.atan2(a.z - b.z, a.x - b.x) });
    outgoing[u].push(idA);
    outgoing[v].push(idB);
  }
  for (const list of outgoing) {
    list.sort((a, b) => halfEdges[a].angle - halfEdges[b].angle);
  }

  // 4. Trace minimal bounded faces (turning sharpest right at every vertex keeps bounded faces positive).
  const visited = new Uint8Array(halfEdges.length);
  const rawPolygons: [number, number][][] = [];

  for (let start = 0; start < halfEdges.length; start++) {
    if (visited[start]) continue;
    const cycle: number[] = [];
    let current = start;
    let steps = 0;
    while (!visited[current] && steps <= halfEdges.length) {
      visited[current] = 1;
      cycle.push(current);
      const edge = halfEdges[current];
      const list = outgoing[edge.to];
      const twinIndex = list.indexOf(edge.twin);
      if (twinIndex === -1) break;
      // Next half-edge clockwise from the incoming twin traces minimal left-hand faces.
      const nextIndex = (twinIndex - 1 + list.length) % list.length;
      current = list[nextIndex];
      steps++;
    }
    if (current !== start || cycle.length < 3) continue;

    // Skip dangling filaments (an edge and its twin in the same cycle).
    const usedVertices = cycle.map((id) => halfEdges[id].from);
    const poly: [number, number][] = usedVertices.map((vid) => [vertices[vid].x, vertices[vid].z]);
    const signed = polygonSignedArea(poly);
    // Bounded interior faces have positive signed area (> 0.5 m²).
    if (signed > 0.5) {
      rawPolygons.push(simplifyCollinear(poly));
    }
  }

  // 5. Match against existing rooms so user names and floor finishes survive edits.
  const usedExisting = new Set<string>();
  const rooms: MapRoom[] = [];
  rawPolygons.sort((a, b) => polygonArea(b) - polygonArea(a));

  for (let i = 0; i < rawPolygons.length; i++) {
    const pts = rawPolygons[i];
    const center = roomLabelPoint(pts);
    let matched: MapRoom | undefined;
    for (const prev of existingRooms) {
      if (usedExisting.has(prev.id)) continue;
      if (isPointInPolygon(center.x, center.z, prev.points)) {
        matched = prev;
        break;
      }
    }
    if (matched) {
      usedExisting.add(matched.id);
      rooms.push({
        id: matched.id,
        photoIds: matched.photoIds,
        name: matched.name,
        floor: matched.floor,
        points: pts,
      });
    } else {
      const area = polygonArea(pts);
      const defaultName =
        i === 0 && area >= 14 ? "Living room" : area < 6.5 ? "Bathroom" : `Room ${rooms.length + 1}`;
      rooms.push({
        id: createId("room"),
        name: defaultName,
        floor: area < 6.5 ? "tile" : "oak",
        points: pts,
      });
    }
  }

  return rooms;
}

function simplifyCollinear(points: [number, number][]): [number, number][] {
  if (points.length <= 3) return points;
  const out: [number, number][] = [];
  for (let i = 0; i < points.length; i++) {
    const prev = points[(i - 1 + points.length) % points.length];
    const curr = points[i];
    const next = points[(i + 1) % points.length];
    const cross = (curr[0] - prev[0]) * (next[1] - curr[1]) - (curr[1] - prev[1]) * (next[0] - curr[0]);
    const len1 = Math.hypot(curr[0] - prev[0], curr[1] - prev[1]);
    const len2 = Math.hypot(next[0] - curr[0], next[1] - curr[1]);
    if (len1 > 1e-4 && len2 > 1e-4 && Math.abs(cross) / (len1 * len2) > 1e-3) {
      out.push(curr);
    }
  }
  return out.length >= 3 ? out : points;
}
