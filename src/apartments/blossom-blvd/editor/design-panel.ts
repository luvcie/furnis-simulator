import { furnitureCatalog, furnitureFamilies, type FurnitureCatalogItem } from "../../../design/catalog.ts";
import { createDefaultLayout, type LayoutDesign, type LayoutItem } from "../design/default-layouts.ts";
import { finishPalettes, layoutPresets } from "../../../design/finishes.ts";
import { getRoomView, roomAtPosition, roomViews } from "../scene/rooms.ts";
import { wallSites } from "../scene/shell.ts";
import { degreesToRadians } from "../scene/math.ts";
import { isUsableWallSite } from "../design/placement.ts";
import { iconSvg } from "./icons.ts";
import { byId, actionAttrs, labelAttrs, iconButton, actionButton } from "./dom.ts";

function roomOfItem(item: LayoutItem): string {
  return furnitureCatalog[item.kind].wall ? wallSites[item.site!][4] : roomAtPosition(item.x, item.z);
}
const roomOptions = (selectedRoomId: string): string =>
  roomViews
    .map(
      (roomView) =>
        '<option value="' +
        roomView.id +
        '"' +
        (roomView.id === selectedRoomId ? " selected" : "") +
        ">" +
        roomView.title +
        "</option>",
    )
    .join("");
const selectField = (input: string, input2: string, input3: string): string =>
  '<label class="select"><select id="' +
  input +
  '" aria-label="' +
  input2 +
  '">' +
  input3 +
  "</select>" +
  iconSvg("ChevronDown", 15) +
  "</label>";
const editorTabs = [
  ["items", "In room", "List"],
  ["add", "Furniture", "Plus"],
  ["art", "Art", "Image"],
  ["paint", "Colors", "Palette"],
];
function paletteChoices(layout: LayoutDesign): string {
  return (
    '<div class="paletteSet">' +
    Object.entries(finishPalettes)
      .map(
        ([palette, input]) =>
          '<button aria-pressed="' +
          (palette === layout.palette) +
          '"' +
          actionAttrs("palette", palette) +
          '><span class="chips">' +
          [input.wall, input.main, input.seat, input.accent, input.pop, input.ink]
            .map((input2) => '<i style="background:' + input2 + '"></i>')
            .join("") +
          "</span><span>" +
          input.name +
          (palette === layout.palette ? iconSvg("Check", 14) : "") +
          "</span></button>",
      )
      .join("") +
    "</div>"
  );
}
const itemSwatches = [
  ["Ivory", "#f5ede1"],
  ["Sand", "#d4b697"],
  ["Rose", "#c58c85"],
  ["Cinnamon", "#a44930"],
  ["Lake", "#365877"],
  ["Forest", "#255549"],
  ["Charcoal", "#37393a"],
];
const wallSwatches = [
  ["Chalk", "#faf9f4"],
  ["Stone", "#e3dac9"],
  ["Plaster", "#d7ac97"],
  ["Sage", "#bac5ac"],
  ["Lake", "#9aaeaf"],
  ["Pewter", "#949895"],
  ["Slate", "#454e59"],
];
function colorSwatches(input: string | null | undefined, input2: string, input3 = false): string {
  const wallSwatches2 = input3 ? wallSwatches : itemSwatches;
  const value = input3 ? "wall" : "color";
  return (
    '<div class="swatches">' +
    wallSwatches2
      .map(
        ([input4, input5]) =>
          '<button class="swatch"' +
          actionAttrs(value, input5) +
          labelAttrs(input4) +
          ' aria-pressed="' +
          (input === input5) +
          '" style="background:' +
          input5 +
          '"></button>',
      )
      .join("") +
    '<label class="swatch custom" title="Custom color"><input type="color" aria-label="Custom ' +
    (input3 ? "wall" : "item") +
    ' color" id="' +
    value +
    'Color" value="' +
    (input || input2) +
    '"></label></div>'
  );
}
const itemImage = (input: string, input2?: string): string =>
  '<img draggable="false" alt="" src="' + (input2 || window.MEDIA!["Item-" + input + ".webp"]) + '">';
