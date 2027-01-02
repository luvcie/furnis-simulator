import { expect, test } from "bun:test";
import { removeCompartment } from "../inventory/compartments.ts";
import { addFromPreset } from "../inventory/presets.ts";
import { attachmentIds } from "../maps/belongings.ts";
import { detectClosedRooms } from "../maps/geometry.ts";
import { normalizeApartmentMap } from "../maps/schema.ts";
import { createStarterOneBedroom } from "../maps/storage.ts";
import { exportApartmentFile, importApartmentFile } from "./backup.ts";
import { photoContext } from "./live.ts";

const roomPhoto = "ab".repeat(16);
const drawerPhoto = "cd".repeat(16);
const drawer = { id: "drawer", label: "Drawer", width: 0.3, depth: 0.2, height: 0.1, photoIds: [drawerPhoto] };

test("room and drawer photos survive room detection and stay out of plain backups", async () => {
  const map = createStarterOneBedroom();
  map.rooms[0].photoIds = [roomPhoto, roomPhoto, "bad"];
  map.furniture[0].compartments = [{ ...drawer, photoIds: [drawerPhoto, "bad"] }];
  const restored = normalizeApartmentMap(map)!;
  restored.rooms = detectClosedRooms(restored.walls, restored.rooms);
  expect(restored.rooms[0].photoIds).toEqual([roomPhoto]);
  expect(restored.furniture[0].compartments![0].photoIds).toEqual([drawerPhoto]);
  expect(attachmentIds(restored).photos).toEqual(new Set([roomPhoto, drawerPhoto]));
  const plain = await exportApartmentFile(restored, false);
  expect(await plain.text()).not.toContain("photoIds");
  const imported = await importApartmentFile(new File([JSON.stringify(restored)], "local.json"), restored.id);
  expect(attachmentIds(imported).photos.size).toBe(0);
  removeCompartment(restored.furniture[0], drawer.id);
  expect(restored.furniture[0].photoIds).toEqual([drawerPhoto]);
});

test("sharing a drawer omits the plan, attachment IDs and other belongings", () => {
  const piece = createStarterOneBedroom().furniture[0];
  const source = { label: "Drawer", space: drawer, photoIds: [drawerPhoto] };
  piece.photoIds = [roomPhoto];
  piece.compartments = [drawer];
  piece.belongings = [
    addFromPreset("book", [], 1, 1),
    { ...addFromPreset("phone", [], 1, 1), label: "Phone", location: "inside", compartmentId: drawer.id },
  ];
  expect(photoContext(source, piece)).toEqual({
    location: "Drawer", photoCount: 1,
    destination: { name: "Cloud sofa › Drawer", width: 0.3, depth: 0.2, height: 0.1, round: false, existing: ["Phone"] },
  });
  const room = photoContext({ label: "Living room", photoIds: [roomPhoto] });
  expect(JSON.stringify(room)).toBe('{"location":"Living room","photoCount":1}');
});
