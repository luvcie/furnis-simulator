import { hitFurniture } from "./furniture.ts";
import { furnitureCatalog } from "../design/catalog.ts";
import { furnitureLabel, furnitureSurface } from "../maps/belongings.ts";
import {
  isPointInPolygon,
  polygonArea,
  roomLabelPoint,
  wallAngle,
  wallBasis,
  wallLength,
  type Point2D,
} from "../maps/geometry.ts";
import { FLOOR_MATERIALS, type ApartmentMap, type MapOpening, type MapWall } from "../maps/schema.ts";
import { formatArea, formatLength, gridSpacing, type UnitSystem } from "../maps/units.ts";

export interface Viewport2D {
  /** World X coordinate at the center of the canvas. */
  cx: number;
  /** World Z coordinate at the center of the canvas. */
  cz: number;
  /** Pixels per meter. */
  scale: number;
}

export interface SnapGuide {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

export interface WallLabelHit {
  wallId: string;
  sx: number;
  sy: number;
  halfW: number;
  halfH: number;
}

export interface EditorOverlayState {
  unit: UnitSystem;
  selectedFurnitureId: string | null;
  selectedWallId: string | null;
  selectedOpeningId: string | null;
  selectedRoomId: string | null;
  hoveredWallId: string | null;
  hoveredOpeningId: string | null;
  draftStart: Point2D | null;
  draftEnd: Point2D | null;
  draftTyped: string;
  snapPoint: Point2D | null;
  snapGuides: SnapGuide[];
  hoverOpeningPreview: {
    wall: MapWall;
    kind: "door" | "window";
    offset: number;
    width: number;
    swing: 1 | -1;
  } | null;
  measureStart: Point2D | null;
  measureEnd: Point2D | null;
}

export function worldToScreen(
  vp: Viewport2D,
  canvasWidth: number,
  canvasHeight: number,
  x: number,
  z: number,
): { sx: number; sy: number } {
  return {
    sx: canvasWidth * 0.5 + (x - vp.cx) * vp.scale,
    sy: canvasHeight * 0.5 + (z - vp.cz) * vp.scale,
  };
}

export function screenToWorld(
  vp: Viewport2D,
  canvasWidth: number,
  canvasHeight: number,
  sx: number,
  sy: number,
): Point2D {
  return {
    x: vp.cx + (sx - canvasWidth * 0.5) / vp.scale,
    z: vp.cz + (sy - canvasHeight * 0.5) / vp.scale,
  };
}

export function drawBlueprintCanvas(
  canvas: HTMLCanvasElement,
  map: ApartmentMap,
  vp: Viewport2D,
  state: EditorOverlayState,
): WallLabelHit[] {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssW = Math.max(1, canvas.clientWidth);
  const cssH = Math.max(1, canvas.clientHeight);
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  ctx.save();
  ctx.scale(dpr, dpr);

  // Background
  ctx.fillStyle = "#f6f4ee";
  ctx.fillRect(0, 0, cssW, cssH);

  drawGrid(ctx, vp, cssW, cssH, state.unit);
  drawRoomFloors(ctx, map, vp, cssW, cssH, state);
  drawFurniture(ctx, map, vp, cssW, cssH, state.selectedFurnitureId);
  drawRoomLabels(ctx, map, vp, cssW, cssH, state);
  drawSnapGuides(ctx, vp, cssW, cssH, state.snapGuides);
  const labelHits = drawWalls(ctx, map, vp, cssW, cssH, state);
  drawOpenings(ctx, map, vp, cssW, cssH, state);
  drawEndpoints(ctx, map, vp, cssW, cssH, state);

  if (state.hoverOpeningPreview) {
    const p = state.hoverOpeningPreview;
    drawSingleOpening(
      ctx,
      p.wall,
      {
        id: "__preview",
        wallId: p.wall.id,
        kind: p.kind,
        offset: p.offset,
        width: p.width,
        sillHeight: p.kind === "window" ? 0.85 : 0,
        height: p.kind === "window" ? 1.5 : 2.1,
        swing: p.swing,
      },
      vp,
      cssW,
      cssH,
      false,
      true,
    );
  }

  if (state.draftStart && state.draftEnd) {
    drawDraftWall(ctx, vp, cssW, cssH, state.draftStart, state.draftEnd, state.draftTyped, state.unit);
  }

  if (state.measureStart && state.measureEnd) {
    drawMeasureLine(ctx, vp, cssW, cssH, state.measureStart, state.measureEnd, state.unit);
  }

  if (state.snapPoint) {
    const p = worldToScreen(vp, cssW, cssH, state.snapPoint.x, state.snapPoint.z);
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, 6.5, 0, Math.PI * 2);
    ctx.strokeStyle = "#17513d";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "rgba(23, 81, 61, 0.2)";
    ctx.fill();
  }

