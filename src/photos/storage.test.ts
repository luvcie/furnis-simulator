import { expect, test } from "bun:test";
import { savePhoto } from "./storage.ts";

test("rejects unsupported files and cancelled imports before decoding or storing data", async () => {
  const vector = new Blob(["<svg/>"], { type: "image/svg+xml" });
  await expect(savePhoto("my-map", vector)).rejects.toThrow("Choose an image");

  const photo = new Blob(["image"], { type: "image/jpeg" });
  const cancelled = AbortSignal.abort(new Error("Editor closed"));
  await expect(savePhoto("my-map", photo, cancelled)).rejects.toThrow("Editor closed");
});

test("rejects oversized JPEG and PNG dimensions before decoding", async () => {
  const jpeg = new Uint8Array([255,216,255,192,0,8,8,255,255,255,255,1]);
  const png = new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,255,255,0,0,255,255]);
  for (const photo of [new Blob([jpeg], { type: "image/jpeg" }), new Blob([png], { type: "image/png" })]) {
    await expect(savePhoto("home", photo)).rejects.toThrow("megapixel");
  }
});

test("rejects oversized WebP and HEIF-family photos before decoding", async () => {
  const webp = new Uint8Array(30);
  webp.set(new TextEncoder().encode("RIFF....WEBPVP8X"));
  webp.fill(255, 24);
  await expect(savePhoto("home", new Blob([webp], { type: "image/webp" }))).rejects.toThrow("megapixel");
  const file = new Uint8Array(60);
  const data = new DataView(file.buffer);
  for (const [offset, tag, length] of [[0, "ftyp", 12], [12, "meta", 48], [24, "iprp", 36],
    [32, "ipco", 28], [40, "ispe", 20]] as const) {
    data.setUint32(offset, length);
    file.set(new TextEncoder().encode(tag), offset + 4);
  }
  data.setUint32(52, 10000);
  data.setUint32(56, 10000);
  for (const type of ["image/avif", "image/heic", "image/heif"]) {
    await expect(savePhoto("home", new Blob([file], { type }))).rejects.toThrow("megapixel");
  }
});