const familyTiles = (family: string, kind: string | null = null): string =>
  '<div class="tiles">' +
  Object.values(furnitureCatalog)
    .filter((input) => input.family === family && !input.custom)
    .map(
      (item) =>
        "<button" +
        actionAttrs(kind ? "replace" : "add", item.kind) +
        " " +
        labelAttrs((kind ? "Replace with " : "Add ") + item.label) +
        ' aria-pressed="' +
        (item.kind === kind) +
        '"><span>' +
        itemImage(item.kind) +
        (item.kind === kind ? "<i>" + iconSvg("Check", 13) + "</i>" : "") +
        "</span>" +
        item.label +
        "</button>",
    )
    .join("") +
  "</div>";
function inventoryList(input: LayoutItem[]): string {
  return (
    '<div class="inventory">' +
    input
      .map((item) => {
        const value = furnitureCatalog[item.kind];
        return (
          '<div><button class="selectPiece"' +
          actionAttrs("select", item.id) +
          ">" +
          itemImage(item.kind, item.image) +
          "<span>" +
          value.label +
          "</span>" +
          (item.color ? '<i style="background:' + item.color + '"></i>' : "") +
          "</button>" +
          iconButton("remove", "Trash2", "Remove " + value.label, item.id, "discard") +
          "</div>"
        );
      })
      .join("") +
    "</div>"
  );
}
const sectionHead = (input: string, input2 = ""): string =>
  '<div class="head subject"><h3>' + input + "</h3>" + input2 + "</div>";
const textButton = (input: string, input2: string, input3: string): string =>
  actionButton(input, input3, "", input2, "textButton");
const rangeField = (
  input: string,
  input2: string,
  input3: number,
  input4: number,
  input5: number,
  input6: number,
  input7: string,
): string =>
  '<label class="slider"><span>' +
  input2 +
  '</span><input type="range" id="' +
  input +
  '" aria-label="' +
  input2 +
  '" value="' +
  input3 +
  '" step="' +
  input6 +
  '" min="' +
  input4 +
  '" max="' +
  input5 +
  '"><output id="' +
  input +
  'Out">' +
  input7 +
  "</output></label>";
