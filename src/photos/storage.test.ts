import { expect, test } from "bun:test";
import { savePhoto } from "./storage.ts";

test("rejects unsupported files and cancelled imports before decoding or storing data", async () => {
  const vector = new Blob(["<svg/>"], { type: "image/svg+xml" });
  await expect(savePhoto("my-map", vector)).rejects.toThrow("Choose an image");

  const photo = new Blob(["image"], { type: "image/jpeg" });
  const cancelled = AbortSignal.abort(new Error("Editor closed"));
  await expect(savePhoto("my-map", photo, cancelled)).rejects.toThrow("Editor closed");
});
