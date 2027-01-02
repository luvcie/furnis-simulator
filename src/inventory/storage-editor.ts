import { createId, MAX_COMPARTMENTS, normalizeCompartmentLabel, type Compartment, type MapFurnitureItem } from "../maps/schema.ts";
import { parseLength, type UnitSystem } from "../maps/units.ts";
import { storageOpening, formatVolume, removeCompartment, storageUsage } from "./compartments.ts";

export function mountStorage(
  dialog: HTMLDialogElement, piece: MapFurnitureItem, units: UnitSystem, onChange: (spaceId?: string) => void,
) {
  const panel = dialog.querySelector<HTMLElement>(".inv-storage")!;
  const add = panel.querySelector("button")!;
  const list = panel.querySelector(".inv-spaces")!;
  const unit = units === "metric" ? "cm" : "in";
  const axes = ["width", "depth", "height"] as const;

  function edit(space?: Compartment) {
    const modal = document.createElement("dialog");
    modal.className = "inventory org-overview";
    modal.setAttribute("aria-label", "Storage space");
    modal.innerHTML = `
      <header><h2>${space ? "Edit" : "Add"} storage</h2><button class="icon" aria-label="Close storage">✕</button></header>
      <form class="org-content" id="space-form">
        <p>Measure the clear space inside. Add each closet shelf as a separate level.</p>
        <div class="inv-fields"><label>Name<input name="label" placeholder="Left drawer" maxlength="80" required autofocus></label>
          <label>Type<select name="opening"><option value="top">Drawer</option><option value="front">Closet / shelf</option></select></label></div>
        <div class="inv-fields">${axes.map(axis => `<label>${axis[0].toUpperCase() + axis.slice(1)} (${unit})<input name="${axis}" inputmode="decimal" required></label>`).join("")}</div>
        <p role="alert"></p>
        ${space ? '<p>Removing this space moves its items to Inside and keeps its photos with the furniture.</p>' : ""}
      </form>
      <footer>${space ? '<button class="danger">Remove space</button>' : ""}
        <button class="secondary">Cancel</button><button class="pine" form="space-form">${space ? "Update" : "Add"} space</button></footer>`;
    const form = modal.querySelector("form")!;
    const field = (key: string) => form.elements.namedItem(key) as HTMLInputElement;
    const alert = form.querySelector('[role="alert"]')!;
    const display = (meters: number) => String(Number((meters / (units === "metric" ? 0.01 : 0.0254)).toFixed(3)));
    if (space) {
      field("label").value = space.label;
      field("opening").value = storageOpening(space);
      for (const axis of axes) field(axis).value = display(space[axis]);
      modal.querySelector<HTMLButtonElement>(".danger")!.onclick = () => {
        removeCompartment(piece, space.id);
        onChange();
        modal.close();
      };
    }
    form.onsubmit = event => {
      event.preventDefault();
      const label = normalizeCompartmentLabel(field("label").value, piece.compartments, space);
      if (!label) {
        alert.textContent = "Give this space a unique name.";
        field("label").focus();
        return;
      }
      const next: Compartment = { opening: field("opening").value === "front" ? "front" : "top", id: space?.id ?? createId("space"), label, width: 0, depth: 0, height: 0 };
      for (const axis of axes) {
        const raw = field(axis).value.trim();
        const value = space && raw === display(space[axis]) ? space[axis] :
          parseLength(/^[\d.,]+$/.test(raw) ? raw + unit : raw, units);
        if (value === null || value < 0.001 || value > 10) {
          alert.textContent = "Enter a length between 1 mm and 10 m.";
          field(axis).focus();
          return;
        }
        next[axis] = value;
      }
      if (space) Object.assign(space, next);
      else (piece.compartments ??= []).push(next);
      onChange(next.id);
      modal.close();
    };
    modal.querySelector<HTMLButtonElement>(".icon")!.onclick =
      modal.querySelector<HTMLButtonElement>(".secondary")!.onclick = () => modal.close();
    modal.onclose = () => modal.remove();
    dialog.append(modal);
    modal.showModal();
  }

  add.onclick = () => edit();
  return function refreshStorage() {
    add.disabled = (piece.compartments?.length ?? 0) >= MAX_COMPARTMENTS;
    list.replaceChildren();
    for (const [index, space] of storageUsage(piece).entries()) {
      const row = document.createElement("button");
      row.className = "org-piece";
      row.innerHTML = `<span><strong></strong><small></small></span><span>Edit ›</span>`;
      row.querySelector("strong")!.textContent = space.label;
      const detail = row.querySelector("small")!;
      const volume = (liters: number) => formatVolume(liters, units);
      const warning = [space.overCapacity && "Over capacity", space.oversized && "Check item dimensions"].filter(Boolean);
      detail.textContent = [`${space.count} item${space.count === 1 ? "" : "s"}`,
        `~${volume(space.freeLiters)} free of ${volume(space.capacityLiters)}`, ...warning].join(" · ");
      if (warning.length) detail.className = "inv-warning";
      row.onclick = () => edit(piece.compartments![index]);
      list.append(row);
    }
  };
}