function formatFeet(meters: number): string {
  const inches = Math.round(meters / 0.0254);
  return (
    (inches >= 12 ? Math.floor(inches / 12) + "\u2032" : "") +
    (inches % 12 || inches < 12 ? (inches % 12) + "\u2033" : "")
  );
}
function formatDimensions(definition: FurnitureCatalogItem, scale: number): string {
  let width = definition.w;
  let heightOrDepth = (definition.wall ? definition.h : definition.d) ?? 0;
  if (definition.parts) {
    const callback = (index: number) =>
      Math.max(...definition.parts!.map((part) => part[index] + part[index + 2] / 2)) -
      Math.min(...definition.parts!.map((part) => part[index] - part[index + 2] / 2));
    width = callback(0);
    heightOrDepth = callback(1);
  }
  return "\u2248 " + formatFeet(width * scale) + " \xD7 " + formatFeet(heightOrDepth * scale);
}
function renderPieceEditor(viewer: any, item: LayoutItem): string {
  const definition = furnitureCatalog[item.kind];
  const palette = finishPalettes[viewer.design.palette];
  const value = definition.custom
    ? "Frame"
    : definition.form === "art"
      ? "Accent"
      : definition.form === "green"
        ? "Planter"
        : "Color";
  let offset =
    '<div class="heroPiece">' +
    itemImage(item.kind, item.image) +
    "<div><h2>" +
    definition.label +
    "</h2><span>" +
    getRoomView(roomOfItem(item)).title +
    '</span><span id="measure">' +
    formatDimensions(definition, item.scale) +
    "</span></div></div>";
  offset +=
    '<div class="pair">' +
    actionButton("duplicate", "Duplicate", "Copy") +
    actionButton("remove", "Remove", "Trash2", item.id, "ghost danger") +
    "</div>";
  offset +=
    sectionHead(value, item.color ? textButton("color", "", "Reset") : "") +
    colorSwatches(item.color, palette.main);
  offset += sectionHead(
    "Position",
    definition.wall
      ? ""
      : textButton("arrange", "", viewer.mode === "plan" ? "View in room" : "Move on plan"),
  );
  if (definition.wall) {
    const wallSites2 = wallSites
      .map((wallSite, index): [(typeof wallSites)[number], number] => [wallSite, index])
      .filter(
        ([wallSite, wallSite2]) =>
          wallSite[4] === roomOfItem(item) &&
          isUsableWallSite(wallSite2) &&
          wallSite[3] >= definition.w * item.scale,
      );
    if (wallSites2.length > 1) {
      offset += selectField(
        "artSite",
        "Wall",
        wallSites2
          .map(
            ([_input, site], index) =>
              '<option value="' +
              site +
              '"' +
              (site === item.site ? " selected" : "") +
              ">Wall " +
              (index + 1) +
              "</option>",
          )
          .join(""),
      );
    }
    const itemY = item.y ?? 1.6;
    offset += rangeField("hang", "Height", itemY, 0.47, 2.43, 0.01, formatFeet(itemY));
  } else
    offset +=
      '<div class="angles">' +
      iconButton("rotate", "RotateCcw", "Rotate left 15\xB0", 15) +
      "<span>" +
      (((Math.round(-item.a / degreesToRadians) % 360) + 360) % 360) +
      "\xB0</span>" +
      iconButton("rotate", "RotateCw", "Rotate right 15\xB0", -15) +
      actionButton("rotate", "Turn 90\xB0", "", -90, "secondary") +
      "</div>";
  offset +=
    '<div class="nudges">' +
    [
      ["Left", "-1,0"],
      ["Up", "0,-1"],
      ["Down", "0,1"],
      ["Right", "1,0"],
    ]
      .map(([input, input2]) => iconButton("nudge", "Arrow" + input, "Move " + input.toLowerCase(), input2))
      .join("") +
    "</div>";
  offset += rangeField(
    "scale",
    "Scale",
    item.scale,
    0.4,
    Math.max(1.65, item.scale),
    0.01,
    Math.round(item.scale * 100) + "%",
  );
  offset +=
    sectionHead("Replace", definition.wall ? textButton("artFile", "replace", "Upload artwork") : "") +
    familyTiles(definition.family, item.kind);
  return offset;
}
function renderEditorPanel(viewer: any, uiState: any, keepScroll = false): void {
  const panel = byId("panel");
  if (!uiState.edit) return;
  const scrollTop = keepScroll ? panel.querySelector(".panelBody")?.scrollTop : 0;
  const design: LayoutDesign = viewer.design;
  const item = design.items.find((item2) => item2.id === viewer.selected);
  const tab = uiState.tab;
  const offset =
    '<div class="panelTop">' +
    (item ? iconButton("back", "ChevronLeft", "Back to room") : "") +
    "<h2>" +
    (item ? "Edit piece" : "Redesign") +
    "</h2>" +
    iconButton("undo", "Undo2", "Undo", "", "", uiState.undo.length ? "" : "disabled") +
    iconButton("redo", "Redo2", "Redo", "", "", uiState.redo.length ? "" : "disabled") +
    iconButton("closeEdit", "X", "Close editor") +
    "</div>";
  const value = item
    ? ""
    : '<nav class="tabs" aria-label="Design tools">' +
      editorTabs
        .map(([editorTab, editorTab2, editorTab3]) =>
          actionButton(
            "tab",
            editorTab2,
            editorTab3,
            editorTab,
            "",
            'aria-pressed="' + (editorTab === tab) + '"',
          ),
        )
        .join("") +
      "</nav>";
  let text = "";
  const space = uiState.space || viewer.room;
  const items = design.items.filter((item2) => roomOfItem(item2) === space);
  if (item) text = renderPieceEditor(viewer, item);
  else if (tab === "paint") {
    const finishPalette = finishPalettes[design.palette];
    text +=
      sectionHead("Color palette") +
      paletteChoices(design) +
      sectionHead("Wall paint", design.paint ? textButton("wall", "", "Reset") : "") +
      colorSwatches(design.paint, finishPalette.wall, true);
  } else {
    text +=
      '<div class="chooseRoom">' +
      selectField("space", "Room", roomOptions(space)) +
      iconButton("locate", "LocateFixed", "Go to room", space) +
      "</div>";
    if (tab === "items") {
      if (["living", "primary", "guest", "dining"].includes(space)) {
        const style = items[0]?.style;
        const id =
          style && items.every((item2) => item2.style === style)
            ? layoutPresets.find((layoutPreset) => layoutPreset.paletteId === style)?.id
            : null;
        const items2 = id ? createDefaultLayout(id).items.filter((item2) => roomOfItem(item2) === space) : [];
        const id2 =
          id &&
          items2.length === items.length &&
          items2.every(
            (input, itemIndex) =>
              Object.keys(input)
                .filter((input2) => input2 !== "id")
                .every((index) => (input as any)[index] === (items[itemIndex] as any)[index]) &&
              items[itemIndex].color === input.color,
          );
        const value3 = layoutPresets
          .map(
            ({ id: id3, label }) =>
              '<option value="' +
              id3 +
              '"' +
              (id2 && id === id3 ? " selected" : "") +
              ">" +
              (id3 === "office" && space === "guest" ? "Home office" : label) +
              "</option>",
          )
          .join("");
        text +=
          '<div class="roomLook">' +
          selectField(
            "roomLook",
            "Apply a layout to this room",
            "<option disabled" +
              (id2 ? "" : " selected") +
              ' value="">Restyle this room\u2026</option>' +
              value3,
          ) +
          "</div>";
      }
      const value2 = items.sort(
        (firstItem, secondItem) =>
          +!!furnitureCatalog[firstItem.kind].flat - +!!furnitureCatalog[secondItem.kind].flat,
      );
      text += inventoryList(value2);
      if (!items.length) {
        text += '<p class="empty">No movable pieces in this room.</p>';
      }
      text +=
        '<div class="pair">' +
        actionButton("tab", "Furniture", "Plus", "add", "secondary") +
        actionButton("tab", "Art", "Plus", "art", "secondary") +
        "</div>";
      if (items.length) {
        text += sectionHead("", textButton("empty", space, "Clear room"));
      }
    } else if (tab === "art") {
      const items2 = items.filter((item2) => furnitureCatalog[item2.kind].wall);
      if (items2.length) {
        text += sectionHead("On the walls", textButton("strip", space, "Remove all")) + inventoryList(items2);
      }
      text +=
        sectionHead("Add artwork", textButton("artFile", "add", "Upload artwork")) + familyTiles("Artwork");
    } else {
      text +=
        '<div class="category">' +
        selectField(
          "family",
          "Category",
          furnitureFamilies
            .filter((furnitureFamily) => furnitureFamily !== "Artwork")
            .map(
              (furnitureFamily) =>
                "<option " +
                (furnitureFamily === uiState.family ? "selected" : "") +
                ">" +
                furnitureFamily +
                "</option>",
            )
            .join(""),
        ) +
        "</div>";
      text += familyTiles(uiState.family);
    }
  }
  panel.innerHTML =
    offset +
    value +
    '<div class="panelBody">' +
    text +
    '</div><footer class="panelFoot">' +
    iconButton("reset", "RefreshCcw", "Reset this layout") +
    actionButton("versions", "Save version", "Bookmark", "", "pine") +
    "</footer>";
  panel.querySelector(".panelBody")!.scrollTop = scrollTop || 0;
}
function placementMessage(issue: string): string {
  return issue === "wall"
    ? "Keep the piece inside the room"
    : issue === "closet"
      ? "Leave room to open the closet"
      : issue === "galley"
        ? "Keep the kitchen aisle clear"
        : issue === "door"
          ? "Leave the doorway clear"
          : issue === "floor"
            ? "Move the piece onto the floor"
            : issue === "size"
              ? "Choose a smaller size"
              : issue === "overlap"
                ? "That space is taken"
                : "Another piece is in the way";
}

export { roomOfItem, paletteChoices, formatFeet, formatDimensions, renderEditorPanel, placementMessage };
