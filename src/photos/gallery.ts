import { deletePhotos, photoTypes, readPhoto, savePhoto } from "./storage.ts";
import "./gallery.css";

interface GalleryOptions {
  mapId: string;
  photoIds: string[];
  onUpload: (id: string) => void;
  onChange: (ids: string[]) => void;
  onBusyChange?: (busy: boolean) => void;
}

export function mountPhotos(root: HTMLElement, options: GalleryOptions): () => void {
  const { mapId, onChange, onBusyChange } = options;
  let ids = [...options.photoIds];
  const controller = new AbortController();
  const { signal } = controller;
  const gallery = document.createElement("section");
  gallery.className = "photo-gallery";
  gallery.innerHTML = `
    <h3>Reference photos</h3>
    <fieldset>
      <div class="photo-grid"></div>
      <button class="photo-drop" type="button">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="3" y="5" width="18" height="15" rx="3" />
          <circle cx="9" cy="10" r="1.5" /><path d="m3 17 4-3 3 2 5-5 6 6" />
        </svg>
        Add or drop photos
      </button>
      <input type="file" accept="${photoTypes.join(",")}" multiple hidden>
    </fieldset>
    <p role="status">Saved in this browser.</p>
    <dialog aria-label="Reference photo">
      <img alt="Reference photo">
      <button class="photo-close" type="button" aria-label="Close preview" autofocus>×</button>
    </dialog>`;
  root.replaceChildren(gallery);
  const controls = gallery.querySelector("fieldset")!;
  const grid = gallery.querySelector<HTMLElement>(".photo-grid")!;
  const drop = gallery.querySelector<HTMLButtonElement>(".photo-drop")!;
  const input = gallery.querySelector("input")!;
  const status = gallery.querySelector("p")!;
  const dialog = gallery.querySelector("dialog")!;
  const preview = dialog.querySelector("img")!;
  const thumbnailUrls = new Set<string>();

  function clearThumbnails() {
    grid.replaceChildren();
    for (const url of thumbnailUrls) URL.revokeObjectURL(url);
    thumbnailUrls.clear();
  }

  function clearPreview() {
    if (preview.hasAttribute("src")) URL.revokeObjectURL(preview.src);
    preview.removeAttribute("src");
  }

  function update(next: string[]) {
    ids = next;
    onChange([...ids]);
    if (!signal.aborted) renderThumbnails();
  }

  let previewRevision = 0;
  async function showPreview(id: string) {
    const revision = ++previewRevision;
    const blob = await readPhoto(mapId, id).catch(() => undefined);
    if (signal.aborted || revision !== previewRevision || !ids.includes(id)) return;
    if (!blob) {
      status.textContent = "The original photo is unavailable on this device.";
      return;
    }
    clearPreview();
    preview.src = URL.createObjectURL(blob);
    if (!dialog.open) dialog.showModal();
  }

  function renderThumbnails() {
    clearThumbnails();
    ids.forEach((id, i) => {
      const tile = document.createElement("div");
      tile.innerHTML = `
        <button class="photo-open" type="button" aria-label="Preview photo ${i + 1}" disabled></button>
        <button class="photo-close" type="button" aria-label="Detach photo ${i + 1}">×</button>`;
      grid.append(tile);
      const [open, detach] = tile.querySelectorAll("button");
      open.onclick = () => void showPreview(id);
      detach.onclick = () => update(ids.filter((other) => other !== id));
      void readPhoto(mapId, id, "thumb").catch(() => undefined).then((blob) => {
        if (!grid.contains(tile)) return;
        if (!blob) {
          open.textContent = "Missing";
          open.setAttribute("aria-label", `Photo ${i + 1} unavailable in this browser`);
          return;
        }
        const img = document.createElement("img");
        img.alt = "";
        img.loading = "lazy";
        img.src = URL.createObjectURL(blob);
        thumbnailUrls.add(img.src);
        open.append(img);
        open.disabled = false;
      });
    });
  }

  async function addFiles(files: File[]) {
    if (controls.disabled || !files.length) return;
    controls.disabled = true;
    onBusyChange?.(true);
    const added: string[] = [];
    let error = "";
    // Decode one file at a time to keep large camera rolls off the heap.
    for (const file of files) {
      status.textContent = `Preparing photo ${added.length + 1} of ${files.length}…`;
      try {
        added.push(await savePhoto(mapId, file, signal));
      } catch (reason) {
        error = reason instanceof DOMException
          ? "Cannot save photos. Check browser storage and permissions."
          : reason instanceof Error ? reason.message : "Could not save this photo.";
        break;
      }
      if (signal.aborted) break;
    }
    if (signal.aborted) {
      // Earlier files in this batch may already have committed before the abort.
      await deletePhotos(mapId, added).catch(error => console.warn("Photo cleanup failed", error));
      return;
    }
    added.forEach(options.onUpload);
    controls.disabled = false;
    onBusyChange?.(false);
    status.textContent = error ? `${added.length} of ${files.length} added. ${error}` : "Saved in this browser.";
    if (added.length) update([...ids, ...added]);
  }

  drop.onclick = () => input.click();
  input.onchange = () => {
    void addFiles(Array.from(input.files ?? []));
    input.value = "";
  };
  gallery.ondragover = (event) => {
    event.preventDefault();
    drop.classList.add("is-over");
  };
  gallery.ondragleave = (event) => {
    if (!gallery.contains(event.relatedTarget as Node | null)) drop.classList.remove("is-over");
  };
  gallery.ondrop = (event) => {
    event.preventDefault();
    drop.classList.remove("is-over");
    void addFiles(Array.from(event.dataTransfer?.files ?? []));
  };
  gallery.onkeydown = (event) => {
    if (event.code === "Space" || dialog.open) event.stopPropagation();
  };
  dialog.onclick = () => dialog.close();
  dialog.onclose = clearPreview;
  renderThumbnails();

  return () => {
    controller.abort();
    if (controls.disabled) onBusyChange?.(false);
    dialog.close();
    clearPreview();
    clearThumbnails();
    gallery.remove();
  };
}
