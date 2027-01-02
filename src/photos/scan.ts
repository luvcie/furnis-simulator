import { estimateFootprint, type Detection, type Rect } from "./detection.ts";
import { readPhoto } from "./storage.ts";
import type { PhotoSource } from "./live.ts";

export function mountScan(
  root: HTMLElement, mapId: string, source: PhotoSource, surface: { width: number; depth: number },
  busy: (value: boolean) => void, review: (results: Detection[]) => void,
) {
  root.innerHTML = `
    <h3>Scan on this device</h3>
    <p class="scan-summary"></p>
    <details>
      <summary>Estimate sizes from a top-down photo</summary>
      <p>Use a straight overhead view with the front edge at the bottom. Tap two opposite corners of the measured surface in the first photo. Height still uses an editable default.</p>
      <button class="scan-frame" type="button" aria-label="Mark two corners of the surface" disabled>
        <img alt="First photo" draggable="false"><span hidden></span>
      </button>
      <div class="inv-line"><button class="secondary" type="button">Use full photo</button>
        <button class="secondary" type="button">Clear</button></div>
    </details>
    <p class="scan-scale" aria-live="polite"></p>
    <button class="pine" type="button" id="scan-photos">Scan photos</button>
    <p role="status"></p>`;
  const count = source.photoIds.length;
  root.querySelector(".scan-summary")!.textContent =
    `${source.label} · ${count} photo${count === 1 ? "" : "s"}. Look for common objects without sharing images.`;
  const details = root.querySelector("details")!;
  const image = root.querySelector("img")!;
  const [canvas, full, clear, scan] = root.querySelectorAll("button");
  const marker = root.querySelector("span")!;
  const status = root.querySelector('[role="status"]')!;
  const scale = root.querySelector(".scan-scale")!;
  let frame: Rect | undefined;
  let start: { x: number; y: number } | undefined;
  let worker: Worker | undefined;
  let closed = false;
  details.ontoggle = async () => {
    if (!details.open || image.src) return;
    const file = await readPhoto(mapId, source.photoIds[0]).catch(() => undefined);
    if (closed || image.src) return;
    if (!file) {
      details.hidden = true;
      status.textContent = "First photo unavailable. Using default dimensions.";
      return;
    }
    image.onload = () => { canvas.disabled = false; };
    image.src = URL.createObjectURL(file);
  };

  function mark(rect?: Rect) {
    frame = rect;
    marker.hidden = !rect;
    scale.textContent = rect ? "Photo 1 · estimating width, depth and position" : "";
    if (!rect) return;
    Object.assign(marker.style, { left: rect.left * 100 + "%", top: rect.top * 100 + "%",
      width: rect.width * 100 + "%", height: rect.height * 100 + "%" });
  }
  canvas.onclick = event => {
    if (!event.detail) return;
    const rect = image.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    if (!start) {
      start = { x, y };
      mark({ left: x, top: y, width: 0, height: 0 });
      scale.textContent = "Tap the opposite corner.";
      return;
    }
    const width = Math.abs(x - start.x), height = Math.abs(y - start.y);
    if (width < 0.05 || height < 0.05) {
      scale.textContent = "Choose opposite corners farther apart.";
      return;
    }
    mark({ left: Math.min(x, start.x), top: Math.min(y, start.y), width, height });
    start = undefined;
  };
  full.onclick = () => { start = undefined; mark({ left: 0, top: 0, width: 1, height: 1 }); };
  clear.onclick = () => { start = undefined; mark(); };

  function stop(message: string) {
    worker?.terminate();
    worker = undefined;
    busy(false);
    details.inert = false;
    scan.textContent = "Scan photos";
    scan.className = "pine";
    status.textContent = message;
  }
  scan.onclick = () => {
    if (worker) return stop("Scan canceled.");
    if (start) {
      scale.textContent = "Tap the opposite corner or clear the measurement first.";
      details.open = true;
      return;
    }
    const fail = () => stop("Could not run the detector here. Try a browser with WebGL 2 or use a vision agent.");
    try {
      const current = new Worker(new URL("./detect.worker.ts", import.meta.url), { type: "module" });
      worker = current;
      busy(true);
      details.inert = true;
      scan.textContent = "Cancel scan";
      scan.className = "secondary";
      status.textContent = "Loading the detector…";
      current.onerror = () => { if (worker === current) fail(); };
      current.onmessage = ({ data }) => {
        if (worker !== current) return;
        if (data.error) return fail();
        if (data.photo !== undefined) {
          status.textContent = `Scanning photo ${data.photo + 1} of ${count}…`;
          return;
        }
        const results: Detection[] = data.results;
        if (frame) for (const result of results) {
          if (result.photo !== 0) continue;
          const estimate = estimateFootprint(result.bounds, frame, surface.width, surface.depth);
          if (estimate) Object.assign(result.item, estimate);
        }
        const summary = results.length === 100 ? "Showing the first 100 matches." :
          results.length ? `${results.length} possible match${results.length === 1 ? "" : "es"}.` :
            "No familiar items found. Try a closer photo or a vision agent.";
        stop(summary + (data.missing ? ` Skipped ${data.missing} unavailable.` : ""));
        if (results.length) review(results);
      };
      current.postMessage({ mapId, ids: source.photoIds });
    } catch { fail(); }
  };
  return () => {
    closed = true;
    if (worker) stop("");
    if (image.src) URL.revokeObjectURL(image.src);
  };
}
