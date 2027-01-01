import { downloadJson } from "../map-editor/export.ts";
import { furnitureLabel, furnitureSurface } from "../maps/belongings.ts";
import type { Belonging, MapFurnitureItem } from "../maps/schema.ts";
import { formatArea, formatLength, type UnitSystem } from "../maps/units.ts";
import { analyzeApartment, analyzePiece, clearFront, reviewLayout } from "./organization.ts";
import { agentSnapshot } from "./suggestions.ts";

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;

export function positionFootprint(shape: HTMLElement, item: Belonging, width: number, depth: number) {
  shape.style.left = `${(0.5 + item.x / width) * 100}%`;
  shape.style.top = `${(0.5 + item.z / depth) * 100}%`;
  shape.style.width = `${item.width / width * 100}%`;
  shape.style.height = `${item.depth / depth * 100}%`;
  shape.style.transform = `translate(-50%, -50%) rotate(${-item.angle}rad)`;
}

function createReview(title: string, subtitle: string) {
  const dialog = document.createElement("dialog");
  dialog.className = "inventory organizer";
  dialog.setAttribute("aria-label", title);
  dialog.innerHTML = `
    <header><div><p></p><h2></h2></div><button class="icon" aria-label="Close review">✕</button></header>
    <div class="org-content"></div>`;
  dialog.querySelector("h2")!.textContent = title;
  dialog.querySelector("p")!.textContent = subtitle;
  dialog.querySelector("button")!.onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  dialog.onkeydown = event => event.stopPropagation();
  return { dialog, body: dialog.querySelector<HTMLElement>(".org-content")! };
}

export function openClutterReview(furniture: MapFurnitureItem[], units: UnitSystem, open: (piece: MapFurnitureItem) => void) {
  const { pieces, onTop, inside, area, coverage } = analyzeApartment(furniture);
  const { dialog, body } = createReview("Clutter overview", "Apartment inventory");
  dialog.classList.add("org-overview");
  body.innerHTML = `<strong>${onTop} on top · ${inside} inside</strong>
    <p>${area ? `About ${percent(coverage)} of ${formatArea(area, units)} covered across furniture with recorded belongings.` : "All recorded items are stored inside."}</p>
    <h3>Choose a piece to open its inventory</h3>`;
  for (const { piece, area, coverage, overlaps, onTop, inside } of pieces) {
    const row = document.createElement("button");
    row.className = "org-piece";
    row.innerHTML = `<span><strong></strong><small>${onTop} on top · ${inside} inside${overlaps ? ` · ${overlaps} overlapping pair${overlaps === 1 ? "" : "s"}` : ""}</small></span>
      <span>${area ? percent(coverage) + " covered" : "Stored"} ›</span>`;
    row.querySelector("strong")!.textContent = furnitureLabel(piece);
    row.onclick = () => {
      dialog.close();
      open(piece);
    };
    body.append(row);
  }
  document.body.append(dialog);
  dialog.showModal();
  return () => dialog.remove();
}

