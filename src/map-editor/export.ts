import { attachmentIds } from "../maps/belongings.ts";
import { cloneMap, type ApartmentMap } from "../maps/schema.ts";
import { exportApartmentFile } from "../photos/backup.ts";

export function downloadJson(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

export function exportPlan(root: HTMLElement, map: ApartmentMap, notify: (message: string) => void) {
  const { photos: { size: photos }, models: { size: models } } = attachmentIds(map);
  const dialog = document.createElement("dialog");
  dialog.className = "me-export-options";
  dialog.innerHTML = `
    <form method="dialog" class="me-card">
      <h3>Export apartment</h3>
      <p class="me-hint">The plan and inventory are always included. Keep backups with personal images private.</p>
      <label ${models ? "" : "hidden"}><input name="models" type="checkbox" checked> Include 3D models (${models})</label>
      <label ${photos ? "" : "hidden"}><input name="photos" type="checkbox"> Include reference photos (${photos})</label>
      <p class="me-hint" role="status">Maximum file size 64 MiB</p>
      <div class="me-row"><button type="button" class="me-btn">Cancel</button><button class="me-btn primary">Download</button></div>
    </form>`;
  const form = dialog.querySelector("form")!;
  const submit = dialog.querySelector<HTMLButtonElement>(".primary")!;
  dialog.querySelector("button")!.onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  async function download() {
    submit.disabled = true;
    const fields = new FormData(form);
    try {
      const file = await exportApartmentFile(cloneMap(map), fields.has("photos"), fields.has("models"));
      if (!root.isConnected || ((photos || models) && !dialog.open)) return;
      const name = map.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "apartment";
      downloadJson(file, `${name}.apartment.json`);
      dialog.close();
      notify("Exported apartment");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not export apartment";
      if (dialog.open) dialog.querySelector('[role="status"]')!.textContent = message;
      else notify(message);
    } finally {
      submit.disabled = false;
    }
  }
  if (!photos && !models) {
    void download();
    return;
  }
  form.onsubmit = event => {
    event.preventDefault();
    void download();
  };
  root.append(dialog);
  dialog.showModal();
}
