import { furnitureCatalog } from "../design/catalog.ts";
import { fitsSurface, furnitureLabel, furnitureSurface, surfaceCoverage } from "../maps/belongings.ts";
import { createId, type MapFurnitureItem } from "../maps/schema.ts";
import { formatLength, formatLengthInput, parseLength, type UnitSystem } from "../maps/units.ts";

export function createFurniture(kind: string, x: number, z: number): MapFurnitureItem {
  const item = { id: createId("item"), kind, x, z, angle: 0 };
  if (kind === "desk") return { ...item, label: "Desk", width: 1.4, depth: 0.7, height: 0.75 };
  if (kind === "custom") return { ...item, label: "Custom piece", width: 1.2, depth: 0.6, height: 0.8 };
  return item;
}

/** Hit-test a point or an axis-aligned label against each rotated furniture surface. */
export function hitFurniture(items: MapFurnitureItem[], x: number, z: number, halfW = 0, halfD = 0) {
  let rug: MapFurnitureItem | undefined;
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    const { width, depth, offsetZ, round } = furnitureSurface(item);
    const cos = Math.cos(item.angle), sin = Math.sin(item.angle);
    // Translate to the surface center, keeping the label and its half-extents in world axes.
    const dx = x - item.x - offsetZ * sin, dz = z - item.z - offsetZ * cos;
    if (round) {
      const gapX = Math.max(0, Math.abs(dx) - halfW), gapZ = Math.max(0, Math.abs(dz) - halfD);
      if (Math.hypot(gapX, gapZ) > width / 2) continue;
    } else {
      // Separating axes of the label and the furniture, respectively.
      const c = Math.abs(cos), s = Math.abs(sin);
      if (Math.abs(dx) > halfW + (width * c + depth * s) / 2 ||
          Math.abs(dz) > halfD + (width * s + depth * c) / 2 ||
          Math.abs(dx * cos - dz * sin) > width / 2 + halfW * c + halfD * s ||
          Math.abs(dx * sin + dz * cos) > depth / 2 + halfW * s + halfD * c) continue;
    }
    if (furnitureCatalog[item.kind]?.flat) rug ??= item;
    else return item;
  }
  return rug;
}

export function renderFurnitureList(
  root: HTMLElement,
  items: MapFurnitureItem[],
  placing: boolean,
  kind: string,
  onPlace: (kind: string) => void,
  onSelect: (item: MapFurnitureItem) => void,
  onReview: () => void,
) {
  const count = items.reduce((total, item) => total + (item.belongings?.length ?? 0), 0);
  root.innerHTML = `
    <h3>Furniture & belongings</h3>
    <div class="me-stat-grid">
      <div class="me-stat"><span>Furniture</span><strong>${items.length}</strong></div>
      <div class="me-stat"><span>Belongings</span><strong>${count}</strong></div>
    </div>
    ${placing ? `<label class="me-field"><span>Place on plan</span><select id="me-piece-kind"></select></label>
      <p class="me-hint">Click the plan to place it. You can then add photos and belongings.</p>`
      : '<button type="button" class="me-btn" id="me-add-piece">+ Add furniture</button>'}
    ${count || items.some(piece => piece.compartments?.length) ? '<button type="button" class="me-btn" id="me-clutter">Search & review clutter</button>' : ""}
    <div class="me-room-list"></div>`;
  const select = root.querySelector("select");
  if (select) {
    select.add(new Option("Measured desk", "desk"));
    select.add(new Option("Custom piece", "custom"));
    for (const def of Object.values(furnitureCatalog)) {
      if (!def.wall) select.add(new Option(def.label, def.kind));
    }
    select.value = kind;
    select.onchange = () => onPlace(select.value);
  } else {
    root.querySelector("button")!.onclick = () => onPlace(kind);
  }
  const review = root.querySelector<HTMLButtonElement>("#me-clutter");
  if (review) review.onclick = onReview;
  const list = root.querySelector(".me-room-list")!;
  for (const item of items) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "me-room-item";
    const label = document.createElement("span");
    label.textContent = furnitureLabel(item);
    const stat = document.createElement("span");
    stat.textContent = item.belongings?.length ? String(item.belongings.length) : "›";
    button.append(label, stat);
    button.onclick = () => onSelect(item);
    list.append(button);
  }
}