  ctx.restore();
  return labelHits;
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  vp: Viewport2D,
  cssW: number,
  cssH: number,
  unit: UnitSystem,
) {
  const { major, minor } = gridSpacing(unit);
  const minWorld = screenToWorld(vp, cssW, cssH, 0, 0);
  const maxWorld = screenToWorld(vp, cssW, cssH, cssW, cssH);

  // Draw minor grid only when lines are at least 8 px apart
  if (minor * vp.scale >= 8) {
    ctx.strokeStyle = "rgba(44, 58, 49, 0.055)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    const startX = Math.floor(minWorld.x / minor) * minor;
    for (let x = startX; x <= maxWorld.x; x += minor) {
      const sx = Math.round(worldToScreen(vp, cssW, cssH, x, 0).sx) + 0.5;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, cssH);
    }
    const startZ = Math.floor(minWorld.z / minor) * minor;
    for (let z = startZ; z <= maxWorld.z; z += minor) {
      const sy = Math.round(worldToScreen(vp, cssW, cssH, 0, z).sy) + 0.5;
      ctx.moveTo(0, sy);
      ctx.lineTo(cssW, sy);
    }
    ctx.stroke();
  }

  // Major grid
  if (major * vp.scale >= 12) {
    ctx.strokeStyle = "rgba(44, 58, 49, 0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    const startX = Math.floor(minWorld.x / major) * major;
    for (let x = startX; x <= maxWorld.x; x += major) {
      const sx = Math.round(worldToScreen(vp, cssW, cssH, x, 0).sx) + 0.5;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, cssH);
    }
    const startZ = Math.floor(minWorld.z / major) * major;
    for (let z = startZ; z <= maxWorld.z; z += major) {
      const sy = Math.round(worldToScreen(vp, cssW, cssH, 0, z).sy) + 0.5;
      ctx.moveTo(0, sy);
      ctx.lineTo(cssW, sy);
    }
    ctx.stroke();
  }

  // Subtle origin crosshair
  const origin = worldToScreen(vp, cssW, cssH, 0, 0);
  ctx.strokeStyle = "rgba(23, 81, 61, 0.25)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(origin.sx - 10, origin.sy);
  ctx.lineTo(origin.sx + 10, origin.sy);
  ctx.moveTo(origin.sx, origin.sy - 10);
  ctx.lineTo(origin.sx, origin.sy + 10);
  ctx.stroke();
}

