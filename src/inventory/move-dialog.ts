import { furnitureLabel, furnitureSurface, onSurface } from "../maps/belongings.ts";
import type { ApartmentMap, Belonging, MapFurnitureItem } from "../maps/schema.ts";
import { formatLength, type UnitSystem } from "../maps/units.ts";
import { positionFootprint } from "./organizer.ts";
import { furnitureChoices, placeTransfer, type Destination } from "./transfers.ts";

export function fillFurnitureMenu(menu: HTMLSelectElement, map: ApartmentMap, exclude?: string) {
  for (const [room, pieces] of furnitureChoices(map)) {
    const group = document.createElement("optgroup");
    group.label = room;
    for (const { id, label } of pieces) {
      if (id !== exclude) group.append(new Option(label, id));
    }
    if (group.children.length) menu.append(group);
  }
}

export function openMoveDialog(
  parent: HTMLDialogElement, map: ApartmentMap, source: MapFurnitureItem, item: Belonging, units: UnitSystem,
  move: (targetId: string, destination: Destination) => void,
) {
  const dialog = document.createElement("dialog");
  dialog.className = "inventory org-overview inv-transfer";
  dialog.setAttribute("aria-label", "Move belonging");
  dialog.innerHTML = `
    <header><div><p></p><h2></h2></div><button class="icon" aria-label="Close move">✕</button></header>
    <div class="org-content">
      <div class="inv-fields"><label>Furniture by room<select id="move-piece"></select></label></div>
      <div class="inv-fields"><label>Location<select id="move-location"></select></label></div>
      <div class="inv-stage"><div class="inv-board" aria-hidden="true"></div></div>
      <p role="status"></p>
    </div>
    <footer><button class="secondary">Cancel</button><button class="pine">Move to draft</button></footer>`;
  dialog.querySelector("header p")!.textContent = "From " + furnitureLabel(source);
  dialog.querySelector("h2")!.textContent = "Move " + item.label;
  const furniture = dialog.querySelector<HTMLSelectElement>("#move-piece")!;
  const location = dialog.querySelector<HTMLSelectElement>("#move-location")!;
  const stage = dialog.querySelector<HTMLElement>(".inv-stage")!;
  const board = dialog.querySelector<HTMLElement>(".inv-board")!;
  const status = dialog.querySelector<HTMLElement>('[role="status"]')!;
  const confirm = dialog.querySelector<HTMLButtonElement>(".pine")!;
  const target = () => map.furniture.find(piece => piece.id === furniture.value)!;
  function destination(): Destination {
    if (location.value === "top") return { location: "top" };
    if (location.value === "inside") return { location: "inside" };
    return { location: "inside", compartmentId: location.value.slice(6) };
  }
  function preview() {
    const piece = target();
    const dest = destination();
    const room = furniture.selectedOptions[0].closest("optgroup")!.label;
    board.replaceChildren();
    stage.hidden = true;
    try {
      const moved = placeTransfer(item, piece, dest);
      confirm.disabled = false;
      status.className = "";
      if (dest.location === "inside" && !dest.compartmentId) {
        status.textContent = `${room} · Stored inside without a measured position. Hidden in 3D.`;
        return;
      }
      const space = piece.compartments?.find(s => s.id === moved.compartmentId);
      const surface = furnitureSurface(piece);
      const { width, depth } = space ?? surface;
      stage.hidden = false;
      board.style.setProperty("--aspect", String(width / depth));
      board.style.borderRadius = !space && surface.round ? "50%" : "";
      for (const entry of [...(piece.belongings ?? []), moved]) {
        if (!onSurface(entry, moved.compartmentId)) continue;
        const shape = document.createElement("span");
        shape.className = "inv-object inv-" + entry.kind;
        shape.style.backgroundColor = entry.color;
        shape.title = entry.label;
        if (entry === moved) shape.classList.add("incoming");
        positionFootprint(shape, entry, width, depth);
        board.append(shape);
      }
      const size = [width, depth, ...(space ? [space.height] : [])].map(n => formatLength(n, units)).join(" × ");
      status.textContent = `${room} · ${size}. Adjust the highlighted item after moving it.`;
    } catch (error) {
      status.className = "inv-warning";
      status.textContent = error instanceof Error ? error.message : "Could not place this item.";
      confirm.disabled = true;
    }
  }
  function showLocations() {
    const piece = target();
    location.replaceChildren();
    if (furnitureSurface(piece).supportsTop) location.add(new Option("On top", "top"));
    for (const space of piece.compartments ?? []) location.add(new Option(space.label, "space:" + space.id));
    location.add(new Option("Inside (unassigned)", "inside"));
    preview();
  }
  fillFurnitureMenu(furniture, map, source.id);
  furniture.onchange = showLocations;
  location.onchange = preview;
  showLocations();
  dialog.querySelector<HTMLButtonElement>(".icon")!.onclick =
    dialog.querySelector<HTMLButtonElement>(".secondary")!.onclick = () => dialog.close();
  confirm.onclick = () => {
    dialog.close();
    move(furniture.value, destination());
  };
  dialog.onclose = () => dialog.remove();
  parent.append(dialog);
  dialog.showModal();
}
