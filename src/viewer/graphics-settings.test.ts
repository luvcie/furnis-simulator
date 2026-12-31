import { expect, test } from "bun:test";
import { readGraphicsPreset, saveGraphicsPreset } from "./graphics-settings.ts";

test("graphics presets persist independently of layouts", () => {
  const entries = new Map<string, string>();
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
  };
  expect(readGraphicsPreset(storage)).toBe("low");
  saveGraphicsPreset("low", storage);
  expect(readGraphicsPreset(storage)).toBe("low");
  saveGraphicsPreset("standard", storage);
  expect(readGraphicsPreset(storage)).toBe("standard");
});

test("an invalid or unavailable preference falls back to Low Spec", () => {
  expect(readGraphicsPreset({ getItem: () => "invalid" })).toBe("low");
  const blockedStorage = {
    getItem(): string | null {
      throw new Error("storage disabled");
    },
    setItem(): void {
      throw new Error("storage disabled");
    },
  };
  expect(readGraphicsPreset(blockedStorage)).toBe("low");
  expect(readGraphicsPreset(blockedStorage, "standard")).toBe("standard");
  expect(readGraphicsPreset(blockedStorage, "invalid")).toBe("low");
  expect(readGraphicsPreset({ getItem: () => "low" }, "standard")).toBe("low");
  expect(() => saveGraphicsPreset("low", blockedStorage)).not.toThrow();
});
