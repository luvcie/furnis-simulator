import { apartments } from "./apartments/catalog.ts";
import { viewerBundleUrl, type ApartmentListing, type ApartmentViewerBundle } from "./apartments/types.ts";
import { prepareResidence, showResidenceLoadError } from "./assets/load-residence.ts";
import type { ApartmentSession } from "./maps/attachment-session.ts";
import { renderPicker } from "./picker.ts";
import { readGraphicsPreset } from "./viewer/graphics-settings.ts";

interface MountedView {
  readonly url: string;
  flush: () => Promise<boolean>;
  dispose: () => void;
}

let activeView: MountedView | null = null;
let navigation = 0;

function unmountActiveView(): void {
  navigation++;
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

async function openCustomView(
  mapId: string | null,
  mode: "editor" | "viewer",
  pushUrl = true,
  pieceId?: string,
): Promise<void> {
  const picker = document.getElementById("apartment-picker");
  const mount = document.getElementById("app-mount");
  if (!picker || !mount) throw new Error("Missing app mount");

  unmountActiveView();
  const revision = navigation;
  picker.hidden = true;
  mount.hidden = false;
  if (pushUrl) {
    const id = encodeURIComponent(mapId ?? "new");
    const url = mode === "editor" ? `?editor=${id}` : `?custom=${id}&graphics=${readGraphicsPreset()}`;
    history.pushState(null, "", url);
  }

  let session: ApartmentSession | null = null;
  try {
    const [{ openAttachmentSession }, view] = await Promise.all([
      import("./maps/attachment-session.ts"),
      mode === "editor" ? import("./map-editor/map-editor.ts") : import("./custom-viewer/custom-viewer.ts"),
    ]);
    if (revision !== navigation) return;
    session = await openAttachmentSession(mapId);
    if (revision !== navigation) {
      session?.close();
      return;
    }
    if (session) {
      // Each view waits for its writes before navigating. A viewer conflict exits to the picker.
      const onBack = () => navigateToPicker();
      if ("mountMapEditor" in view) {
        document.title = "Floor Plan Editor · Furnis Simulator";
        activeView = view.mountMapEditor(mount, session, {
          onBack,
          onOpen3D: id => void openCustomView(id, "viewer"),
        }, pieceId);
      } else {
        document.title = `${session.map.name} · Furnis Simulator`;
        activeView = view.mountCustomApartmentViewer(mount, session, {
          onBack,
          onEditMap: (map, piece) => void openCustomView(map.id, "editor", true, piece),
        });
      }
      return;
    }
  } catch (error) {
    session?.close();
    if (revision !== navigation) return;
    console.error("Could not open apartment", error);
    alert("Could not open this apartment. Please try again.");
  }
  // Another tab may have deleted the apartment before we acquired the lock.
  history.replaceState(null, "", location.pathname);
  navigateToPicker(false);
}

function navigateToPicker(pushUrl = true): void {
  unmountActiveView();
  const picker = document.getElementById("apartment-picker");
  if (picker) picker.hidden = false;
  document.title = "Apartments · Furnis Simulator";
  if (pushUrl) history.pushState(null, "", location.pathname);
  renderPicker(apartments, {
    onCreateMap: () => void openCustomView(null, "editor"),
    onEditMap: (id) => void openCustomView(id, "editor"),
    onOpenCustomMap: (id) => void openCustomView(id, "viewer"),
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
    void openCustomView(editorParam === "new" || !editorParam ? null : editorParam, "editor", false);
    return;
  }

  const customParam = params.get("custom");
  if (customParam) {
    void openCustomView(customParam, "viewer", false);
    return;
  }

  navigateToPicker(false);
}

let flushingHistory: MountedView | null = null;
window.addEventListener("popstate", async () => {
  // Back and Forward already changed the URL. Flush once, then route to the latest location.
  const view = activeView;
  if (view) {
    if (flushingHistory === view) return;
    flushingHistory = view;
    let saved = false;
    try {
      saved = await view.flush();
    } catch (error) {
      console.error("Could not save before navigating", error);
    } finally {
      if (flushingHistory === view) flushingHistory = null;
    }
    // An in-app navigation that finished first has already pushed its own destination URL.
    if (view !== activeView) return;
    if (!saved) {
      history.pushState(null, "", view.url);
      return;
    }
  }
  routeFromLocation();
});
routeFromLocation();
