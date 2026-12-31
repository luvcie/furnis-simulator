import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";

import { prepareResidence } from "./load-residence.ts";

function sha256Prefix(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex").slice(0, 20);
}

function packUrl(bytes: Uint8Array, prefix = "room"): string {
  return `/assets/${prefix}-${sha256Prefix(bytes)}.bin`;
}

function fakeDom() {
  const styles = new Map<string, string>();
  const attributes = new Map<string, string>();
  const attributeHistory: Array<[string, string]> = [];
  const retryButton: { onclick: (() => void) | null } = { onclick: null };

  const bar = {
    setAttribute(name: string, value: string | number) {
      attributes.set(name, String(value));
      attributeHistory.push([name, String(value)]);
    },
    removeAttribute(name: string) {
      attributes.delete(name);
    },
  };
  const loading: any = {
    className: "",
    innerHTML: "",
    querySelector(selector: string) {
      if (selector === "span") return bar;
      if (selector === "button") return retryButton;
      throw new Error(`Unexpected selector: ${selector}`);
    },
  };
  const page = {
    style: {
      setProperty(name: string, value: string) {
        styles.set(name, value);
      },
    },
  };
  const document: any = {
    documentElement: page,
    getElementById(id: string) {
      return id === "loading" ? loading : null;
    },
  };

  return { document, loading, styles, attributes, attributeHistory, retryButton };
}

function fileReaderStub() {
  return class TestFileReader {
    result: string | null = null;
    error: unknown = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;

    readAsDataURL(blob: Blob) {
      blob.arrayBuffer().then(
        (buffer) => {
          this.result = `data:${blob.type};base64,${Buffer.from(buffer).toString("base64")}`;
          this.onload?.();
        },
        (error) => {
          this.error = error;
          this.onerror?.();
        },
      );
    }
  };
}

function dataUrlBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  return new Uint8Array(Buffer.from(base64, "base64"));
}

describe("prepareResidence", () => {
  const originalGlobals = {
    document: globalThis.document,
    window: globalThis.window,
    FileReader: globalThis.FileReader,
    fetch: globalThis.fetch,
    location: globalThis.location,
  };

  beforeEach(() => {
    (globalThis as any).FileReader = fileReaderStub();
    (globalThis as any).location = { reload() {} };
    (globalThis as any).window = {};
  });

  afterEach(() => {
    globalThis.document = originalGlobals.document;
    globalThis.window = originalGlobals.window;
    globalThis.FileReader = originalGlobals.FileReader;
    globalThis.fetch = originalGlobals.fetch;
    globalThis.location = originalGlobals.location;
  });

  test("decodes pack entries into window.MEDIA and finishes the loading states", async () => {
    const leaves = new TextEncoder().encode("leaf-bytes");
    const plan = new TextEncoder().encode("floor-plan");
    const packBytes = new Uint8Array([...leaves, ...plan]);
    const pack = {
      url: packUrl(packBytes),
      size: packBytes.length,
      entries: [
        { name: "Leaves.webp", type: "image/webp", start: 0, length: leaves.length },
        { name: "Plan.png", type: "image/png", start: leaves.length, length: plan.length },
      ],
    };
    const dom = fakeDom();
    globalThis.document = dom.document;

    const requests: Array<{ url: any; options: any }> = [];
    (globalThis as any).fetch = async (url: any, options: any) => {
      requests.push({ url, options });
      return new Response(packBytes);
    };

    const ready = await prepareResidence(
      { packs: [pack], images: { "View-original.webp": "/assets/cover.webp" }, cover: "/assets/cover.webp" },
      dom.loading,
    );

    expect(ready).toBe(true);
    expect(requests).toHaveLength(1);
    expect(requests[0].options.credentials).toBe("same-origin");
    expect(dom.styles.get("--opening-image")).toBe('url("/assets/cover.webp")');
    expect(dom.styles.get("--loaded")).toBe("98%");
    expect(dom.attributes.size).toBe(0);
    expect(dom.attributeHistory).toContainEqual(["aria-valuenow", "94"]);

    const media = globalThis.window.MEDIA!;
    expect(Object.keys(media).sort()).toEqual(["Leaves.webp", "Plan.png", "View-original.webp"]);
    expect(dataUrlBytes(media["Leaves.webp"])).toEqual(leaves);
    expect(dataUrlBytes(media["Plan.png"])).toEqual(plan);
    expect(media["Leaves.webp"].startsWith("data:image/webp;base64,")).toBe(true);
  });

  test("retries once with a fresh cache before succeeding", async () => {
    const bytes = new TextEncoder().encode("valid-pack");
    const pack = {
      url: packUrl(bytes),
      size: bytes.length,
      entries: [{ name: "Crown.webp", type: "image/webp", start: 0, length: bytes.length }],
    };
    const dom = fakeDom();
    globalThis.document = dom.document;

    const options: any[] = [];
    (globalThis as any).fetch = async (_url: any, requestOptions: any) => {
      options.push(requestOptions);
      const body = options.length === 1 ? new TextEncoder().encode("corrupt") : bytes;
      return new Response(body);
    };

    const ready = await prepareResidence({ packs: [pack], images: {}, cover: "/assets/cover.webp" }, dom.loading);

    expect(ready).toBe(true);
    expect(options).toHaveLength(2);
    expect(options[0].cache).toBe("default");
    expect(options[1].cache).toBe("reload");
    expect(dom.styles.get("--loaded")).toBe("98%");
  });

  test("rejects a pack whose bytes do not match the url hash", async () => {
    const bytes = new TextEncoder().encode("valid-pack");
    const pack = {
      url: packUrl(bytes),
      size: bytes.length,
      entries: [{ name: "Crown.webp", type: "image/webp", start: 0, length: bytes.length }],
    };
    const dom = fakeDom();
    globalThis.document = dom.document;

    let requests = 0;
    (globalThis as any).fetch = async () => {
      requests += 1;
      return new Response(new TextEncoder().encode("corrupt-pack"));
    };

    const ready = await prepareResidence({ packs: [pack], images: {}, cover: "/assets/cover.webp" }, dom.loading);

    expect(ready).toBe(false);
    expect(requests).toBe(2);
    expect(globalThis.window.MEDIA).toBeUndefined();
    expect(dom.loading.className).toBe("error");
  });

  test("shows the retry state and returns false when the pack cannot load", async () => {
    const bytes = new TextEncoder().encode("valid-pack");
    const pack = {
      url: packUrl(bytes),
      size: bytes.length,
      entries: [{ name: "Crown.webp", type: "image/webp", start: 0, length: bytes.length }],
    };
    const dom = fakeDom();
    globalThis.document = dom.document;

    let requests = 0;
    (globalThis as any).fetch = async () => {
      requests += 1;
      return new Response("unavailable", { status: 503 });
    };

    const ready = await prepareResidence({ packs: [pack], images: {}, cover: "/assets/cover.webp" }, dom.loading);

    expect(ready).toBe(false);
    expect(requests).toBe(2);
    expect(globalThis.window.MEDIA).toBeUndefined();
    expect(dom.loading.className).toBe("error");
    expect(dom.loading.innerHTML).toContain("Apartment unavailable");
    expect(dom.loading.innerHTML).toContain("Try again");
    expect(typeof dom.retryButton.onclick).toBe("function");
  });
});
