import type { ApartmentAssets, AssetEntry, AssetPack } from "./types.ts";

const LOAD_TIMEOUT_MS = 90_000;
const PROGRESS_LIMIT = 94;
const READY_PROGRESS = 98;
const HASH_PREFIX_BYTES = 10;
const RETRY_CACHE_MODE = "reload";

const ERROR_MARKUP =
  '<div class="loadingWord">Apartment unavailable</div>' +
  "<p>The apartment couldn’t load. Check your connection.</p>" +
  '<button id="retry" class="pine">Try again</button>';

type ReportProgress = (packIndex: number, bytes: number) => void;

export async function prepareResidence(
  { cover, packs, images }: ApartmentAssets,
  loading: HTMLElement,
): Promise<boolean> {
  const bar = loading.querySelector("span");
  if (!bar) throw new Error("Missing apartment progress bar");

  const page = document.documentElement;
  page.style.setProperty("--opening-image", `url("${cover}")`);
  bar.setAttribute("role", "progressbar");
  bar.setAttribute("aria-label", "Loading apartment");

  const reportProgress = createProgressReporter(page, bar, packs);

  try {
    const decodedFiles = await Promise.all(
      packs.map((pack, index) => downloadPack(pack, index, reportProgress)),
    );
    const entries = decodedFiles.flat();
    window.MEDIA = { ...images, ...Object.fromEntries(entries.map(([name, dataUrl]) => [name, dataUrl])) };
    window.MEDIA_BYTES = Object.fromEntries(entries.map(([name, , rawBytes]) => [name, rawBytes]));
    bar.removeAttribute("aria-valuenow");
    bar.removeAttribute("role");
    bar.removeAttribute("aria-label");
    page.style.setProperty("--loaded", `${READY_PROGRESS}%`);
    return true;
  } catch {
    showResidenceLoadError(loading);
    return false;
  }
}

/**
 * Tracks bytes received across all packs and maps them onto the loading bar,
 * which only advances to 94% before decoding starts.
 */
function createProgressReporter(
  page: HTMLElement,
  bar: HTMLElement,
  packs: readonly AssetPack[],
): ReportProgress {
  const totalBytes = packs.reduce((sum, pack) => sum + pack.size, 0);
  const receivedBytes = packs.map(() => 0);

  return (packIndex, bytes) => {
    receivedBytes[packIndex] = bytes;
    const received = receivedBytes.reduce((sum, amount) => sum + amount, 0);
    const percent = Math.round((PROGRESS_LIMIT * received) / totalBytes);
    page.style.setProperty("--loaded", `${percent}%`);
    bar.setAttribute("aria-valuenow", String(percent));
  };
}

/** Fetches one pack, retrying once with a cache-busting reload. */
async function downloadPack(
  pack: AssetPack,
  packIndex: number,
  reportProgress: ReportProgress,
  isRetry = false,
): Promise<[string, string, Uint8Array][]> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), LOAD_TIMEOUT_MS);

  try {
    const response = await fetch(pack.url, {
      credentials: "same-origin",
      signal: timeout.signal,
      cache: isRetry ? RETRY_CACHE_MODE : "default",
    });
    if (!response.ok) throw new Error("Could not load the room");

    const bytes = await readPackBytes(response, pack, packIndex, reportProgress);
    await verifyPackHash(pack, bytes);
    reportProgress(packIndex, pack.size);
    return await Promise.all(pack.entries.map((entry) => decodeEntry(entry, bytes)));
  } catch (error) {
    if (isRetry) throw error;
    return downloadPack(pack, packIndex, reportProgress, true);
  } finally {
    clearTimeout(timer);
  }
}

/** Reads the pack body, streaming with byte-level progress when possible. */
async function readPackBytes(
  response: Response,
  pack: AssetPack,
  packIndex: number,
  reportProgress: ReportProgress,
): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = new Uint8Array(pack.size);
  let offset = 0;

  if (response.body) {
    const reader = response.body.getReader();
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes.set(value, offset);
      offset += value.byteLength;
      reportProgress(packIndex, offset);
    }
  } else {
    const body = new Uint8Array(await response.arrayBuffer());
    bytes.set(body);
    offset = body.length;
  }

  if (offset !== pack.size) throw new Error("Incomplete download");
  return bytes;
}

/**
 * The last segment of each pack URL is the start of its SHA-256 digest.
 * Verified only when the browser exposes SubtleCrypto.
 */
async function verifyPackHash(pack: AssetPack, bytes: Uint8Array<ArrayBuffer>) {
  if (!crypto.subtle) return;

  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const id = Array.from(digest.slice(0, HASH_PREFIX_BYTES), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  if (!pack.url.endsWith(`${id}.bin`)) throw new Error("Invalid room file");
}

/** Carves one entry out of the pack and returns `[name, dataUrl, rawBytes]`. */
async function decodeEntry(
  entry: AssetEntry,
  packBytes: Uint8Array<ArrayBuffer>,
): Promise<[string, string, Uint8Array]> {
  const start = entry.start;
  const end = entry.start + entry.length;
  const rawBytes = packBytes.subarray(start, end);
  const blob = new Blob([rawBytes], { type: entry.type });
  return [entry.name, await encodeAsDataUrl(blob), rawBytes];
}

/** FileReader keeps the same data URL types as the original offline file. */
function encodeAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not decode the asset"));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function showResidenceLoadError(loading: HTMLElement): void {
  loading.className = "error";
  loading.innerHTML = ERROR_MARKUP;
  const retryButton = loading.querySelector("button");
  if (retryButton) retryButton.onclick = () => location.reload();
}
