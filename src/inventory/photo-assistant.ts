import { downloadJson } from "../map-editor/export.ts";
import { furnitureLabel, furnitureSurface, photoReferences } from "../maps/belongings.ts";
import { MAX_BELONGINGS_PER_PIECE, type Belonging, type MapFurnitureItem } from "../maps/schema.ts";
import type { UnitSystem } from "../maps/units.ts";
import { exportApartmentFile } from "../photos/backup.ts";
import { agentSnapshot, parseSuggestions, proposedBelongings, type Suggestion } from "./suggestions.ts";
import { mountLiveShare, type PhotoSource } from "../photos/live.ts";
import { mountScan } from "../photos/scan.ts";
import type { Detection } from "../photos/detection.ts";
import { reviewCandidates } from "./suggestion-review.ts";

export function openPhotoAssistant(
  parent: HTMLDialogElement,
  mapId: string,
  draft: MapFurnitureItem | undefined,
  units: UnitSystem,
  add: (items: Belonging[]) => void,
  source: PhotoSource,
  allowFiles = true,
) {
  const snapshot = allowFiles && draft ? agentSnapshot(mapId, draft) : undefined;
  const photoCount = snapshot ? new Set(photoReferences(snapshot).flatMap(entry => entry.photoIds!)).size : 0;
  const existing = draft?.belongings ?? [];

  const dialog = document.createElement("dialog");
  dialog.className = "photo-assistant";
  dialog.setAttribute("aria-labelledby", "assistant-title");
  dialog.innerHTML = `
    <header>
      <h2 id="assistant-title">Photo assistant</h2>
      <button class="icon" aria-label="Close photo assistant">✕</button>
    </header>
    <div class="assistant-body">
      <section id="assistant-scan" hidden></section>
      <section id="assistant-review" hidden>
        <h3>Review suggestions</h3>
        <p>Check shapes, colors and measurements. Uncertain matches and possible duplicates start unchecked.</p>
        <div class="suggestion-list"></div>
      </section>
      <section id="live-share"></section>
      <section id="assistant-files">
        <h3>Use files instead</h3>
        <p id="assistant-description"></p>
        <div class="inv-line">
          <button class="secondary" id="assistant-export">Export for agent</button>
          <button class="secondary" id="assistant-import">Import suggestions</button>
        </div>
        <input type="file" hidden accept=".json,application/json" aria-label="Suggestions file">
      </section>
    </div>
    <footer>
      <p role="status"></p>
      <button class="pine" id="assistant-add" disabled>Add selected</button>
    </footer>`;
  const find = <T extends HTMLElement = HTMLElement>(key: string) => dialog.querySelector<T>(key)!;
  const status = find('footer [role="status"]');
  const list = find(".suggestion-list");
  const input = find<HTMLInputElement>("input");
  const download = find<HTMLButtonElement>("#assistant-export");
  const apply = find<HTMLButtonElement>("#assistant-add");
  const name = draft ? furnitureLabel(draft) : "";
  find("#assistant-files").hidden = !snapshot;
  find("footer").hidden = !draft;
  find("#assistant-description").textContent = photoCount
    ? `Download a private file with ${name}, its measurements, storage, belongings and ${photoCount} photo${photoCount === 1 ? "" : "s"}. Other furniture, room layouts and 3D models stay out.`
    : `Add a photo of ${name} or one of its items in the inventory to enable export.`;
  download.disabled = !photoCount;
  download.onclick = async () => {
    if (!snapshot) return;
    download.disabled = true;
    try {
      const file = await exportApartmentFile(snapshot, true, false);
      if (!dialog.open) return;
      downloadJson(file, "furnis-reference.json");
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : "Could not export photos.";
    } finally {
      download.disabled = false;
    }
  };

  let review: ReturnType<typeof reviewCandidates> | undefined;
  function refresh() {
    const count = review?.checked().length ?? 0;
    const remaining = MAX_BELONGINGS_PER_PIECE - existing.length;
    apply.disabled = count === 0 || count > remaining;
    apply.textContent = count ? `Add selected (${count})` : "Add selected";
    status.textContent = count > remaining ? `Room for ${remaining} more items.` : "";
  }
  function reset() {
    review?.dispose();
    review = undefined;
    find("#assistant-review").hidden = true;
    refresh();
  }
  function show(items: Suggestion[], detections?: Detection[]) {
    reset();
    find("#assistant-review").hidden = false;
    review = reviewCandidates(list, items, existing, units, refresh, detections);
    refresh();
    list.querySelector("input")?.focus({ preventScroll: true });
    find("#assistant-review").scrollIntoView({ block: "start" });
  }

  find("#assistant-import").onclick = () => input.click();
  let importRevision = 0;
  input.onchange = async () => {
    const file = input.files?.[0];
    input.value = "";
    if (!file || !draft) return;
    const revision = ++importRevision;
    reset();
    status.textContent = "Reading suggestions…";
    try {
      if (file.size > 512 * 1024) throw new Error("Choose a suggestions file smaller than 512 KB.");
      const suggestions = parseSuggestions(JSON.parse(await file.text()));
      if (!dialog.open || revision !== importRevision) return;
      if (suggestions.apartmentId !== mapId) throw new Error("These suggestions are for a different apartment.");
      if (suggestions.furnitureId !== draft.id) throw new Error("These suggestions are for a different piece of furniture.");
      show(suggestions.items);
    } catch (error) {
      if (!dialog.open || revision !== importRevision) return;
      status.textContent = error instanceof SyntaxError ? "Invalid JSON. Choose the agent’s suggestions file." :
        error instanceof Error ? error.message : "Could not read the file.";
    }
  };
  apply.onclick = () => {
    if (!review?.validate()) return;
    const items = review.checked();
    if (!draft || !items.length || items.length + existing.length > MAX_BELONGINGS_PER_PIECE) return;
    const { width, depth, round, supportsTop } = furnitureSurface(draft);
    add(proposedBelongings(items, existing, supportsTop ? width : 0, depth, round, source.space));
    close();
  };
  find("header button").onclick = () => close();
  const scan = find("#assistant-scan");
  const live = find("#live-share");
  function busy(value: boolean) {
    find<HTMLButtonElement>("#assistant-import").disabled = value;
    if (value) {
      importRevision++;
      reset();
    }
  }
  const disconnect = mountLiveShare(live, mapId, source, draft, show, sharing => {
    scan.inert = sharing;
    busy(sharing);
  });
  let stopScan: (() => void) | undefined;
  if (draft && source.photoIds.length && (source.space || furnitureSurface(draft).supportsTop)) {
    scan.hidden = false;
    stopScan = mountScan(scan, mapId, source, source.space ?? furnitureSurface(draft), scanning => {
      live.inert = scanning;
      busy(scanning);
    }, results => show(results.map(result => result.item), results));
  }
  function close() {
    stopScan?.();
    review?.dispose();
    disconnect();
    dialog.onclose = null;
    dialog.close();
    dialog.remove();
  }
  dialog.oncancel = close;
  dialog.onclose = close;
  parent.append(dialog);
  dialog.showModal();
  return close;
}