type FurnitureEdit = Partial<Pick<MapFurnitureItem, "label" | "angle" | "width" | "depth" | "height">>;

export function renderFurnitureInspector(
  root: HTMLElement,
  item: MapFurnitureItem,
  units: UnitSystem,
  update: (changes: FurnitureEdit) => MapFurnitureItem,
  manage: () => void,
  remove: () => void,
  notify: (message: string) => void,
) {
  const items = item.belongings ?? [];
  function refreshSummary() {
    const { width, depth, round, supportsTop } = furnitureSurface(item);
    const coverage = surfaceCoverage(items, width, depth, round);
    root.querySelector("#me-surface")!.textContent = supportsTop
      ? `${formatLength(width, units)} × ${formatLength(depth, units)} surface · ~${Math.round(coverage * 100)}% covered`
      : "No supporting surface";
  }
  const measured = item.kind === "desk" || item.kind === "custom";
  const dimensions = ["width", "depth", "height"] as const;
  root.innerHTML = `
    <h3>Furniture</h3>
    <label class="me-field"><span>Name</span><input id="me-piece-name" maxlength="120"></label>
    <div class="me-row">
    ${measured ? dimensions.map(key => `<label class="me-field"><span>${key[0].toUpperCase() + key.slice(1)}</span>
      <input data-dimension="${key}" type="text"></label>`).join("") : ""}
    <label class="me-field"><span>Angle (°)</span><input id="me-piece-angle" type="number" step="1"></label>
    </div>
    <p class="me-hint" id="me-surface"></p>
    <button class="me-btn primary" id="me-inventory">Photos & belongings (${items.length})</button>
    <p class="me-hint">Drag the piece on the plan. Everything on it moves with it.</p>
    <button class="me-btn danger" id="me-delete-piece">Delete furniture</button>`;
  refreshSummary();
  const name = root.querySelector<HTMLInputElement>("#me-piece-name")!;
  name.value = furnitureLabel(item);
  name.onchange = () => { item = update({ label: name.value.trim() || undefined }); };
  const angle = root.querySelector<HTMLInputElement>("#me-piece-angle")!;
  angle.value = String(Math.round(item.angle * 180 / Math.PI));
  angle.onchange = () => {
    if (Number.isFinite(angle.valueAsNumber)) item = update({ angle: angle.valueAsNumber % 360 * Math.PI / 180 });
    else angle.value = String(Math.round(item.angle * 180 / Math.PI));
  };
  if (measured) for (const key of dimensions) {
    const field = root.querySelector<HTMLInputElement>(`[data-dimension="${key}"]`)!;
    let value = key === "height" ? (item.height ?? (item.kind === "desk" ? 0.75 : 0.8)) * (item.scale ?? 1)
      : furnitureSurface(item)[key];
    field.value = formatLengthInput(value, units);
    field.onchange = () => {
      const length = parseLength(field.value, units);
      if (!length || length < 0.05 || length > 20) {
        field.value = formatLengthInput(value, units);
        notify("Enter a length between 5 cm and 20 m.");
        return;
      }
      const change = { [key]: length / (item.scale ?? 1) };
      const surface = furnitureSurface({ ...item, ...change });
      if (items.some(entry => entry.location === "top" && !fitsSurface(entry, surface.width, surface.depth, surface.round))) {
        field.value = formatLengthInput(value, units);
        notify("Move belongings away from the edge before shrinking this piece.");
        return;
      }
      item = update(change);
      value = length;
      field.value = formatLengthInput(length, units);
      refreshSummary();
    };
  }
  root.querySelector<HTMLButtonElement>("#me-inventory")!.onclick = manage;
  root.querySelector<HTMLButtonElement>("#me-delete-piece")!.onclick = remove;
}
