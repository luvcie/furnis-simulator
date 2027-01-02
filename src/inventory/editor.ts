import { mountModel } from "../models/attachment.ts";
import { inventoryDraft } from "./transfers.ts";
import { fillFurnitureMenu, openMoveDialog } from "./move-dialog.ts";
import { furnitureRoom, locationLabel, storageUsage } from "./compartments.ts";
import { openStorageView } from "./storage-view.ts";
import { countOverlaps } from "./organization.ts";
import { mountStorage } from "./storage-editor.ts";
import { openOrganizer, positionFootprint } from "./organizer.ts";
import { openPhotoAssistant } from "./photo-assistant.ts";
import { deleteModels } from "../models/storage.ts";
import { deletePhotos } from "../photos/storage.ts";
import { attachmentIds, constrainToSurface, fitsSurface, furnitureLabel, furnitureSurface, onSurface, surfaceCoverage } from "../maps/belongings.ts";
import { MAX_BELONGINGS_PER_PIECE, type ApartmentMap, type Belonging, type Compartment, type MapFurnitureItem } from "../maps/schema.ts";
import { formatLength, parseLength, type UnitSystem } from "../maps/units.ts";
import { mountPhotos } from "../photos/gallery.ts";
import { addFromPreset, placeInSpace, presets } from "./presets.ts";
import "./editor.css";

interface InventoryOptions {
  map: ApartmentMap;
  item: MapFurnitureItem;
  initialItemId?: string;
  units: UnitSystem;
  onSave: (furniture: MapFurnitureItem[], activeId: string) => void;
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

export function openInventory({ map, item, initialItemId, units, onSave }: InventoryOptions) {
  const draft = inventoryDraft(map);
  const dialog = document.createElement("dialog");
  dialog.className = "inventory";
  // Uploads belong to the whole edit, even after moving an item to another piece.
  const newPhotos = new Set<string>();
  const newModels = new Set<string>();
  let unmount: (() => void) | undefined;

  function show(pieceId: string, selectedId?: string, message = "") {
    unmount?.();
    const piece = draft.edit(pieceId);
    unmount = mountPiece(dialog, draft, piece, selectedId, units, newPhotos, newModels, show, () => {
      const keep = attachmentIds(draft.map);
      for (const id of keep.photos) newPhotos.delete(id);
      for (const id of keep.models) newModels.delete(id);
      onSave(draft.map.furniture, pieceId);
      dialog.close();
    });
    if (!dialog.open) dialog.showModal();
    dialog.querySelector("#inv-status")!.textContent = message;
    if (selectedId) {
      const row = dialog.querySelector<HTMLButtonElement>('.inv-list [aria-pressed="true"]');
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "nearest" });
    } else {
      dialog.querySelector<HTMLElement>("#inv-piece")!.focus();
    }
  }

  function cleanup() {
    if (!dialog.isConnected) return;
    dialog.onclose = null;
    dialog.close();
    unmount?.();
    void Promise.all([deletePhotos(map.id, [...newPhotos]), deleteModels(map.id, [...newModels])])
      .catch(error => console.warn("Draft attachment cleanup failed", error));
    dialog.remove();
  }
  dialog.onkeydown = event => event.stopPropagation();
  dialog.onclose = cleanup;
  document.body.append(dialog);
  show(item.id, initialItemId);
  return cleanup;
}

