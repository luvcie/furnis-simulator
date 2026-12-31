import { furnitureCatalog } from "../../../design/catalog.ts";
import { createDefaultLayout, type LayoutDesign, type LayoutItem } from "../design/default-layouts.ts";
import { wallPlacement } from "../scene/coordinates.ts";
import { roomAtPosition } from "../scene/rooms.ts";
import { wallSites } from "../scene/shell.ts";
import { PI, degreesToRadians, clamp, angleDelta } from "../scene/math.ts";
import {
  placementIssue,
  findWallPlacement,
  findFloorPlacement,
  findFreePosition,
  isLayoutWalkable,
} from "../design/placement.ts";
import { cloneLayout, createId, saveLibrary, type LayoutLibrary } from "../design/layout-storage.ts";
import { roomOfItem, placementMessage } from "./design-panel.ts";
import type { ResidenceViewer } from "../scene/residence-scene.ts";

const defaultSpotByRoom: Record<string, [number, number]> = {
  living: [2.15, 5.78],
  dining: [1.27, 9.85],
  primary: [6.66, 9.17],
  guest: [1.78, 1.82],
  bath: [6.62, 3.17],
  ensuite: [6.57, 5.82],
  hall: [4.4, 3.9],
  entry: [8.57, 1.69],
  kitchen: [3.724, 9.721],
};
class DesignEditor {
  viewer: ResidenceViewer;
  uiState: any;
  library: LayoutLibrary;
  refresh: (keepPanelScroll?: boolean) => void;
  notify: (message: string, duration?: number) => void;
  stacks: Map<string, { undo: Array<{ design: LayoutDesign; id: string | null }>; redo: Array<{ design: LayoutDesign; id: string | null }> }>;
  warned = false;
  draft: { item: LayoutItem; invalid: string } | null = null;

