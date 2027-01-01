import type { ApartmentListing } from "./apartments/types.ts";
import { totalFloorArea } from "./maps/geometry.ts";
import { renderMapPreviewDataUrl } from "./maps/preview.ts";
import type { ApartmentMap } from "./maps/schema.ts";
import { deleteCustomMap, listCustomMaps, saveCustomMap } from "./maps/storage.ts";
import { formatArea, readUnitSystem } from "./maps/units.ts";
import {
  graphicsPresets,
  isGraphicsPreset,
  readGraphicsPreset,
  saveGraphicsPreset,
} from "./viewer/graphics-settings.ts";

async function removeAttachments(mapId: string) {
  const [{ prunePhotos }, { pruneModels }] = await Promise.all([
    import("./photos/storage.ts"), import("./models/storage.ts"),
  ]);
  await Promise.all([prunePhotos(mapId, []), pruneModels(mapId, [])]);
}

export interface PickerCallbacks {
  onCreateMap: () => void;
  onEditMap: (mapId: string) => void;
  onOpenCustomMap: (mapId: string) => void;
}

export function renderPicker(
  apartments: readonly ApartmentListing[],
  callbacks: PickerCallbacks,
): void {
  const form = document.querySelector<HTMLFormElement>("#apartment-form");
  const graphics = document.getElementById("picker-graphics-options");
  const options = document.getElementById("apartment-options");
  if (!form || !graphics || !options) throw new Error("Missing apartment picker markup");

  graphics.innerHTML = Object.entries(graphicsPresets)
    .map(
      ([preset, { label }]) => `
      <label class="picker-graphics-choice">
        <input type="radio" name="graphics" value="${preset}">
        <span>${label}</span>
      </label>
    `,
    )
    .join("");

  const controls = form.elements.namedItem("graphics");
  if (!(controls instanceof RadioNodeList)) throw new Error("Missing graphics choices");
  const restoreGraphics = () => {
    controls.value = readGraphicsPreset();
  };
  restoreGraphics();
  window.addEventListener("pageshow", restoreGraphics);
  form.addEventListener("change", () => {
    if (isGraphicsPreset(controls.value)) saveGraphicsPreset(controls.value);
  });

  // Ensure create-apartment toolbar exists directly beneath the apartment list
  let createBar = document.getElementById("picker-create-bar");
  if (!createBar) {
    createBar = document.createElement("div");
    createBar.id = "picker-create-bar";
    createBar.className = "picker-create-bar";
    createBar.innerHTML = `
      <button type="button" class="picker-create-btn" id="picker-new-apartment">+ Create apartment</button>
      <button type="button" class="picker-create-btn secondary" id="picker-import-apartment">Import JSON</button>
      <input type="file" id="picker-import-file" accept=".json,application/json" hidden />
    `;
    options.after(createBar);

    createBar.querySelector<HTMLButtonElement>("#picker-new-apartment")!.onclick = () =>
      callbacks.onCreateMap();

    const fileInput = createBar.querySelector<HTMLInputElement>("#picker-import-file")!;
    createBar.querySelector<HTMLButtonElement>("#picker-import-apartment")!.onclick = () =>
      fileInput.click();
    fileInput.onchange = async () => {
      const file = fileInput.files?.[0];
      fileInput.value = "";
      if (!file) return;
      try {
        const { importApartmentFile } = await import("./photos/backup.ts");
        const imported = await importApartmentFile(file);
        try {
          await saveCustomMap(imported);
        } catch {
          try {
            await removeAttachments(imported.id);
          } catch {
            throw new Error("Could not save this apartment or remove all imported attachments. Check your browser storage.");
          }
          throw new Error("Could not save this apartment. Check your browser storage.");
        }
        callbacks.onEditMap(imported.id);
      } catch (error) {
        alert(error instanceof Error ? error.message : "Could not import apartment.");
      }
    };
  }

  function renderApartmentList() {
    const unit = readUnitSystem();
    const customMaps: ApartmentMap[] = listCustomMaps();

    const builtInMarkup = apartments
      .map(
        ({ id, address, unit: unitLabel, cover }) => `
        <button class="apartment-card" type="submit" name="apartment" value="${id}">
          <img src="${cover}" alt="">
          <span class="apartment-card-details">
            <strong>${escapeHtml(address)}</strong>
            <span>${escapeHtml(unitLabel)}</span>
          </span>
          <span class="apartment-card-arrow" aria-hidden="true">→</span>
        </button>
      `,
      )
      .join("");

    const customMarkup = customMaps
      .map((map) => {
        const area = totalFloorArea(map);
        const roomCount = map.rooms.length;
        const summary =
          area > 0
            ? `${formatArea(area, unit)} · ${roomCount} room${roomCount === 1 ? "" : "s"}`
            : `${map.walls.length} wall${map.walls.length === 1 ? "" : "s"}`;
        const thumb = renderMapPreviewDataUrl(map);
        return `
          <div class="apartment-row">
            <button class="apartment-card" type="button" data-open-custom="${escapeHtml(map.id)}">
              <img src="${thumb}" alt="">
              <span class="apartment-card-details">
                <strong>${escapeHtml(map.name)}</strong>
                <span>${escapeHtml(summary)}</span>
              </span>
              <span class="apartment-card-arrow" aria-hidden="true">→</span>
            </button>
            <div class="apartment-row-actions">
              <button type="button" class="apartment-icon-btn" data-edit-custom="${escapeHtml(map.id)}" title="Edit floor plan">Edit</button>
              <button type="button" class="apartment-icon-btn danger" data-delete-custom="${escapeHtml(map.id)}" title="Delete apartment">Delete</button>
            </div>
          </div>
        `;
      })
      .join("");

    options!.innerHTML = builtInMarkup + customMarkup;

    options!.querySelectorAll<HTMLButtonElement>("[data-open-custom]").forEach((btn) => {
      btn.onclick = () => callbacks.onOpenCustomMap(btn.dataset.openCustom!);
    });
    options!.querySelectorAll<HTMLButtonElement>("[data-edit-custom]").forEach((btn) => {
      btn.onclick = () => callbacks.onEditMap(btn.dataset.editCustom!);
    });
    options!.querySelectorAll<HTMLButtonElement>("[data-delete-custom]").forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.deleteCustom!;
        if (!confirm("Delete this apartment, its inventory and all local photos and models? This cannot be undone.")) return;
        async function remove() {
          await deleteCustomMap(id);
          renderApartmentList();
          await removeAttachments(id)
            .catch(() => alert("The plan was deleted, but the browser could not remove all local attachments."));
        }
        try {
          if (!navigator.locks) {
            if (!confirm("This browser cannot check other tabs. Confirm you have closed this apartment in every other tab before deleting its files.")) return;
            return await remove();
          }
          const { attachmentLockName } = await import("./maps/attachment-session.ts");
          await navigator.locks.request(attachmentLockName(id), { ifAvailable: true }, lock => {
            if (lock) return remove();
            alert("Close the apartment in other tabs before deleting it.");
          });
        } catch {
          alert("Could not delete the apartment. Check your browser storage.");
        }
      };
    });
  }

  renderApartmentList();
  window.addEventListener("pageshow", renderApartmentList);
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
