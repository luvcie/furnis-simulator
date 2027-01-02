import { expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { reviewTransfers } from "../src/inventory/transfers.ts";
import { reviewLayout } from "../src/inventory/organization.ts";
import { normalizeApartmentMap } from "../src/maps/schema.ts";
import { parseSuggestions, type Suggestion } from "../src/inventory/suggestions.ts";
import { jpegPrefix } from "../src/photos/backup.ts";
import { jpeg, oversizedJpeg } from "./jpeg-fixture.ts";

test("stdio tools expose only linked photos and create separate, validated review files", async () => {
  const folder = await mkdtemp(join(tmpdir(), "furnis-mcp-test-"));
  const file = join(folder, "desk snapshot.json");
  const photoId = "ab".repeat(16);
  const unlinked = "cd".repeat(16);
  const oversized = "ef".repeat(16);
  const large = oversizedJpeg();
  const snapshot = JSON.stringify({
    id: "my-apartment", walls: [],
    furniture: [{
      id: "desk", kind: "desk", width: 1.65, x: 0, z: 0, photoIds: [oversized],
      compartments: [{ id: "drawer", label: "Drawer", width: 0.4, depth: 0.3, height: 0.15 }],
      belongings: [{ id: "mug", label: "My mug", kind: "mug", photoIds: [photoId] }],
    }, { id: "cupboard", kind: "custom", x: 4, z: 1, label: "Cupboard" }],
    rooms: [{ id: "room", name: "Kitchen", floor: "oak", points: [[3, 0], [5, 0], [5, 2], [3, 2]] }],
    embeddedPhotos: { [photoId]: jpegPrefix + jpeg, [unlinked]: jpegPrefix + jpeg, [oversized]: jpegPrefix + large.toString("base64") },
  });
  await writeFile(file, snapshot);
  const child = spawn(process.execPath, [join(import.meta.dir, "mcp.ts"), file]);
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let id = 0;
  async function request(method: string, params: object) {
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) + "\n");
    const line = await lines.next();
    if (line.done) throw new Error("MCP server exited before replying.");
    const reply = JSON.parse(line.value);
    expect(reply.id).toBe(id);
    return reply.result;
  }
  const call = (name: string, args: object) => request("tools/call", { name, arguments: args });
  try {
    const init = await request("initialize", {
      protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" },
    });
    expect(init.capabilities.tools).toBeDefined();
    child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    expect((await request("tools/list", {})).tools.map((tool: { name: string }) => tool.name)).toContain("propose_transfers");
    const list = await call("list_furniture", {});
    const [desk, cupboard] = JSON.parse(list.content[0].text);
    expect(cupboard.room).toBe("Kitchen");
    expect(desk.surface.width).toBe(1.65);
    expect(desk.compartments[0].freeLiters).toBeCloseTo(18);
    expect(desk.belongings[0].photoIds).toEqual([photoId]);
    expect(list.content[0].text).not.toContain(jpeg);
    expect((await call("read_photo", { photoId })).content[0]).toEqual({ type: "image", data: jpeg, mimeType: "image/jpeg" });
    expect((await call("read_photo", { photoId: unlinked })).isError).toBeTrue();

    const rejected = await call("read_photo", { photoId: oversized });
    expect(rejected.isError).toBeTrue();
    expect(rejected.content[0].text).toContain("megapixel");

    const items: Suggestion[] = [{ label: "Diary", kind: "book", confidence: "high", depth: 0.21 }];
    expect((await call("propose_items", { furnitureId: "unknown", items })).isError).toBeTrue();
    expect((await call("propose_items", { furnitureId: "desk", items: [{ ...items[0], x: 0 }] })).isError).toBeTrue();
    expect(await readdir(folder)).toHaveLength(1);
    for (let i = 0; i < 2; i++) {
      const result = await call("propose_items", { furnitureId: "desk", items });
      expect(result.isError).toBeFalsy();
    }
    const files = (await readdir(folder)).filter(name => name.endsWith(".suggestions.json"));
    expect(files).toHaveLength(2);
    const proposal = join(folder, files[0]);
    expect((await stat(proposal)).mode & 0o077).toBe(0);
    expect(parseSuggestions(JSON.parse(await readFile(proposal, "utf8")))).toEqual({ version: 1, apartmentId: "my-apartment", furnitureId: "desk", items });
    const move = { id: "mug", location: "top", x: 0.3, z: 0, angle: 0, reason: "Keep drinks away from the laptop." };
    const suggest = (moves: object[]) => call("propose_layout", { furnitureId: "desk", moves });
    expect((await suggest([{ ...move, x: 2 }])).isError).toBeTrue();
    expect((await suggest([{ ...move, modelId: photoId }])).isError).toBeTrue();
    expect((await suggest([move])).isError).toBeFalsy();
    const layouts = (await readdir(folder)).filter(name => name.endsWith(".layout.json"));
    expect(layouts).toHaveLength(1);
    const layout = join(folder, layouts[0]);
    expect((await stat(layout)).mode & 0o077).toBe(0);
    const piece = normalizeApartmentMap(JSON.parse(snapshot))!.furniture[0];
    const preview = reviewLayout(JSON.parse(await readFile(layout, "utf8")), "my-apartment", piece);
    expect(preview.items[0].x).toBe(0.3);
    expect(preview.reasons.get("mug")).toBe(move.reason);
    const store = { id: "mug", location: "inside", compartmentId: "drawer", reason: "Store the spare mug." };
    expect((await suggest([{ ...store, compartmentId: "missing" }])).isError).toBeTrue();
    expect((await suggest([store])).isError).toBeFalsy();
    const stored = (await readdir(folder)).find(name => name.endsWith(".layout.json") && name !== layouts[0])!;
    const reviewed = reviewLayout(JSON.parse(await readFile(join(folder, stored), "utf8")), "my-apartment", piece);
    expect(reviewed.items[0].compartmentId).toBe("drawer");
    expect((await suggest([{ ...store, x: 0.08 }])).isError).toBeTrue();
    expect((await suggest([{ ...store, x: 0.08, z: -0.02, angle: 0 }])).isError).toBeFalsy();
    const transfer = { fromId: "desk", itemId: "mug", toId: "cupboard", location: "top", reason: "Near the coffee." };
    expect((await call("propose_transfers", { moves: [transfer, transfer] })).isError).toBeTrue();
    expect((await call("propose_transfers", { moves: [transfer] })).isError).toBeFalsy();
    const moves = (await readdir(folder)).find(name => name.endsWith(".moves.json"))!;
    const path = join(folder, moves);
    expect((await stat(path)).mode & 0o077).toBe(0);
    const raw = await readFile(path, "utf8");
    expect(raw).not.toContain(photoId);
    const proposed = reviewTransfers(normalizeApartmentMap(JSON.parse(snapshot))!, JSON.parse(raw));
    expect(proposed.changes[0].to).toBe("Kitchen › Cupboard › On top");
    expect(proposed.changes[0].moved.photoIds).toEqual([photoId]);
    expect(await readFile(file, "utf8")).toBe(snapshot);
  } finally {
    child.kill();
    await rm(folder, { recursive: true, force: true });
  }
}, 15000);