export function openOrganizer(
  parent: HTMLDialogElement, mapId: string, piece: MapFurnitureItem, units: UnitSystem,
  apply: (items: Belonging[]) => void,
) {
  const { width, depth, round } = furnitureSurface(piece);
  const original = piece.belongings ?? [];
  const current = analyzePiece(piece);
  const itemNumbers = new Map(original.map((item, index) => [item.id, index + 1]));
  const { dialog, body } = createReview("Organize", furnitureLabel(piece));
  body.innerHTML = `
    <div class="org-comparison"><section></section><section></section></div>
    <div class="org-plan" aria-live="polite"></div>
    <details><summary>Compare an agent’s layout</summary>
      <p>Export just this piece and its inventory without photos or models. Connect the file to Furnis MCP and ask your agent to use propose_layout. Your agent may share this data with its provider.</p>
      <div class="org-actions"><button class="secondary">Export for agent</button>
        <button class="secondary">Import layout</button>
        <input hidden type="file" accept=".json,application/json" aria-label="Layout file"></div>
    </details>
    <p role="alert"></p>`;
  const footer = document.createElement("footer");
  footer.innerHTML = `<button class="secondary" hidden>Local suggestion</button>
    <button class="secondary">Cancel</button><button class="pine" disabled>Apply to draft</button>`;
  dialog.append(footer);
  const [reset, cancel, accept] = footer.querySelectorAll("button");
  const [download, upload] = body.querySelectorAll("button");
  const [before, after] = body.querySelectorAll("section");
  const plan = body.querySelector<HTMLElement>(".org-plan")!;
  const alert = body.querySelector('[role="alert"]')!;
  const input = body.querySelector("input")!;
  let proposal: Belonging[] | undefined;

  function compare(section: HTMLElement, title: string, items: Belonging[], stats: typeof current) {
    section.innerHTML = `<h3>${title}</h3><div class="inv-stage"><div class="inv-board"></div></div>
      <strong>${formatLength(stats.front, units)} clear at the front</strong>
      <p>~${percent(stats.coverage)} covered · ${stats.inside} inside${stats.overlaps ? ` · ${stats.overlaps} overlapping pair${stats.overlaps === 1 ? "" : "s"}` : ""}</p>`;
    const board = section.querySelector<HTMLElement>(".inv-board")!;
    board.style.setProperty("--aspect", String(width / depth));
    board.style.setProperty("--clear", percent(stats.front / depth));
    if (round) board.style.borderRadius = "50%";
    for (const item of items) {
      if (item.location !== "top") continue;
      const shape = document.createElement("span");
      shape.className = `inv-object inv-${item.kind}`;
      shape.title = `${itemNumbers.get(item.id)}. ${item.label}`;
      // Keep crowded surfaces legible. The move list and hover labels always carry the numbers.
      if (items.length <= 12) {
        const marker = document.createElement("b");
        marker.textContent = String(itemNumbers.get(item.id));
        marker.style.transform = `rotate(${item.angle}rad)`;
        shape.append(marker);
      }
      shape.style.backgroundColor = item.color;
      positionFootprint(shape, item, width, depth);
      board.append(shape);
    }
  }

  function show(items: Belonging[] | undefined, reasons?: Map<string, string>) {
    const stats = items && analyzePiece(piece, items);
    const changed = items?.filter((item, index) => {
      const old = original[index];
      return item.location !== old.location || item.x !== old.x || item.z !== old.z || item.angle !== old.angle;
    });
    const useful = stats && !stats.overlaps && changed?.length &&
      (reasons || stats.front > current.front + 0.001 || current.overlaps > 0);
    proposal = useful ? items : undefined;
    accept.disabled = !proposal;
    reset.hidden = !reasons;
    alert.textContent = "";
    plan.replaceChildren();
    after.hidden = !proposal;
    if (proposal && changed && stats) {
      compare(after, reasons ? "Agent proposal" : "Local suggestion", proposal, stats);
      const summary = document.createElement("h3");
      summary.textContent = reasons ? "Suggested moves" : "Group items along the back to clear the front.";
      plan.append(summary);
      for (const item of changed) {
        const row = document.createElement("p");
        const label = document.createElement("strong");
        const index = itemNumbers.get(item.id)!;
        label.textContent = `${index}. ${item.label}`;
        const where = item.location === "inside" ? "Inside" :
          `${item.z < -depth / 6 ? "Back" : item.z > depth / 6 ? "Front" : "Middle"} ${item.x < -width / 6 ? "left" : item.x > width / 6 ? "right" : "center"}`;
        const rotation = item.angle !== original[index - 1].angle ? ` · ${Math.round(item.angle * 180 / Math.PI)}°` : "";
        row.append(label, ` → ${where}${rotation}`, reasons ? ` · ${reasons.get(item.id)}` : "");
        plan.append(row);
      }
    } else {
      plan.textContent = reasons ? "This proposal matches your current layout." :
        !current.onTop ? "All items are inside. Place an item on top or import an agent layout." :
        items ? "The local layout would leave no more space at the front." :
        "These items don’t fit in neat rows. Try moving a less-used item inside, then review again.";
    }
    const names = new Set<string>();
    const repeated = original.find(item => {
      const name = item.label.trim().toLowerCase();
      if (names.has(name)) return true;
      names.add(name);
      return false;
    });
    if (repeated) {
      const note = document.createElement("p");
      note.textContent = `Several items are named “${repeated.label}”. Check for duplicate entries before deciding whether to keep or donate any extras.`;
      plan.append(note);
    }
  }

  compare(before, "Current", original, current);
  const local = clearFront(piece);
  show(local);
  reset.onclick = () => show(local);
  cancel.onclick = () => dialog.close();
  accept.onclick = () => {
    if (!proposal) return;
    apply(proposal);
    dialog.close();
  };
  download.onclick = () => {
    const snapshot = agentSnapshot(mapId, piece);
    const reference = snapshot.furniture[0];
    delete reference.photoIds;
    for (const item of reference.belongings ?? []) delete item.photoIds;
    downloadJson(new Blob([JSON.stringify(snapshot)], { type: "application/json" }), "furnis-layout-reference.json");
  };
  upload.onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files?.[0];
    input.value = "";
    if (!file || upload.disabled) return;
    upload.disabled = reset.disabled = accept.disabled = true;
    try {
      if (file.size > 512 * 1024) throw new Error("Choose a layout smaller than 512 KB.");
      const raw = JSON.parse(await file.text());
      if (!dialog.open) return;
      const result = reviewLayout(raw, mapId, piece);
      show(result.items, result.reasons);
      body.scrollTop = 0;
    } catch (error) {
      if (!dialog.open) return;
      proposal = undefined;
      plan.replaceChildren();
      after.hidden = true;
      reset.hidden = false;
      alert.textContent = error instanceof SyntaxError ? "Invalid JSON. Choose a .layout.json file." :
        error instanceof Error ? error.message : "Could not read the layout.";
    } finally {
      upload.disabled = reset.disabled = false;
    }
  };
  parent.append(dialog);
  dialog.showModal();
}
