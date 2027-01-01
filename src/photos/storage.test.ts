import { expect, test } from "bun:test";
import { checkPhotoSize } from "./dimensions.ts";
import { savePhoto } from "./storage.ts";

test("rejects unsupported files and cancelled imports before decoding or storing data", async () => {
  const vector = new Blob(["<svg/>"], { type: "image/svg+xml" });
  await expect(savePhoto("my-map", vector)).rejects.toThrow("Choose an image");

  const photo = new Blob(["image"], { type: "image/jpeg" });
  const cancelled = AbortSignal.abort(new Error("Editor closed"));
  await expect(savePhoto("my-map", photo, cancelled)).rejects.toThrow("Editor closed");
});

test("checks JPEG dimensions after more than 1 MiB of APP metadata", async () => {
  const app = new Uint8Array(65537);
  app.set([0xff, 0xe2, 0xff, 0xff]);
  const jpeg = (width: number) => new Blob([
    new Uint8Array([0xff, 0xd8]),
    ...Array(17).fill(app),
    new Uint8Array([0xff, 0xc0, 0, 11, 8, 0, 20, width >> 8, width & 255, 1, 1, 17, 0, 0xff, 0xd9]),
  ], { type: "image/jpeg" });
  await expect(checkPhotoSize(jpeg(30))).resolves.toBeUndefined();
  await expect(checkPhotoSize(jpeg(20000))).rejects.toThrow("megapixel");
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

test("HEIF extended box headers preserve image limits and stay within the parent", async () => {
  const file = new Uint8Array(76);
  const data = new DataView(file.buffer);
  for (const [offset, tag, length] of [[0, "ftyp", 12], [12, "meta", 1], [32, "iprp", 44],
    [40, "ipco", 36], [48, "ispe", 1]] as const) {
    data.setUint32(offset, length);
    file.set(new TextEncoder().encode(tag), offset + 4);
  }
  data.setBigUint64(20, 64n);
  data.setBigUint64(56, 28n);
  data.setUint32(68, 640);
  data.setUint32(72, 480);
  const check = () => checkPhotoSize(new Blob([file], { type: "image/heif" }));
  await expect(check()).resolves.toBeUndefined();
  data.setUint32(68, 20000);
  await expect(check()).rejects.toThrow("megapixel");
  for (const invalid of [8n, 29n, 2n ** 60n]) {
    data.setBigUint64(56, invalid);
    await expect(check()).rejects.toThrow("Cannot read");
  }
  await expect(checkPhotoSize(new Blob([file.slice(0, 24)], { type: "image/avif" }))).rejects.toThrow("Cannot read");
});
