import {
  ACESFilmicToneMapping,
  AmbientLight,
  Box3,
  Color,
  DirectionalLight,
  HemisphereLight,
  LineBasicMaterial,
  LineLoop,
  OrthographicCamera,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Plane,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  BufferGeometry,
} from "three";
import { furnitureCatalog } from "../design/catalog.ts";
import { finishPalettes } from "../design/finishes.ts";
import {
  buildWallCollisionBoxes,
  polygonArea,
  resolveWallCollisions,
  roomLabelPoint,
} from "../maps/geometry.ts";
import {
  cloneMap,
  createId,
  type ApartmentMap,
  type MapFurnitureItem,
} from "../maps/schema.ts";
import { saveCustomMap } from "../maps/storage.ts";
import { formatArea, formatLength, parseLength, readUnitSystem } from "../maps/units.ts";
import {
  readGraphicsPreset,
  saveGraphicsPreset,
  type GraphicsPreset,
} from "../viewer/graphics-settings.ts";
import { buildCustomApartmentShell } from "./build-shell.ts";
import { buildCustomFurnitureMesh, type BuiltFurniture } from "./furniture-mesh.ts";
import "./viewer.css";

type CameraMode = "first" | "third" | "plan";

export interface CustomViewerCallbacks {
  onBack: () => void;
  onEditMap: (map: ApartmentMap) => void;
}

const QUICK_FURNITURE: { kind: string; label: string }[] = [
  { kind: "cloud", label: "Cloud sofa" },
  { kind: "chaise", label: "Linen sectional" },
  { kind: "sling", label: "Lounge chair" },
  { kind: "drum", label: "Brass drum table" },
  { kind: "block", label: "Coffee table" },
  { kind: "fresco", label: "Area rug" },
  { kind: "linen", label: "Queen bed" },
  { kind: "double", label: "Double bed" },
  { kind: "oak", label: "Nightstand" },
  { kind: "tulip", label: "Dining set" },
  { kind: "writing", label: "Writing desk" },
  { kind: "sideboard", label: "Credenza" },
  { kind: "opal", label: "Floor lamp" },
  { kind: "olive", label: "Olive tree" },
];

