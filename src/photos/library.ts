import { furnitureChoices } from "../inventory/transfers.ts";
import { furnitureRoom } from "../inventory/compartments.ts";
import { openPhotoAssistant } from "../inventory/photo-assistant.ts";
import { attachmentIds, furnitureSurface } from "../maps/belongings.ts";
import type { ApartmentMap, Compartment, MapFurnitureItem, MapRoom } from "../maps/schema.ts";
import type { UnitSystem } from "../maps/units.ts";
import { mountPhotos } from "./gallery.ts";
import { deletePhotos } from "./storage.ts";

type Location = { label: string; room: MapRoom } |
  { label: string; piece: MapFurnitureItem; space?: Compartment };

export function openPhotoLibrary(
  original: ApartmentMap, units: UnitSystem, selection: { roomId: string | null; pieceId: string | null },
  save: (draft: ApartmentMap) => void,
) {
  const draft = structuredClone(original);
  const added = new Set<string>();
  const dialog = document.createElement("dialog");
  dialog.className = "inventory org-overview photo-library";
  dialog.setAttribute("aria-label", "Apartment photos");
  dialog.innerHTML = `
    <header><div><p>Floor plan</p><h2>Photos</h2></div>
      <button class="icon" aria-label="Close without saving">✕</button></header>
    <div class="org-content">
      <div class="inv-fields"><label>Attach photos to<select id="photo-location"></select></label></div>
      <div id="location-gallery"></div>
      <div class="inv-fields" hidden><label>Suggest items for<select id="photo-destination"></select></label></div>
      <button class="secondary" id="photo-review">Photo assistant</button>
      <p>Photos stay in this browser unless you share them with an agent or include them in a backup.</p>
    </div>
    <footer><p role="status"></p><button class="secondary">Cancel</button><button class="pine">Save changes</button></footer>`;
  const location = dialog.querySelector<HTMLSelectElement>("#photo-location")!;
  const destination = dialog.querySelector<HTMLSelectElement>("#photo-destination")!;
  const gallery = dialog.querySelector<HTMLElement>("#location-gallery")!;
  const review = dialog.querySelector<HTMLButtonElement>("#photo-review")!;
  const status = dialog.querySelector("footer p")!;
  const [close, cancel, apply] = dialog.querySelectorAll<HTMLButtonElement>("header button, footer button");
  const locations: Location[] = [];
  const pieces = new Map(draft.furniture.map(piece => [piece.id, piece]));
  const choices = furnitureChoices(draft);
  function group(label: string) {
    const group = document.createElement("optgroup");
    group.label = label;
    location.append(group);
    return group;
  }
  function option(group: HTMLOptGroupElement, label: string, place: Location, selected = false) {
    const index = locations.push(place) - 1;
    group.append(new Option(label, String(index), false, selected));
  }
  if (draft.rooms.length) {
    const rooms = group("Rooms");
    for (const room of draft.rooms) option(rooms, room.name, { label: room.name, room }, selection.roomId === room.id);
  }
  for (const [room, entries] of choices) {
    const furniture = group(room);
    for (const { id, label } of entries) {
      const piece = pieces.get(id)!;
      const path = room + " › " + label;
      option(furniture, label, { label: path, piece }, selection.pieceId === id);
      for (const space of piece.compartments ?? []) {
        option(furniture, label + " › " + space.label, { label: path + " › " + space.label, piece, space });
      }
    }
  }

  let unmount: (() => void) | undefined;
  let closeAssistant: (() => void) | undefined;
  let dirty = false;
  let additions = 0;
  function show() {
    unmount?.();
    const place = locations[location.selectedIndex];
    const room = "room" in place ? place.room : undefined;
    const space = "space" in place ? place.space : undefined;
    const owner = "piece" in place ? space ?? place.piece : place.room;
    destination.replaceChildren(new Option("View room photos only", ""));
    if (room) {
      for (const { id, label } of choices.get(room.name) ?? []) {
        const piece = pieces.get(id)!;
        if (furnitureRoom(draft, piece) === room && furnitureSurface(piece).supportsTop) {
          destination.add(new Option(label, id));
        }
      }
    }
    destination.closest<HTMLElement>(".inv-fields")!.hidden = destination.length < 2;
    function update(busy = false) {
      location.disabled = destination.disabled = busy;
      apply.disabled = busy || !dirty;
      review.disabled = busy || !owner.photoIds?.length;
      status.textContent = additions ? `${additions} item${additions === 1 ? "" : "s"} in draft` : "";
    }
    unmount = mountPhotos(gallery, {
      mapId: draft.id, photoIds: owner.photoIds ?? [], onUpload: id => added.add(id),
      onChange(ids) { owner.photoIds = ids; dirty = true; update(); },
      onBusyChange: update,
    });
    update();
    review.onclick = () => {
      const target = "piece" in place ? place.piece : pieces.get(destination.value);
      closeAssistant = openPhotoAssistant(dialog, draft.id, target, units, items => {
        if (!target) return;
        const existing = target.belongings ??= [];
        existing.push(...items);
        additions += items.length;
        dirty = true;
        update();
      }, { label: place.label, photoIds: owner.photoIds ?? [], space }, false);
    };
  }
  function cleanup() {
    if (!dialog.isConnected) return;
    dialog.onclose = null;
    closeAssistant?.();
    unmount?.();
    dialog.close();
    dialog.remove();
    if (added.size) void deletePhotos(draft.id, [...added]).catch(error => console.warn("Photo cleanup failed", error));
  }
  location.onchange = show;
  close.onclick = cancel.onclick = cleanup;
  dialog.onclose = cleanup;
  apply.onclick = () => {
    for (const id of attachmentIds(draft).photos) added.delete(id);
    save(draft);
    cleanup();
  };
  document.body.append(dialog);
  show();
  dialog.showModal();
  return cleanup;
}