function drawRoomFloors(
  ctx: CanvasRenderingContext2D,
  map: ApartmentMap,
  vp: Viewport2D,
  cssW: number,
  cssH: number,
  state: EditorOverlayState,
) {
  for (const room of map.rooms) {
    if (room.points.length < 3) continue;
    const isSelected = room.id === state.selectedRoomId;
    ctx.beginPath();
    room.points.forEach(([x, z], idx) => {
      const p = worldToScreen(vp, cssW, cssH, x, z);
      if (idx === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    });
    ctx.closePath();
    const swatch = FLOOR_MATERIALS[room.floor]?.swatch ?? "#e7e2d5";
    ctx.fillStyle = isSelected ? "rgba(23, 81, 61, 0.14)" : hexWithAlpha(swatch, 0.36);
    ctx.fill();

    if (isSelected) {
      ctx.strokeStyle = "rgba(23, 81, 61, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function drawRoomLabels(
  ctx: CanvasRenderingContext2D,
  map: ApartmentMap,
  vp: Viewport2D,
  cssW: number,
  cssH: number,
  state: EditorOverlayState,
) {
  for (const room of map.rooms) {
    if (room.points.length < 3) continue;
    const isSelected = room.id === state.selectedRoomId;
    const labelPt = roomLabelPoint(room.points);
    const areaText = formatArea(polygonArea(room.points), state.unit);
    const areaFont = "500 11px system-ui, -apple-system, sans-serif";
    ctx.font = areaFont;
    const areaWidth = ctx.measureText(areaText).width;
    ctx.font = "600 13px system-ui, -apple-system, sans-serif";
    const halfW = (Math.max(areaWidth, ctx.measureText(room.name).width) / 2 + 2) / vp.scale;
    // Include both baselines at -7 and +9 pixels and a little clearance.
    const halfD = 17 / vp.scale;
    const candidates = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5]
      .map(step => labelPt.z + step * 44 / vp.scale)
      .filter(z => isPointInPolygon(labelPt.x, z, room.points) &&
        [-halfW, halfW].every(dx => [-halfD, halfD].every(dz =>
          isPointInPolygon(labelPt.x + dx, z + dz, room.points))));
    const clearZ = candidates.find(z => !hitFurniture(map.furniture, labelPt.x, z, halfW, halfD));
    // Keep the center free for the furniture name if the whole room is occupied.
    const z = clearZ ?? candidates.find(z => z !== labelPt.z) ?? labelPt.z;
    const sp = worldToScreen(vp, cssW, cssH, labelPt.x, z);

    if (clearZ === undefined) {
      // Keep both lines legible over furniture when the room has no clear spot.
      ctx.fillStyle = "#f6f4ee";
      const w = halfW * vp.scale + 3;
      ctx.fillRect(sp.sx - w, sp.sy - 16, 2 * w, 33);
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isSelected ? "#17513d" : "#2f3a34";
    ctx.fillText(room.name, sp.sx, sp.sy - 7);

    ctx.font = areaFont;
    ctx.fillStyle = "#5c6960";
    ctx.fillText(areaText, sp.sx, sp.sy + 9);
  }
}

function drawSnapGuides(
  ctx: CanvasRenderingContext2D,
  vp: Viewport2D,
  cssW: number,
  cssH: number,
  guides: SnapGuide[],
) {
  if (!guides.length) return;
  ctx.save();
  ctx.strokeStyle = "rgba(23, 81, 61, 0.45)";
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 4]);
  for (const g of guides) {
    const a = worldToScreen(vp, cssW, cssH, g.x1, g.z1);
    const b = worldToScreen(vp, cssW, cssH, g.x2, g.z2);
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWalls(
  ctx: CanvasRenderingContext2D,
  map: ApartmentMap,
  vp: Viewport2D,
  cssW: number,
  cssH: number,
  state: EditorOverlayState,
): WallLabelHit[] {
  const hits: WallLabelHit[] = [];

  for (const wall of map.walls) {
    const len = wallLength(wall);
    if (len < 0.02) continue;
    const isSelected = wall.id === state.selectedWallId;
    const isHovered = wall.id === state.hoveredWallId;
    const { nx, nz } = wallBasis(wall);
    const halfT = wall.thickness * 0.5;

    const corners: [number, number][] = [
      [wall.x1 + nx * halfT, wall.z1 + nz * halfT],
      [wall.x2 + nx * halfT, wall.z2 + nz * halfT],
      [wall.x2 - nx * halfT, wall.z2 - nz * halfT],
      [wall.x1 - nx * halfT, wall.z1 - nz * halfT],
    ];

    ctx.beginPath();
    corners.forEach(([cx, cz], i) => {
      const p = worldToScreen(vp, cssW, cssH, cx, cz);
      if (i === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    });
    ctx.closePath();
    ctx.fillStyle = isSelected ? "#17513d" : isHovered ? "#2f5d4b" : "#3a453e";
    ctx.fill();
    ctx.strokeStyle = isSelected ? "#0e3528" : "#262e29";
    ctx.lineWidth = isSelected ? 1.8 : 1;
    ctx.stroke();

    // Dimension pill alongside the wall
    if (len * vp.scale >= 34) {
      const midX = (wall.x1 + wall.x2) * 0.5;
      const midZ = (wall.z1 + wall.z2) * 0.5;
      const offsetM = halfT + 22 / vp.scale;
      // Place label on the side with consistent visual direction
      const side = nz < -0.5 || (Math.abs(nz) <= 0.5 && nx < 0) ? -1 : 1;
      const lx = midX + nx * side * offsetM;
      const lz = midZ + nz * side * offsetM;
      const lp = worldToScreen(vp, cssW, cssH, lx, lz);
      const label = formatLength(len, state.unit);
      const hit = drawDimensionPill(ctx, lp.sx, lp.sy, label, isSelected, false);
      hits.push({ wallId: wall.id, ...hit });
    }
  }

  return hits;
}

function drawOpenings(
  ctx: CanvasRenderingContext2D,
  map: ApartmentMap,
  vp: Viewport2D,
  cssW: number,
  cssH: number,
  state: EditorOverlayState,
) {
  for (const opening of map.openings) {
    const wall = map.walls.find((w) => w.id === opening.wallId);
    if (!wall) continue;
    const isSelected = opening.id === state.selectedOpeningId;
    const isHovered = opening.id === state.hoveredOpeningId;
    drawSingleOpening(ctx, wall, opening, vp, cssW, cssH, isSelected || isHovered, false);
  }
}

function drawSingleOpening(
  ctx: CanvasRenderingContext2D,
  wall: MapWall,
  opening: MapOpening,
  vp: Viewport2D,
  cssW: number,
  cssH: number,
  highlight: boolean,
  preview: boolean,
) {
  const { tx, tz, nx, nz } = wallBasis(wall);
  const start = opening.offset - opening.width * 0.5;
  const end = opening.offset + opening.width * 0.5;
  const halfT = wall.thickness * 0.5 + 0.015;

  const ax = wall.x1 + tx * start;
  const az = wall.z1 + tz * start;
  const bx = wall.x1 + tx * end;
  const bz = wall.z1 + tz * end;

  const quad: [number, number][] = [
    [ax + nx * halfT, az + nz * halfT],
    [bx + nx * halfT, bz + nz * halfT],
    [bx - nx * halfT, bz - nz * halfT],
    [ax - nx * halfT, az - nz * halfT],
  ];

  ctx.save();
  if (preview) ctx.globalAlpha = 0.72;

  ctx.beginPath();
  quad.forEach(([qx, qz], i) => {
    const p = worldToScreen(vp, cssW, cssH, qx, qz);
    if (i === 0) ctx.moveTo(p.sx, p.sy);
    else ctx.lineTo(p.sx, p.sy);
  });
  ctx.closePath();

  if (opening.kind === "window") {
    ctx.fillStyle = highlight ? "#d9f0f2" : "#eef6f6";
    ctx.fill();
    ctx.strokeStyle = highlight ? "#17513d" : "#4e8d95";
    ctx.lineWidth = highlight ? 2 : 1.5;
    ctx.stroke();

    // Double glass center line
    const p1 = worldToScreen(vp, cssW, cssH, ax, az);
    const p2 = worldToScreen(vp, cssW, cssH, bx, bz);
    ctx.beginPath();
    ctx.moveTo(p1.sx, p1.sy);
    ctx.lineTo(p2.sx, p2.sy);
    ctx.strokeStyle = highlight ? "#17513d" : "#2f747d";
    ctx.lineWidth = 2;
    ctx.stroke();
  } else {
    // Clear doorway cut in the wall
    ctx.fillStyle = "#f6f4ee";
    ctx.fill();

    // Door leaf + quarter-circle swing arc
    const swing = opening.swing === -1 ? -1 : 1;
    const hinge = worldToScreen(vp, cssW, cssH, ax, az);
    const leafTipX = ax + nx * swing * opening.width;
    const leafTipZ = az + nz * swing * opening.width;
    const tip = worldToScreen(vp, cssW, cssH, leafTipX, leafTipZ);

    ctx.beginPath();
    ctx.moveTo(hinge.sx, hinge.sy);
    ctx.lineTo(tip.sx, tip.sy);
    ctx.strokeStyle = highlight ? "#17513d" : "#8a623f";
    ctx.lineWidth = highlight ? 2.6 : 2;
    ctx.stroke();

    const closedAngle = Math.atan2(bz - az, bx - ax);
    const openAngle = Math.atan2(leafTipZ - az, leafTipX - ax);
    const radiusPx = opening.width * vp.scale;
    ctx.beginPath();
    ctx.arc(hinge.sx, hinge.sy, radiusPx, closedAngle, openAngle, swing < 0);
    ctx.strokeStyle = highlight ? "rgba(23, 81, 61, 0.6)" : "rgba(138, 98, 63, 0.45)";
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

function drawEndpoints(
  ctx: CanvasRenderingContext2D,
  map: ApartmentMap,
  vp: Viewport2D,
  cssW: number,
  cssH: number,
  state: EditorOverlayState,
) {
  const seen = new Set<string>();
  for (const wall of map.walls) {
    const selected = wall.id === state.selectedWallId;
    for (const [x, z] of [
      [wall.x1, wall.z1],
      [wall.x2, wall.z2],
    ]) {
      const key = `${Math.round(x * 100)}:${Math.round(z * 100)}`;
      if (seen.has(key) && !selected) continue;
      seen.add(key);
      const p = worldToScreen(vp, cssW, cssH, x, z);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, selected ? 5.5 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = selected ? "#ffffff" : "#e9e5db";
      ctx.fill();
      ctx.strokeStyle = selected ? "#17513d" : "#3a453e";
      ctx.lineWidth = selected ? 2.2 : 1.2;
      ctx.stroke();
    }
  }
}

function drawDraftWall(
  ctx: CanvasRenderingContext2D,
  vp: Viewport2D,
  cssW: number,
  cssH: number,
  start: Point2D,
  end: Point2D,
  typed: string,
  unit: UnitSystem,
) {
  const a = worldToScreen(vp, cssW, cssH, start.x, start.z);
  const b = worldToScreen(vp, cssW, cssH, end.x, end.z);
  const len = Math.hypot(end.x - start.x, end.z - start.z);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(a.sx, a.sy);
  ctx.lineTo(b.sx, b.sy);
  ctx.strokeStyle = "rgba(23, 81, 61, 0.72)";
  ctx.lineWidth = Math.max(4, 0.15 * vp.scale);
  ctx.lineCap = "round";
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(a.sx, a.sy);
  ctx.lineTo(b.sx, b.sy);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.4;
  ctx.setLineDash([5, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  if (len > 0.05) {
    const rawDeg = (wallAngle({ x1: start.x, z1: start.z, x2: end.x, z2: end.z }) * 180) / Math.PI;
    const normDeg = Math.round(((rawDeg % 180) + 180) % 180);
    const angleNote = normDeg === 0 || normDeg === 90 ? "" : ` · ${normDeg}°`;
    const label = typed ? `${typed} ↵` : `${formatLength(len, unit)}${angleNote}`;
    drawDimensionPill(ctx, (a.sx + b.sx) * 0.5, (a.sy + b.sy) * 0.5 - 18, label, true, !!typed);
  }
  ctx.restore();
}

function drawMeasureLine(
  ctx: CanvasRenderingContext2D,
  vp: Viewport2D,
  cssW: number,
  cssH: number,
  start: Point2D,
  end: Point2D,
  unit: UnitSystem,
) {
  const a = worldToScreen(vp, cssW, cssH, start.x, start.z);
  const b = worldToScreen(vp, cssW, cssH, end.x, end.z);
  const len = Math.hypot(end.x - start.x, end.z - start.z);

  ctx.save();
  ctx.strokeStyle = "#b55a2e";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(a.sx, a.sy);
  ctx.lineTo(b.sx, b.sy);
  ctx.stroke();
  ctx.setLineDash([]);

  for (const pt of [a, b]) {
    ctx.beginPath();
    ctx.arc(pt.sx, pt.sy, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = "#b55a2e";
    ctx.fill();
  }
  drawDimensionPill(ctx, (a.sx + b.sx) * 0.5, (a.sy + b.sy) * 0.5 - 16, formatLength(len, unit), true, false);
  ctx.restore();
}

function drawDimensionPill(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  text: string,
  active: boolean,
  accent: boolean,
): { sx: number; sy: number; halfW: number; halfH: number } {
  ctx.font = active ? "600 11.5px system-ui, sans-serif" : "500 11px system-ui, sans-serif";
  const textW = ctx.measureText(text).width;
  const padX = 7;
  const halfW = textW * 0.5 + padX;
  const halfH = 10;

  ctx.beginPath();
  ctx.roundRect(sx - halfW, sy - halfH, halfW * 2, halfH * 2, 6);
  ctx.fillStyle = accent ? "#17513d" : active ? "#edf5f0" : "rgba(255, 254, 250, 0.92)";
  ctx.fill();
  ctx.strokeStyle = active ? "#17513d" : "rgba(44, 58, 49, 0.22)";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = accent ? "#ffffff" : active ? "#17513d" : "#2f3a34";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, sx, sy + 0.5);

  return { sx, sy, halfW, halfH };
}

function hexWithAlpha(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return `rgba(220, 214, 200, ${alpha})`;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawFurniture(
  ctx: CanvasRenderingContext2D,
  map: ApartmentMap,
  vp: Viewport2D,
  cssW: number,
  cssH: number,
  selectedId: string | null,
) {
  // Rugs sit underneath other pieces regardless of when they were placed.
  for (const rugs of [true, false]) {
    for (const piece of map.furniture) {
      if (!!furnitureCatalog[piece.kind]?.flat !== rugs) continue;
      const { width, depth, offsetZ, round } = furnitureSurface(piece);
      const { sx, sy } = worldToScreen(vp, cssW, cssH, piece.x, piece.z);
      const w = width * vp.scale, d = depth * vp.scale;
      const selected = piece.id === selectedId;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(-piece.angle);
      ctx.translate(0, offsetZ * vp.scale);
      ctx.beginPath();
      if (round) ctx.arc(0, 0, w / 2, 0, Math.PI * 2);
      else ctx.roundRect(-w / 2, -d / 2, w, d, 3);
      ctx.fillStyle = selected ? "#cde1d6" : rugs ? "#99827418" : "#fcf8eece";
      ctx.fill();
      ctx.lineWidth = selected ? 2 : 1;
      ctx.strokeStyle = selected ? "#17513d" : "#968d78";
      if (rugs) ctx.setLineDash([5, 4]);
      ctx.stroke();
      if (!rugs && w >= 48 && d >= 16 && !piece.belongings?.some(entry => entry.location === "top")) {
        ctx.fillStyle = "#495c51";
        ctx.font = "500 11px system-ui";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        if (Math.cos(piece.angle) < 0) ctx.rotate(Math.PI);
        ctx.fillText(furnitureLabel(piece), 0, 0, w - 8);
      } else {
        for (const entry of piece.belongings ?? []) {
          if (entry.location !== "top") continue;
          ctx.save();
          ctx.translate(entry.x * vp.scale, entry.z * vp.scale);
          ctx.rotate(-entry.angle);
          ctx.fillStyle = entry.color;
          const ew = entry.width * vp.scale, ed = entry.depth * vp.scale;
          ctx.fillRect(-ew / 2, -ed / 2, ew, ed);
          ctx.restore();
        }
      }
      ctx.restore();
    }
  }
}
