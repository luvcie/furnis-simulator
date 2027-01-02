import type { ApartmentSession } from "../maps/attachment-session.ts";
import { openClutterReview } from "../inventory/organizer.ts";
import { openInventory } from "../inventory/editor.ts";
import { attachmentIds, furnitureLabel } from "../maps/belongings.ts";
import { deleteModels } from "../models/storage.ts";
import { exportPlan } from "./export.ts";
import { importApartmentFile } from "../photos/backup.ts";
import { openPhotoLibrary } from "../photos/library.ts";
import { deletePhotos } from "../photos/storage.ts";
import { createFurniture, hitFurniture, renderFurnitureInspector, renderFurnitureList } from "./furniture.ts";
import { finishPalettes } from "../design/finishes.ts";
import {
  clampOpeningOffset,
  computeMapBounds,
  detectClosedRooms,
  isPointInPolygon,
  polygonArea,
  projectPointOnWall,
  totalFloorArea,
  wallAngle,
  wallLength,
  type Point2D,
} from "../maps/geometry.ts";
import {
  cloneMap,
  createId,
  FLOOR_MATERIALS,
  type ApartmentMap,
  type FloorMaterial,
  type MapFurnitureItem,
  type MapOpening,
  type MapWall,
} from "../maps/schema.ts";
import {
  createStarterAngledLoft,
  createStarterOneBedroom,
  getCustomMap,
  MapConflictError,
  MapWriter,
} from "../maps/storage.ts";
import {
  formatArea,
  formatLength,
  formatLengthInput,
  parseLength,
  readUnitSystem,
  saveUnitSystem,
  type UnitSystem,
} from "../maps/units.ts";
import {
  drawBlueprintCanvas,
  screenToWorld,
  worldToScreen,
  type SnapGuide,
  type Viewport2D,
  type WallLabelHit,
} from "./canvas-view.ts";
import "./editor.css";

type ToolMode = "furnish" | "select" | "wall" | "door" | "window" | "measure";
type AngleSnapMode = "ortho" | "45" | "free";

export interface MapEditorCallbacks {
  onBack: () => void;
  onOpen3D: (mapId: string) => void;
}

const MAX_HISTORY = 50;

