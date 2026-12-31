import { layoutPresets } from "../../../design/finishes.ts";
import { getRoomView, roomViews, windowOutlooks } from "../scene/rooms.ts";
import { presetLabel, isEditedLayout } from "../design/layout-storage.ts";
import { iconSvg } from "./icons.ts";
import {
  byId,
  actionAttrs,
  labelAttrs,
  iconButton,
  actionButton,
  menuRow,
  viewModeOptions,
  roomIcons,
} from "./dom.ts";
import { paletteChoices } from "./design-panel.ts";

function renderBootChrome(tourOpening: any = null): void {
  document
    .querySelectorAll<HTMLElement>("[data-i]")
    .forEach((element) => (element.innerHTML = iconSvg(element.dataset.i!)));
  byId("logo").style.backgroundImage = 'url("' + window.MEDIA!["Plan.png"] + '")';
  byId("modes").innerHTML = viewModeOptions
    .map(([viewModeOption, viewModeOption2, viewModeOption3]) =>
      actionButton(
        "mode",
        viewModeOption3,
        viewModeOption2,
        viewModeOption,
        "",
        labelAttrs(viewModeOption3) + ' aria-pressed="false"',
      ),
    )
    .join("");
  byId("actions").innerHTML =
    iconButton("snap", "Camera", "Save a photo") +
    iconButton("versions", "Bookmark", "Saved versions") +
    iconButton("more", "Ellipsis", "More options", "", "", 'aria-haspopup="true" aria-expanded="false"');
  if (tourOpening) {
    byId("design").hidden = true;
    byId("actions").querySelector<HTMLElement>('[data-action="versions"]')!.hidden = true;
    byId("looks").hidden = !tourOpening.changes;
    byId("looks").innerHTML =
      [
        ["base", "Original", tourOpening.original],
        ["proposal", "Proposed", tourOpening.photo],
      ]
        .map(
          ([input, input2, input3]) =>
            '<button class="look"' +
            actionAttrs("look", input) +
            '><span><img draggable="false" alt="" src="' +
            input3 +
            '"><i class="check">' +
            iconSvg("Check", 12) +
            "</i></span><span>" +
            input2 +
            "</span></button>",
        )
        .join("") +
      '<div class="options">' +
      iconButton("compare", "SquareSplitHorizontal", "Compare layouts") +
      "</div>";
    return;
  }
  byId("looks").innerHTML =
    layoutPresets
      .map(
        ({ id, label }) =>
          '<button class="look"' +
          actionAttrs("look", id) +
          ' title="Whole home \xB7 ' +
          label +
          '"><span><img draggable="false" alt="" src="' +
          window.MEDIA!["View-" + id + ".webp"] +
          '"><i class="check">' +
          iconSvg("Check", 12) +
          "</i></span><span>" +
          label +
          "</span></button>",
      )
      .join("") +
    '<div class="options">' +
    iconButton("colors", "Palette", "Color palettes") +
    iconButton("compare", "SquareSplitHorizontal", "Compare layouts") +
    "</div>";
}
function renderChrome(viewer: any, uiState: any): void {
  byId("app").classList.toggle("plan", viewer.mode === "plan");
  byId("app").classList.toggle("angled", viewer.tilted);
  byId("app").classList.toggle("editing", uiState.edit);
  byId("app").classList.toggle("clean", uiState.clean);
  byId("showTools").hidden = !uiState.clean;
  byId("panel").hidden = !uiState.edit;
  byId("roomName").textContent = getRoomView(viewer.room).title;
  const value =
    viewer.mode === "plan"
      ? actionButton(
          "tilt",
          viewer.tilted ? "2D" : "3D",
          "",
          "",
          "icon depth",
          labelAttrs(viewer.tilted ? "Show flat floor plan" : "Show 3D floor plan"),
        ) + "<hr>"
      : "";
  const value2 = viewer.tilted
    ? iconButton(
        "walls",
        viewer.lowWalls ? "RaiseWalls" : "LowerWalls",
        viewer.lowWalls ? "Show full walls" : "Lower walls",
        "",
        viewer.lowWalls ? "on" : "",
        'aria-pressed="' + viewer.lowWalls + '"',
      ) + "<hr>"
    : "";
  byId("zoomTools").innerHTML =
    value +
    value2 +
    iconButton(
      "time",
      viewer.warm ? "Sunset" : "Sun",
      viewer.warm ? "Daylight" : "Golden hour",
      "",
      viewer.warm ? "on" : "",
    ) +
    "<hr>" +
    iconButton("zoom", "Plus", "Zoom in", -1) +
    iconButton("zoom", "Minus", "Zoom out", 1) +
    iconButton("home", "LocateFixed", viewer.mode === "plan" ? "Center plan" : "Reset room view");
  for (let element of document.querySelectorAll<HTMLButtonElement>("#modes button"))
    element.setAttribute("aria-pressed", String(viewer.mode === element.dataset.key));
  for (let element of document.querySelectorAll<HTMLButtonElement>("#looks .look")) {
    const key = element.dataset.key!;
    const value3 = (uiState.tour?.active || viewer.design.key) === key;
    element.classList.toggle("active", value3);
    element.setAttribute("aria-pressed", String(value3));
    if (!uiState.tour) {
      const value4 = isEditedLayout(value3 ? viewer.design : uiState.drafts[key]);
      if (element.classList.contains("changed") !== value4) {
        element.classList.toggle("changed", value4);
        element.title =
          "Whole home \xB7 " + presetLabel(key) + (value4 ? " \xB7 Edited" : "");
        element.setAttribute("aria-label", element.title);
        element.querySelector(".check")!.innerHTML = value4
          ? iconSvg("Pencil", 11) + "<em>Edited</em>"
          : iconSvg("Check", 12);
      }
    }
  }
  byId("hints").innerHTML = viewer.tilted
    ? (uiState.edit ? "" : "<span>" + iconSvg("Footprints", 14) + "Click to walk</span>") +
      "<span>" +
      iconSvg("Mouse", 14) +
      "Drag to orbit</span>"
    : viewer.mode === "plan"
      ? uiState.edit
        ? "<span>" + iconSvg("Move", 14) + "Drag to move</span>"
        : "<span>" + iconSvg("MousePointer2", 14) + "Choose a room</span>"
      : "<span><kbd>W A S D</kbd> Move</span><span>" +
        iconSvg("Mouse", 14) +
        "Drag to " +
        (viewer.mode === "first" ? "look" : "orbit") +
        "</span>";
}
function renderPopover(input: string, viewer: any, input2: any): string {
  return input === "rooms"
    ? '<h3 class="head"><span>Residence 1.2 B</span><span>Walk</span></h3>' +
        roomViews
          .map(
            (roomView) =>
              '<div class="roomLine">' +
              menuRow(
                "room",
                roomView.title,
                roomIcons[roomView.id],
                roomView.id,
                roomView.size || "",
                roomView.id === viewer.room,
              ) +
              iconButton(
                "walk",
                "Footprints",
                "Walk to " + roomView.title.toLowerCase(),
                roomView.id,
                "step",
              ) +
              "</div>",
          )
          .join("") +
        '<hr><h3>Window views</h3><div class="windowChoices">' +
        windowOutlooks
          .map((windowOutlook) => menuRow("outlook", windowOutlook.title, "Eye", windowOutlook.id))
          .join("") +
        "</div>" +
        (input2.tour ? "" : "<hr>" + menuRow("references", "Photos & plan", "Images"))
    : input2.tour
      ? menuRow("restart", "Restart tour", "RefreshCcw") +
        (input2.tour.changes ? menuRow("compare", "Compare layouts", "SquareSplitHorizontal") : "") +
        menuRow("present", "Hide controls", "Eye", "", "H") +
        (document.fullscreenEnabled
          ? menuRow("screen", document.fullscreenElement ? "Exit full screen" : "Full screen", "Fullscreen")
          : "") +
        menuRow("snap", "Save a photo", "Camera") +
        menuRow("settings", "Settings", "Settings2") +
        menuRow("help", "Controls", "Keyboard", "", "?")
      : input === "colors"
        ? "<h3>Color palette</h3>" + paletteChoices(viewer.design)
        : menuRow("versions", "Saved versions", "Bookmark") +
          menuRow("compare", "Compare layouts", "SquareSplitHorizontal") +
          menuRow("references", "Photos & plan", "Images") +
          "<hr>" +
          menuRow("present", "Hide controls", "Eye", "", "H") +
          (document.fullscreenEnabled
            ? menuRow("screen", document.fullscreenElement ? "Exit full screen" : "Full screen", "Fullscreen")
            : "") +
          "<hr>" +
          menuRow("tour", "Download buyer tour", "Download") +
          menuRow("snap", "Save a photo", "Camera") +
          menuRow("glb", input2.exporting ? "Exporting model\u2026" : "Download 3D model", "Box") +
          menuRow("export", "Export layout", "FileDown") +
          menuRow("import", "Open layout", "FileUp") +
          "<hr>" +
          menuRow("reset", "Reset this layout", "RefreshCcw") +
          menuRow("settings", "Settings", "Settings2") +
          menuRow("help", "Controls", "Keyboard", "", "?");
}

export { renderBootChrome, renderChrome, renderPopover };
