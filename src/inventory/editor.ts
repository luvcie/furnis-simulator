import { mountModel } from "../models/attachment.ts";
import { locationLabel, storageUsage } from "./compartments.ts";
import { mountStorage } from "./storage-editor.ts";
import { openOrganizer, positionFootprint } from "./organizer.ts";
import { openPhotoAssistant } from "./photo-assistant.ts";
import { deleteModels } from "../models/storage.ts";
import { deletePhotos } from "../photos/storage.ts";
import { attachmentIds, constrainToSurface, fitsSurface, furnitureLabel, surfaceCoverage } from "../maps/belongings.ts";
import { MAX_BELONGINGS_PER_PIECE, type Belonging, type MapFurnitureItem } from "../maps/schema.ts";
import { formatLength, parseLength, type UnitSystem } from "../maps/units.ts";
import { mountPhotos } from "../photos/gallery.ts";
import { addFromPreset, presets } from "./presets.ts";
import "./editor.css";

interface InventoryOptions {
  mapId: string;
  item: MapFurnitureItem;
  initialItemId?: string;
  supportsTop: boolean;
  width: number;
  depth: number;
  round?: boolean;
  units: UnitSystem;
  onSave: (item: MapFurnitureItem) => void;
}

const icons: Record<Belonging["kind"], string> = {
  laptop: "M4 16V5h16v11M2 16h20l-2 3H4Z",
  keyboard: "M2 6h20v12H2ZM5 10h.5m3 0H9m3 0h.5m3 0h.5m3 0h.1M7 14h10",
  phone: "M8 2h8q2 0 2 2v16q0 2-2 2H8q-2 0-2-2V4q0-2 2-2ZM11 19h2",
  mug: "M3 7h14v7q0 6-7 6t-7-6ZM17 8h2q3 0 3 3t-3 3h-2M7 2v2m5-2v2",
  book: "M5 19V6q0-3 3-3h11v14H8q-3 0-3 2t3 2h11M9 3v14",
  bottle: "M9 2h6v5q4 3 4 6v7q0 2-2 2H7q-2 0-2-2v-7q0-3 4-6ZM9 5h6M5 13h14M5 18h14",
  plant: "M6 13h12l-2 8H8ZM12 13Q3 13 3 5q9 0 9 8Zm0 0Q11 2 21 2q0 9-9 11Z",
  box: "M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5m-9 5v10M8 4l9 5",
};