export function mountMapEditor(
  container: HTMLElement,
  session: ApartmentSession,
  callbacks: MapEditorCallbacks,
  initialPieceId?: string,
) {
  let url = location.href;
  let map = session.map;
  let importRevision = 0;
  // A field may still have focus when an older file finishes reading.
  const invalidateImport = () => { importRevision++; };
  container.addEventListener("input", invalidateImport);
  let unit: UnitSystem = readUnitSystem();
  let tool: ToolMode = map.walls.length === 0 ? "wall" : "select";
  let angleSnap: AngleSnapMode = "ortho";
  let gridSnapEnabled = true;

  let selectedFurnitureId = initialPieceId ?? null;
  let pieceKind = "desk";
  let draggingPiece: { item: MapFurnitureItem; dx: number; dz: number; moved: boolean } | null = null;
  let closeInventory: (() => void) | undefined;
  let selectedWallId: string | null = null;
  let selectedOpeningId: string | null = null;
  let selectedRoomId: string | null = null;
  let hoveredWallId: string | null = null;
  let hoveredOpeningId: string | null = null;

  // Drafting & interaction state
  let draftStart: Point2D | null = null;
  let draftEnd: Point2D | null = null;
  let draftTyped = "";
  let snapPoint: Point2D | null = null;
  let snapGuides: SnapGuide[] = [];
  let hoverOpeningPreview: {
    wall: MapWall;
    kind: "door" | "window";
    offset: number;
    width: number;
    swing: 1 | -1;
  } | null = null;
  let measureStart: Point2D | null = null;
  let measureEnd: Point2D | null = null;

  let draggingEndpoint: {
    origin: Point2D;
    refs: { wallId: string; end: 1 | 2 }[];
  } | null = null;
  let draggingOpeningId: string | null = null;
  let panning: { startSx: number; startSy: number; origCx: number; origCz: number } | null = null;
  let spaceHeld = false;
  let shiftHeld = false;
  let labelHits: WallLabelHit[] = [];

  const undoStack: ApartmentMap[] = [];
  const redoStack: ApartmentMap[] = [];

  const viewport: Viewport2D = { cx: 4, cz: 3, scale: 82 };

  container.innerHTML = `
    <div id="map-editor-root">
      <header class="me-topbar">
        <button type="button" class="me-back" id="me-back">← Apartments</button>
        <input id="me-name" class="me-name-input" type="text" aria-label="Apartment name" />
        <div class="me-top-group">
          <div class="me-seg" role="group" aria-label="Measurement units">
            <button type="button" data-unit="metric">Metric (m)</button>
            <button type="button" data-unit="imperial">Imperial (ft)</button>
          </div>
          <div class="me-seg" role="group" aria-label="Wall angle snapping">
            <button type="button" data-snap="ortho" title="Snap walls to 90°">90°</button>
            <button type="button" data-snap="45" title="Snap walls to 45° increments">45°</button>
            <button type="button" data-snap="free" title="Free angle for diagonal walls">Free</button>
          </div>
        </div>
        <div class="me-spacer"></div>
        <div class="me-top-group">
          <button type="button" class="me-btn" id="me-undo" title="Undo (Ctrl+Z)">Undo</button>
          <button type="button" class="me-btn" id="me-redo" title="Redo (Ctrl+Y)">Redo</button>
          <button type="button" class="me-btn" id="me-import" title="Import JSON floor plan">Import</button>
          <button type="button" class="me-btn" id="me-export" title="Export JSON floor plan">Export</button>
          <button type="button" class="me-btn primary" id="me-open-3d">Walk in 3D →</button>
        </div>
        <input id="me-import-file" type="file" accept=".json,application/json" hidden />
      </header>

      <div class="me-workspace">
        <nav class="me-rail" aria-label="Drafting tools">
          <button type="button" class="me-tool" data-tool="select" title="Select & move (V)">
            <span class="me-tool-icon">↖</span><span>Select</span><kbd>V</kbd>
          </button>
          <button type="button" class="me-tool" data-tool="wall" title="Draw walls (W)">
            <span class="me-tool-icon">╱</span><span>Wall</span><kbd>W</kbd>
          </button>
          <button type="button" class="me-tool" data-tool="door" title="Place door on wall (D)">
            <span class="me-tool-icon">🚪</span><span>Door</span><kbd>D</kbd>
          </button>
          <button type="button" class="me-tool" data-tool="window" title="Place window on wall (N)">
            <span class="me-tool-icon">🪟</span><span>Window</span><kbd>N</kbd>
          </button>
          <button type="button" class="me-tool" data-tool="furnish" title="Place furniture and add belongings (B)">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18v4H3zM5 10v10m14-10v10M5 15h6v-5"/></svg>
            <span>Furnish</span><kbd>B</kbd>
          </button>
          <button type="button" class="me-tool" id="me-photos" title="Attach photos to rooms, furniture and storage">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="5" width="18" height="15" rx="3"/><circle cx="9" cy="10" r="1.5"/><path d="m3 17 4-3 3 2 5-5 6 6"/></svg>
            <span>Photos</span>
          </button>
          <button type="button" class="me-tool" data-tool="measure" title="Measure distance (M)">
            <span class="me-tool-icon">📏</span><span>Ruler</span><kbd>M</kbd>
          </button>
          <div class="me-rail-sep"></div>
          <button type="button" class="me-tool" id="me-fit" title="Fit floor plan to view (F)">
            <span class="me-tool-icon">⊡</span><span>Fit</span><kbd>F</kbd>
          </button>
          <button type="button" class="me-tool" id="me-detect" title="Auto-detect closed rooms">
            <span class="me-tool-icon">⬡</span><span>Rooms</span>
          </button>
        </nav>

        <div class="me-stage">
          <canvas id="me-canvas" aria-label="2D apartment floor plan editor"></canvas>

          <div class="me-empty-banner" id="me-empty-banner" hidden>
            <span>Click to start drawing walls, or load a starter layout:</span>
            <button type="button" class="me-btn" id="me-starter-t2">1-Bedroom (48 m²)</button>
            <button type="button" class="me-btn" id="me-starter-loft">Angled Bay Loft</button>
          </div>

          <div class="me-toast" id="me-toast" role="status" aria-live="polite" hidden></div>

          <div class="me-bottom-hud">
            <div class="me-pill" id="me-status-pill"></div>
            <form class="me-length-bar" id="me-length-form" hidden>
              <label for="me-length-input">Length:</label>
              <input id="me-length-input" type="text" placeholder="e.g. 4.25m" autocomplete="off" />
              <button type="submit" class="me-btn primary">Place</button>
              <button type="button" class="me-btn" id="me-length-cancel">Done</button>
            </form>
          </div>
        </div>

        <aside class="me-inspector" id="me-inspector" aria-label="Selection inspector"></aside>
      </div>
    </div>
  `;

  const canvas = container.querySelector<HTMLCanvasElement>("#me-canvas")!;
  const nameInput = container.querySelector<HTMLInputElement>("#me-name")!;
  const inspector = container.querySelector<HTMLElement>("#me-inspector")!;
  const statusPill = container.querySelector<HTMLElement>("#me-status-pill")!;
  const emptyBanner = container.querySelector<HTMLElement>("#me-empty-banner")!;
  const lengthForm = container.querySelector<HTMLFormElement>("#me-length-form")!;
  const lengthInput = container.querySelector<HTMLInputElement>("#me-length-input")!;
  const toastEl = container.querySelector<HTMLElement>("#me-toast")!;
  const undoBtn = container.querySelector<HTMLButtonElement>("#me-undo")!;
  const redoBtn = container.querySelector<HTMLButtonElement>("#me-redo")!;
  const importFileInput = container.querySelector<HTMLInputElement>("#me-import-file")!;

  nameInput.value = map.name;
  let toastTimer: ReturnType<typeof setTimeout> | null = null;

  function showToast(message: string) {
    toastEl.textContent = message;
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2400);
  }

  const writer = new MapWriter(session.savedAt, error => {
    if (canvas.isConnected) showToast(error instanceof MapConflictError
      ? `${error.message} Export your draft before reloading.`
      : "Could not save. Export a backup before leaving.");
  });
  let started = session.savedAt !== undefined;
  async function persist() {
    importRevision++;
    if (!started && !map.walls.length && !map.furniture.length) return;
    started = true;
    const firstSave = writer.savedAt === undefined;
    if (await writer.save(map) && firstSave && canvas.isConnected) {
      const next = new URL(`?editor=${encodeURIComponent(map.id)}`, url).href;
      if (location.href === url) history.replaceState(null, "", next);
      url = next;
    }
  }

  function pushUndo() {
    importRevision++;
    undoStack.push(cloneMap(map));
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack.length = 0;
  }

  function refreshRoomsAuto() {
    map.rooms = detectClosedRooms(map.walls, map.rooms);
    if (selectedRoomId && !map.rooms.some((r) => r.id === selectedRoomId)) {
      selectedRoomId = null;
    }
  }

  function commitChange(autoRooms = true) {
    if (autoRooms) refreshRoomsAuto();
    persist();
    syncToolbar();
    renderInspector();
    renderCanvas();
  }

  function fitView() {
    const bounds = computeMapBounds(map);
    const padW = Math.max(2, bounds.width * 1.35);
    const padH = Math.max(2, bounds.depth * 1.35);
    const cssW = Math.max(300, canvas.clientWidth);
    const cssH = Math.max(240, canvas.clientHeight);
    viewport.cx = bounds.centerX;
    viewport.cz = bounds.centerZ;
    viewport.scale = Math.max(25, Math.min(200, Math.min(cssW / padW, cssH / padH)));
    renderCanvas();
  }

  function syncToolbar() {
    container.querySelectorAll<HTMLButtonElement>("[data-tool]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.tool === tool));
    });
    container.querySelectorAll<HTMLButtonElement>("[data-unit]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.unit === unit));
    });
    container.querySelectorAll<HTMLButtonElement>("[data-snap]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.snap === angleSnap));
    });
    undoBtn.disabled = undoStack.length === 0;
    redoBtn.disabled = redoStack.length === 0;
    emptyBanner.hidden = map.walls.length > 0 || map.furniture.length > 0 || tool === "furnish";

    lengthForm.hidden = !(tool === "wall" && draftStart);
    lengthInput.placeholder = unit === "metric" ? "e.g. 4.25m or 425cm" : `e.g. 12' 6"`;

    canvas.style.cursor = panning
      ? "grabbing"
      : spaceHeld
        ? "grab"
        : tool === "wall" || tool === "measure" || tool === "furnish"
          ? "crosshair"
          : tool === "door" || tool === "window"
            ? "copy"
            : "default";

    const tip =
      tool === "furnish" ? "Choose furniture in the sidebar, then click to place it."
      : tool === "wall"
        ? draftStart
          ? "Move to aim & type exact length + Enter (or click). Hold Shift for free angle. Esc finishes."
          : "Click anywhere to start a wall chain. Hold Shift for angled walls."
        : tool === "door"
          ? "Click on any wall to place a doorway."
          : tool === "window"
            ? "Click on any wall to place a window."
            : tool === "measure"
              ? "Click two points to measure distance."
              : "Click a wall, corner, door, window, or room to edit. Click a length label to resize.";
    const area = totalFloorArea(map);
    statusPill.innerHTML = `<strong>${formatArea(area, unit)}</strong> · ${tip}`;
  }

  function renderCanvas() {
    labelHits = drawBlueprintCanvas(canvas, map, viewport, {
      unit,
      selectedFurnitureId,
      selectedWallId,
      selectedOpeningId,
      selectedRoomId,
      hoveredWallId,
      hoveredOpeningId,
      draftStart,
      draftEnd,
      draftTyped,
      snapPoint,
      snapGuides,
      hoverOpeningPreview,
      measureStart,
      measureEnd,
    });
  }

  /** Snap a world point to existing wall endpoints, alignment guides, and drafting grid. */
  function snapWorldPoint(raw: Point2D, anchor: Point2D | null, ignoreWallIds?: Set<string>): Point2D {
    const snapRadiusM = 14 / viewport.scale;
    const guides: SnapGuide[] = [];
    let pt: Point2D = { x: raw.x, z: raw.z };
    let snappedCorner = false;

    // 1. Apply angle constraint relative to anchor when drawing a wall
    if (anchor) {
      const effectiveSnap: AngleSnapMode = shiftHeld
        ? angleSnap === "free"
          ? "ortho"
          : "free"
        : angleSnap;
      const dx = pt.x - anchor.x;
      const dz = pt.z - anchor.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1e-4 && effectiveSnap !== "free") {
        const step = effectiveSnap === "ortho" ? Math.PI / 2 : Math.PI / 4;
        const snappedAngle = Math.round(Math.atan2(dz, dx) / step) * step;
        pt = {
          x: anchor.x + Math.cos(snappedAngle) * dist,
          z: anchor.z + Math.sin(snappedAngle) * dist,
        };
      }
    }

    // 2. Snap to existing wall endpoints (highest priority so corners close cleanly)
    let bestDist = snapRadiusM;
    let bestCorner: Point2D | null = null;
    for (const w of map.walls) {
      if (ignoreWallIds?.has(w.id)) continue;
      for (const [ex, ez] of [
        [w.x1, w.z1],
        [w.x2, w.z2],
      ]) {
        const d = Math.hypot(pt.x - ex, pt.z - ez);
        if (d < bestDist) {
          bestDist = d;
          bestCorner = { x: ex, z: ez };
        }
      }
    }
    if (bestCorner) {
      pt = bestCorner;
      snappedCorner = true;
    }

    // 3. Snap onto existing wall segments (T-junctions)
    if (!snappedCorner) {
      let bestWallDist = snapRadiusM * 0.75;
      for (const w of map.walls) {
        if (ignoreWallIds?.has(w.id)) continue;
        const proj = projectPointOnWall(w, pt.x, pt.z);
        if (proj.dist < bestWallDist) {
          bestWallDist = proj.dist;
          pt = { x: proj.px, z: proj.pz };
          snappedCorner = true;
        }
      }
    }

    // 4. Orthogonal alignment guides to existing wall corners
    if (!snappedCorner) {
      const alignTol = 10 / viewport.scale;
      let alignedX: number | null = null;
      let alignedZ: number | null = null;
      for (const w of map.walls) {
        if (ignoreWallIds?.has(w.id)) continue;
        for (const [ex, ez] of [
          [w.x1, w.z1],
          [w.x2, w.z2],
        ]) {
          if (alignedX === null && Math.abs(pt.x - ex) < alignTol) {
            alignedX = ex;
            guides.push({ x1: ex, z1: ez, x2: ex, z2: pt.z });
          }
          if (alignedZ === null && Math.abs(pt.z - ez) < alignTol) {
            alignedZ = ez;
            guides.push({ x1: ex, z1: ez, x2: pt.x, z2: ez });
          }
        }
      }
      if (alignedX !== null) pt.x = alignedX;
      if (alignedZ !== null) pt.z = alignedZ;
    }

    // 5. Grid snap (5 cm in metric, 3 in in imperial)
    if (!snappedCorner && gridSnapEnabled) {
      const step = unit === "metric" ? 0.05 : 0.0762;
      pt.x = Math.round(pt.x / step) * step;
      pt.z = Math.round(pt.z / step) * step;
    }

    snapGuides = guides;
    snapPoint = snappedCorner ? pt : null;
    return pt;
  }

  /** Commit a wall from draftStart to endPoint, chaining automatically unless closing a corner. */
  function commitDraftWall(endPoint: Point2D) {
    if (!draftStart) return;
    const len = Math.hypot(endPoint.x - draftStart.x, endPoint.z - draftStart.z);
    if (len < 0.1) {
      showToast("Wall is too short");
      return;
    }
    pushUndo();
    const newWall: MapWall = {
      id: createId("wall"),
      x1: round3(draftStart.x),
      z1: round3(draftStart.z),
      x2: round3(endPoint.x),
      z2: round3(endPoint.z),
      thickness: map.defaultWallThickness,
    };

    // Check if endPoint closes onto an existing corner
    const closedLoop = map.walls.some(
      (w) =>
        Math.hypot(w.x1 - endPoint.x, w.z1 - endPoint.z) < 0.04 ||
        Math.hypot(w.x2 - endPoint.x, w.z2 - endPoint.z) < 0.04,
    );

    map.walls.push(newWall);
    selectedFurnitureId = null;
    selectedWallId = newWall.id;
    selectedOpeningId = null;
    selectedRoomId = null;
    draftTyped = "";
    lengthInput.value = "";

    if (closedLoop) {
      draftStart = null;
      draftEnd = null;
      snapPoint = null;
      snapGuides = [];
    } else {
      draftStart = { x: newWall.x2, z: newWall.z2 };
      draftEnd = { x: newWall.x2, z: newWall.z2 };
    }

    commitChange(true);
  }

  function applyTypedDraftLength(rawText: string): boolean {
    if (!draftStart || !draftEnd) return false;
    const meters = parseLength(rawText, unit);
    if (!meters || meters < 0.1 || meters > 100) {
      showToast("Enter a valid length (e.g. 4.25m, 425cm, or 12' 6\")");
      return false;
    }
    let dx = draftEnd.x - draftStart.x;
    let dz = draftEnd.z - draftStart.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-4) {
      dx = 1;
      dz = 0;
    } else {
      dx /= dist;
      dz /= dist;
    }
    const target: Point2D = {
      x: draftStart.x + dx * meters,
      z: draftStart.z + dz * meters,
    };
    commitDraftWall(target);
    return true;
  }

  function hitTestOpening(world: Point2D): MapOpening | null {
    const tol = Math.max(0.2, 12 / viewport.scale);
    for (const o of map.openings) {
      const w = map.walls.find((wall) => wall.id === o.wallId);
      if (!w) continue;
      const proj = projectPointOnWall(w, world.x, world.z);
      if (proj.dist <= Math.max(w.thickness * 0.75, tol) && Math.abs(proj.offset - o.offset) <= o.width * 0.5 + 0.08) {
        return o;
      }
    }
    return null;
  }

  function hitTestWall(world: Point2D): MapWall | null {
    const tol = Math.max(0.14, 10 / viewport.scale);
    let best: MapWall | null = null;
    let bestDist = Infinity;
    for (const w of map.walls) {
      const proj = projectPointOnWall(w, world.x, world.z);
      const limit = Math.max(w.thickness * 0.65, tol);
      if (proj.dist <= limit && proj.dist < bestDist) {
        bestDist = proj.dist;
        best = w;
      }
    }
    return best;
  }

  function hitTestEndpoint(world: Point2D): { origin: Point2D; refs: { wallId: string; end: 1 | 2 }[] } | null {
    const tol = 12 / viewport.scale;
    let bestPoint: Point2D | null = null;
    let bestDist = tol;
    for (const w of map.walls) {
      for (const [ex, ez] of [
        [w.x1, w.z1],
        [w.x2, w.z2],
      ]) {
        const d = Math.hypot(world.x - ex, world.z - ez);
        if (d < bestDist) {
          bestDist = d;
          bestPoint = { x: ex, z: ez };
        }
      }
    }
    if (!bestPoint) return null;
    const refs: { wallId: string; end: 1 | 2 }[] = [];
    for (const w of map.walls) {
      if (Math.hypot(w.x1 - bestPoint.x, w.z1 - bestPoint.z) < 0.04) refs.push({ wallId: w.id, end: 1 });
      if (Math.hypot(w.x2 - bestPoint.x, w.z2 - bestPoint.z) < 0.04) refs.push({ wallId: w.id, end: 2 });
    }
    return { origin: bestPoint, refs };
  }

  function resizeWall(wall: MapWall, nextMeters: number, anchor: "start" | "end" | "center") {
    const clamped = Math.max(0.15, Math.min(100, nextMeters));
    const oldLen = wallLength(wall);
    if (oldLen < 1e-4) return;
    const ux = (wall.x2 - wall.x1) / oldLen;
    const uz = (wall.z2 - wall.z1) / oldLen;
    pushUndo();
    const oldStart = { x: wall.x1, z: wall.z1 };
    const oldEnd = { x: wall.x2, z: wall.z2 };

    if (anchor === "start") {
      wall.x2 = round3(wall.x1 + ux * clamped);
      wall.z2 = round3(wall.z1 + uz * clamped);
      moveConnectedEndpoints(wall.id, oldEnd, { x: wall.x2, z: wall.z2 });
    } else if (anchor === "end") {
      wall.x1 = round3(wall.x2 - ux * clamped);
      wall.z1 = round3(wall.z2 - uz * clamped);
      moveConnectedEndpoints(wall.id, oldStart, { x: wall.x1, z: wall.z1 });
    } else {
      const mx = (wall.x1 + wall.x2) * 0.5;
      const mz = (wall.z1 + wall.z2) * 0.5;
      wall.x1 = round3(mx - ux * clamped * 0.5);
      wall.z1 = round3(mz - uz * clamped * 0.5);
      wall.x2 = round3(mx + ux * clamped * 0.5);
      wall.z2 = round3(mz + uz * clamped * 0.5);
      moveConnectedEndpoints(wall.id, oldStart, { x: wall.x1, z: wall.z1 });
      moveConnectedEndpoints(wall.id, oldEnd, { x: wall.x2, z: wall.z2 });
    }

    for (const o of map.openings) {
      if (o.wallId === wall.id) {
        o.offset = clampOpeningOffset(wall, o.width, o.offset);
      }
    }
    commitChange(true);
  }

  function moveConnectedEndpoints(skipWallId: string, from: Point2D, to: Point2D) {
    for (const other of map.walls) {
      if (other.id === skipWallId) continue;
      if (Math.hypot(other.x1 - from.x, other.z1 - from.z) < 0.04) {
        other.x1 = to.x;
        other.z1 = to.z;
      }
      if (Math.hypot(other.x2 - from.x, other.z2 - from.z) < 0.04) {
        other.x2 = to.x;
        other.z2 = to.z;
      }
    }
  }

  function selectFurniture(item: MapFurnitureItem) {
    selectedWallId = selectedOpeningId = selectedRoomId = null;
    selectedFurnitureId = item.id;
    setTool("select");
    renderInspector();
    inspector.scrollTop = 0;
  }

  function manageBelongings(item: MapFurnitureItem, initialItemId?: string, inventoryMap = map) {
    importRevision++;
    closeInventory = openInventory({
      map: inventoryMap, item, initialItemId, units: unit,
      onSave(furniture, activeId) {
        pushUndo();
        map.furniture = furniture;
        selectedFurnitureId = activeId;
        commitChange(false);
      },
    });
  }

  function deleteSelected() {
    if (selectedFurnitureId) {
      const item = map.furniture.find(piece => piece.id === selectedFurnitureId);
      if (!item) return;
      if ((item.belongings?.length || item.compartments?.length || item.photoIds?.length || item.modelId) &&
          !confirm("Remove this furniture, its belongings and attached files?")) return;
      pushUndo();
      map.furniture = map.furniture.filter(piece => piece !== item);
      selectedFurnitureId = null;
      commitChange(false);
      return;
    }
    if (selectedOpeningId) {
      pushUndo();
      map.openings = map.openings.filter((o) => o.id !== selectedOpeningId);
      selectedOpeningId = null;
      commitChange(false);
      return;
    }
    if (selectedWallId) {
      pushUndo();
      const id = selectedWallId;
      map.walls = map.walls.filter((w) => w.id !== id);
      map.openings = map.openings.filter((o) => o.wallId !== id);
      selectedWallId = null;
      commitChange(true);
      return;
    }
  }

  function renderInspector() {
    const piece = map.furniture.find(item => item.id === selectedFurnitureId);
    if (piece || tool === "furnish") {
      inspector.innerHTML = `${piece ? '<div class="me-card" id="me-piece"></div>' : ""}
        <div class="me-card" id="me-furniture"></div>`;
      if (piece) {
        renderFurnitureInspector(inspector.querySelector("#me-piece")!, piece, unit, changes => {
          // A change on blur must keep the next click target mounted.
          pushUndo();
          Object.assign(piece, changes);
          persist();
          syncToolbar();
          renderCanvas();
          const label = inspector.querySelectorAll("#me-furniture .me-room-item span:first-child")[map.furniture.indexOf(piece)];
          if (label) label.textContent = furnitureLabel(piece);
          return piece;
        }, () => manageBelongings(piece), deleteSelected, showToast);
      }
      bindFurnitureList();
      return;
    }

    const selectedWall = selectedWallId ? map.walls.find((w) => w.id === selectedWallId) ?? null : null;
    const selectedOpening = selectedOpeningId
      ? map.openings.find((o) => o.id === selectedOpeningId) ?? null
      : null;
    const selectedRoom = selectedRoomId ? map.rooms.find((r) => r.id === selectedRoomId) ?? null : null;

    if (selectedWall) {
      const len = wallLength(selectedWall);
      const deg = Math.round((((wallAngle(selectedWall) * 180) / Math.PI) % 360 + 360) % 360);
      inspector.innerHTML = `
        <div class="me-card">
          <h3>Wall</h3>
          <label class="me-field">
            <span>Length (${unit === "metric" ? "m or cm" : "ft' in\""})</span>
            <input id="insp-wall-len" type="text" value="${escapeAttr(formatLengthInput(len, unit))}" />
          </label>
          <div class="me-row">
            <label class="me-field">
              <span>Thickness</span>
              <input id="insp-wall-thick" type="text" value="${escapeAttr(formatLengthInput(selectedWall.thickness, unit))}" />
            </label>
            <label class="me-field">
              <span>Angle (°)</span>
              <input id="insp-wall-angle" type="number" step="1" value="${deg}" />
            </label>
          </div>
          <div class="me-row">
            <button type="button" class="me-btn" id="insp-add-door">+ Door</button>
            <button type="button" class="me-btn" id="insp-add-window">+ Window</button>
          </div>
          <button type="button" class="me-btn danger" id="insp-delete">Delete wall</button>
        </div>
        ${renderSummaryCard()}
      `;

      const lenEl = inspector.querySelector<HTMLInputElement>("#insp-wall-len")!;
      const applyLen = () => {
        const parsed = parseLength(lenEl.value, unit);
        if (parsed && parsed >= 0.15) resizeWall(selectedWall, parsed, "start");
        else lenEl.value = formatLengthInput(wallLength(selectedWall), unit);
      };
      lenEl.onchange = applyLen;

      const thickEl = inspector.querySelector<HTMLInputElement>("#insp-wall-thick")!;
      thickEl.onchange = () => {
        const parsed = parseLength(thickEl.value, unit);
        if (parsed && parsed >= 0.05 && parsed <= 0.6) {
          pushUndo();
          selectedWall.thickness = round3(parsed);
          commitChange(false);
        } else {
          thickEl.value = formatLengthInput(selectedWall.thickness, unit);
        }
      };

      const angleEl = inspector.querySelector<HTMLInputElement>("#insp-wall-angle")!;
      angleEl.onchange = () => {
        const nextDeg = Number.parseFloat(angleEl.value);
        if (!Number.isFinite(nextDeg)) return;
        const rad = (nextDeg * Math.PI) / 180;
        const curLen = wallLength(selectedWall);
        pushUndo();
        selectedWall.x2 = round3(selectedWall.x1 + Math.cos(rad) * curLen);
        selectedWall.z2 = round3(selectedWall.z1 + Math.sin(rad) * curLen);
        commitChange(true);
      };

      inspector.querySelector<HTMLButtonElement>("#insp-add-door")!.onclick = () =>
        addOpeningOnWall(selectedWall, "door", wallLength(selectedWall) * 0.5);
      inspector.querySelector<HTMLButtonElement>("#insp-add-window")!.onclick = () =>
        addOpeningOnWall(selectedWall, "window", wallLength(selectedWall) * 0.5);
      inspector.querySelector<HTMLButtonElement>("#insp-delete")!.onclick = deleteSelected;
      bindSummaryHandlers();
      return;
    }

    if (selectedOpening) {
      const hostWall = map.walls.find((w) => w.id === selectedOpening.wallId);
      const fromStart = hostWall ? selectedOpening.offset - selectedOpening.width * 0.5 : 0;
      inspector.innerHTML = `
        <div class="me-card">
          <h3>${selectedOpening.kind === "door" ? "Doorway" : "Window"}</h3>
          <div class="me-row">
            <label class="me-field">
              <span>Width</span>
              <input id="insp-op-width" type="text" value="${escapeAttr(formatLengthInput(selectedOpening.width, unit))}" />
            </label>
            <label class="me-field">
              <span>Height</span>
              <input id="insp-op-height" type="text" value="${escapeAttr(formatLengthInput(selectedOpening.height, unit))}" />
            </label>
          </div>
          <label class="me-field">
            <span>Distance from wall start</span>
            <input id="insp-op-offset" type="text" value="${escapeAttr(formatLengthInput(Math.max(0, fromStart), unit))}" />
          </label>
          ${
            selectedOpening.kind === "window"
              ? `
                <div class="me-row">
                  <label class="me-field">
                    <span>Sill height</span>
                    <input id="insp-op-sill" type="text" value="${escapeAttr(formatLengthInput(selectedOpening.sillHeight, unit))}" />
                  </label>
                  <label class="me-field">
                    <span>Panes</span>
                    <input id="insp-op-panels" type="number" min="1" max="5" value="${selectedOpening.panels ?? 2}" />
                  </label>
                </div>
              `
              : `<button type="button" class="me-btn" id="insp-op-flip">Flip swing direction</button>`
          }
          <button type="button" class="me-btn danger" id="insp-delete">Delete ${selectedOpening.kind}</button>
        </div>
        ${renderSummaryCard()}
      `;

      const widthEl = inspector.querySelector<HTMLInputElement>("#insp-op-width")!;
      widthEl.onchange = () => {
        const parsed = parseLength(widthEl.value, unit);
        if (parsed && hostWall && parsed >= 0.35 && parsed <= wallLength(hostWall) - 0.1) {
          pushUndo();
          selectedOpening.width = round3(parsed);
          selectedOpening.offset = clampOpeningOffset(hostWall, selectedOpening.width, selectedOpening.offset);
          commitChange(false);
        } else {
          widthEl.value = formatLengthInput(selectedOpening.width, unit);
        }
      };

      const heightEl = inspector.querySelector<HTMLInputElement>("#insp-op-height")!;
      heightEl.onchange = () => {
        const parsed = parseLength(heightEl.value, unit);
        if (parsed && parsed >= 0.3 && parsed <= map.ceilingHeight - selectedOpening.sillHeight) {
          pushUndo();
          selectedOpening.height = round3(parsed);
          commitChange(false);
        } else {
          heightEl.value = formatLengthInput(selectedOpening.height, unit);
        }
      };

      const offsetEl = inspector.querySelector<HTMLInputElement>("#insp-op-offset")!;
      offsetEl.onchange = () => {
        const parsed = parseLength(offsetEl.value, unit);
        if (parsed !== null && hostWall) {
          pushUndo();
          selectedOpening.offset = clampOpeningOffset(
            hostWall,
            selectedOpening.width,
            parsed + selectedOpening.width * 0.5,
          );
          commitChange(false);
        }
      };

      if (selectedOpening.kind === "window") {
        const sillEl = inspector.querySelector<HTMLInputElement>("#insp-op-sill")!;
        sillEl.onchange = () => {
          const parsed = parseLength(sillEl.value, unit);
          if (parsed !== null && parsed >= 0 && parsed <= map.ceilingHeight - 0.3) {
            pushUndo();
            selectedOpening.sillHeight = round3(parsed);
            selectedOpening.height = Math.min(selectedOpening.height, round3(map.ceilingHeight - parsed));
            commitChange(false);
          }
        };
        const panelsEl = inspector.querySelector<HTMLInputElement>("#insp-op-panels")!;
        panelsEl.onchange = () => {
          const count = Math.max(1, Math.min(5, Math.round(Number(panelsEl.value) || 2)));
          pushUndo();
          selectedOpening.panels = count;
          commitChange(false);
        };
      } else {
        inspector.querySelector<HTMLButtonElement>("#insp-op-flip")!.onclick = () => {
          pushUndo();
          selectedOpening.swing = selectedOpening.swing === -1 ? 1 : -1;
          commitChange(false);
        };
      }

      inspector.querySelector<HTMLButtonElement>("#insp-delete")!.onclick = deleteSelected;
      bindSummaryHandlers();
      return;
    }

    if (selectedRoom) {
      const area = formatArea(polygonArea(selectedRoom.points), unit);
      inspector.innerHTML = `
        <div class="me-card">
          <h3>Room · ${area}</h3>
          <label class="me-field">
            <span>Name</span>
            <input id="insp-room-name" type="text" value="${escapeAttr(selectedRoom.name)}" />
          </label>
          <label class="me-field">
            <span>Floor material</span>
            <select id="insp-room-floor">
              ${Object.entries(FLOOR_MATERIALS)
                .map(
                  ([key, meta]) =>
                    `<option value="${key}" ${selectedRoom.floor === key ? "selected" : ""}>${meta.label}</option>`,
                )
                .join("")}
            </select>
          </label>
        </div>
        ${renderSummaryCard()}
      `;

      const nameEl = inspector.querySelector<HTMLInputElement>("#insp-room-name")!;
      nameEl.onchange = () => {
        pushUndo();
        selectedRoom.name = nameEl.value.trim() || "Room";
        commitChange(false);
      };
      const floorEl = inspector.querySelector<HTMLSelectElement>("#insp-room-floor")!;
      floorEl.onchange = () => {
        pushUndo();
        selectedRoom.floor = floorEl.value as FloorMaterial;
        commitChange(false);
      };
      bindSummaryHandlers();
      return;
    }

    inspector.innerHTML = `
      ${renderSummaryCard()}
      <div class="me-card">
        <h3>Tip for tape-measure drafting</h3>
        <p class="me-hint">
          Pick <strong>Wall (W)</strong>, click a corner, point along the wall direction, and just type the exact length
          (e.g. <strong>4.25</strong> or <strong>425cm</strong>) then press <strong>Enter</strong>.
          Switch to <strong>45°</strong> or <strong>Free</strong> (or hold <strong>Shift</strong>) for angled walls.
        </p>
      </div>
    `;
    bindSummaryHandlers();
  }

  function renderSummaryCard(): string {
    const area = formatArea(totalFloorArea(map), unit);
    const paletteOptions = Object.entries(finishPalettes)
      .map(
        ([id, p]) =>
          `<option value="${id}" ${map.palette === id ? "selected" : ""}>${p.name}</option>`,
      )
      .join("");

    const roomList =
      map.rooms.length > 0
        ? map.rooms
            .map((r) => {
              const swatch = FLOOR_MATERIALS[r.floor]?.swatch ?? "#ddd";
              return `<button type="button" class="me-room-item" data-room-select="${escapeAttr(r.id)}" aria-current="${r.id === selectedRoomId}">
                <span><i class="me-swatch" style="background:${swatch}"></i>${escapeHtml(r.name)}</span>
                <span>${formatArea(polygonArea(r.points), unit)}</span>
              </button>`;
            })
            .join("")
        : `<p class="me-hint">Close a loop of walls to automatically create a room.</p>`;

    return `
      <div class="me-card">
        <h3>Apartment</h3>
        <div class="me-stat-grid">
          <div class="me-stat"><span>Total area</span><strong>${area}</strong></div>
          <div class="me-stat"><span>Walls / Rooms</span><strong>${map.walls.length} / ${map.rooms.length}</strong></div>
        </div>
        <div class="me-row">
          <label class="me-field">
            <span>Ceiling height</span>
            <input id="insp-ceiling" type="text" value="${escapeAttr(formatLengthInput(map.ceilingHeight, unit))}" />
          </label>
          <label class="me-field">
            <span>Wall thickness</span>
            <input id="insp-def-thick" type="text" value="${escapeAttr(formatLengthInput(map.defaultWallThickness, unit))}" />
          </label>
        </div>
        <label class="me-field">
          <span>Color palette</span>
          <select id="insp-palette">${paletteOptions}</select>
        </label>
      </div>
      <div class="me-card" id="me-furniture"></div>
      <div class="me-card">
        <h3>Rooms</h3>
        <div class="me-room-list">${roomList}</div>
      </div>
    `;
  }

  function bindFurnitureList() {
    renderFurnitureList(inspector.querySelector("#me-furniture")!, map.furniture, tool === "furnish", pieceKind,
      kind => {
        pieceKind = kind;
        if (tool !== "furnish") setTool("furnish");
      }, selectFurniture, () => {
        importRevision++;
        closeInventory = openClutterReview(map, unit, (piece, itemId, proposal) => {
          selectFurniture(piece);
          manageBelongings(piece, itemId, proposal);
        });
      });
  }

  function bindSummaryHandlers() {
    bindFurnitureList();
    const ceilEl = inspector.querySelector<HTMLInputElement>("#insp-ceiling");
    if (ceilEl) {
      ceilEl.onchange = () => {
        const parsed = parseLength(ceilEl.value, unit);
        if (parsed && parsed >= 2.0 && parsed <= 5.0) {
          pushUndo();
          map.ceilingHeight = round3(parsed);
          commitChange(false);
        } else {
          ceilEl.value = formatLengthInput(map.ceilingHeight, unit);
        }
      };
    }
    const defThickEl = inspector.querySelector<HTMLInputElement>("#insp-def-thick");
    if (defThickEl) {
      defThickEl.onchange = () => {
        const parsed = parseLength(defThickEl.value, unit);
        if (parsed && parsed >= 0.05 && parsed <= 0.6) {
          pushUndo();
          map.defaultWallThickness = round3(parsed);
          commitChange(false);
        } else {
          defThickEl.value = formatLengthInput(map.defaultWallThickness, unit);
        }
      };
    }
    const palEl = inspector.querySelector<HTMLSelectElement>("#insp-palette");
    if (palEl) {
      palEl.onchange = () => {
        pushUndo();
        map.palette = palEl.value;
        commitChange(false);
      };
    }
    inspector.querySelectorAll<HTMLButtonElement>("[data-room-select]").forEach((btn) => {
      btn.onclick = () => {
        selectedRoomId = btn.dataset.roomSelect ?? null;
        selectedWallId = null;
        selectedOpeningId = null;
        renderInspector();
        renderCanvas();
      };
    });
  }

  function addOpeningOnWall(wall: MapWall, kind: "door" | "window", offset: number, swing: 1 | -1 = 1) {
    const len = wallLength(wall);
    const defaultWidth = kind === "door" ? 0.85 : 1.4;
    const width = Math.min(defaultWidth, Math.max(0.4, len - 0.16));
    if (len < 0.5) {
      showToast("Wall is too short for an opening");
      return;
    }
    pushUndo();
    const opening: MapOpening = {
      id: createId(kind),
      wallId: wall.id,
      kind,
      offset: round3(clampOpeningOffset(wall, width, offset)),
      width: round3(width),
      sillHeight: kind === "door" ? 0 : 0.85,
      height: kind === "door" ? Math.min(2.1, round3(map.ceilingHeight - 0.15)) : Math.min(1.5, round3(map.ceilingHeight - 1.0)),
      panels: kind === "window" ? 2 : undefined,
      swing,
    };
    map.openings.push(opening);
    selectedFurnitureId = null;
    selectedOpeningId = opening.id;
    selectedWallId = null;
    selectedRoomId = null;
    commitChange(false);
  }

  // Pointer & wheel handlers on canvas
  function getCanvasPos(e: PointerEvent | WheelEvent) {
    const rect = canvas.getBoundingClientRect();
    return { sx: e.clientX - rect.left, sy: e.clientY - rect.top };
  }

  function onPointerDown(e: PointerEvent) {
    canvas.setPointerCapture(e.pointerId);
    const { sx, sy } = getCanvasPos(e);
    const world = screenToWorld(viewport, canvas.clientWidth, canvas.clientHeight, sx, sy);

    // Middle click, Space+drag, or Right-click pan (right-click also cancels draft wall)
    if (e.button === 1 || (e.button === 0 && spaceHeld)) {
      panning = { startSx: sx, startSy: sy, origCx: viewport.cx, origCz: viewport.cz };
      syncToolbar();
      return;
    }
    if (e.button === 2) {
      if (draftStart) {
        draftStart = null;
        draftEnd = null;
        draftTyped = "";
        snapGuides = [];
        snapPoint = null;
        syncToolbar();
        renderCanvas();
      } else {
        panning = { startSx: sx, startSy: sy, origCx: viewport.cx, origCz: viewport.cz };
        syncToolbar();
      }
      return;
    }
    if (e.button !== 0) return;

    if (tool === "furnish") {
      const piece = createFurniture(pieceKind, round3(world.x), round3(world.z));
      pushUndo();
      map.furniture.push(piece);
      selectFurniture(piece);
      persist();
      return;
    }

    if (tool === "wall") {
      const snapped = snapWorldPoint(world, draftStart);
      if (!draftStart) {
        draftStart = snapped;
        draftEnd = snapped;
        draftTyped = "";
        syncToolbar();
        renderCanvas();
      } else {
        commitDraftWall(snapped);
      }
      return;
    }

    if (tool === "door" || tool === "window") {
      const targetWall = hitTestWall(world);
      if (!targetWall) {
        showToast("Click directly on a wall to place an opening");
        return;
      }
      const proj = projectPointOnWall(targetWall, world.x, world.z);
      addOpeningOnWall(targetWall, tool, proj.offset, proj.signedSide >= 0 ? 1 : -1);
      return;
    }

    if (tool === "measure") {
      const snapped = snapWorldPoint(world, measureStart);
      if (!measureStart || (measureStart && measureEnd)) {
        measureStart = snapped;
        measureEnd = null;
      } else {
        measureEnd = snapped;
      }
      renderCanvas();
      return;
    }

    selectedFurnitureId = null;
    // Select tool: check clickable wall length pills first!
    for (const hit of labelHits) {
      if (Math.abs(sx - hit.sx) <= hit.halfW && Math.abs(sy - hit.sy) <= hit.halfH) {
        selectedWallId = hit.wallId;
        selectedOpeningId = null;
        selectedRoomId = null;
        renderInspector();
        renderCanvas();
        const lenField = inspector.querySelector<HTMLInputElement>("#insp-wall-len");
        lenField?.focus();
        lenField?.select();
        return;
      }
    }

    // Check draggable wall endpoint
    const endpoint = hitTestEndpoint(world);
    if (endpoint) {
      pushUndo();
      draggingEndpoint = endpoint;
      selectedWallId = endpoint.refs[0]?.wallId ?? null;
      selectedOpeningId = null;
      selectedRoomId = null;
      renderInspector();
      renderCanvas();
      return;
    }

    // Check opening (click to select & drag along its wall)
    const opening = hitTestOpening(world);
    if (opening) {
      pushUndo();
      selectedOpeningId = opening.id;
      selectedWallId = null;
      selectedRoomId = null;
      draggingOpeningId = opening.id;
      renderInspector();
      renderCanvas();
      return;
    }

    // Check wall
    const wall = hitTestWall(world);
    if (wall) {
      selectedWallId = wall.id;
      selectedOpeningId = null;
      selectedRoomId = null;
      renderInspector();
      renderCanvas();
      return;
    }

    const piece = hitFurniture(map.furniture, world.x, world.z);
    if (piece) {
      selectFurniture(piece);
      draggingPiece = { item: piece, dx: world.x - piece.x, dz: world.z - piece.z, moved: false };
      return;
    }

    // Check room polygon
    const room = map.rooms.find((r) => isPointInPolygon(world.x, world.z, r.points));
    selectedRoomId = room?.id ?? null;
    selectedWallId = null;
    selectedOpeningId = null;
    renderInspector();
    renderCanvas();
  }

  function onPointerMove(e: PointerEvent) {
    const { sx, sy } = getCanvasPos(e);

    if (panning) {
      viewport.cx = panning.origCx - (sx - panning.startSx) / viewport.scale;
      viewport.cz = panning.origCz - (sy - panning.startSy) / viewport.scale;
      renderCanvas();
      return;
    }

    const world = screenToWorld(viewport, canvas.clientWidth, canvas.clientHeight, sx, sy);

    if (draggingPiece) {
      const { item, dx, dz } = draggingPiece;
      if (!draggingPiece.moved) {
        if (Math.hypot(world.x - dx - item.x, world.z - dz - item.z) * viewport.scale < 3) return;
        pushUndo();
        draggingPiece.moved = true;
      }
      item.x = round3(world.x - dx);
      item.z = round3(world.z - dz);
      renderCanvas();
      return;
    }

    if (draggingEndpoint) {
      const movedWallIds = new Set(draggingEndpoint.refs.map((r) => r.wallId));
      const snapped = snapWorldPoint(world, null, movedWallIds);
      for (const ref of draggingEndpoint.refs) {
        const w = map.walls.find((entry) => entry.id === ref.wallId);
        if (!w) continue;
        if (ref.end === 1) {
          w.x1 = round3(snapped.x);
          w.z1 = round3(snapped.z);
        } else {
          w.x2 = round3(snapped.x);
          w.z2 = round3(snapped.z);
        }
        for (const o of map.openings) {
          if (o.wallId === w.id) o.offset = clampOpeningOffset(w, o.width, o.offset);
        }
      }
      renderCanvas();
      return;
    }

    if (draggingOpeningId) {
      const opening = map.openings.find((o) => o.id === draggingOpeningId);
      const wall = opening ? map.walls.find((w) => w.id === opening.wallId) : null;
      if (opening && wall) {
        const proj = projectPointOnWall(wall, world.x, world.z);
        opening.offset = round3(clampOpeningOffset(wall, opening.width, proj.offset));
        if (opening.kind === "door") {
          opening.swing = proj.signedSide >= 0 ? 1 : -1;
        }
        renderCanvas();
      }
      return;
    }

    if (tool === "wall") {
      const snapped = snapWorldPoint(world, draftStart);
      if (draftStart) draftEnd = snapped;
      hoverOpeningPreview = null;
      renderCanvas();
      return;
    }

    if (tool === "door" || tool === "window") {
      const wall = hitTestWall(world);
      if (wall) {
        const proj = projectPointOnWall(wall, world.x, world.z);
        const w = Math.min(tool === "door" ? 0.85 : 1.4, Math.max(0.4, wallLength(wall) - 0.16));
        hoverOpeningPreview = {
          wall,
          kind: tool,
          offset: clampOpeningOffset(wall, w, proj.offset),
          width: w,
          swing: proj.signedSide >= 0 ? 1 : -1,
        };
      } else {
        hoverOpeningPreview = null;
      }
      renderCanvas();
      return;
    }

    if (tool === "measure") {
      if (measureStart) {
        measureEnd = snapWorldPoint(world, measureStart);
        renderCanvas();
      }
      return;
    }

    // Hover feedback in Select mode
    hoverOpeningPreview = null;
    snapGuides = [];
    snapPoint = null;
    const prevHoverW = hoveredWallId;
    const prevHoverO = hoveredOpeningId;
    hoveredOpeningId = hitTestOpening(world)?.id ?? null;
    hoveredWallId = hoveredOpeningId ? null : hitTestWall(world)?.id ?? null;
    if (prevHoverW !== hoveredWallId || prevHoverO !== hoveredOpeningId) {
      renderCanvas();
    }
  }

  function onPointerUp(e: PointerEvent) {
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    if (panning) {
      panning = null;
      syncToolbar();
      return;
    }
    if (draggingPiece) {
      const { moved } = draggingPiece;
      draggingPiece = null;
      if (moved) commitChange(false);
      return;
    }
    if (draggingEndpoint) {
      draggingEndpoint = null;
      snapPoint = null;
      snapGuides = [];
      commitChange(true);
      return;
    }
    if (draggingOpeningId) {
      draggingOpeningId = null;
      commitChange(false);
    }
  }

  function onWheel(e: WheelEvent) {
    e.preventDefault();
    const { sx, sy } = getCanvasPos(e);
    const before = screenToWorld(viewport, canvas.clientWidth, canvas.clientHeight, sx, sy);
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    viewport.scale = Math.max(18, Math.min(280, viewport.scale * factor));
    const after = screenToWorld(viewport, canvas.clientWidth, canvas.clientHeight, sx, sy);
    viewport.cx += before.x - after.x;
    viewport.cz += before.z - after.z;
    renderCanvas();
  }

  function onKeyDown(e: KeyboardEvent) {
    if (document.querySelector("dialog[open]")) return;
    const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
    const inInput = activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT";

    if (e.key === "Shift") {
      shiftHeld = true;
    }
    if (e.code === "Space" && !inInput) {
      e.preventDefault();
      spaceHeld = true;
      syncToolbar();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) performRedo();
      else performUndo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
      e.preventDefault();
      performRedo();
      return;
    }

    if (e.key === "Escape") {
      if (tool === "furnish" || selectedFurnitureId) {
        selectedFurnitureId = null;
        setTool("select");
        renderInspector();
      }
      draftStart = null;
      draftEnd = null;
      draftTyped = "";
      measureStart = null;
      measureEnd = null;
      snapGuides = [];
      snapPoint = null;
      if (inInput) (document.activeElement as HTMLElement).blur();
      syncToolbar();
      renderCanvas();
      return;
    }

    if (inInput) return;

    // Direct tape-measure typing while drawing a wall!
    if (tool === "wall" && draftStart) {
      if (e.key === "Enter" && draftTyped) {
        e.preventDefault();
        applyTypedDraftLength(draftTyped);
        return;
      }
      if (e.key === "Backspace" && draftTyped) {
        e.preventDefault();
        draftTyped = draftTyped.slice(0, -1);
        lengthInput.value = draftTyped;
        renderCanvas();
        return;
      }
      if (/^[0-9.,'"a-zA-Z ]$/.test(e.key) && (draftTyped.length > 0 || /^[0-9]$/.test(e.key))) {
        e.preventDefault();
        draftTyped += e.key;
        lengthInput.value = draftTyped;
        renderCanvas();
        return;
      }
    }

    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      deleteSelected();
      return;
    }

    const k = e.key.toLowerCase();
    if (k === "v") setTool("select");
    else if (k === "w") setTool("wall");
    else if (k === "d") setTool("door");
    else if (k === "n") setTool("window");
    else if (k === "b") setTool("furnish");
    else if (k === "m") setTool("measure");
    else if (k === "f") fitView();
  }

  function onKeyUp(e: KeyboardEvent) {
    if (e.key === "Shift") shiftHeld = false;
    if (e.code === "Space") {
      spaceHeld = false;
      syncToolbar();
    }
  }

  function setTool(next: ToolMode) {
    const refresh = tool === "furnish" || next === "furnish" || (selectedFurnitureId && next !== "select");
    tool = next;
    if (next !== "select") selectedFurnitureId = null;
    if (next === "furnish") selectedWallId = selectedOpeningId = selectedRoomId = null;
    if (refresh) {
      renderInspector();
      inspector.scrollTop = 0;
    }
    if (next !== "wall") {
      draftStart = null;
      draftEnd = null;
      draftTyped = "";
      snapGuides = [];
      snapPoint = null;
    }
    if (next !== "measure") {
      measureStart = null;
      measureEnd = null;
    }
    if (next !== "door" && next !== "window") {
      hoverOpeningPreview = null;
    }
    syncToolbar();
    renderCanvas();
  }

  function performUndo() {
    const prev = undoStack.pop();
    if (!prev) return;
    redoStack.push(cloneMap(map));
    map = prev;
    nameInput.value = map.name;
    selectedFurnitureId = null;
    selectedWallId = null;
    selectedOpeningId = null;
    selectedRoomId = null;
    persist();
    syncToolbar();
    renderInspector();
    renderCanvas();
  }

  function performRedo() {
    const next = redoStack.pop();
    if (!next) return;
    undoStack.push(cloneMap(map));
    map = next;
    nameInput.value = map.name;
    selectedFurnitureId = selectedWallId = selectedRoomId = selectedOpeningId = null;
    persist();
    syncToolbar();
    renderInspector();
    renderCanvas();
  }

  async function flush() {
    if (!await writer.flush() && canvas.isConnected) await persist();
    return await writer.flush() && canvas.isConnected;
  }

  container.querySelector<HTMLButtonElement>("#me-photos")!.onclick = () => {
    if (!map.rooms.length && !map.furniture.length) {
      showToast("Draw a room or add furniture before attaching photos.");
      return;
    }
    importRevision++;
    closeInventory = openPhotoLibrary(map, unit, { roomId: selectedRoomId, pieceId: selectedFurnitureId }, draft => {
      pushUndo();
      map.rooms = draft.rooms;
      map.furniture = draft.furniture;
      commitChange(false);
      showToast("Photo changes added to the plan.");
    });
  };

  // Wire toolbar buttons
  container.querySelector<HTMLButtonElement>("#me-back")!.onclick = async () => {
    if (await flush()) callbacks.onBack();
  };

  nameInput.onchange = () => {
    map.name = nameInput.value.trim() || "My apartment";
    nameInput.value = map.name;
    persist();
  };

  container.querySelectorAll<HTMLButtonElement>("[data-tool]").forEach((btn) => {
    btn.onclick = () => setTool(btn.dataset.tool as ToolMode);
  });

  container.querySelectorAll<HTMLButtonElement>("[data-unit]").forEach((btn) => {
    btn.onclick = () => {
      unit = btn.dataset.unit as UnitSystem;
      saveUnitSystem(unit);
      syncToolbar();
      renderInspector();
      renderCanvas();
    };
  });

  container.querySelectorAll<HTMLButtonElement>("[data-snap]").forEach((btn) => {
    btn.onclick = () => {
      angleSnap = btn.dataset.snap as AngleSnapMode;
      syncToolbar();
    };
  });

  undoBtn.onclick = performUndo;
  redoBtn.onclick = performRedo;
  container.querySelector<HTMLButtonElement>("#me-fit")!.onclick = fitView;
  container.querySelector<HTMLButtonElement>("#me-detect")!.onclick = () => {
    pushUndo();
    refreshRoomsAuto();
    commitChange(false);
    showToast(`Detected ${map.rooms.length} room${map.rooms.length === 1 ? "" : "s"}`);
  };

  container.querySelector<HTMLButtonElement>("#me-starter-t2")!.onclick = () => {
    pushUndo();
    const tpl = createStarterOneBedroom(map.name === "My apartment" ? "1-Bedroom Apartment" : map.name);
    map = { ...tpl, id: map.id };
    nameInput.value = map.name;
    tool = "select";
    commitChange(false);
    fitView();
  };
  container.querySelector<HTMLButtonElement>("#me-starter-loft")!.onclick = () => {
    pushUndo();
    const tpl = createStarterAngledLoft(map.name === "My apartment" ? "Angled Bay Loft" : map.name);
    map = { ...tpl, id: map.id };
    nameInput.value = map.name;
    tool = "select";
    commitChange(false);
    fitView();
  };

  container.querySelector<HTMLButtonElement>("#me-export")!.onclick = () =>
    exportPlan(container.querySelector("#map-editor-root")!, map, showToast);

  container.querySelector<HTMLButtonElement>("#me-import")!.onclick = () => importFileInput.click();
  importFileInput.onchange = async () => {
    const file = importFileInput.files?.[0];
    importFileInput.value = "";
    if (!file) return;
    if ((map.furniture.length || map.walls.length) &&
        !confirm("Replace this plan and inventory with the imported apartment? You can undo this in the editor.")) return;
    const revision = ++importRevision;
    try {
      const imported = await importApartmentFile(file, map.id);
      if (!canvas.isConnected || revision !== importRevision) {
        // Import remaps every attachment to a fresh ID, even for this apartment’s own backup.
        const ids = attachmentIds(imported);
        await Promise.all([deletePhotos(imported.id, [...ids.photos]), deleteModels(imported.id, [...ids.models])]);
        return;
      }
      pushUndo();
      map = imported;
      selectedFurnitureId = selectedWallId = selectedRoomId = selectedOpeningId = null;
      nameInput.value = map.name;
      setTool("select");
      commitChange(false);
      fitView();
    } catch (error) {
      if (revision === importRevision && canvas.isConnected) showToast(error instanceof Error ? error.message : "Could not import apartment");
    }
  };

  container.querySelector<HTMLButtonElement>("#me-open-3d")!.onclick = async () => {
    const saved = await writer.flush();
    if (!canvas.isConnected) return;
    const stored = getCustomMap(map.id);
    if (writer.savedAt !== undefined && !stored) {
      showToast("Apartment no longer available. Export your draft before reloading.");
      return;
    }
    const useStored = saved && stored && stored.updatedAt !== writer.savedAt;
    if ((useStored ? stored : map).walls.length < 3) {
      showToast("Draw at least 3 walls before walking in 3D");
      return;
    }
    if (!useStored) {
      refreshRoomsAuto();
      await persist();
      if (!await writer.flush() || !canvas.isConnected) return;
    }
    callbacks.onOpen3D(map.id);
  };

  lengthForm.onsubmit = (e) => {
    e.preventDefault();
    if (applyTypedDraftLength(lengthInput.value)) {
      lengthInput.blur();
    }
  };
  lengthInput.oninput = () => {
    draftTyped = lengthInput.value;
    renderCanvas();
  };
  container.querySelector<HTMLButtonElement>("#me-length-cancel")!.onclick = () => {
    draftStart = null;
    draftEnd = null;
    draftTyped = "";
    snapGuides = [];
    snapPoint = null;
    syncToolbar();
    renderCanvas();
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  const preventContext = (e: MouseEvent) => e.preventDefault();
  canvas.addEventListener("contextmenu", preventContext);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  const resizeObserver = new ResizeObserver(() => renderCanvas());
  resizeObserver.observe(canvas);

  syncToolbar();
  renderInspector();
  const frame = requestAnimationFrame(() => fitView());
  const initialPiece = map.furniture.find(piece => piece.id === initialPieceId);
  if (initialPiece) manageBelongings(initialPiece);

  function dispose() {
    cancelAnimationFrame(frame);
    closeInventory?.();
    void writer.flush().then(session.close);
    container.removeEventListener("input", invalidateImport);
    resizeObserver.disconnect();
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("pointercancel", onPointerUp);
    canvas.removeEventListener("wheel", onWheel);
    canvas.removeEventListener("contextmenu", preventContext);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    if (toastTimer) clearTimeout(toastTimer);
  }

  return { get url() { return url; }, flush, dispose };
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
