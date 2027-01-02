import { createLayoutPreview } from "../custom-viewer/layout-preview.ts";
import { downloadJson } from "../map-editor/export.ts";
import { furnitureLabel, furnitureSurface } from "../maps/belongings.ts";
import { formatVolume, inventoryIndex, locationLabel, storageUsage } from "./compartments.ts";
import type { ApartmentMap, Belonging, MapFurnitureItem } from "../maps/schema.ts";
import { formatArea, formatLength, type UnitSystem } from "../maps/units.ts";
import { analyzeApartment, analyzePiece, clearFront, reviewLayout } from "./organization.ts";
import { MAX_TRANSFER_BYTES, reviewTransfers } from "./transfers.ts";
import { openStorageView } from "./storage-view.ts";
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

export function openClutterReview(map: ApartmentMap, units: UnitSystem, open: (piece: MapFurnitureItem, itemId?: string, proposal?: ApartmentMap) => void) {
  const { pieces, onTop, inside, area, coverage } = analyzeApartment(map.furniture);
  const index = inventoryIndex(map);
  const byPiece = new Map(map.furniture.filter(piece => piece.compartments?.length)
    .map(piece => [piece, storageUsage(piece)]));
  const spaces = [...byPiece.values()].flat();
  const free = spaces.reduce((total, space) => total + space.freeLiters, 0);
  const assigned = spaces.reduce((total, space) => total + space.count, 0);
  const warnings = spaces.filter(space => space.overCapacity || space.oversized).length;
  const { dialog, body } = createReview("Clutter overview", "Apartment inventory");
  dialog.classList.add("org-overview");
  body.innerHTML = `<div class="inv-fields"><label>Find belongings
      <input type="search" maxlength="160" placeholder="Item, drawer, furniture or room" autofocus></label></div>
    <div class="org-totals"><strong>${onTop} on top · ${inside} inside</strong>
    <p>${area ? `About ${percent(coverage)} of ${formatArea(area, units)} covered across furniture with recorded belongings.` : inside ? "All recorded items are stored inside." : "No belongings recorded yet."}</p>
    ${spaces.length ? `<p>~${formatVolume(free, units)} free across ${spaces.length} measured space${spaces.length === 1 ? "" : "s"} · ${inside - assigned} inside without a specific space</p>` : ""}
    ${warnings ? `<p class="inv-warning">Check measurements in ${warnings} storage space${warnings === 1 ? "" : "s"}.</p>` : ""}
    </div>
    <details class="org-transfers" ${map.furniture.length < 2 ? "hidden" : ""}>
      <summary>Review moves between rooms</summary>
      <p>Use an apartment export with Furnis MCP and ask for propose_transfers. Leave photos and models out of the export unless you want to share them.</p>
      <button class="secondary" id="org-import-moves">Import moves</button>
      <input hidden type="file" accept=".json,application/json" aria-label="Apartment moves">
      <p role="alert"></p>
      <ol></ol>
      <button hidden class="pine" id="org-review-moves">Open draft</button>
    </details>
    <h3 role="status"></h3><div class="org-results"></div>`;
  const search = body.querySelector("input")!;
  const heading = body.querySelector("h3")!;
  const totals = body.querySelector<HTMLElement>(".org-totals")!;
  const results = body.querySelector(".org-results")!;
  const transfers = body.querySelector<HTMLDetailsElement>(".org-transfers")!;
  const upload = transfers.querySelector<HTMLButtonElement>("#org-import-moves")!;
  const fileInput = transfers.querySelector("input")!;
  const warning = transfers.querySelector('[role="alert"]')!;
  const list = transfers.querySelector("ol")!;
  const review = transfers.querySelector<HTMLButtonElement>("#org-review-moves")!;
  upload.onclick = () => fileInput.click();
  fileInput.onchange = async () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file || upload.disabled) return;
    upload.disabled = true;
    review.hidden = true;
    review.onclick = null;
    list.replaceChildren();
    warning.textContent = "";
    try {
      if (file.size > MAX_TRANSFER_BYTES) throw new Error("Choose a moves file up to 4 MiB.");
      const text = await file.text();
      if (!dialog.open || !dialog.isConnected) return;
      const proposal = reviewTransfers(map, JSON.parse(text));
      for (const { moved, from, to, reason } of proposal.changes) {
        const row = document.createElement("li");
        const label = document.createElement("strong");
        label.textContent = moved.label;
        const path = document.createElement("p");
        path.textContent = `${from} → ${to}`;
        row.append(label, path, reason);
        list.append(row);
      }
      review.hidden = false;
      review.textContent = `Open draft with ${proposal.changes.length} move${proposal.changes.length === 1 ? "" : "s"}`;
      review.onclick = () => {
        const { target, moved } = proposal.changes[0];
        dialog.close();
        open(target, moved.id, proposal.map);
      };
    } catch (error) {
      warning.textContent = error instanceof SyntaxError ? "Choose a valid .moves.json file." :
        error instanceof Error ? error.message : "Could not read the proposal.";
    } finally {
      upload.disabled = false;
    }
  };
  function addResult(piece: MapFurnitureItem, label: string, detail: string, stat: string, itemId?: string) {
    const row = document.createElement("button");
    row.className = "org-piece";
    row.innerHTML = "<span><strong></strong><small></small></span><span></span>";
    row.querySelector("strong")!.textContent = label;
    row.querySelector("small")!.textContent = detail;
    row.lastElementChild!.textContent = stat + " ›";
    row.onclick = () => {
      dialog.close();
      open(piece, itemId);
    };
    results.append(row);
  }
  function showResults() {
    const query = search.value.toLowerCase().trim();
    totals.hidden = !!query;
    results.replaceChildren();
    if (!query) {
      heading.textContent = "Choose a piece to open its inventory";
      for (const { piece, area, coverage, overlaps, onTop, inside } of pieces) {
        const storage = byPiece.get(piece) ?? [];
        const warning = storage.some(space => space.oversized || space.overCapacity);
        const available = storage.reduce((total, space) => total + space.freeLiters, 0);
        const detail = `${onTop} on top · ${inside} inside` +
          (overlaps ? ` · ${overlaps} overlapping pair${overlaps === 1 ? "" : "s"}` : "") +
          (warning ? " · Check storage" : storage.length ? ` · ~${formatVolume(available, units)} free` : "");
        addResult(piece, furnitureLabel(piece), detail, area ? percent(coverage) + " covered" : "Stored");
      }
      for (const [piece, storage] of byPiece) {
        if (piece.belongings?.length) continue;
        const available = storage.reduce((total, space) => total + space.freeLiters, 0);
        addResult(piece, furnitureLabel(piece), "Empty storage", formatVolume(available, units) + " free");
      }
      return;
    }
    const terms = query.split(/\s+/);
    const matches = index.filter(entry => terms.every(term => entry.text.includes(term)));
    heading.textContent = matches.length ? `${matches.length} matching item${matches.length === 1 ? "" : "s"}` : "No matching belongings";
    let offset = 0;
    const more = document.createElement("button");
    more.className = "secondary";
    more.textContent = "Show more";
    function nextPage() {
      more.remove();
      for (const { piece, item, where } of matches.slice(offset, offset + 50)) {
        addResult(piece, item.label, where, "Open", item.id);
      }
      offset += 50;
      if (offset < matches.length) results.append(more);
    }
    more.onclick = nextPage;
    nextPage();
  }
  search.oninput = showResults;
  showResults();
  document.body.append(dialog);
  dialog.showModal();
  return () => dialog.remove();
}