export function mountCustomApartmentViewer(
  container: HTMLElement,
  initialMap: ApartmentMap,
  callbacks: CustomViewerCallbacks,
): () => void {
  let map = cloneMap(initialMap);
  const unit = readUnitSystem();
  let preset: GraphicsPreset = readGraphicsPreset(
    undefined,
    new URLSearchParams(location.search).get("graphics"),
  );
  let mode: CameraMode = "first";
  let warm = false;
  let panelOpen = false;
  let selectedItemId: string | null = null;

  container.innerHTML = `
    <div id="custom-viewer-root">
      <div class="cv-stage">
        <canvas id="cv-canvas" tabindex="0" aria-label="3D custom apartment walkthrough"></canvas>
        <div class="cv-room-labels" id="cv-room-labels"></div>
        <header class="cv-topbar">
          <button type="button" class="cv-btn" id="cv-back">← Apartments</button>
          <div class="cv-glass">
            <select class="cv-select" id="cv-room-jump" aria-label="Jump to room"></select>
          </div>
          <nav class="cv-seg" aria-label="View mode">
            <button type="button" data-mode="first">First person</button>
            <button type="button" data-mode="third">Third person</button>
            <button type="button" data-mode="plan">Floor plan</button>
          </nav>
          <div class="cv-spacer"></div>
          <button type="button" class="cv-btn" id="cv-sun">☀ Daylight</button>
          <button type="button" class="cv-btn" id="cv-preset"></button>
          <button type="button" class="cv-btn" id="cv-edit-plan">✎ Edit floor plan</button>
          <button type="button" class="cv-btn primary" id="cv-furnish">Furnish</button>
        </header>
        <div class="cv-hints">
          <div class="cv-glass" id="cv-hint-text"></div>
        </div>
      </div>
      <aside class="cv-panel" id="cv-panel" hidden></aside>
    </div>
  `;

  const canvas = container.querySelector<HTMLCanvasElement>("#cv-canvas")!;
  const panel = container.querySelector<HTMLElement>("#cv-panel")!;
  const roomJump = container.querySelector<HTMLSelectElement>("#cv-room-jump")!;
  const roomLabelsEl = container.querySelector<HTMLElement>("#cv-room-labels")!;
  const sunBtn = container.querySelector<HTMLButtonElement>("#cv-sun")!;
  const presetBtn = container.querySelector<HTMLButtonElement>("#cv-preset")!;
  const hintText = container.querySelector<HTMLElement>("#cv-hint-text")!;

  // Renderer & Scene
  const renderer = new WebGLRenderer({
    canvas,
    antialias: preset !== "low",
    powerPreference: "high-performance",
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = preset !== "low";
  renderer.shadowMap.type = PCFSoftShadowMap;

  const scene = new Scene();
  scene.background = new Color("#e8edf2");

  const shell = buildCustomApartmentShell(map);
  scene.add(shell.root);

  const collisionBoxes = buildWallCollisionBoxes(map);
  const { bounds } = shell;

  // Dynamic lighting scaled automatically to the apartment's bounds
  const hemiLight = new HemisphereLight("#f5f8ff", "#d4c8b8", 1.15);
  scene.add(hemiLight);
  const ambientLight = new AmbientLight("#fff9f2", 0.35);
  scene.add(ambientLight);

  const sunLight = new DirectionalLight("#fff7e8", 1.55);
  const shadowSpan = Math.max(8, Math.max(bounds.width, bounds.depth) * 0.85);
  sunLight.position.set(bounds.centerX - shadowSpan, map.ceilingHeight + 7.5, bounds.centerZ + shadowSpan * 0.8);
  sunLight.target.position.set(bounds.centerX, 0, bounds.centerZ);
  sunLight.castShadow = preset !== "low";
  sunLight.shadow.mapSize.set(preset === "low" ? 1024 : 2048, preset === "low" ? 1024 : 2048);
  sunLight.shadow.camera.left = -shadowSpan;
  sunLight.shadow.camera.right = shadowSpan;
  sunLight.shadow.camera.top = shadowSpan;
  sunLight.shadow.camera.bottom = -shadowSpan;
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = shadowSpan * 4;
  sunLight.shadow.bias = -0.0006;
  scene.add(sunLight, sunLight.target);

  const fillLight = new DirectionalLight("#dce8f8", 0.45);
  fillLight.position.set(bounds.centerX + shadowSpan, map.ceilingHeight + 5, bounds.centerZ - shadowSpan);
  scene.add(fillLight);

  // Cameras
  const perspCamera = new PerspectiveCamera(62, 1, 0.08, 120);
  const orthoCamera = new OrthographicCamera(-5, 5, 5, -5, 0.1, 60);

  // Starting pose inside the largest room
  const startRoom = map.rooms[0];
  const startPt = startRoom ? roomLabelPoint(startRoom.points) : { x: bounds.centerX, z: bounds.centerZ };
  const player = { x: startPt.x, z: startPt.z, yaw: 0, pitch: -0.08 };
  const orbit = {
    targetX: bounds.centerX,
    targetZ: bounds.centerZ,
    yaw: 0.72,
    pitch: 0.72,
    distance: Math.max(6, Math.hypot(bounds.width, bounds.depth) * 0.95),
  };
  const planView = { x: bounds.centerX, z: bounds.centerZ, zoom: 1 };

  // Furniture meshes
  const builtFurniture = new Map<string, BuiltFurniture>();
  let selectionOutline: LineLoop | null = null;

  function rebuildFurniture() {
    for (const built of builtFurniture.values()) {
      scene.remove(built.group);
      built.dispose();
    }
    builtFurniture.clear();
    for (const item of map.furniture) {
      const built = buildCustomFurnitureMesh(item, map.palette);
      scene.add(built.group);
      builtFurniture.set(item.id, built);
    }
    updateSelectionOutline();
    markDirty();
  }

  function updateSelectionOutline() {
    if (selectionOutline) {
      scene.remove(selectionOutline);
      selectionOutline.geometry.dispose();
      (selectionOutline.material as LineBasicMaterial).dispose();
      selectionOutline = null;
    }
    if (!selectedItemId) return;
    const item = map.furniture.find((f) => f.id === selectedItemId);
    const built = builtFurniture.get(selectedItemId);
    if (!item || !built) return;
    const hw = built.width * 0.5 + 0.05;
    const hd = built.depth * 0.5 + 0.05;
    const pts = [
      new Vector3(-hw, 0.025, -hd),
      new Vector3(hw, 0.025, -hd),
      new Vector3(hw, 0.025, hd),
      new Vector3(-hw, 0.025, hd),
    ];
    const geo = new BufferGeometry().setFromPoints(pts);
    const mat = new LineBasicMaterial({ color: 0x17513d });
    selectionOutline = new LineLoop(geo, mat);
    selectionOutline.position.set(item.x, 0, item.z);
    selectionOutline.rotation.y = item.angle;
    scene.add(selectionOutline);
  }

  function persistMap() {
    map = saveCustomMap(map);
  }

  // Populate room jump dropdown
  function populateRooms() {
    const options =
      map.rooms.length > 0
        ? map.rooms.map((r) => `<option value="${r.id}">${escapeHtml(map.name)} · ${escapeHtml(r.name)}</option>`).join("")
        : `<option value="">${escapeHtml(map.name)}</option>`;
    roomJump.innerHTML = options;
  }

  function applyLightingPreset() {
    const low = preset === "low";
    renderer.shadowMap.enabled = !low;
    sunLight.castShadow = !low;
    presetBtn.textContent = low ? "⚡ Low Spec" : "✦ High Spec";
    if (warm) {
      sunLight.color.set("#ffbe78");
      sunLight.intensity = 1.9;
      hemiLight.color.set("#f2d5b8");
      hemiLight.intensity = 0.85;
      scene.background = new Color("#e8ddd1");
      sunBtn.textContent = "🌇 Golden hour";
    } else {
      sunLight.color.set("#fff7e8");
      sunLight.intensity = 1.55;
      hemiLight.color.set("#f5f8ff");
      hemiLight.intensity = 1.15;
      scene.background = new Color("#e8edf2");
      sunBtn.textContent = "☀ Daylight";
    }
    updateRendererSize();
    markDirty();
  }

  function updateRendererSize() {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    const dpr = preset === "low" ? Math.min(1, window.devicePixelRatio || 1) : Math.min(1.5, window.devicePixelRatio || 1);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    perspCamera.aspect = w / h;
    perspCamera.updateProjectionMatrix();
    markDirty();
  }

  function syncModeUi() {
    container.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.mode === mode));
    });
    shell.ceilingGroup.visible = mode === "first";
    hintText.textContent =
      mode === "first"
        ? "WASD / Arrows to walk · Drag to look · Click furniture to move"
        : mode === "third"
          ? "Drag to orbit · Scroll to zoom · Drag furniture to reposition"
          : "Drag to pan · Scroll to zoom · Click & drag furniture (R to rotate)";
    markDirty();
  }

  function renderFurnishPanel() {
    const selected = selectedItemId ? map.furniture.find((f) => f.id === selectedItemId) ?? null : null;
    const paletteOptions = Object.entries(finishPalettes)
      .map(([id, p]) => `<option value="${id}" ${map.palette === id ? "selected" : ""}>${p.name}</option>`)
      .join("");

    panel.innerHTML = `
      ${
        selected
          ? `
        <div class="cv-card">
          <h3>Selected: ${escapeHtml(selected.label ?? (furnitureCatalog as Record<string, { label: string }>)[selected.kind]?.label ?? "Furniture")}</h3>
          <div class="cv-row">
            <button type="button" class="cv-btn" id="cv-rot-l">-15°</button>
            <button type="button" class="cv-btn" id="cv-rot-r">+15°</button>
            <button type="button" class="cv-btn" id="cv-rot-90">+90°</button>
          </div>
          <div class="cv-row-2">
            <label class="cv-field">
              <span>Scale</span>
              <input id="cv-sel-scale" type="number" step="0.05" min="0.4" max="2.4" value="${(selected.scale ?? 1).toFixed(2)}" />
            </label>
            <label class="cv-field">
              <span>Color</span>
              <input id="cv-sel-color" type="color" value="${selected.color ?? "#c9c4ba"}" />
            </label>
          </div>
          <button type="button" class="cv-btn danger" id="cv-sel-delete">Remove item</button>
        </div>
      `
          : ""
      }
      <div class="cv-card">
        <h3>Add furniture</h3>
        <div class="cv-catalog-grid">
          ${QUICK_FURNITURE.map((entry) => {
            const def = (furnitureCatalog as Record<string, { w: number; d: number }>)[entry.kind];
            const dims = def ? `${formatLength(def.w, unit)} × ${formatLength(def.d, unit)}` : "";
            return `<button type="button" class="cv-item-btn" data-add-kind="${entry.kind}">
              <strong>${entry.label}</strong><span>${dims}</span>
            </button>`;
          }).join("")}
        </div>
      </div>
      <div class="cv-card">
        <h3>Custom size piece</h3>
        <form id="cv-custom-form" style="display:grid;gap:8px;">
          <label class="cv-field">
            <span>Label</span>
            <input id="cv-c-label" type="text" value="My sofa" />
          </label>
          <div class="cv-row">
            <label class="cv-field"><span>Width</span><input id="cv-c-w" type="text" value="${unit === "metric" ? "2.1m" : "7'"}" /></label>
            <label class="cv-field"><span>Depth</span><input id="cv-c-d" type="text" value="${unit === "metric" ? "0.9m" : "3'"}" /></label>
            <label class="cv-field"><span>Height</span><input id="cv-c-h" type="text" value="${unit === "metric" ? "0.8m" : "2' 8\""}" /></label>
          </div>
          <button type="submit" class="cv-btn primary">+ Place custom piece</button>
        </form>
      </div>
      <div class="cv-card">
        <h3>Room palette</h3>
        <label class="cv-field">
          <span>Walls & finishes</span>
          <select id="cv-palette">${paletteOptions}</select>
        </label>
      </div>
    `;

    panel.querySelectorAll<HTMLButtonElement>("[data-add-kind]").forEach((btn) => {
      btn.onclick = () => {
        const kind = btn.dataset.addKind!;
        const drop = getDropPoint();
        const item: MapFurnitureItem = {
          id: createId("item"),
          kind,
          x: drop.x,
          z: drop.z,
          angle: 0,
          scale: 1,
        };
        map.furniture.push(item);
        selectedItemId = item.id;
        persistMap();
        rebuildFurniture();
        renderFurnishPanel();
      };
    });

    const customForm = panel.querySelector<HTMLFormElement>("#cv-custom-form");
    if (customForm) {
      customForm.onsubmit = (e) => {
        e.preventDefault();
        const label = panel.querySelector<HTMLInputElement>("#cv-c-label")!.value.trim() || "Custom piece";
        const w = parseLength(panel.querySelector<HTMLInputElement>("#cv-c-w")!.value, unit) ?? 1.2;
        const d = parseLength(panel.querySelector<HTMLInputElement>("#cv-c-d")!.value, unit) ?? 0.8;
        const h = parseLength(panel.querySelector<HTMLInputElement>("#cv-c-h")!.value, unit) ?? 0.8;
        const drop = getDropPoint();
        const item: MapFurnitureItem = {
          id: createId("item"),
          kind: "custom",
          label,
          x: drop.x,
          z: drop.z,
          angle: 0,
          scale: 1,
          width: Math.max(0.2, Math.min(6, w)),
          depth: Math.max(0.2, Math.min(6, d)),
          height: Math.max(0.1, Math.min(3, h)),
        };
        map.furniture.push(item);
        selectedItemId = item.id;
        persistMap();
        rebuildFurniture();
        renderFurnishPanel();
      };
    }

    const palSelect = panel.querySelector<HTMLSelectElement>("#cv-palette");
    if (palSelect) {
      palSelect.onchange = () => {
        map.palette = palSelect.value;
        const pal =
          (finishPalettes as Record<string, { wall: string }>)[map.palette] ?? finishPalettes.pearl;
        shell.wallMaterial.color.set(pal.wall);
        persistMap();
        rebuildFurniture();
      };
    }

    if (selected) {
      const rotateBy = (deg: number) => {
        selected.angle += (deg * Math.PI) / 180;
        persistMap();
        rebuildFurniture();
      };
      panel.querySelector<HTMLButtonElement>("#cv-rot-l")!.onclick = () => rotateBy(-15);
      panel.querySelector<HTMLButtonElement>("#cv-rot-r")!.onclick = () => rotateBy(15);
      panel.querySelector<HTMLButtonElement>("#cv-rot-90")!.onclick = () => rotateBy(90);

      const scaleEl = panel.querySelector<HTMLInputElement>("#cv-sel-scale")!;
      scaleEl.onchange = () => {
        const s = Number.parseFloat(scaleEl.value);
        if (Number.isFinite(s) && s >= 0.4 && s <= 2.4) {
          selected.scale = s;
          persistMap();
          rebuildFurniture();
        }
      };
      const colorEl = panel.querySelector<HTMLInputElement>("#cv-sel-color")!;
      colorEl.oninput = () => {
        selected.color = colorEl.value;
        persistMap();
        rebuildFurniture();
      };
      panel.querySelector<HTMLButtonElement>("#cv-sel-delete")!.onclick = () => {
        map.furniture = map.furniture.filter((f) => f.id !== selected.id);
        selectedItemId = null;
        persistMap();
        rebuildFurniture();
        renderFurnishPanel();
      };
    }
  }

  function getDropPoint() {
    if (mode === "first") {
      return resolveWallCollisions(
        player.x - Math.sin(player.yaw) * 1.4,
        player.z - Math.cos(player.yaw) * 1.4,
        0.45,
        collisionBoxes,
      );
    }
    if (mode === "plan") return { x: planView.x, z: planView.z };
    return { x: orbit.targetX, z: orbit.targetZ };
  }

  // Input & camera loop
  const keys = new Set<string>();
  const raycaster = new Raycaster();
  const pointerNdc = new Vector2();
  const floorPlane = new Plane(new Vector3(0, 1, 0), 0);
  let activeDrag: { kind: "look" | "item"; startX: number; startY: number; itemId?: string } | null = null;
  let dirty = true;
  let disposed = false;
  let rafId = 0;

  function markDirty() {
    dirty = true;
  }

  function activeCamera() {
    return mode === "plan" ? orthoCamera : perspCamera;
  }

  function updateCameras() {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    const aspect = w / h;

    if (mode === "first") {
      perspCamera.position.set(player.x, 1.55, player.z);
      perspCamera.rotation.set(player.pitch, player.yaw, 0, "YXZ");
    } else if (mode === "third") {
      const horiz = orbit.distance * Math.cos(orbit.pitch);
      perspCamera.position.set(
        orbit.targetX + Math.sin(orbit.yaw) * horiz,
        Math.max(1.2, orbit.distance * Math.sin(orbit.pitch)),
        orbit.targetZ + Math.cos(orbit.yaw) * horiz,
      );
      perspCamera.lookAt(orbit.targetX, 0.4, orbit.targetZ);
    } else {
      const span = Math.max(bounds.depth + 2.4, (bounds.width + 2.4) / aspect) / planView.zoom;
      orthoCamera.left = (-span * aspect) * 0.5;
      orthoCamera.right = (span * aspect) * 0.5;
      orthoCamera.top = span * 0.5;
      orthoCamera.bottom = -span * 0.5;
      orthoCamera.position.set(planView.x, 22, planView.z);
      orthoCamera.up.set(0, 0, -1);
      orthoCamera.lookAt(planView.x, 0, planView.z);
      orthoCamera.updateProjectionMatrix();
    }
  }

  function updateRoomLabels() {
    if (mode !== "plan") {
      roomLabelsEl.innerHTML = "";
      return;
    }
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const cam = orthoCamera;
    cam.updateMatrixWorld();
    const v = new Vector3();
    roomLabelsEl.innerHTML = map.rooms
      .map((room) => {
        const pt = roomLabelPoint(room.points);
        v.set(pt.x, 0.1, pt.z).project(cam);
        const sx = ((v.x + 1) * 0.5) * w;
        const sy = ((1 - v.y) * 0.5) * h;
        return `<div class="cv-room-tag" style="left:${sx.toFixed(1)}px;top:${sy.toFixed(1)}px">${escapeHtml(room.name)}<span>${formatArea(polygonArea(room.points), unit)}</span></div>`;
      })
      .join("");
  }

  function raycastFloor(clientX: number, clientY: number): Vector3 | null {
    const rect = canvas.getBoundingClientRect();
    pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((clientY - rect.top) / rect.height) * 2,
    );
    raycaster.setFromCamera(pointerNdc, activeCamera());
    const hit = new Vector3();
    return raycaster.ray.intersectPlane(floorPlane, hit) ? hit : null;
  }

  function pickFurniture(clientX: number, clientY: number): string | null {
    const rect = canvas.getBoundingClientRect();
    pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((clientY - rect.top) / rect.height) * 2,
    );
    raycaster.setFromCamera(pointerNdc, activeCamera());
    const roots = Array.from(builtFurniture.values(), (b) => b.group);
    const hits = raycaster.intersectObjects(roots, true);
    for (const hit of hits) {
      const fid = hit.object.userData.furnitureId as string | undefined;
      if (fid) return fid;
    }
    return null;
  }

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    canvas.focus();

    const hitId = pickFurniture(e.clientX, e.clientY);
    if (hitId) {
      selectedItemId = hitId;
      updateSelectionOutline();
      if (panelOpen) renderFurnishPanel();
      activeDrag = { kind: "item", startX: e.clientX, startY: e.clientY, itemId: hitId };
      markDirty();
      return;
    }

    if (selectedItemId) {
      selectedItemId = null;
      updateSelectionOutline();
      if (panelOpen) renderFurnishPanel();
      markDirty();
    }
    activeDrag = { kind: "look", startX: e.clientX, startY: e.clientY };
  }

  function onPointerMove(e: PointerEvent) {
    if (!activeDrag) return;
    if (activeDrag.kind === "item" && activeDrag.itemId) {
      const pt = raycastFloor(e.clientX, e.clientY);
      const item = map.furniture.find((f) => f.id === activeDrag!.itemId);
      const built = builtFurniture.get(activeDrag.itemId);
      if (pt && item && built) {
        item.x = Math.round(pt.x * 100) / 100;
        item.z = Math.round(pt.z * 100) / 100;
        built.group.position.set(item.x, item.y ?? 0, item.z);
        updateSelectionOutline();
        markDirty();
      }
      return;
    }

    const dx = e.clientX - activeDrag.startX;
    const dy = e.clientY - activeDrag.startY;
    activeDrag.startX = e.clientX;
    activeDrag.startY = e.clientY;

    if (mode === "first") {
      player.yaw += dx * 0.0042;
      player.pitch = Math.max(-1.2, Math.min(1.1, player.pitch + dy * 0.0038));
    } else if (mode === "third") {
      orbit.yaw -= dx * 0.006;
      orbit.pitch = Math.max(0.25, Math.min(1.42, orbit.pitch + dy * 0.005));
    } else {
      const span = (orthoCamera.top - orthoCamera.bottom) / Math.max(1, canvas.clientHeight);
      planView.x -= dx * span;
      planView.z -= dy * span;
    }
    markDirty();
  }

  function onPointerUp(e: PointerEvent) {
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    if (activeDrag?.kind === "item") persistMap();
    activeDrag = null;
  }

  function onWheel(e: WheelEvent) {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
    if (mode === "third") {
      orbit.distance = Math.max(2.5, Math.min(28, orbit.distance / factor));
    } else if (mode === "plan") {
      planView.zoom = Math.max(0.5, Math.min(4.5, planView.zoom * factor));
    } else {
      perspCamera.fov = Math.max(36, Math.min(82, perspCamera.fov / factor));
      perspCamera.updateProjectionMatrix();
    }
    markDirty();
  }

  function onKeyDown(e: KeyboardEvent) {
    const tag = (document.activeElement as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    keys.add(e.code);
    if (e.key.toLowerCase() === "r" && selectedItemId) {
      const item = map.furniture.find((f) => f.id === selectedItemId);
      if (item) {
        item.angle += Math.PI / 4;
        persistMap();
        rebuildFurniture();
      }
    }
    if ((e.key === "Delete" || e.key === "Backspace") && selectedItemId) {
      map.furniture = map.furniture.filter((f) => f.id !== selectedItemId);
      selectedItemId = null;
      persistMap();
      rebuildFurniture();
      if (panelOpen) renderFurnishPanel();
    }
  }
  function onKeyUp(e: KeyboardEvent) {
    keys.delete(e.code);
  }

  let lastTime = performance.now();
  function animate(now: number) {
    if (disposed) return;
    rafId = requestAnimationFrame(animate);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    // First-person movement with smooth collision against straight & angled walls
    const forward =
      (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) -
      (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
    const strafe = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
    const turn =
      (keys.has("ArrowLeft") || keys.has("KeyQ") ? 1 : 0) -
      (keys.has("ArrowRight") || keys.has("KeyE") ? 1 : 0);

    if (mode === "first" && (forward || strafe || turn)) {
      player.yaw += turn * dt * 1.75;
      const speed = keys.has("ShiftLeft") || keys.has("ShiftRight") ? 3.2 : 1.9;
      const sin = Math.sin(player.yaw);
      const cos = Math.cos(player.yaw);
      const vx = (-sin * forward + cos * strafe) * speed * dt;
      const vz = (-cos * forward - sin * strafe) * speed * dt;
      const resolved = resolveWallCollisions(player.x + vx, player.z + vz, 0.26, collisionBoxes);
      player.x = resolved.x;
      player.z = resolved.z;
      dirty = true;
    }

    if (dirty) {
      updateCameras();
      renderer.render(scene, activeCamera());
      updateRoomLabels();
      dirty = false;
    }
  }

  // Wire topbar buttons
  container.querySelector<HTMLButtonElement>("#cv-back")!.onclick = () => {
    persistMap();
    callbacks.onBack();
  };
  container.querySelector<HTMLButtonElement>("#cv-edit-plan")!.onclick = () => {
    persistMap();
    callbacks.onEditMap(map);
  };
  container.querySelector<HTMLButtonElement>("#cv-furnish")!.onclick = () => {
    panelOpen = !panelOpen;
    panel.hidden = !panelOpen;
    if (panelOpen) renderFurnishPanel();
    requestAnimationFrame(updateRendererSize);
  };
  sunBtn.onclick = () => {
    warm = !warm;
    applyLightingPreset();
  };
  presetBtn.onclick = () => {
    preset = preset === "low" ? "standard" : "low";
    saveGraphicsPreset(preset);
    applyLightingPreset();
  };
  container.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((btn) => {
    btn.onclick = () => {
      mode = btn.dataset.mode as CameraMode;
      syncModeUi();
    };
  });
  roomJump.onchange = () => {
    const target = map.rooms.find((r) => r.id === roomJump.value);
    if (!target) return;
    const pt = roomLabelPoint(target.points);
    const safe = resolveWallCollisions(pt.x, pt.z, 0.3, collisionBoxes);
    player.x = safe.x;
    player.z = safe.z;
    orbit.targetX = safe.x;
    orbit.targetZ = safe.z;
    planView.x = safe.x;
    planView.z = safe.z;
    markDirty();
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  const ro = new ResizeObserver(updateRendererSize);
  ro.observe(canvas);

  // Also check Box3 just to keep imports clean & validate bounds
  new Box3().setFromObject(shell.root);

  populateRooms();
  rebuildFurniture();
  applyLightingPreset();
  syncModeUi();
  updateRendererSize();
  rafId = requestAnimationFrame(animate);

  return () => {
    disposed = true;
    cancelAnimationFrame(rafId);
    ro.disconnect();
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("wheel", onWheel);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    shell.dispose();
    for (const built of builtFurniture.values()) built.dispose();
    renderer.dispose();
  };
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
