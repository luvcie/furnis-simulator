import { downloadJson } from "../map-editor/export.ts";
import { furnitureLabel, furnitureSurface, photoReferences } from "../maps/belongings.ts";
import { MAX_BELONGINGS_PER_PIECE, type Belonging, type MapFurnitureItem } from "../maps/schema.ts";
import type { UnitSystem } from "../maps/units.ts";
import { exportApartmentFile } from "../photos/backup.ts";
import { agentSnapshot, parseSuggestions, proposedBelongings, type Suggestion } from "./suggestions.ts";
import { presets } from "./presets.ts";

export function openPhotoAssistant(
  parent: HTMLDialogElement,
  mapId: string,
  draft: MapFurnitureItem,
  units: UnitSystem,
  add: (items: Belonging[]) => void,
) {
  const snapshot = agentSnapshot(mapId, draft);
  const photoCount = new Set(photoReferences(snapshot).flatMap(entry => entry.photoIds!)).size;
  const existing = draft.belongings ?? [];
  const { width, depth, round, supportsTop } = furnitureSurface(draft);
  const dialog = document.createElement("dialog");
  dialog.className = "photo-assistant";
  dialog.setAttribute("aria-labelledby", "assistant-title");
  dialog.innerHTML = `
    <header>
      <h2 id="assistant-title">Photo assistant</h2>
      <button class="icon" aria-label="Close photo assistant">✕</button>
    </header>
    <div class="assistant-body">
      <section>
        <h3>1. Share with a vision agent</h3>
        <p id="assistant-description"></p>
        <button class="secondary" id="assistant-export">Export for agent</button>
        <details><summary>How to get suggestions</summary>
          <p>Connect the Furnis MCP server to a vision agent using this file. Ask it to inspect the photos and propose items. The agent may send photos to its provider.</p>
          <code>bun run mcp "/path/to/reference.json"</code>
          <p>Only share photos you are comfortable sending. Furnis makes no upload itself.</p>
        </details>
      </section>
      <section>
        <h3>2. Review suggestions</h3>
        <p>Choose the agent’s .suggestions.json file. You can adjust any item before saving your inventory.</p>
        <input type="file" hidden accept=".json,application/json" aria-label="Suggestions file">
        <button class="secondary" id="assistant-import">Import suggestions</button>
        <div class="suggestion-list"></div>
      </section>
    </div>
    <footer>
      <p role="status"></p>
      <button class="pine" id="assistant-add" disabled>Add selected</button>
    </footer>`;
  const find = <T extends HTMLElement = HTMLElement>(key: string) => dialog.querySelector<T>(key)!;
  const status = find('[role="status"]');
  const list = find(".suggestion-list");
  const input = find<HTMLInputElement>("input");
  const download = find<HTMLButtonElement>("#assistant-export");
  const apply = find<HTMLButtonElement>("#assistant-add");
  const name = furnitureLabel(draft);
  find("#assistant-description").textContent = photoCount
    ? `Download a private file with ${name}, its measurements, belongings and ${photoCount} photo${photoCount === 1 ? "" : "s"}. Other furniture, room layouts and 3D models stay out.`
    : `Add a photo of ${name} or one of its items in the inventory to enable export.`;
  download.disabled = !photoCount;
  download.onclick = async () => {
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

  let choices: { check: HTMLInputElement; item: Suggestion }[] = [];
  const checked = () => choices.filter(choice => choice.check.checked).map(choice => choice.item);
  function refresh() {
    const count = checked().length;
    const remaining = MAX_BELONGINGS_PER_PIECE - existing.length;
    apply.disabled = count === 0 || count > remaining;
    apply.textContent = count ? `Add selected (${count})` : "Add selected";
    status.textContent = count > remaining ? `Room for ${remaining} more items.` :
      "Check uncertain items and possible duplicates before adding.";
  }

  function show(items: Suggestion[]) {
    const labels = new Set(existing.map(entry => entry.label.toLowerCase()));
    choices = items.map(item => {
      const duplicate = labels.has(item.label.toLowerCase());
      labels.add(item.label.toLowerCase());
      const check = document.createElement("input");
      check.type = "checkbox";
      check.checked = item.confidence !== "low" && !duplicate;
      check.onchange = refresh;
      const row = document.createElement("label");
      const content = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = item.label;
      const detail = document.createElement("p");
      const size = { ...presets[item.kind], ...item };
      const dimensions = [size.width, size.depth, size.height].map(n =>
        Number((n / (units === "metric" ? 0.01 : 0.0254)).toFixed(2)));
      detail.textContent = `${presets[item.kind].label} · ≈ ${dimensions.join(" × ")} ${units === "metric" ? "cm" : "in"}`;
      const confidence = document.createElement("small");
      confidence.textContent = `${item.confidence} confidence${duplicate ? " · possible duplicate" : ""}`;
      if (item.confidence === "low" || duplicate) confidence.className = "uncertain";
      content.append(title, detail, confidence);
      if (item.note) {
        const note = document.createElement("p");
        note.textContent = item.note;
        content.append(note);
      }
      row.append(check, content);
      list.append(row);
      return { check, item };
    });
    refresh();
    choices[0]?.check.focus();
  }

  find("#assistant-import").onclick = () => input.click();
  let importRevision = 0;
  input.onchange = async () => {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const revision = ++importRevision;
    list.replaceChildren();
    status.textContent = "Reading suggestions…";
    choices = [];
    apply.disabled = true;
    apply.textContent = "Add selected";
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
    const items = checked();
    if (!items.length || items.length + existing.length > MAX_BELONGINGS_PER_PIECE) return;
    add(proposedBelongings(items, existing, supportsTop ? width : 0, depth, round));
    dialog.close();
  };
  find("header button").onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  parent.append(dialog);
  dialog.showModal();
}