export function openInventory({ mapId, item, initialItemId, width, depth, round, supportsTop, units, onSave }: InventoryOptions) {
  const draft = structuredClone(item);
  const items = (draft.belongings ??= []);
  const title = furnitureLabel(draft);
  const unit = units === "metric" ? "cm" : "in";
  const dialog = document.createElement("dialog");
  dialog.className = "inventory";
  dialog.setAttribute("aria-labelledby", "inv-title");
  dialog.innerHTML = `
    <header>
      <div><p>Inventory</p><h2 id="inv-title"></h2></div>
      <button class="secondary" id="inv-assistant">Photo assistant</button>
      <button class="icon" aria-label="Close without saving" id="inv-close">✕</button>
    </header>
    <div class="inv-body">
      <section class="inv-overview">
        <div class="inv-line"><h3>Top view</h3><span id="inv-size"></span></div>
        <div class="inv-stage">
          <div class="inv-board" role="group" aria-label="Furniture surface" aria-describedby="inv-help"></div>
        </div>
        <div class="inv-line">
          <span id="inv-coverage"></span><meter min="0" max="1" aria-label="Estimated surface coverage"></meter>
        </div>
        <button class="secondary" id="inv-organize" hidden>Organize</button>
        <p id="inv-help">Drag an item, click to place it or use the arrow keys to move it.</p>
        <h3>Add an item</h3>
        <div class="inv-presets"></div>
        <div class="inv-storage">
          <div class="inv-line"><h3>Drawers & shelves</h3><button class="secondary">+ Add storage</button></div>
          <div class="inv-spaces"></div>
        </div>
        <div id="inv-furniture-photos"></div>
        <div id="inv-furniture-model"></div>
      </section>
      <section class="inv-inspector">
        <div class="inv-line"><h3>Belongings</h3><span id="inv-count"></span></div>
        <p id="inv-empty">Pick an item to add it here. Choose Box for anything else and give it a name.</p>
        <div class="inv-list"></div>
        <form hidden>
          <div class="inv-line"><h3>Item details</h3><button type="button" class="danger">Remove</button></div>
          <div class="inv-fields">
            <label>Name<input name="label" required maxlength="120"></label>
            <label>Color<input name="color" type="color"></label>
          </div>
          <div class="inv-fields">
            <label>Location<select name="location"><option value="top">On top</option><option value="inside">Inside</option></select></label>
            <label>Rotation (°)<input name="angle" type="number" step="any" min="-360" max="360" required></label>
          </div>
          <div class="inv-fields">
            <label>Width (${unit})<input name="width" inputmode="decimal" required></label>
            <label>Depth (${unit})<input name="depth" inputmode="decimal" required></label>
            <label>Height (${unit})<input name="height" inputmode="decimal" required></label>
          </div>
          <p id="inv-placement" role="status"></p>
        </form>
        <div id="inv-item-photos"></div>
        <div id="inv-item-model"></div>
      </section>
    </div>
    <footer>
      <span role="status" id="inv-status"></span>
      <button class="secondary" id="inv-cancel">Cancel</button>
      <button class="pine" id="inv-save">Save inventory</button>
    </footer>`;

  const find = <T extends HTMLElement = HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!;
  const form = find<HTMLFormElement>("form");
  const board = find(".inv-board");
  const list = find(".inv-list");
  const save = find<HTMLButtonElement>("#inv-save");
  const status = find("#inv-status");
  const itemPhotos = find("#inv-item-photos");
  const coverage = find<HTMLMeterElement>("meter");
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
  const entries = new Map<Belonging, { row: HTMLButtonElement; shape: HTMLButtonElement }>();
  let selected: Belonging | undefined;
  const assistant = find<HTMLButtonElement>("#inv-assistant");
  const organize = find<HTMLButtonElement>("#inv-organize");
  let unmountItemModel: (() => void) | undefined;
  let unmountItemPhotos: (() => void) | undefined;
  let uploads = 0;
  // Only files created by this dialog are safe to remove before the last tab closes.
  const newPhotos = new Set<string>();
  const newModels = new Set<string>();
  const trackPhoto = (id: string) => newPhotos.add(id);
  const trackModel = (id: string) => newModels.add(id);

  find("#inv-title").textContent = title;
  find("#inv-size").textContent = `${formatLength(width, units)} × ${formatLength(depth, units)}`;
  board.style.setProperty("--aspect", String(width / depth));
  if (round) board.style.borderRadius = "50%";
  if (!supportsTop) {
    for (const entry of items) entry.location = "inside";
    find("#inv-help").textContent = "This piece has no supporting surface. Items are stored inside.";
    find(".inv-stage").hidden = true;
    find("#inv-size").parentElement!.hidden = true;
    coverage.parentElement!.hidden = true;
    find<HTMLOptionElement>('option[value="top"]').disabled = true;
  }

  const locationField = find<HTMLSelectElement>('[name="location"]');
  const locationValue = (entry: Belonging) => entry.compartmentId ? "space:" + entry.compartmentId : entry.location;
  const refreshStorage = mountStorage(dialog, draft, units, () => {
    refreshLocations();
    updateCount();
    for (const entry of items) refreshEntry(entry);
    if (selected) placementHint(selected);
  });

  function refreshLocations() {
    locationField.length = 2;
    for (const space of draft.compartments ?? []) locationField.add(new Option(space.label, "space:" + space.id));
    if (selected) locationField.value = locationValue(selected);
    locationField.disabled = !supportsTop && !draft.compartments?.length;
    refreshStorage();
  }
  refreshLocations();

  function uploadChanged(busy: boolean) {
    uploads += busy ? 1 : -1;
    save.disabled = assistant.disabled = organize.disabled = uploads > 0;
    status.textContent = uploads ? "Saving attachments…" : "";
  }

  const unmountFurniturePhotos = mountPhotos(find("#inv-furniture-photos"), {
    mapId,
    onUpload: trackPhoto,
    photoIds: draft.photoIds ?? [],
    onChange: ids => { draft.photoIds = ids; },
    onBusyChange: uploadChanged,
  });

  find("#inv-furniture-photos h3").textContent = "Furniture photos";

  const unmountFurnitureModel = draft.kind === "desk" || draft.kind === "custom"
    ? mountModel(find("#inv-furniture-model"), mapId, draft, "Furniture model", uploadChanged, trackModel) : undefined;

  assistant.onclick = () => {
    if (uploads || (!form.hidden && !form.reportValidity())) return;
    // The assistant checks the full selection against the remaining capacity before calling back.
    openPhotoAssistant(dialog, mapId, draft, units, additions => {
      for (const entry of additions) {
        items.push(entry);
        createEntry(entry);
      }
      select(additions[0]);
      updateCount();
      refreshCoverage();
      const stored = additions.filter(entry => entry.location === "inside").length;
      status.textContent = `${additions.length} added to draft.${stored ? " No space on top for " + stored + ", stored inside." : ""}`;
      entries.get(additions[0])!.row.scrollIntoView({ block: "nearest" });
    });
  };

  organize.onclick = () => {
    if (uploads || !form.hidden && !form.reportValidity()) return;
    openOrganizer(dialog, mapId, draft, units, proposal => {
      for (const [index, { location, compartmentId, x, z, angle }] of proposal.entries()) {
        const entry = items[index];
        Object.assign(entry, { location, compartmentId, x, z, angle });
        refreshEntry(entry);
      }
      if (selected) {
        locationField.value = locationValue(selected);
        field("angle").value = String(Math.round(selected.angle * 180 / Math.PI) % 360);
        placementHint(selected);
      }
      refreshStorage();
      refreshCoverage();
      status.textContent = "Layout applied to draft. Save inventory to keep it.";
    });
  };

  function refreshCoverage() {
    const fraction = surfaceCoverage(items, width, depth, round);
    coverage.value = fraction;
    find("#inv-coverage").textContent = `About ${Math.round(fraction * 100)}% covered`;
  }

  function position(item: Belonging) {
    const { shape } = entries.get(item)!;
    positionFootprint(shape, item, width, depth);
  }

  function refreshEntry(item: Belonging) {
    const { row, shape } = entries.get(item)!;
    row.querySelector("span")!.textContent = item.label;
    row.querySelector("small")!.textContent = locationLabel(draft, item);
    row.style.setProperty("--swatch", item.color);
    shape.setAttribute("aria-label", `Position ${item.label}`);
    shape.title = item.label;
    shape.hidden = item.location === "inside";
    shape.style.backgroundColor = item.color;
    position(item);
  }

  function createEntry(item: Belonging) {
    const row = document.createElement("button");
    row.innerHTML = "<span></span><small></small>";
    row.setAttribute("aria-pressed", "false");
    row.onclick = () => select(item);
    list.append(row);
    const shape = document.createElement("button");
    shape.className = `inv-object inv-${item.kind}`;
    shape.setAttribute("aria-pressed", "false");
    shape.onclick = () => select(item);
    shape.onkeydown = event => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      if (!select(item)) return;
      const step = event.shiftKey ? 0.05 : 0.01;
      if (event.key === "ArrowLeft") item.x -= step;
      if (event.key === "ArrowRight") item.x += step;
      if (event.key === "ArrowUp") item.z -= step;
      if (event.key === "ArrowDown") item.z += step;
      constrainToSurface(item, width, depth, round);
      position(item);
      refreshCoverage();
    };
    board.append(shape);
    entries.set(item, { row, shape });
    refreshEntry(item);
  }

  function updateCount() {
    organize.hidden = !items.length || (!supportsTop && !draft.compartments?.length);
    find("#inv-count").textContent = String(items.length);
    find("#inv-empty").hidden = items.length > 0;
    find(".inv-presets").querySelectorAll("button").forEach(button => { button.disabled = items.length >= MAX_BELONGINGS_PER_PIECE; });
  }

  function placementHint(item: Belonging) {
    const hint = find("#inv-placement");
    if (item.compartmentId) {
      const space = storageUsage(draft).find(space => space.id === item.compartmentId);
      hint.textContent = space?.overCapacity || space?.oversized
        ? `Check ${space.label}. ${space.overCapacity ? "The items exceed its volume." : "An item may be too large."}`
        : `Stored in ${locationLabel(draft, item)}. Hidden in the 3D view.`;
    } else if (!supportsTop) {
      hint.textContent = "";
    } else if (!fitsSurface(item, width, depth, round)) {
      hint.textContent = "Too large for the surface. Resize or rotate the item before placing it on top.";
    } else {
      hint.textContent = item.location === "inside" ? "Stored inside and hidden in the 3D view." : "";
    }
    hint.hidden = !hint.textContent;
  }

  function select(item?: Belonging): boolean {
    if (item === selected) return true;
    if (uploads || !form.hidden && !form.reportValidity()) return false;
    unmountItemPhotos?.();
    unmountItemPhotos = undefined;
    unmountItemModel?.();
    unmountItemModel = undefined;
    itemPhotos.replaceChildren();
    for (const changed of [selected, item]) {
      const entry = changed && entries.get(changed);
      if (!entry) continue;
      entry.row.setAttribute("aria-pressed", String(changed === item));
      entry.shape.setAttribute("aria-pressed", String(changed === item));
    }
    selected = item;
    form.hidden = !item;
    if (!item) return true;
    field("label").value = item.label;
    field("color").value = item.color;
    locationField.value = locationValue(item);
    field("angle").value = String((Math.round(item.angle * 180 / Math.PI) % 360 + 360) % 360);
    for (const axis of ["width", "depth", "height"] as const) {
      field(axis).value = String(Number((item[axis] / (units === "metric" ? 0.01 : 0.0254)).toFixed(2)));
    }
    placementHint(item);
    unmountItemPhotos = mountPhotos(itemPhotos, {
      mapId,
      onUpload: trackPhoto,
      photoIds: item.photoIds ?? [],
      onChange: ids => { item.photoIds = ids; },
      onBusyChange: uploadChanged,
    });
    find("#inv-item-photos h3").textContent = "Item photos";
    unmountItemModel = mountModel(find("#inv-item-model"), mapId, item, "Item model", uploadChanged, trackModel);
    return true;
  }

  for (const kind of Object.keys(presets) as Belonging["kind"][]) {
    const button = document.createElement("button");
    button.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" aria-hidden="true"><path d="${icons[kind]}"/></svg>${presets[kind].label}`;
    button.setAttribute("aria-label", `Add ${presets[kind].label}`);
    button.onclick = () => {
      if (uploads || !form.hidden && !form.reportValidity()) return;
      const item = addFromPreset(kind, items, supportsTop ? width : 0, depth, round);
      items.push(item);
      createEntry(item);
      select(item);
      updateCount();
      refreshCoverage();
      entries.get(item)!.row.scrollIntoView({ block: "nearest" });
      status.textContent = item.location === "inside" ? "No free spot found. Added inside." : `${item.label} added`;
    };
    find(".inv-presets").append(button);
  }

  form.onsubmit = event => event.preventDefault();
  form.oninput = event => {
    if (!selected) return;
    const input = event.target as HTMLInputElement;
    const key = input.name;
    const previousSpace = selected.compartmentId;
    if (key === "label") {
      const label = input.value.trim();
      input.setCustomValidity(label ? "" : "Enter a name.");
      if (!label) return;
      selected.label = label;
    } else if (key === "color") {
      selected.color = input.value;
    } else if (key === "location") {
      status.textContent = "";
      selected.location = input.value === "top" ? "top" : "inside";
      selected.compartmentId = input.value.startsWith("space:") ? input.value.slice(6) : undefined;
    } else if (key === "angle") {
      if (!input.validity.valid) return;
      selected.angle = Number(input.value) * Math.PI / 180;
    } else if (key === "width" || key === "depth" || key === "height") {
      const raw = input.value.trim();
      const meters = parseLength(/^[\d.,]+$/.test(raw) ? raw + unit : raw, units);
      if (meters === null || meters < 0.001 || meters > 10) {
        input.setCustomValidity("Enter a length between 1 mm and 10 m.");
        return;
      }
      input.setCustomValidity("");
      selected[key] = meters;
    }
    constrainToSurface(selected, width, depth, round);
    if (selected.location === "top" && (!supportsTop || !fitsSurface(selected, width, depth, round))) {
      selected.location = "inside";
      selected.compartmentId = previousSpace;
      locationField.value = locationValue(selected);
      if (previousSpace) status.textContent = "Too large for the surface. Kept in its storage space.";
    }
    placementHint(selected);
    refreshEntry(selected);
    if (key === "location" || key === "width" || key === "depth" || key === "height") refreshStorage();
    if (key !== "label" && key !== "color" && key !== "height") refreshCoverage();
  };

  find("form .danger").onclick = () => {
    if (!selected || uploads) return;
    const index = items.indexOf(selected);
    const { shape, row } = entries.get(selected)!;
    shape.remove();
    row.remove();
    entries.delete(selected);
    items.splice(index, 1);
    refreshStorage();
    for (const input of form.querySelectorAll("input")) input.setCustomValidity("");
    form.hidden = true;
    select(items[index] ?? items.at(-1));
    updateCount();
    refreshCoverage();
    status.textContent = "Item removed";
  };

  board.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    const hit = (event.target as Element).closest("button");
    const item = hit ? items.find(entry => entries.get(entry)!.shape === hit) : selected;
    if (!item || item.location !== "top" || !select(item)) return;
    entries.get(item)!.shape.focus({ preventScroll: true });
    const rect = board.getBoundingClientRect();
    const offsetX = hit ? item.x - ((event.clientX - rect.left) / rect.width - 0.5) * width : 0;
    const offsetZ = hit ? item.z - ((event.clientY - rect.top) / rect.height - 0.5) * depth : 0;
    const move = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      item.x = ((e.clientX - rect.left) / rect.width - 0.5) * width + offsetX;
      item.z = ((e.clientY - rect.top) / rect.height - 0.5) * depth + offsetZ;
      constrainToSurface(item, width, depth, round);
      position(item);
    };
    board.setPointerCapture(event.pointerId);
    if (!hit) move(event);
    board.onpointermove = move;
    board.onlostpointercapture = () => {
      board.onpointermove = null;
      refreshCoverage();
    };
  };

  function cleanup() {
    // Unmount aborts in-flight writes and rolls back any uploads that finish after cancellation.
    unmountFurnitureModel?.();
    unmountItemModel?.();
    unmountFurniturePhotos();
    unmountItemPhotos?.();
    void Promise.all([deletePhotos(mapId, [...newPhotos]), deleteModels(mapId, [...newModels])])
      .catch(error => console.warn("Draft attachment cleanup failed", error));
    dialog.remove();
  }
  dialog.onkeydown = event => event.stopPropagation();
  dialog.onclose = cleanup;
  find("#inv-close").onclick = find("#inv-cancel").onclick = () => dialog.close();
  save.onclick = () => {
    if (uploads || !form.hidden && !form.reportValidity()) return;
    const keep = attachmentIds({ furniture: [draft] });
    for (const id of keep.photos) newPhotos.delete(id);
    for (const id of keep.models) newModels.delete(id);
    onSave(draft);
    dialog.close();
  };
  items.forEach(createEntry);
  updateCount();
  select(items.find(entry => entry.id === initialItemId) ?? items[0]);
  refreshCoverage();
  document.body.append(dialog);
  dialog.showModal();
  if (initialItemId && selected) {
    const row = entries.get(selected)!.row;
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: "nearest" });
  }
  return () => {
    if (!dialog.isConnected) return;
    // Teardown aborts uploads immediately instead of waiting for the queued close event.
    dialog.onclose = null;
    dialog.close();
    cleanup();
  };
}
