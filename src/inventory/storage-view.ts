import { furnitureLabel, onSurface } from "../maps/belongings.ts";
import type { Belonging, Compartment, MapFurnitureItem } from "../maps/schema.ts";
import { formatLength, type UnitSystem } from "../maps/units.ts";
import { storageOpening } from "./compartments.ts";
import "./storage-view.css";

export function openStorageView(
  parent: HTMLElement, mapId: string, piece: MapFurnitureItem, initial: Compartment, units: UnitSystem,
  proposed?: Belonging[],
) {
  const dialog = document.createElement("dialog");
  dialog.className = "storage-view";
  dialog.setAttribute("aria-label", "Inside " + furnitureLabel(piece));
  dialog.innerHTML = `
    <header>
      <div><small></small><select aria-label="View storage space"></select></div>
      <button class="secondary" id="storage-reset">Reset view</button>
      <button class="icon" aria-label="Close 3D storage">✕</button>
    </header>
    <div class="storage-scene"><canvas aria-label="3D storage interior"></canvas><p role="status">Loading 3D…</p></div>
    <footer><div><strong></strong><p>Drag to orbit · Scroll or pinch to zoom</p></div>
      ${proposed ? '<div role="group" aria-label="Compare storage"><button aria-pressed="true">Current</button><button aria-pressed="false">Proposed</button></div>' : ""}
    </footer>`;
  const select = dialog.querySelector("select")!;
  const status = dialog.querySelector<HTMLElement>('[role="status"]')!;
  const reset = dialog.querySelector<HTMLButtonElement>("#storage-reset")!;
  const choices = dialog.querySelectorAll<HTMLButtonElement>("footer button");
  const spaces = piece.compartments!;
  for (const space of spaces) select.add(new Option(space.label, space.id));
  select.value = initial.id;
  let scene: ReturnType<typeof import("../custom-viewer/storage-scene.ts").mountStorageScene> | undefined;
  let space = initial;
  let after = false;
  function show() {
    const source = after ? proposed! : piece.belongings ?? [];
    const count = source.filter(item => onSurface(item, space.id)).length;
    const size = [space.width, space.depth, space.height].map(n => formatLength(n, units)).join(" × ");
    dialog.querySelector("small")!.textContent = furnitureLabel(piece) + (storageOpening(space) === "front" ? " · Closet / shelf" : " · Drawer");
    dialog.querySelector("strong")!.textContent = `${count} item${count === 1 ? "" : "s"} · ${size}`;
    choices.forEach((button, index) => button.setAttribute("aria-pressed", String(after === (index === 1))));
    scene?.show(space, after);
  }
  function close() {
    dialog.onclose = null;
    dialog.close();
    scene?.dispose();
    scene = undefined;
    dialog.remove();
  }
  dialog.onclose = close;
  dialog.onkeydown = event => event.stopPropagation();
  dialog.querySelector<HTMLButtonElement>(".icon")!.onclick = close;
  select.onchange = () => {
    space = spaces[select.selectedIndex];
    show();
  };
  choices.forEach((button, index) => button.onclick = () => {
    after = index === 1;
    show();
  });
  reset.onclick = () => scene?.reset();
  parent.append(dialog);
  dialog.showModal();
  show();
  void import("../custom-viewer/storage-scene.ts").then(({ mountStorageScene }) => {
    if (!dialog.open || !dialog.isConnected) return;
    scene = mountStorageScene(dialog.querySelector("canvas")!, mapId, piece, proposed, message => {
      status.hidden = !message;
      status.textContent = message;
    });
    show();
  }).catch(error => {
    console.warn("Could not display storage", error);
    status.hidden = false;
    status.textContent = "3D is unavailable. You can still arrange items in the inventory.";
  });
  return close;
}
