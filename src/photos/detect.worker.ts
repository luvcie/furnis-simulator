/// <reference types="vite/client" />
import { ObjectDetector } from "@mediapipe/tasks-vision";
import wasmLoaderPath from "@mediapipe/tasks-vision/vision_wasm_module_internal.js?url";
import wasmBinaryPath from "@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url";
import { identify, type Detection } from "./detection.ts";
import { readPhoto } from "./storage.ts";

async function detect(detector: ObjectDetector, file: Blob, photo: number) {
  const image = await createImageBitmap(file);
  const results: Detection[] = [];
  try {
    const { detections } = detector.detect(image);
    const crop = new OffscreenCanvas(88, 88);
    const ctx = crop.getContext("2d", { willReadFrequently: true })!;
    for (const { categories, boundingBox: box } of detections) {
      if (!box || !categories.length) continue;
      const item = identify(categories[0].categoryName, categories[0].score);
      if (!item) continue;
      const left = Math.max(0, box.originX), top = Math.max(0, box.originY);
      const width = Math.min(image.width, box.originX + box.width) - left;
      const height = Math.min(image.height, box.originY + box.height) - top;
      if (width < 2 || height < 2) continue;
      const side = Math.max(width, height);
      ctx.clearRect(0, 0, 88, 88);
      ctx.drawImage(image, left, top, width, height, 44 - width * 44 / side, 44 - height * 44 / side,
        88 * width / side, 88 * height / side);
      // Median of the center avoids most background pixels and isolated highlights.
      const sample = Math.max(1, Math.floor(16 * Math.min(width, height) / side));
      const pixels = ctx.getImageData(44 - sample, 44 - sample, sample * 2, sample * 2).data;
      item.color = "#" + [0, 1, 2].map(channel => {
        const values = pixels.filter((_, i) => i % 4 === channel).sort();
        return values[values.length >> 1].toString(16).padStart(2, "0");
      }).join("");
      const bounds = { left: left / image.width, top: top / image.height, width: width / image.width, height: height / image.height };
      results.push({ item, bounds, photo, preview: await crop.convertToBlob() });
    }
  } finally {
    image.close();
  }
  return results;
}

self.onmessage = async ({ data }: MessageEvent<{ mapId: string; ids: string[] }>) => {
  let detector: ObjectDetector | undefined;
  try {
    detector = await ObjectDetector.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, {
      baseOptions: { modelAssetPath: "/models/efficientdet-lite0-int8.tflite", delegate: "CPU" },
      runningMode: "IMAGE", scoreThreshold: 0.32, maxResults: 40,
    });
    const results: Detection[] = [];
    let missing = 0;
    for (const [photo, id] of data.ids.entries()) {
      self.postMessage({ photo });
      const file = await readPhoto(data.mapId, id);
      if (!file) { missing++; continue; }
      const found = await detect(detector, file, photo);
      results.push(...found.slice(0, 100 - results.length));
      if (results.length === 100) break;
    }
    self.postMessage({ results, missing });
  } catch (error) {
    console.error("Could not scan photos", error);
    self.postMessage({ error: true });
  } finally {
    detector?.close();
  }
};