function mountPiece(
  dialog: HTMLDialogElement, session: ReturnType<typeof inventoryDraft>, draft: MapFurnitureItem,
  initialItemId: string | undefined, units: UnitSystem, newPhotos: Set<string>, newModels: Set<string>,
  show: (pieceId: string, selectedId?: string, message?: string) => void, saveDraft: () => void,
) {
  const { map } = session;
  const mapId = map.id;
  const items = (draft.belongings ??= []);
  const title = furnitureLabel(draft);
  dialog.setAttribute("aria-label", "Inventory · " + title);
  const unit = units === "metric" ? "cm" : "in";
  const { supportsTop, ...top } = furnitureSurface(draft);
  let { width, depth, round } = top;
  dialog.innerHTML = `
    <header>
      <div><p id="inv-room"></p><select id="inv-piece" aria-label="Switch furniture"></select></div>
      <button class="secondary" id="inv-assistant">Photo assistant</button>
      <button class="icon" aria-label="Close without saving" id="inv-close">✕</button>
    </header>
    <div class="inv-body">
      <section class="inv-overview">
        <div class="inv-line" id="inv-surfaces">
          <h3>Top view</h3><select aria-label="Surface to arrange" id="inv-surface"></select>
          <button class="secondary" id="inv-inside-view">View in 3D</button>
        </div>
        <div class="inv-line"><span id="inv-size"></span><button class="secondary" id="inv-move" hidden>Move selected here</button></div>
        <div class="inv-stage">
          <div class="inv-board" role="group" aria-label="Furniture surface" aria-describedby="inv-help"></div>
        </div>
        <div class="inv-line">
          <span id="inv-coverage"></span><meter min="0" max="1" aria-label="Estimated surface coverage"></meter>
        </div>
        <p id="inv-issues" class="inv-warning" role="status" hidden></p>
        <button class="secondary" id="inv-organize" hidden>Organize</button>
        <p id="inv-help">Drag an item, click to place it or use the arrow keys to move it.</p>
        <h3 id="inv-add-title">Add an item</h3>
        <div class="inv-presets"></div>
        <div class="inv-storage">
          <div class="inv-line"><h3>Drawers & closets</h3><button class="secondary">+ Add storage</button></div>
          <div class="inv-spaces"></div>
        </div>
        <div id="inv-space-photos"></div>
        <div id="inv-furniture-photos"></div>
        <div id="inv-furniture-model"></div>
      </section>
      <section class="inv-inspector">
        <div class="inv-line"><h3>Belongings</h3><span id="inv-count"></span></div>
        <p id="inv-empty">Pick an item to add it here. Choose Box for anything else and give it a name.</p>
        <div class="inv-list"></div>
        <form hidden>
          <div class="inv-line"><h3>Item details</h3><button type="button" class="secondary" id="inv-transfer">Move to…</button><button type="button" class="danger">Remove</button></div>
          <div class="inv-fields">
            <label>Name<input name="label" required maxlength="120"></label>
            <label>Material<input name="material" maxlength="60" placeholder="Unknown"></label>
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
  const trackPhoto = (id: string) => newPhotos.add(id);
  const trackModel = (id: string) => newModels.add(id);

  const picker = find<HTMLSelectElement>("#inv-piece");
  const transfer = find<HTMLButtonElement>("#inv-transfer");
  const room = furnitureRoom(map, draft);
  find("#inv-room").textContent = room ? "Inventory · " + room.name : "Inventory";
  fillFurnitureMenu(picker, map);
  picker.value = draft.id;
  transfer.hidden = map.furniture.length < 2;
  picker.onchange = () => {
    if (uploads || !form.hidden && !form.reportValidity()) {
      picker.value = draft.id;
      return;
    }
    show(picker.value);
  };
  transfer.onclick = () => {
    const item = selected;
    if (!item || uploads || !form.reportValidity()) return;
    openMoveDialog(dialog, map, draft, item, units, (targetId, destination) => {
      const moved = session.move(draft.id, item.id, targetId, destination);
      show(targetId, moved.id, `Moved ${item.label} from ${title}. Save inventory to keep the changes.`);
    });
  };
  const surfaces = find<HTMLSelectElement>("#inv-surface");
  const inspect = find<HTMLButtonElement>("#inv-inside-view");
  const moveHere = find<HTMLButtonElement>("#inv-move");
  const locationField = find<HTMLSelectElement>('[name="location"]');
  const locationValue = (entry: Belonging) => entry.compartmentId ? "space:" + entry.compartmentId : entry.location;
  const spaceFor = (id?: string) => draft.compartments?.find(space => space.id === id);
  let activeSpace: Compartment | undefined;
  let unmountSpacePhotos: (() => void) | undefined;
  let closeAssistant: (() => void) | undefined;
  let closeStorage: (() => void) | undefined;

  function showSurface(space?: Compartment) {
    activeSpace = space ?? (supportsTop ? undefined : draft.compartments?.[0]);
    unmountSpacePhotos?.();
    unmountSpacePhotos = undefined;
    if (activeSpace) {
      const owner = activeSpace;
      unmountSpacePhotos = mountPhotos(find("#inv-space-photos"), {
        mapId, photoIds: owner.photoIds ?? [], onUpload: trackPhoto,
        onChange: ids => { owner.photoIds = ids; }, onBusyChange: uploadChanged,
      });
      find("#inv-space-photos h3").textContent = owner.label + " photos";
    }
    const visible = supportsTop || !!activeSpace;
    width = activeSpace?.width ?? top.width;
    depth = activeSpace?.depth ?? top.depth;
    round = !activeSpace && top.round;
    const label = activeSpace?.label ?? "On top";
    board.setAttribute("aria-label", label);
    board.style.setProperty("--aspect", String(width / depth));
    board.style.borderRadius = round ? "50%" : "";
    board.classList.toggle("inv-interior", !!activeSpace);
    surfaces.value = activeSpace?.id ?? "";
    surfaces.hidden = !draft.compartments?.length;
    find("#inv-surfaces h3").hidden = !surfaces.hidden;
    inspect.hidden = !activeSpace;
    find("#inv-add-title").textContent = activeSpace ? "Add to " + activeSpace.label : "Add an item";
    find("#inv-surfaces").hidden = find(".inv-stage").hidden = !visible;
    find("#inv-size").parentElement!.hidden = coverage.parentElement!.hidden = !visible;
    find("#inv-size").textContent = [width, depth, ...(activeSpace ? [activeSpace.height] : [])]
      .map(value => formatLength(value, units)).join(" × ");
    find("#inv-help").textContent = visible ? "Drag an item, click to place it or use the arrow keys to move it." :
      "Add a drawer or closet shelf to arrange items inside.";
    for (const entry of entries.keys()) refreshEntry(entry);
    refreshCoverage();
  }

  surfaces.onchange = () => showSurface(spaceFor(surfaces.value));
  inspect.onclick = () => {
    if (activeSpace && !uploads && (form.hidden || form.reportValidity())) {
      closeStorage = openStorageView(dialog, mapId, draft, activeSpace, units);
    }
  };
  moveHere.onclick = () => {
    if (!selected || uploads || !form.reportValidity()) return;
    locationField.value = activeSpace ? "space:" + activeSpace.id : "top";
    locationField.dispatchEvent(new Event("input", { bubbles: true }));
  };
  find<HTMLOptionElement>('option[value="top"]').disabled = !supportsTop;
  const refreshStorage = mountStorage(dialog, draft, units, id => {
    const changed = spaceFor(id);
    if (!id) {
      unmountFurniturePhotos();
      unmountFurniturePhotos = furnitureGallery();
    }
    if (changed) {
      for (const entry of items) {
        if (entry.compartmentId === id) constrainToSurface(entry, changed.width, changed.depth);
      }
    }
    refreshLocations();
    showSurface(changed ?? spaceFor(activeSpace?.id));
    updateCount();
    if (selected) placementHint(selected);
  });

  function refreshLocations() {
    locationField.length = 2;
    surfaces.length = 0;
    if (supportsTop) surfaces.add(new Option("On top", ""));
    for (const space of draft.compartments ?? []) {
      locationField.add(new Option(space.label, "space:" + space.id));
      surfaces.add(new Option(space.label, space.id));
    }
    if (selected) locationField.value = locationValue(selected);
    locationField.disabled = !supportsTop && !draft.compartments?.length;
    refreshStorage();
  }
  refreshLocations();
  showSurface();

  function uploadChanged(busy: boolean) {
    uploads += busy ? 1 : -1;
    surfaces.disabled = moveHere.disabled = uploads > 0;
    locationField.disabled = uploads > 0 || !supportsTop && !draft.compartments?.length;
    find(".inv-storage").inert = uploads > 0;
    picker.disabled = transfer.disabled = save.disabled = inspect.disabled = assistant.disabled = organize.disabled = uploads > 0;
    status.textContent = uploads ? "Saving attachments…" : "";
  }

  function furnitureGallery() {
    const unmount = mountPhotos(find("#inv-furniture-photos"), {
      mapId, onUpload: trackPhoto, photoIds: draft.photoIds ?? [],
      onChange: ids => { draft.photoIds = ids; }, onBusyChange: uploadChanged,
    });
    find("#inv-furniture-photos h3").textContent = "Furniture photos";
    return unmount;
  }
  let unmountFurniturePhotos = furnitureGallery();

  const unmountFurnitureModel = draft.kind === "desk" || draft.kind === "custom"
    ? mountModel(find("#inv-furniture-model"), mapId, draft, "Furniture model", uploadChanged, trackModel) : undefined;

  assistant.onclick = () => {
    if (uploads || (!form.hidden && !form.reportValidity())) return;
    // The assistant checks the full selection against the remaining capacity before calling back.
    closeAssistant = openPhotoAssistant(dialog, mapId, draft, units, additions => {
      for (const entry of additions) {
        items.push(entry);
        createEntry(entry);
      }
      select(additions[0]);
      updateCount();
      refreshCoverage();
      refreshStorage();
      const stored = additions.filter(entry => entry.location === "inside").length;
      status.textContent = activeSpace ? `${additions.length} added to ${activeSpace.label}.` :
        `${additions.length} added to draft.${stored ? " No space on top for " + stored + ", stored inside." : ""}`;
      entries.get(additions[0])!.row.scrollIntoView({ block: "nearest" });
    }, {
      label: [room?.name, title, activeSpace?.label].filter(Boolean).join(" › "),
      photoIds: (activeSpace ?? draft).photoIds ?? [],
      space: activeSpace,
    });
  };

  let closeOrganizer: (() => void) | undefined;
  organize.onclick = () => {
    if (uploads || !form.hidden && !form.reportValidity()) return;
    closeOrganizer = openOrganizer(dialog, map, draft, units, proposal => {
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
      showSurface(spaceFor(selected?.compartmentId));
      status.textContent = "Layout applied to draft. Save inventory to keep it.";
    });
  };

  function refreshCoverage() {
    moveHere.hidden = !selected || onSurface(selected, activeSpace?.id);
    const fraction = surfaceCoverage(items, width, depth, round, activeSpace?.id);
    const issues = find("#inv-issues");
    issues.hidden = true;
    if (activeSpace) {
      const space = activeSpace;
      const contents = items.filter(item => onSurface(item, space.id));
      const overlap = countOverlaps(contents);
      const outside = contents.filter(item => item.height > space.height + 1e-9 || !fitsSurface(item, width, depth));
      const warnings = [];
      if (outside.length) {
        const name = outside.length === 1 ? outside[0].label : `${outside.length} items`;
        warnings.push(`Check dimensions or rotation for ${name}.`);
      }
      if (overlap) warnings.push(`${overlap} overlapping pair${overlap === 1 ? "" : "s"}. Drag items apart.`);
      issues.textContent = warnings.join(" ");
      issues.hidden = !warnings.length;
    }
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
    shape.hidden = !onSurface(item, activeSpace?.id);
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
        : `Stored in ${locationLabel(draft, item)}.`;
    } else if (!supportsTop) {
      hint.textContent = "";
    } else if (!fitsSurface(item, top.width, top.depth, top.round)) {
      hint.textContent = "Too large for the surface. Resize or rotate the item before placing it on top.";
    } else {
      hint.textContent = item.location === "inside" ? "Stored inside and hidden in the 3D view." : "";
    }
    hint.hidden = !hint.textContent;
  }

  function select(item?: Belonging): boolean {
    if (item !== selected && (uploads || !form.hidden && !form.reportValidity())) return false;
    if (item && (item.location === "top" || item.compartmentId) && !onSurface(item, activeSpace?.id)) {
      showSurface(spaceFor(item.compartmentId));
    }
    if (item === selected) return true;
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
    moveHere.hidden = !selected || onSurface(selected, activeSpace?.id);
    form.hidden = !item;
    if (!item) return true;
    field("label").value = item.label;
    field("material").value = item.material ?? "";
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
      const item = addFromPreset(kind, items, !activeSpace && supportsTop ? width : 0, depth, round);
      if (activeSpace) placeInSpace(item, activeSpace, items);
      items.push(item);
      if (activeSpace) refreshStorage();
      createEntry(item);
      select(item);
      updateCount();
      refreshCoverage();
      entries.get(item)!.row.scrollIntoView({ block: "nearest" });
      status.textContent = activeSpace ? `${item.label} added to ${activeSpace.label}` :
        item.location === "inside" ? "No free spot found. Added inside." : `${item.label} added`;
    };
    find(".inv-presets").append(button);
  }

  form.onsubmit = event => event.preventDefault();
  form.oninput = event => {
    if (!selected) return;
    const input = event.target as HTMLInputElement;
    const key = input.name;
    const previousSpace = selected.compartmentId;
    const oldX = selected.x, oldZ = selected.z;
    if (key === "label") {
      const label = input.value.trim();
      input.setCustomValidity(label ? "" : "Enter a name.");
      if (!label) return;
      selected.label = label;
    } else if (key === "material") {
      selected.material = input.value.trim() || undefined;
      return;
    } else if (key === "color") {
      selected.color = input.value;
    } else if (key === "location") {
      status.textContent = "";
      selected.location = input.value === "top" ? "top" : "inside";
      selected.compartmentId = input.value.startsWith("space:") ? input.value.slice(6) : undefined;
      const destination = spaceFor(selected.compartmentId);
      if (destination) {
        placeInSpace(selected, destination, items);
        field("angle").value = String(Number((selected.angle * 180 / Math.PI).toFixed(3)));
      }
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
    const space = spaceFor(selected.compartmentId);
    if (space) constrainToSurface(selected, space.width, space.depth);
    else if (selected.location === "top") constrainToSurface(selected, top.width, top.depth, top.round);
    if (selected.location === "top" && (!supportsTop || !fitsSurface(selected, top.width, top.depth, top.round))) {
      selected.x = oldX;
      selected.z = oldZ;
      selected.location = "inside";
      selected.compartmentId = previousSpace;
      locationField.value = locationValue(selected);
      if (previousSpace) status.textContent = "Too large for the surface. Kept in its storage space.";
    }
    if (key === "location") showSurface(spaceFor(selected.compartmentId));
    placementHint(selected);
    refreshEntry(selected);
    if (key === "location" || key === "width" || key === "depth" || key === "height") refreshStorage();
    if (key !== "location" && key !== "color" && (key !== "label" || activeSpace)) refreshCoverage();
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
    if (!item || !onSurface(item, activeSpace?.id) || !select(item)) return;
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

  find("#inv-close").onclick = find("#inv-cancel").onclick = () => dialog.close();
  save.onclick = () => {
    if (uploads || !form.hidden && !form.reportValidity()) return;
    saveDraft();
  };
  items.forEach(createEntry);
  updateCount();
  select(items.find(entry => entry.id === initialItemId) ?? items[0]);
  refreshCoverage();
  return () => {
    closeAssistant?.();
    unmountSpacePhotos?.();
    closeStorage?.();
    closeOrganizer?.();
    unmountFurnitureModel?.();
    unmountItemModel?.();
    unmountFurniturePhotos();
    unmountItemPhotos?.();
  };
}
