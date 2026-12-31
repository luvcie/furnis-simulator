import { apartments } from "./apartments/catalog.ts";
import { viewerBundleUrl, type ApartmentListing, type ApartmentViewerBundle } from "./apartments/types.ts";
import { prepareResidence, showResidenceLoadError } from "./assets/load-residence.ts";
import { getCustomMap } from "./maps/storage.ts";
import { renderPicker } from "./picker.ts";
import { readGraphicsPreset } from "./viewer/graphics-settings.ts";

interface MountedView {
  readonly url: string;
  flush: () => Promise<boolean>;
  dispose: () => void;
}

let activeView: MountedView | null = null;

function unmountActiveView(): void {
  activeView?.dispose();
  activeView = null;
  const mount = document.getElementById("app-mount");
  if (mount) {
    mount.innerHTML = "";
    mount.hidden = true;
  }
}

async function openApartment(apartment: ApartmentListing): Promise<void> {
  const picker = document.getElementById("apartment-picker");
  const loading = document.getElementById("loading");
  const loadingTitle = loading?.querySelector(".loadingWord");
  if (!picker || !loading || !loadingTitle) throw new Error("Missing apartment loading screen");

  unmountActiveView();
  document.title = `${apartment.address} · Furnis Simulator`;
  picker.hidden = true;
  loadingTitle.textContent = apartment.address;
  loading.hidden = false;
  document.documentElement.style.setProperty("--opening-image", `url("${apartment.cover}")`);

  try {
    const response = await fetch(viewerBundleUrl(apartment.id), { credentials: "same-origin" });
    if (!response.ok) throw new Error("Could not load the apartment viewer");
    const viewer: ApartmentViewerBundle = await response.json();
    if (!(await prepareResidence(viewer.assets, loading))) return;

    const styles = document.createElement("style");
    styles.id = "viewer-styles";
    styles.textContent = viewer.styles;
    document.head.append(styles);
    loading.insertAdjacentHTML("beforebegin", viewer.markup);

    const credits = document.createElement("script");
    credits.type = "text/plain";
    credits.id = "credits";
    credits.textContent = viewer.credits;
    const runtime = document.createElement("script");
    runtime.id = "boot";
    runtime.textContent = viewer.runtime;
    document.body.append(credits, runtime);
  } catch {
    showResidenceLoadError(loading);
  }
}

async function openMapEditor(mapId: string | null, pushUrl = true, pieceId?: string): Promise<void> {
  const picker = document.getElementById("apartment-picker");
  const mount = document.getElementById("app-mount");
  if (!picker || !mount) throw new Error("Missing app mount");

  unmountActiveView();
  picker.hidden = true;
  mount.hidden = false;
  document.title = "Floor Plan Editor · Furnis Simulator";

  if (pushUrl) {
    const nextUrl = mapId ? `?editor=${encodeURIComponent(mapId)}` : "?editor=new";
    history.pushState(null, "", nextUrl);
  }

  const { mountMapEditor } = await import("./map-editor/map-editor.ts");
  activeView = mountMapEditor(mount, mapId, {
    onBack: () => navigateToPicker(),
    onOpen3D: (id) => void openCustomViewer(id, true),
  }, pieceId);
}

async function openCustomViewer(mapId: string, pushUrl = true): Promise<void> {
  const map = getCustomMap(mapId);
  if (!map) {
    navigateToPicker(false);
    return;
  }

  const picker = document.getElementById("apartment-picker");
  const mount = document.getElementById("app-mount");
  if (!picker || !mount) throw new Error("Missing app mount");

  unmountActiveView();
  picker.hidden = true;
  mount.hidden = false;
  document.title = `${map.name} · Furnis Simulator`;

  if (pushUrl) {
    const graphics = readGraphicsPreset();
    history.pushState(null, "", `?custom=${encodeURIComponent(map.id)}&graphics=${graphics}`);
  }

  const { mountCustomApartmentViewer } = await import("./custom-viewer/custom-viewer.ts");
  activeView = mountCustomApartmentViewer(mount, map, {
    onBack: () => navigateToPicker(),
    onEditMap: (updatedMap, pieceId) => void openMapEditor(updatedMap.id, true, pieceId),
  });
}

function navigateToPicker(pushUrl = true): void {
  unmountActiveView();
  const picker = document.getElementById("apartment-picker");
  if (picker) picker.hidden = false;
  document.title = "Apartments · Furnis Simulator";
  if (pushUrl) history.pushState(null, "", location.pathname);
  renderPicker(apartments, {
    onCreateMap: () => void openMapEditor(null, true),
    onEditMap: (id) => void openMapEditor(id, true),
    onOpenCustomMap: (id) => void openCustomViewer(id, true),
  });
}

function routeFromLocation(): void {
  const params = new URLSearchParams(location.search);
  const apartmentId = params.get("apartment");
  const apartment = apartments.find(({ id }) => id === apartmentId);
  if (apartment) {
    void openApartment(apartment);
    return;
  }

  const editorParam = params.get("editor");
  if (editorParam !== null) {
    void openMapEditor(editorParam === "new" || !editorParam ? null : editorParam, false);
    return;
  }

  const customParam = params.get("custom");
  if (customParam) {
    void openCustomViewer(customParam, false);
    return;
  }

  navigateToPicker(false);
}

window.addEventListener("popstate", async () => {
  // History changes the URL before we can finish saving the outgoing view.
  const view = activeView;
  if (view) {
    const saved = await view.flush();
    if (view !== activeView) return;
    if (!saved) {
      history.pushState(null, "", view.url);
      return;
    }
  }
  routeFromLocation();
});
routeFromLocation();
