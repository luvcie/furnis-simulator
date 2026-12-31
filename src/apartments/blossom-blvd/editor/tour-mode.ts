import { createDefaultLayout } from "../design/default-layouts.ts";
import { createTourDocument } from "../export/tour.ts";
import { roomAtPosition } from "../scene/rooms.ts";
import { obstaclesForItems, findFreePosition } from "../design/placement.ts";
import { sanitizeLayout, layoutsMatch } from "../design/layout-storage.ts";
import { downloadFile, designExportName } from "../export/download.ts";

function readTourOpening() {
  const openingElement = document.getElementById("opening");
  if (!openingElement) return null;
  const { layout, view, photo, original } = JSON.parse(openingElement.textContent ?? "{}");
  const layout2 = sanitizeLayout(layout);
  return {
    chosen: layout2,
    view,
    photo,
    original,
    active: "proposal",
    changes: !layoutsMatch(layout2, createDefaultLayout()),
  };
}
function downloadTour(viewer: any, view: any, setView: (v: any) => void, originalAppMarkup: string) {
  const proposedLayout = viewer.design;
  const originalLayout = createDefaultLayout();
  const selectedItem = viewer.selected;
  const player = view.player;
  const obstacles = obstaclesForItems(originalLayout.items).concat(viewer.obstacles);
  const clearPosition =
    findFreePosition(obstacles, player.x, player.z, roomAtPosition(player.x, player.z), 4) ||
    findFreePosition(obstacles, player.x, player.z, null, 12);
  const tourView = { ...view, player: { ...player, ...clearPosition } };
  let originalPhoto;
  let proposedPhoto;

  try {
    viewer.select(null);
    viewer.updateDesign(originalLayout);
    setView(tourView);
    originalPhoto = viewer.snapshot(340, 0.849);
    viewer.updateDesign(proposedLayout);
    setView(tourView);
    proposedPhoto = viewer.snapshot(340, 0.849);
  } finally {
    if (viewer.design !== proposedLayout) viewer.updateDesign(proposedLayout);
    setView(view);
    viewer.select(selectedItem);
    viewer.render();
  }

  const tour = createTourDocument({
    opening: {
      layout: sanitizeLayout(proposedLayout),
      view: tourView,
      photo: proposedPhoto,
      original: originalPhoto,
    },
    media: (window as any).MEDIA ?? {},
    appMarkup: originalAppMarkup,
  });
  downloadFile(designExportName(proposedLayout) + " - Tour.html", tour);
}

export { readTourOpening, downloadTour };