  constructor(
    viewer: ResidenceViewer,
    uiState: any,
    library: LayoutLibrary,
    refresh: (keepPanelScroll?: boolean) => void,
    notify: (message: string, duration?: number) => void,
  ) {
    this.viewer = viewer;
    this.uiState = uiState;
    this.library = library;
    this.refresh = refresh;
    this.notify = notify;
    this.stacks = new Map();
  }
  get design(): LayoutDesign {
    return this.viewer.design;
  }
  get selectedItem(): LayoutItem | undefined {
    return this.design.items.find((item) => item.id === this.viewer.selected);
  }
  get room(): string {
    return this.uiState.space || this.viewer.room;
  }
  persist(): boolean {
    this.library.key = this.design.key;
    this.library.drafts[this.design.key] = this.design;
    const value = saveLibrary(this.library);
    if (!value && !this.warned) {
      this.notify("Storage unavailable. Export a layout to keep your edits.", 4600);
      this.warned = true;
    }
    return value;
  }
  history(input: string): void {
    if (!this.stacks.has(input)) {
      this.stacks.set(input, { undo: [], redo: [] });
    }
    Object.assign(this.uiState, this.stacks.get(input));
  }
  switchTo(draftIndex: string): void {
    if (draftIndex !== this.design.key) {
      this.history(draftIndex);
      this.viewer.stop();
      this.viewer.select(null);
      this.viewer.updateDesign(this.library.drafts[draftIndex] || createDefaultLayout(draftIndex));
      this.persist();
      this.refresh();
    }
  }
  restore(event: LayoutDesign): void {
    if (event.key !== this.design.key) {
      this.switchTo(event.key);
    }
    this.viewer.select(null);
    this.commit(cloneLayout(event), null, false);
  }
  commit(input: LayoutDesign, selected: string | null = this.viewer.selected, input2 = true): boolean {
    if (JSON.stringify(input) === JSON.stringify(this.design)) return false;
    const { undo, redo } = this.uiState;
    undo.push({ design: this.design, id: this.viewer.selected });
    if (undo.length > 70) {
      undo.shift();
    }
    redo.length = 0;
    this.apply(input, selected, input2);
    return true;
  }
  apply(input: LayoutDesign, input2: string | null, input3: boolean): void {
    this.viewer.stop();
    this.viewer.updateDesign(input);
    this.viewer.select(this.uiState.edit && input2 && this.viewer.nodes.has(input2) ? input2 : null);
    this.persist();
    this.refresh(input3);
  }
  step(input = false): void {
    const redo = input ? this.uiState.redo : this.uiState.undo;
    const undo = input ? this.uiState.undo : this.uiState.redo;
    if (!redo.length) return;
    const viewer = redo.pop()!;
    undo.push({ design: this.design, id: this.viewer.selected });
    this.apply(viewer.design, viewer.id, true);
    this.notify(input ? "Redone" : "Undone", 1050);
  }
  open(input: string | null = null, tab: string | null = null, input2 = false): void {
    this.viewer.stop();
    this.uiState.clean = false;
    this.uiState.edit = true;
    if (tab) {
      this.uiState.tab = tab;
    }
    if (!input || !this.viewer.nodes.has(input)) {
      input = null;
    }
    this.viewer.select(input);
    if (this.selectedItem) {
      this.uiState.space = roomOfItem(this.selectedItem);
      if (input2) {
        this.focus(this.selectedItem);
      }
    }
    this.refresh();
  }
  close(): void {
    this.uiState.edit = false;
    this.uiState.space = null;
    this.uiState.tab = "items";
    this.viewer.select(null);
    this.refresh();
  }
  focus(item: LayoutItem, input = false): void {
    const viewer = this.viewer;
    const value = furnitureCatalog[item.kind];
    if (viewer.mode === "plan" && value.wall) {
      viewer.setMode(viewer.lastMode);
    }
    if (viewer.mode === "plan") {
      if (viewer.mapScale > 1.24) {
        viewer.planX = item.x;
        viewer.planZ = item.z;
        viewer.mark();
      }
      return;
    }
    const roomId = roomOfItem(item);
    if (viewer.room !== roomId) {
      viewer.teleport(roomId);
    }
    const player = viewer.player;
    let offset = player.x - item.x;
    let offset2 = player.z - item.z;
    let distance = Math.hypot(offset, offset2);
    if (value.wall) {
      const offset3 = offset * Math.sin(item.a) + offset2 * Math.cos(item.a);
      if (offset3 < 0.83 || offset3 / Math.max(0.1, distance) < 0.55 || input) {
        let value2 = null;
        for (let side of [2.44, 2.04, 1.7, 1.38, 1.07]) {
          const targetX = item.x + side * Math.sin(item.a);
          const targetZ = item.z + side * Math.cos(item.a);
          value2 = findFreePosition(viewer.obstacles, targetX, targetZ, roomId, 0.66);
          if (value2) break;
        }
        if (value2) {
          Object.assign(player, value2);
          offset = player.x - item.x;
          offset2 = player.z - item.z;
          distance = Math.hypot(offset, offset2);
        }
      }
    }
    const yaw = Math.atan2(offset, offset2);
    if (viewer.mode === "first") {
      if (distance < 0.58 && !value.wall) {
        viewer.teleport(roomId);
        offset = player.x - item.x;
        offset2 = player.z - item.z;
        distance = Math.hypot(offset, offset2);
      }
      player.yaw = Math.atan2(offset, offset2);
      player.pitch = clamp(
        Math.atan2(
          (item.y || (value.flat ? 0.032 : value.form === "lighting" ? 0.876 : 0.56)) - 1.401,
          distance,
        ),
        -0.978,
        0.54,
      );
      viewer.zoom = 1;
    } else {
      if (viewer.mode === "third") {
        player.yaw = yaw;
        player.face = player.yaw + PI;
        viewer.range = clamp(3.96 + 0.27 * distance, 4.46, 5.69);
        viewer.orbit = value.wall ? 0.534 : 0.788;
      }
    }
    viewer.mark(true);
  }
  styleRoom(presetId: string): void {
    const room = this.room;
    const layout = createDefaultLayout(presetId);
    const items = this.design.items.filter((item) => roomOfItem(item) !== room);
    const items2 = layout.items
      .filter((item) => roomOfItem(item) === room)
      .map((item) => {
        const id = items.some((item2) => item2.id === item.id) ? createId() : item.id;
        return { ...item, id, style: layout.palette };
      });
    const layout2 = { ...this.design, items: items.concat(items2) };
    if (
      items2.some((item) => placementIssue(item, layout2.items)) ||
      !isLayoutWalkable(layout2, this.viewer.player)
    ) {
      this.notify("Clear the doorway or move the adjoining pieces first");
      this.refresh();
      return;
    }
    this.commit(layout2, null, false);
    this.refresh();
  }
  palette(palette: string): void {
    if (
      this.design.palette === palette &&
      !this.design.paint &&
      !this.design.items.some((item) => item.style)
    )
      return;
    const items = this.design.items.map((item) => {
      const { style, ...item2 } = item;
      return item2;
    });
    const options = { ...this.design, palette, items };
    delete options.paint;
    this.commit(options);
  }
  paint(paint: string): void {
    const options = { ...this.design };
    if (paint) {
      options.paint = paint;
    } else {
      delete options.paint;
    }
    this.commit(options);
  }
  setItem(item: LayoutItem, input = true, input2 = true): boolean {
    const item2 = this.design.items.find((item3) => item3.id === item.id);
    const value = furnitureCatalog[item.kind];
    const value2 = placementIssue(item, this.design.items);
    if (value2) {
      this.notify(placementMessage(value2));
      return false;
    }
    const items = item2
      ? this.design.items.map((item3) => (item3.id === item.id ? item : item3))
      : [...this.design.items, item];
    if (items.length > 180) {
      this.notify("Remove a piece before adding more");
      return false;
    }
    const options = { ...this.design, items };
    return input2 && !value.wall && !value.flat && !isLayoutWalkable(options, this.viewer.player)
      ? (this.notify("Leave a walking path between rooms"), false)
      : ((this.uiState.space = roomOfItem(item)), this.commit(options, item.id, input));
  }
  remove(id: string): void {
    const item = this.design.items.find((item2) => item2.id === id);
    if (item) {
      this.commit(
        { ...this.design, items: this.design.items.filter((item2) => item2.id !== id) },
        this.viewer.selected === id ? null : this.viewer.selected,
        false,
      );
      this.notify(furnitureCatalog[item.kind].label + " removed", 1600);
    }
  }
  clear(input: string, input2: boolean): void {
    const items = this.design.items.filter(
      (item) => roomOfItem(item) !== input || (input2 && !furnitureCatalog[item.kind].wall),
    );
    this.commit({ ...this.design, items }, null, false);
    this.notify(input2 ? "Artwork removed" : "Room cleared");
  }
  nearestFor(
    item: LayoutItem,
    input: string,
    input2: number,
    input3: number,
    input4: number,
    input5: number,
    input6 = false,
  ): LayoutItem | null {
    let value = [input4, input4 + PI * 0.5, input4 - PI * 0.5, input4 + PI].map((toAngle) =>
      angleDelta(0, toAngle),
    );
    if (furnitureCatalog[item.kind].round) {
      value = [input4];
    }
    for (let value2 of input6 ? [1, 0.9, 0.8] : [1]) {
      const result = findFloorPlacement(
        { ...item, scale: item.scale * value2 },
        this.design.items,
        input,
        input2,
        input3,
        input5,
        value,
      );
      if (result) return result;
    }
    return null;
  }
  add(kind: string, item: LayoutItem | null = null, image: string | null = null): boolean {
    const value = furnitureCatalog[kind];
    const room = item ? roomOfItem(item) : this.room;
    const player = this.viewer.player;
    const [component, component2] = defaultSpotByRoom[room];
    let angle = item?.a ?? 0;
    const options: LayoutItem = {
      ...(item || { x: component, z: component2 }),
      id: createId(),
      kind,
      scale: item?.scale || 1,
      color: item?.color || null,
      a: angle,
    };
    let x2 = item?.x ?? component;
    let z = item?.z ?? component2;
    if (!item && this.viewer.mode !== "plan" && room === this.viewer.room) {
      const x3 = player.x - 1.78 * Math.sin(player.yaw);
      const z2 = player.z - 1.78 * Math.cos(player.yaw);
      if (roomAtPosition(x3, z2) === room) {
        x2 = x3 * 0.72 + component * 0.28;
        z = z2 * 0.72 + component2 * 0.28;
      }
      if (!value.flat) {
        angle = (Math.round(player.yaw / (PI / 2)) * PI) / 2;
      }
    }
    let item2;
    if (image) {
      options.image = image;
    }
    if (value.wall) {
      if (!item && room === "living") {
        x2 = 1.8;
        z = 3.8;
      }
      options.y = item?.y || 1.704;
      item2 = findWallPlacement(options, this.design.items, room, x2, z);
      if (!item2) {
        item2 = findWallPlacement({ ...options, scale: 0.7 }, this.design.items, room, x2, z);
      }
    } else {
      item2 = this.nearestFor(options, room, x2, z, angle, 3.5, true);
      if (
        item2 &&
        !value.flat &&
        !isLayoutWalkable({ ...this.design, items: [...this.design.items, item2] }, player)
      ) {
        let value2 = null;
        let offset = 1 / 0;
        for (let [component3, component4] of [
          [-1.07, 0],
          [1.07, 0],
          [0, 1.07],
          [0, -1.07],
          [-1.23, -1.65],
          [-1.23, 1.65],
          [1.23, -1.65],
          [1.23, 1.65],
        ]) {
          const value3 = this.nearestFor(
            { ...options, scale: item2.scale },
            room,
            component + component3,
            component2 + component4,
            item2.a,
            1.02,
          );
          if (!value3) continue;
          const distance = Math.hypot(value3.x - x2, value3.z - z);
          if (
            distance < offset &&
            isLayoutWalkable({ ...this.design, items: [...this.design.items, value3] }, player)
          ) {
            offset = distance;
            value2 = value3;
          }
        }
        item2 = value2;
      }
    }
    if (!item2) {
      this.notify(
        value.wall
          ? "Choose a room with free wall space"
          : "No open spot here. Move or remove a piece first.",
        2900,
      );
      return false;
    }
    if (this.setItem(item2, false, false)) {
      this.viewer.stop();
      this.focus(item2);
      this.refresh();
      this.notify(
        value.label +
          " added" +
          (item2.scale < options.scale ? " at " + Math.round(100 * item2.scale) + "%" : ""),
        1600,
      );
      return true;
    }
    return false;
  }
  replace(kind: string, image: string | null = null): void {
    const it = this.selectedItem;
    if (
      !it ||
      (it.kind === kind && !image) ||
      furnitureCatalog[it.kind].family !== furnitureCatalog[kind]?.family
    )
      return;
    let item: LayoutItem | null = { ...it, kind, color: null };
    if (image) {
      item.image = image;
    } else {
      delete item.image;
    }
    if (placementIssue(item, this.design.items)) {
      item = this.nearestFor(item, roomOfItem(it), it.x, it.z, it.a, 1.18, true);
    }
    if (item) {
      this.setItem(item);
    } else {
      this.notify("Move the piece to make space for this size");
    }
  }
  rotate(input: number): void {
    const it = this.selectedItem;
    if (!it || furnitureCatalog[it.kind].wall) return;
    let item: LayoutItem | null = { ...it, a: angleDelta(0, it.a + input * degreesToRadians) };
    if (placementIssue(item, this.design.items)) {
      item = findFloorPlacement(item, this.design.items, roomOfItem(it), it.x, it.z, 1.24, [item.a]);
    }
    if (item) {
      this.setItem(item);
    } else {
      this.notify("Move the piece to make room to turn");
    }
  }
  nudge(input: number, input2: number): void {
    const it = this.selectedItem;
    if (!it) return;
    if (furnitureCatalog[it.kind].wall) {
      this.setItem({
        ...it,
        ...wallPlacement(it.site!, (it.offset ?? 0) + input * 0.055, (it.y ?? 0) - input2 * 0.055),
      });
      return;
    }
    const yaw = this.viewer.mode === "plan" ? 0 : this.viewer.player.yaw;
    const x = it.x + 0.051 * (input * Math.cos(yaw) + input2 * Math.sin(yaw));
    const z = it.z + 0.051 * (input2 * Math.cos(yaw) - input * Math.sin(yaw));
    this.setItem({ ...it, x, z });
  }
  relocateArt(wallSiteIndex: number): void {
    const it = this.selectedItem;
    if (!it || !furnitureCatalog[it.kind].wall) return;
    const value = findWallPlacement(
      { ...it, site: wallSiteIndex },
      this.design.items,
      roomOfItem(it),
      wallSites[wallSiteIndex][0],
      wallSites[wallSiteIndex][1],
      true,
    );
    if (value) {
      this.setItem(value);
      this.focus(value, true);
    } else {
      this.notify("There is no room on this wall");
      this.refresh(true);
    }
  }
  preview(item: LayoutItem): boolean {
    const invalid = placementIssue(item, this.design.items);
    this.viewer.transform(item, true);
    if (invalid) {
      this.viewer.select(item.id, true);
    }
    this.draft = { item, invalid };
    return !invalid;
  }
  release(input = false): void {
    const draft = this.draft;
    this.draft = null;
    if (draft) {
      if (!(!input && !draft.invalid && this.setItem(draft.item))) {
        if (!input && draft.invalid) {
          this.notify(placementMessage(draft.invalid));
        }
        if (this.selectedItem) {
          this.viewer.transform(this.selectedItem);
        }
        this.refresh(true);
      }
    }
  }
  adjust(input: string, input2: number, input3 = false): void {
    if (!this.selectedItem) return;
    let item = { ...this.selectedItem, [input]: input2 };
    if (input === "scale" && !furnitureCatalog[item.kind].wall && placementIssue(item, this.design.items)) {
      const value = findFloorPlacement(item, this.design.items, roomOfItem(item), item.x, item.z, 0.47, [
        item.a,
      ]);
      if (value) {
        item = value;
      }
    }
    this.preview(item);
    if (input3) {
      this.release();
    }
  }
}

export { DesignEditor };
