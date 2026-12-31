import { furnitureCatalog } from "../../../design/catalog.ts";
import { floorAreas, roomViews } from "../scene/rooms.ts";
import { blockedRects, wallRects, windowRects } from "../scene/shell.ts";
import { PI } from "../scene/math.ts";
import { itemFootprints } from "../design/placement.ts";

const rectSvg = ([input, input2, input3, input4]: readonly [number, number, number, number, ...unknown[]]): string =>
  '<rect x="' +
  input +
  '" y="' +
  input2 +
  '" width="' +
  (input3 - input) +
  '" height="' +
  (input4 - input2) +
  '" rx=".043"/>';
function minimapSvg(items: any[]): string {
  let markup = "";
  for (let item of items) {
    const definition = furnitureCatalog[item.kind];
    if (!(definition.wall || definition.flat))
      for (let value of itemFootprints(item))
        markup +=
          '<rect x="' +
          -value.u +
          '" y="' +
          -value.h +
          '" width="' +
          value.w +
          '" height="' +
          value.d +
          '" rx="' +
          (value.circle ? value.u : Math.min(0.13, value.h)) +
          '" transform="translate(' +
          value.x +
          " " +
          value.z +
          ") rotate(" +
          (-value.a * 180) / PI +
          ')"/>';
  }
  return (
    '<svg id="mini" viewBox="-.66 -.48 11.68 12.44" aria-hidden="true"><g fill="#eae8e0">' +
    floorAreas.map(rectSvg).join("") +
    '</g><g fill="#d0cabc" stroke="#b9b2a2" stroke-width=".047">' +
    markup +
    '</g><g fill="#c0bbaa">' +
    blockedRects.map(rectSvg).join("") +
    '</g><g fill="#58645a">' +
    wallRects.map(rectSvg).join("") +
    '</g><g fill="#91b5b8">' +
    windowRects.map(rectSvg).join("") +
    '</g><g id="you"><path fill="#3b8a73" opacity=".39" d="M0 0 L-1.29 -1.79 Q0 -2.55 1.29 -1.79Z"/><circle r=".42" fill="#17513d" stroke="#fff" stroke-width=".165"/><path d="M-.16 .11L0 -.215 .16 .11 0 .035Z" fill="white"/></g></svg>'
  );
}
const planLabelByRoom = {
  living: [2.54, 5.893],
  guest: [1.812, 1.862],
  dining: [1.22, 9.821],
  kitchen: [3.741, 9.311],
  primary: [6.89, 9.1],
  entry: [8.373, 1.785],
  bath: [6.878, 3.171],
  ensuite: [6.883, 5.627],
  hall: [4.421, 3.243],
};
function planLabelsHtml() {
  return (
    roomViews
      .map(
        (roomView) =>
          '<button data-action="room" data-key="' +
          roomView.id +
          '" class="planlabel" id="room-' +
          roomView.id +
          '">' +
          roomView.title +
          (roomView.size ? "<span>" + roomView.size + "</span>" : "") +
          "</button>",
      )
      .join("") + '<i id="floorPin"></i>'
  );
}
function syncPlanOverlay(viewer: any) {
  const { x, z, yaw } = viewer.player;
  const playerMarker = document.querySelector("#you");
  if (playerMarker) {
    playerMarker.setAttribute(
      "transform",
      "translate(" + x + " " + z + ") rotate(" + (-yaw * 180) / PI + ")",
    );
  }
  if (viewer.mode !== "plan") return;
  for (let [component, [component2, component3]] of Object.entries(planLabelByRoom)) {
    const [component4, component5] = viewer.point(component2, component3);
    const element = document.getElementById("room-" + component);
    if (element) {
      element.style.left = component4 + "px";
      element.style.top = component5 + "px";
      element.hidden =
        component4 < 17 || component5 < 18 || component4 > viewer.viewportWidth - 15 || component5 > viewer.viewportHeight - 15;
    }
  }
  const floorPin = document.querySelector<HTMLElement>("#floorPin");
  if (floorPin) {
    const [component, component2] = viewer.point(x, z);
    floorPin.style.left = component + "px";
    floorPin.style.top = component2 + "px";
    floorPin.style.setProperty("--angle", (-yaw * 180) / PI + "deg");
  }
}

export { minimapSvg, planLabelsHtml, syncPlanOverlay };
