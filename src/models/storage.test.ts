import { tetrahedronGlb } from "./glb-fixture.ts";
import { expect, test } from "bun:test";
import { saveModel } from "./storage.ts";
import { MAX_GLB_BYTES } from "./validate.ts";

test("rejects cancelled, oversized and invalid GLB imports before writing to storage", async () => {
  const invalid = new Blob(["invalid"]);
  await expect(saveModel("home", invalid, AbortSignal.abort(new Error("Cancelled")))).rejects.toThrow("Cancelled");
  const oversized = new Blob([new Uint8Array(MAX_GLB_BYTES + 1)]);
  await expect(saveModel("home", oversized)).rejects.toThrow("16 MiB");
  await expect(saveModel("home", invalid)).rejects.toThrow(/GLB/i);
});

test("a model flattened by its scene transform is rejected before attachment", async () => {
  const flat = tetrahedronGlb(doc => Object.assign(doc.nodes[0], { scale: [1, 0, 1] }));
  await expect(saveModel("home", new Blob([flat]))).rejects.toThrow("nonzero");
});
