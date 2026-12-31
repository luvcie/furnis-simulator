import { roomViews } from "../scene/rooms.ts";
import { designLabel } from "../design/layout-storage.ts";
import { escapeHtml, actionAttrs, iconButton, actionButton } from "./dom.ts";
import { graphicsPresets } from "../../../viewer/graphics-settings.ts";

function dialogHead(input: string, input2 = ""): string {
  return (
    '<div class="head title"><h2>' +
    escapeHtml(input) +
    "</h2>" +
    input2 +
    iconButton("close", "X", "Close") +
    "</div>"
  );
}
function versionsDialogBody(viewer: any, library: any): string {
  const value = library.saved
    .map(
      (viewer2: any) =>
        '<div class="versionRow"><button' +
        actionAttrs("restore", viewer2.id) +
        '><img src="' +
        viewer2.photo +
        '" alt=""><span><b>' +
        escapeHtml(viewer2.name) +
        "</b><small>" +
        designLabel(viewer2.design) +
        "</small></span></button>" +
        iconButton("compare", "SquareSplitHorizontal", "Compare with current layout", viewer2.id) +
        iconButton("forget", "Trash2", "Delete version", viewer2.id, "discard") +
        "</div>",
    )
    .join("");
  return (
    dialogHead("Saved versions") +
    '<form id="saveForm"><input type="text" autocomplete="off" id="versionName" maxlength="46" aria-label="Version name" value="' +
    designLabel(viewer.design) +
    '"><button type="submit" class="pine">Save</button></form>' +
    (value ? '<div class="saved">' + value + "</div>" : "") +
    '<p class="local">Saved in this browser. Export a layout to keep a copy.</p><div class="pair">' +
    actionButton("export", "Export layout", "FileDown", "", "secondary") +
    actionButton("tour", "Buyer tour", "Download", "", "secondary") +
    "</div>"
  );
}
const referencePhotos = [
  ...roomViews
    .filter((roomView) => roomView.photo)
    .map((roomView) => [roomView.id, roomView.title, roomView.photo + ".webp"]),
  ["plan", "Floor plan", "Plan.png"],
];
function referencesDialogBody(photoId?: string): string {
  const referencePhoto =
    referencePhotos.find((referencePhoto2) => referencePhoto2[0] === photoId) || referencePhotos[0];
  const media = window.MEDIA ?? {};
  return (
    dialogHead("2016 Blossom Blvd") +
    '<div class="reference"><img alt="' +
    referencePhoto[1] +
    '" src="' +
    media[referencePhoto[2]] +
    '"></div><div class="referenceTabs">' +
    referencePhotos
      .map(
        ([referencePhoto2, referencePhoto3, referencePhoto4]) =>
          "<button" +
          actionAttrs("references", referencePhoto2) +
          ' aria-pressed="' +
          (referencePhoto2 === referencePhoto[0]) +
          '"><img src="' +
          media[referencePhoto4] +
          '" alt="">' +
          referencePhoto3 +
          "</button>",
      )
      .join("") +
    "</div>" +
    actionButton(
      "viewRef",
      referencePhoto[0] === "plan" ? "Open floor plan" : "Go to " + referencePhoto[1].toLowerCase(),
      "ArrowUpRight",
      referencePhoto[0],
      "pine",
    )
  );
}
function controlsDialogBody(tourMode = false) {
  const entries = [
    ["Move", "W A S D", "or tap the floor"],
    ["Look or orbit", "Drag", "Q / E"],
    ["Walk faster", "Shift", ""],
    ["Zoom", "Scroll", "or pinch"],
    ["Switch perspective", "V", ""],
    ["Floor plan", "P", ""],
    ["Select furniture", "Click", ""],
    ["Move a piece", "Drag", "in Redesign"],
    ["Undo / redo", "\u2318 Z", "\u2318 \u21E7 Z"],
    ["Save a photo", "C", ""],
    ["Hide controls", "H", ""],
    ["Back", "Esc", ""],
  ];
  if (tourMode) {
    entries.splice(6, 3);
  } else {
    entries.splice(6, 0, ["Layouts", "1 \u2013 5", "whole home"], ["Redesign", "R", ""]);
  }
  entries.splice(6, 0, ["3D floor plan", "T", ""]);
  entries.splice(1, 0, ["Walk to a room", "Rooms", "then the footsteps"]);
  return (
    dialogHead("Controls") +
    '<div class="shortcuts">' +
    entries
      .map(
        ([entry, entry2, entry3]) =>
          "<div><span>" +
          entry +
          "</span><kbd>" +
          entry2 +
          "</kbd>" +
          (entry3 ? "<span>" + entry3 + "</span>" : "") +
          "</div>",
      )
      .join("") +
    "</div>"
  );
}

function settingsDialogBody(currentPreset: string): string {
  const choices = Object.entries(graphicsPresets)
    .map(
      ([preset, { label, description }]) => `
    <button class="graphicsChoice" type="button" data-action="graphics" data-key="${preset}"
      aria-pressed="${preset === currentPreset}">
      <strong>${label}</strong>
      <span>${description}</span>
    </button>
  `,
    )
    .join("");
  return (
    dialogHead("Settings") +
    '<fieldset class="graphicsSettings"><legend>Graphics</legend>' +
    choices +
    "</fieldset>"
  );
}

export {
  dialogHead,
  versionsDialogBody,
  referencePhotos,
  referencesDialogBody,
  controlsDialogBody,
  settingsDialogBody,
};
