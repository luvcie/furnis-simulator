import type { MapFurnitureItem, Belonging } from "../maps/schema.ts";
import { deleteModels, saveModel } from "./storage.ts";
import { MAX_GLB_BYTES } from "./validate.ts";

/** Changes belong to the draft until Save. The editor keeps old files available to undo. */
export function mountModel(
  root: HTMLElement,
  mapId: string,
  target: MapFurnitureItem | Belonging,
  label: string,
  busy: (loading: boolean) => void,
  onUpload: (id: string) => void,
) {
  const controller = new AbortController();
  root.innerHTML = `
    <section class="model-attachment">
      <div class="inv-line"><h3></h3><button type="button" class="danger">Detach</button></div>
      <input type="file" accept=".glb,model/gltf-binary" hidden>
      <button class="secondary" type="button"></button>
      <p role="status"></p>
    </section>`;
  const input = root.querySelector("input")!;
  const upload = root.querySelector<HTMLButtonElement>(".secondary")!;
  const remove = root.querySelector<HTMLButtonElement>(".danger")!;
  const status = root.querySelector("p")!;
  root.querySelector("h3")!.textContent = label;
  input.setAttribute("aria-label", label);
  const update = () => {
    remove.hidden = !target.modelId;
    upload.textContent = target.modelId ? "Replace GLB" : "Attach GLB";
    status.textContent = target.modelId
      ? "Attached. The viewer fits the model to your measurements."
      : `Self-contained static models up to ${MAX_GLB_BYTES / 1024 / 1024} MiB. Stored in this browser.`;
  };
  update();
  remove.onclick = () => {
    delete target.modelId;
    update();
  };
  upload.onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files?.[0];
    input.value = "";
    if (!file || upload.disabled) return;
    busy(true);
    upload.disabled = remove.disabled = true;
    status.textContent = "Checking model…";
    try {
      const id = await saveModel(mapId, file, controller.signal);
      if (controller.signal.aborted) {
        await deleteModels(mapId, [id]);
        return;
      }
      onUpload(id);
      target.modelId = id;
      update();
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : "Could not attach the model.";
    } finally {
      upload.disabled = remove.disabled = false;
      busy(false);
    }
  };
  return () => {
    controller.abort();
    root.replaceChildren();
  };
}
