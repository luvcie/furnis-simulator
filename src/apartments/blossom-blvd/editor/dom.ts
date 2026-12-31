import { iconSvg } from "./icons.ts";

const byId = <T extends HTMLElement = HTMLElement>(elementId: string): T =>
  document.getElementById(elementId) as T;
const escapeHtml = (text: unknown): string =>
  String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const actionAttrs = (action: string, key: string | number = ""): string =>
  ' data-action="' + action + '" data-key="' + escapeHtml(key) + '"';
const labelAttrs = (label: string): string =>
  ' title="' + escapeHtml(label) + '" aria-label="' + escapeHtml(label) + '"';
const iconButton = (
  action: string,
  icon: string,
  label: string,
  key: string | number = "",
  className = "",
  attributes = "",
): string =>
  '<button class="icon ' +
  className +
  '"' +
  labelAttrs(label) +
  actionAttrs(action, key) +
  " " +
  attributes +
  ">" +
  iconSvg(icon) +
  "</button>";
const actionButton = (
  action: string,
  label: string,
  icon = "",
  key: string | number = "",
  className = "ghost",
  attributes = "",
): string =>
  '<button class="' +
  className +
  '"' +
  actionAttrs(action, key) +
  " " +
  attributes +
  ">" +
  (icon ? iconSvg(icon, 17) : "") +
  "<span>" +
  escapeHtml(label) +
  "</span></button>";
const menuRow = (
  action: string,
  label: string,
  icon: string,
  key: string | number = "",
  hint = "",
  active = false,
): string =>
  '<button class="row' +
  (active ? " active" : "") +
  '"' +
  actionAttrs(action, key) +
  ">" +
  iconSvg(icon, 17) +
  escapeHtml(label) +
  (hint ? "<small>" + hint + "</small>" : "") +
  "</button>";
const viewModeOptions: readonly (readonly [string, string, string])[] = [
  ["first", "Eye", "First person"],
  ["third", "PersonStanding", "Third person"],
  ["plan", "Map", "Floor plan"],
];
const roomIcons: Record<string, string> = {
  living: "Sofa",
  dining: "Utensils",
  kitchen: "House",
  primary: "BedDouble",
  guest: "BedSingle",
  ensuite: "Bath",
  bath: "Bath",
  hall: "Footprints",
  entry: "Navigation",
};

export {
  byId,
  escapeHtml,
  actionAttrs,
  labelAttrs,
  iconButton,
  actionButton,
  menuRow,
  viewModeOptions,
  roomIcons,
};