export function openOrganizer(
  parent: HTMLDialogElement, map: ApartmentMap, piece: MapFurnitureItem, units: UnitSystem,
  apply: (items: Belonging[]) => void,
) {
  const mapId = map.id;
  const { width, depth, round, supportsTop } = furnitureSurface(piece);
  const original = piece.belongings ?? [];
  const current = analyzePiece(piece);
  const itemNumbers = new Map(original.map((item, index) => [item.id, index + 1]));
  const { dialog, body } = createReview("Organize", furnitureLabel(piece));
  body.innerHTML = `
    <div class="org-comparison"><section></section><section></section></div>
    <button class="secondary" id="org-preview" hidden>Compare in 3D</button>
    <button class="secondary" id="org-storage" hidden>Compare storage in 3D</button>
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
  const [download, upload] = body.querySelectorAll<HTMLButtonElement>(".org-actions button");
  const previewButton = body.querySelector<HTMLButtonElement>("#org-preview")!;
  const storageButton = body.querySelector<HTMLButtonElement>("#org-storage")!;
  const [before, after] = body.querySelectorAll("section");
  const plan = body.querySelector<HTMLElement>(".org-plan")!;
  const alert = body.querySelector('[role="alert"]')!;
  const input = body.querySelector("input")!;
  let proposal: Belonging[] | undefined;

  function compare(section: HTMLElement, title: string, items: Belonging[], stats: typeof current) {
    if (!supportsTop) {
      section.innerHTML = `<h3>${title}</h3>`;
      const spaces = storageUsage(piece, items);
      for (const space of spaces) {
        const row = document.createElement("p");
        row.textContent = `${space.label} · ${space.count} stored · ~${formatVolume(space.freeLiters, units)} free`;
        section.append(row);
      }
      const general = document.createElement("p");
      general.textContent = `Inside · ${stats.inside - spaces.reduce((total, space) => total + space.count, 0)} unassigned`;
      section.append(general);
      return;
    }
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
      return item.location !== old.location || item.compartmentId !== old.compartmentId || item.x !== old.x || item.z !== old.z || item.angle !== old.angle;
    });
    const useful = stats && !stats.overlaps && changed?.length &&
      (reasons || stats.front > current.front + 0.001 || current.overlaps > 0);
    proposal = useful ? items : undefined;
    accept.disabled = !proposal;
    previewButton.hidden = !proposal || !changed?.some(item => {
      const old = original[itemNumbers.get(item.id)! - 1];
      return item.location === "top" || old.location === "top";
    });
    const firstSpace = changed?.find(item => item.compartmentId)?.compartmentId ??
      changed?.map(item => original[itemNumbers.get(item.id)! - 1]).find(item => item.compartmentId)?.compartmentId;
    storageButton.hidden = !proposal || !firstSpace;
    storageButton.onclick = () => {
      const space = piece.compartments?.find(space => space.id === firstSpace);
      if (space && proposal) closePreview = openStorageView(dialog, mapId, piece, space, units, proposal);
    };
    reset.hidden = !supportsTop || !reasons;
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
        const where = item.location === "inside" ? locationLabel(piece, item) :
          `${item.z < -depth / 6 ? "Back" : item.z > depth / 6 ? "Front" : "Middle"} ${item.x < -width / 6 ? "left" : item.x > width / 6 ? "right" : "center"}`;
        const rotation = item.angle !== original[index - 1].angle ? ` · ${Math.round(item.angle * 180 / Math.PI)}°` : "";
        row.append(label, ` → ${where}${rotation}`, reasons ? ` · ${reasons.get(item.id)}` : "");
        plan.append(row);
      }
    } else {
      plan.textContent = reasons ? "This proposal matches your current layout." :
        !supportsTop ? "Import an agent layout to compare storage assignments." :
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
  const local = supportsTop ? clearFront(piece) : undefined;
  show(local);
  reset.onclick = () => show(local);
  cancel.onclick = () => dialog.close();
  accept.onclick = () => {
    if (!proposal) return;
    apply(proposal);
    dialog.close();
  };
  let closePreview: (() => void) | undefined;
  previewButton.onclick = async () => {
    if (!proposal || dialog.querySelector("dialog[open]")) return;
    const comparison = createLayoutPreview(map, piece, proposal);
    const modal = document.createElement("dialog");
    modal.className = "layout-preview";
    modal.setAttribute("aria-label", "Compare layouts in 3D");
    modal.innerHTML = '<button class="secondary">Cancel loading 3D preview</button>';
    let dispose: (() => void) | undefined;
    function close() {
      modal.onclose = null;
      modal.close();
      dispose?.();
      modal.remove();
      closePreview = undefined;
    }
    closePreview = close;
    modal.querySelector("button")!.onclick = close;
    modal.onclose = close;
    dialog.append(modal);
    modal.showModal();
    try {
      const { mountLayoutPreview } = await import("../custom-viewer/custom-viewer.ts");
      if (!modal.open || !modal.isConnected) return;
      dispose = mountLayoutPreview(modal, comparison, close).dispose;
      modal.querySelector("canvas")!.focus();
    } catch (error) {
      if (!modal.open) return;
      close();
      console.warn("Could not start layout preview", error);
      alert.textContent = "3D preview is unavailable. You can still compare and apply the layout here.";
    }
  };
  download.onclick = () => {
    const snapshot = agentSnapshot(mapId, piece);
    const reference = snapshot.furniture[0];
    delete reference.photoIds;
    for (const space of reference.compartments ?? []) delete space.photoIds;
    for (const item of reference.belongings ?? []) delete item.photoIds;
    downloadJson(new Blob([JSON.stringify(snapshot)], { type: "application/json" }), "furnis-layout-reference.json");
  };
  upload.onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files?.[0];
    input.value = "";
    if (!file || upload.disabled) return;
    storageButton.hidden = previewButton.hidden = true;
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
      reset.hidden = !supportsTop;
      alert.textContent = error instanceof SyntaxError ? "Invalid JSON. Choose a .layout.json file." :
        error instanceof Error ? error.message : "Could not read the layout.";
    } finally {
      upload.disabled = reset.disabled = false;
    }
  };
  parent.append(dialog);
  dialog.showModal();
  function cleanup() {
    closePreview?.();
    dialog.remove();
  }
  dialog.onclose = cleanup;
  return cleanup;
}
