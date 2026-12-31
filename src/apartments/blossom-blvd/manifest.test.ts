import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { assetPacks, cover, images } from "./manifest.ts";

const projectRoot = join(import.meta.dir, "../../..");

function sha256Prefix(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex").slice(0, 20);
}

describe("asset manifest", () => {
  test("packs and images exist with matching sizes and contiguous entries", () => {
    const apartmentAssetDirectory = "/apartments/blossom-blvd/assets/";
    expect(assetPacks.every(({ url }) => url.startsWith(apartmentAssetDirectory + "packs/"))).toBe(true);
    expect(Object.values(images).every((url) => url.startsWith(apartmentAssetDirectory + "images/"))).toBe(true);
    expect(cover).toBe(images["View-original.webp"]);
    expect(assetPacks).toHaveLength(5);
    expect(Object.keys(images)).toHaveLength(52);

    const names = new Set<string>();

    for (const pack of assetPacks) {
      const path = join(projectRoot, "public", pack.url);
      expect(existsSync(path)).toBe(true);
      expect(statSync(path).size).toBe(pack.size);

      const fileBytes = readFileSync(path);
      expect(pack.url.endsWith(`${sha256Prefix(fileBytes)}.bin`)).toBe(true);

      let offset = 0;
      for (const entry of pack.entries) {
        expect(entry.start).toBe(offset);
        expect(entry.length).toBeGreaterThan(0);
        expect(entry.type).toMatch(/^[\w.+-]+\/[\w.+-]+$/);
        expect(names.has(entry.name)).toBe(false);
        names.add(entry.name);
        offset += entry.length;
      }
      expect(offset).toBe(pack.size);
    }

    for (const [name, url] of Object.entries(images)) {
      expect(names.has(name)).toBe(false);
      names.add(name);
      expect(url.endsWith(".webp")).toBe(true);
      expect(existsSync(join(projectRoot, "public", url))).toBe(true);
    }
    expect(names.size).toBe(75);
  });
});
