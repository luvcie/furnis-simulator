import { furnitureCatalog } from "../../../design/catalog.ts";
import { createDefaultLayout } from "../design/default-layouts.ts";
import { layoutPresets } from "../../../design/finishes.ts";
import { getRoomView, roomAtPosition } from "../scene/rooms.ts";
import { PI, clamp } from "../scene/math.ts";
import {
  obstaclesForItems,
  isPositionFree,
  findFreePosition,
  windowPoseFor,
  isLayoutWalkable,
} from "../design/placement.ts";
import { preloadLayoutPhotos, prepareUploadedPhoto } from "../design/artwork.ts";
import {
  cloneLayout,
  createId,
  sanitizeLayout,
  layoutsMatch,
  loadLibrary,
  saveLibrary,
} from "../design/layout-storage.ts";
import { downloadFile, designExportName, exportLayoutJson } from "../export/download.ts";
import { exportResidenceGltf } from "../export/scene-glb.ts";
import { readTourOpening, downloadTour } from "./tour-mode.ts";
import { ResidenceViewer } from "../scene/residence-scene.ts";
import { iconSvg } from "./icons.ts";
import { byId, escapeHtml, actionButton } from "./dom.ts";
import { renderBootChrome, renderChrome, renderPopover } from "./view-panels.ts";
import { roomOfItem, formatFeet, formatDimensions, renderEditorPanel } from "./design-panel.ts";
import {
  dialogHead,
  versionsDialogBody,
  referencePhotos,
  referencesDialogBody,
  controlsDialogBody,
  settingsDialogBody,
} from "./dialogs.ts";
import { graphicsPresets, readGraphicsPreset, saveGraphicsPreset, type GraphicsPreset } from "../../../viewer/graphics-settings.ts";
import type { LayoutDesign, LayoutItem } from "../design/default-layouts.ts";
import { DesignEditor } from "./edit-session.ts";
import { bindViewportInput } from "./controls.ts";
import { minimapSvg, planLabelsHtml, syncPlanOverlay } from "./floor-plan.ts";

export async function initializeEditor() {
  if (!window.MEDIA) return;
  const originalAppMarkup =
    document.getElementById("app")!.outerHTML + document.getElementById("loading")!.outerHTML;
  const tourOpening = readTourOpening();
  const layoutLibrary = tourOpening
    ? { key: tourOpening.chosen.key, drafts: { [tourOpening.chosen.key]: tourOpening.chosen }, saved: [] }
    : loadLibrary();
  const uiState: any = {
    tour: tourOpening,
    drafts: layoutLibrary.drafts,
    edit: false,
    tab: "items",
    family: "Chairs",
    undo: [],
    redo: [],
    clean: false,
    space: null,
    pop: null,
    compare: null,
    exporting: false,
  };
  let viewer!: ResidenceViewer;
  let editor!: DesignEditor;
  let viewportInput!: ReturnType<typeof bindViewportInput>;
  let lastRoomId: string | null = null;
  let minimapItems: LayoutItem[] | null = null;
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  let dissolveAnimation: Animation | null = null;
  let startupFailed = false;
  const dialog = byId<HTMLDialogElement>("dialog");
  function showToast(message: string, duration = 2200) {
    const toast = byId("toast");
    if (toastTimer) {
      clearTimeout(toastTimer);
    }
    toast.textContent = message;
    toast.hidden = false;
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, duration);
  }
  function refreshUi(keepPanelScroll = false) {
    if (viewer.ready) {
      if (minimapItems !== viewer.design.items) {
        byId("graphic").innerHTML = minimapSvg(viewer.design.items);
        minimapItems = viewer.design.items;
      }
      renderChrome(viewer, uiState);
      renderEditorPanel(viewer, uiState, keepPanelScroll);
      if (
        viewer.viewportWidth !== viewer.canvas.clientWidth ||
        viewer.viewportHeight !== viewer.canvas.clientHeight
      ) {
        viewer.resize();
      }
      viewer.mark();
    }
  }
  function syncHud() {
    if (uiState.compare || !viewer.ready) return;
    const atWindow = uiState.atWindow;
    if (
      atWindow &&
      (uiState.edit ||
        viewer.mode === "plan" ||
        Math.abs(viewer.player.yaw - atWindow.yaw) > 0.18 ||
        Math.hypot(viewer.player.x - atWindow.x, viewer.player.z - atWindow.z) > 0.09)
    ) {
      uiState.atWindow = null;
      byId("app").classList.remove("atWindow");
    }
    syncPlanOverlay(viewer);
    const destination = byId("destination");
    const id = viewer.guide?.id;
    if (destination.dataset.room !== (id || "")) {
      destination.hidden = !id;
      destination.dataset.room = id || "";
      if (id) {
        destination.innerHTML =
          iconSvg("Footprints", 16) + "Walking to " + getRoomView(id).title.toLowerCase() + iconSvg("X", 15);
      }
    }
    if (viewer.room !== lastRoomId) {
      byId("roomName").textContent = getRoomView(viewer.room).title;
      lastRoomId = viewer.room;
      if (uiState.edit && !viewer.selected) {
        if (viewer.mode !== "plan" && viewer.moving) {
          uiState.space = null;
        }
        if (!uiState.space) {
          renderEditorPanel(viewer, uiState);
        }
      }
    }
  }
  function closePopover() {
    const popover = byId("popover");
    if (uiState.pop) {
      uiState.pop = null;
      popover.hidden = true;
      popover.innerHTML = "";
      byId("rooms").setAttribute("aria-expanded", "false");
      document.querySelector("#actions [data-action=more]")?.setAttribute("aria-expanded", "false");
    }
  }
  function openPopover(name: string) {
    const wasOpen = name === uiState.pop;
    closePopover();
    if (wasOpen) return;
    viewer.stop();
    const popover = byId("popover");
    uiState.pop = name;
    popover.className = "glass hud " + (name === "colors" ? "optionsPop" : name);
    popover.innerHTML = renderPopover(name, viewer, uiState);
    popover.hidden = false;
    if (name === "rooms") {
      byId("rooms").setAttribute("aria-expanded", "true");
    }
    if (name === "more") {
      document.querySelector("#actions [data-action=more]")?.setAttribute("aria-expanded", "true");
    }
  }
  function openDialog(markup: string, className = "") {
    closePopover();
    viewportInput.stop();
    dialog.className = className;
    dialog.innerHTML = markup;
    dialog.setAttribute("aria-label", dialog.querySelector("h2")?.textContent || "2016 Blossom Blvd");
    if (!dialog.open) {
      dialog.showModal();
    }
    if (className === "versions") {
      const input = byId<HTMLInputElement>("versionName");
      input.focus();
      input.select();
    }
  }
  function closeDialog() {
    if (dialog.open) {
      dialog.close();
    }
  }
  function openConfirmDialog(title: string, action: string, key: string, label: string) {
    openDialog(
      dialogHead(title) +
        '<div class="confirm">' +
        actionButton("close", "Cancel") +
        actionButton(action, label, "", key, "pine") +
        "</div>",
      "confirmBox",
    );
  }
  function blitFrame(canvas: HTMLCanvasElement) {
    viewer.render();
    canvas.width = viewer.canvas.width;
    canvas.height = viewer.canvas.height;
    canvas.getContext("2d")!.drawImage(viewer.canvas, 0, 0);
  }
  function withDissolve(update: () => void) {
    if (viewer.lowSpec || viewer.reduced || uiState.compare || viewer.viewportWidth < 590) {
      update();
      viewer.render();
      return;
    }
    const dissolveCanvas = byId<HTMLCanvasElement>("dissolve");
    if (dissolveAnimation) {
      dissolveAnimation.cancel();
    }
    blitFrame(dissolveCanvas);
    update();
    viewer.render();
    dissolveCanvas.hidden = false;
    const value = dissolveCanvas.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 225,
      easing: "ease-out",
      fill: "forwards",
    });
    dissolveAnimation = value;
    value.onfinish = () => {
      if (dissolveAnimation === value) {
        dissolveCanvas.hidden = true;
        value.cancel();
        dissolveAnimation = null;
      }
    };
  }
  function changeMode(mode: string) {
    if (!(!["first", "third", "plan"].includes(mode) || mode === viewer.mode)) {
      withDissolve(() => {
        viewer.setMode(mode);
        refreshUi(true);
      });
    }
  }
  function goToRoom(roomId: string, firstPerson = false) {
    const roomView = getRoomView(roomId);
    withDissolve(() => {
      if (firstPerson) {
        viewer.setMode("first");
      } else {
        if (viewer.mode === "plan") {
          viewer.setMode(viewer.lastMode);
        }
      }
      viewer.select(null);
      uiState.space = null;
      if (!viewer.teleport(roomView.id)) {
        showToast("No standing room here");
      }
      refreshUi();
    });
  }
  function goToWindow(windowId: string) {
    const pose = windowPoseFor(windowId, viewer.routeTo, viewer.player);
    if (!pose) {
      showToast("No clear route to this window");
      return;
    }
    withDissolve(() => {
      if (uiState.edit) {
        editor.close();
      }
      viewer.stop();
      if (viewer.mode === "plan") {
        viewer.setMode("first");
      }
      viewer.select(null);
      uiState.space = null;
      const { zoom, ...pose2 } = pose;
      Object.assign(viewer.player, pose2);
      viewer.zoom = viewer.viewportWidth / viewer.viewportHeight < 1 ? 1.06 : (zoom ?? 1);
      uiState.atWindow = pose2;
      byId("app").classList.add("atWindow");
      viewer.orbit = 0.385;
      viewer.range = 4.42;
      viewer.mark(true);
      refreshUi();
    });
  }
  function captureView() {
    return {
      mode: viewer.mode,
      lastMode: viewer.lastMode,
      player: { ...viewer.player },
      orbit: viewer.orbit,
      range: viewer.range,
      zoom: viewer.zoom,
      mapScale: viewer.mapScale,
      planX: viewer.planX,
      planZ: viewer.planZ,
      warm: viewer.warm,
      tilted: viewer.tilted,
      lowWalls: viewer.lowWalls,
      angle: viewer.angle,
      elevation: viewer.elevation,
    };
  }
  function applyView(view: any) {
    const player = view?.player;
    return !player ||
      !["first", "third", "plan"].includes(view.mode) ||
      ![
        player.x,
        player.z,
        player.yaw,
        player.pitch,
        player.face,
        view.orbit,
        view.range,
        view.zoom,
        view.planX,
        view.planZ,
        view.mapScale,
      ].every(Number.isFinite) ||
      !isPositionFree(viewer.obstacles, player.x, player.z)
      ? false
      : (Object.assign(viewer.player, {
          x: player.x,
          z: player.z,
          yaw: player.yaw % (2 * PI),
          pitch: clamp(player.pitch, -1.275, 1.17),
          face: player.face % (2 * PI),
        }),
        viewer.setMode(view.mode),
        (viewer.lastMode = view.lastMode === "third" ? "third" : "first"),
        (viewer.orbit = clamp(view.orbit, 0.37, 1.285)),
        (viewer.range = clamp(view.range, 2.33, 8.95)),
        (viewer.zoom = clamp(view.zoom, 0.85, 2.37)),
        (viewer.mapScale = clamp(view.mapScale, 0.76, 3.7)),
        (viewer.planX = clamp(view.planX, 0.1, 10.24)),
        (viewer.planZ = clamp(view.planZ, 0.1, 11.41)),
        view.mode === "plan" &&
          view.tilted === true &&
          [view.angle, view.elevation].every(Number.isFinite) &&
          ((viewer.tilted = true),
          (viewer.lowWalls = view.lowWalls === true),
          (viewer.angle = view.angle % (2 * PI)),
          (viewer.elevation = clamp(view.elevation, 0.571, 1.326))),
        viewer.setWarm(!!view.warm),
        true);
  }
  function saveVersion() {
    const versionName = byId<HTMLInputElement>("versionName");
    if (!versionName.value.trim()) {
      versionName.focus();
      return;
    }
    const name = versionName.value.trim().slice(0, 46);
    const photo = viewer.snapshot(344, 0.785);
    layoutLibrary.saved.unshift({
      id: createId(),
      name,
      photo,
      design: cloneLayout(viewer.design),
      view: captureView(),
    });
    closeDialog();
    if (saveLibrary(layoutLibrary)) {
      showToast("Saved \u201C" + name + "\u201D");
    } else {
      exportLayoutJson(viewer.design);
      showToast("Browser storage is full. A copy was exported.", 4400);
    }
  }
  function restoreVersion(versionId: string) {
    const savedVersion = layoutLibrary.saved.find((input) => input.id === versionId);
    if (savedVersion) {
      closeDialog();
      withDissolve(() => {
        editor.restore(savedVersion.design);
        uiState.space = null;
        if (!applyView(savedVersion.view)) {
          viewer.teleport("living");
        }
        refreshUi();
      });
      showToast(savedVersion.name);
    }
  }
  function compareChoices(): Array<[string, string, LayoutDesign]> {
    return tourOpening
      ? [
          ["original", "Original", createDefaultLayout()],
          ["proposal", "Proposed", tourOpening.chosen],
        ]
      : [
          ["current", "Current design", viewer.design],
          ...layoutPresets.map(({ id, label }): [string, string, LayoutDesign] => [id, label, createDefaultLayout(id)]),
          ...layoutLibrary.saved.map((viewer2): [string, string, LayoutDesign] => ["s-" + viewer2.id, viewer2.name, viewer2.design]),
        ];
  }
  function startComparison(input: string) {
    closeDialog();
    closePopover();
    if (uiState.compare) return;
    viewportInput.stop();
    if (dissolveAnimation) {
      dissolveAnimation.cancel();
      dissolveAnimation = null;
      byId("dissolve").hidden = true;
    }
    const design = viewer.design;
    const selected = viewer.selected;
    const value = layoutsMatch(design, createDefaultLayout());
    let left = input ? "s-" + input : "original";
    let right = tourOpening
      ? "proposal"
      : input
        ? "current"
        : value
          ? viewer.room === "guest"
            ? "office"
            : "maximal"
          : "current";
    const chosen = tourOpening ? tourOpening.chosen : design;
    if (
      !input &&
      viewer.room === "guest" &&
      (right === "office" ||
        chosen.items.some(
          (item) =>
            furnitureCatalog[item.kind].form === "desk" && item.x < 1.2 && roomOfItem(item) === "guest",
        ))
    ) {
      [left, right] = [right, left];
    }
    const compare = {
      current: design,
      view: captureView(),
      sel: selected,
      left,
      right,
      choices: compareChoices(),
    };
    const callback = (input2: string, input3: string) =>
      '<label class="compareChoice glass"><select id="' +
      input3 +
      '" aria-label="' +
      (input3 === "before" ? "Left" : "Right") +
      ' layout">' +
      compare.choices
        .map(
          ([choice, choice2]) =>
            '<option value="' +
            choice +
            '" ' +
            (choice === input2 ? "selected" : "") +
            ">" +
            escapeHtml(choice2) +
            "</option>",
        )
        .join("") +
      "</select>" +
      iconSvg("ChevronDown", 15) +
      "</label>";
    uiState.compare = compare;
    viewer.comparing = true;
    byId("toast").hidden = true;
    byId("app").classList.add("comparing");
    viewer.resize();
    byId("comparison").hidden = false;
    byId("comparisonUi").innerHTML =
      '<div class="compareTop">' +
      callback(left, "before") +
      callback(right, "after") +
      '</div><div class="seam"><i>' +
      iconSvg("MoveHorizontal", 21) +
      '</i></div><input aria-label="Comparison split" type="range" min="0" max="100" id="split" value="50"><div class="compareFoot glass">' +
      actionButton("endCompare", "Done", "Check", "", "pine") +
      "</div>";
    renderComparison();
  }
  function renderComparison() {
    const compare = uiState.compare;
    if (!compare) return;
    const callback = (input: string): LayoutDesign =>
      compare.choices.find((choice: any) => choice[0] === input)?.[2] || compare.current;
    const layout = callback(compare.left);
    const layout2 = callback(compare.right);
    const player = compare.view.player;
    const obstacles = obstaclesForItems(layout.items).concat(obstaclesForItems(layout2.items));
    const options =
      findFreePosition(obstacles, player.x, player.z, roomAtPosition(player.x, player.z), 4) ||
      findFreePosition(obstacles, player.x, player.z, null, 12);
    const options2 = { ...compare.view, player: { ...player, ...options } };
    viewer.select(null);
    viewer.updateDesign(layout);
    applyView(options2);
    blitFrame(byId<HTMLCanvasElement>("otherView"));
    viewer.updateDesign(layout2);
    applyView(options2);
    viewer.render();
  }
  function endComparison() {
    if (!uiState.compare) return;
    const { current, sel, view } = uiState.compare;
    viewer.comparing = false;
    viewer.updateDesign(current);
    applyView(view);
    viewer.select(sel);
    viewer.render();
    uiState.compare = null;
    byId("app").classList.remove("comparing");
    byId("comparison").hidden = true;
    byId("comparisonUi").innerHTML = "";
    byId("comparison").style.setProperty("--split", "50%");
    const otherView = byId<HTMLCanvasElement>("otherView");
    otherView.width = otherView.height = 1;
    refreshUi(true);
  }
  async function exportModel() {
    if (uiState.exporting) return;
    uiState.exporting = true;
    const filename = designExportName(viewer.design);
    showToast("Preparing 3D model\u2026", 6e4);
    await new Promise((input) => requestAnimationFrame(() => requestAnimationFrame(input)));
    try {
      const model = await exportResidenceGltf(viewer);
      downloadFile(filename + ".glb", model);
      showToast("3D model exported");
    } catch (model) {
      console.error(model);
      showToast("Could not finish the model export. Try again.", 4200);
    } finally {
      uiState.exporting = false;
    }
  }
  async function importLayout(file: File | null | undefined) {
    if (file)
      try {
        if (file.size > 14e6) throw Error();
        const documentData = JSON.parse(await file.text());
        if (documentData.version !== 1 || documentData.residence !== "2016 Blossom Blvd") throw Error();
        const layout = sanitizeLayout(documentData.layout);
        await preloadLayoutPhotos(layout);
        const [eye, eye2] = getRoomView("living").eye;
        if (!isLayoutWalkable(layout, { x: eye, z: eye2 }, false)) throw Error();
        withDissolve(() => {
          editor.restore(layout);
          uiState.space = null;
          refreshUi();
        });
        showToast("Layout opened");
      } catch {
        showToast("Choose a layout exported from this apartment", 3800);
      } finally {
        byId<HTMLInputElement>("import").value = "";
      }
  }
  async function handleArtworkUpload(fileInput: HTMLInputElement) {
    if (!fileInput.files?.length) return;
    const operation = fileInput.dataset.operation;
    try {
      const { kind, image } = await prepareUploadedPhoto(fileInput.files[0]);
      if (operation === "replace" && editor.selectedItem) {
        editor.replace(kind, image);
      } else {
        editor.add(kind, null, image);
      }
    } catch (err: any) {
      showToast(
        err?.message?.startsWith("Choose") ? err.message : "Choose a different JPG, PNG or WebP",
        3300,
      );
    } finally {
      fileInput.value = "";
    }
  }
  const tourActions = new Set([
    "rooms",
    "room",
    "outlook",
    "walk",
    "stopWalk",
    "mode",
    "tilt",
    "walls",
    "home",
    "time",
    "zoom",
    "look",
    "more",
    "settings",
    "graphics",
    "help",
    "close",
    "snap",
    "compare",
    "endCompare",
    "restart",
    "backward",
    "present",
    "screen",
    "dismiss",
  ]);
  function dispatchAction(action: string, key = "", trigger: any = null) {
    if (
      (tourOpening && !tourActions.has(action)) ||
      (uiState.compare && action !== "endCompare" && action !== "backward")
    )
      return;
    if (["rooms", "colors", "more"].includes(action)) {
      openPopover(action);
      return;
    }
    if (action === "backward") {
      if (dialog.open) {
        closeDialog();
      } else {
        if (viewer.guide) {
          viewer.stop();
        } else {
          if (uiState.compare) {
            endComparison();
          } else {
            if (uiState.pop) {
              closePopover();
            } else {
              if (uiState.clean) {
                dispatchAction("present");
              } else {
                if (viewer.selected) {
                  editor.open(null, "items");
                } else {
                  if (uiState.edit) {
                    editor.close();
                  } else {
                    if (viewer.mode === "plan") {
                      changeMode(viewer.lastMode);
                    } else {
                      viewer.stop();
                      byId("rooms").focus({ preventScroll: true });
                    }
                  }
                }
              }
            }
          }
        }
      }
      return;
    }
    if (action !== "dismiss") {
      byId("toast").hidden = true;
    }
    if (action !== "dismiss" && editor.draft) {
      editor.release(true);
    }
    closePopover();
    if (!["deleteSaved", "forget", "references", "graphics", "close"].includes(action) && dialog.open) {
      closeDialog();
    }
    switch (action) {
      case "mode":
        changeMode(key);
        break;
      case "room":
        goToRoom(key);
        break;
      case "outlook":
        goToWindow(key);
        break;
      case "walk":
        if (uiState.edit) {
          editor.close();
        }
        if (viewer.mode === "plan" && !viewer.tilted) {
          changeMode(viewer.lastMode);
        }
        if (!viewer.walkRoom(key)) {
          showToast("There is no clear route to that room");
        }
        break;
      case "stopWalk":
        viewer.stop();
        break;
      case "locate":
        goToRoom(key);
        break;
      case "pickRoom":
        uiState.space = roomAtPosition(trigger.x, trigger.z);
        refreshUi();
        break;
      case "tilt":
        withDissolve(() => {
          if (viewer.mode !== "plan") {
            viewer.setMode("plan");
          }
          viewer.tilt(!viewer.tilted);
          refreshUi(true);
        });
        break;
      case "walls":
        if (viewer.tilted) {
          withDissolve(() => {
            viewer.lowWalls = !viewer.lowWalls;
            viewer.mark(true);
            refreshUi(true);
          });
        }
        break;
      case "home":
        if (viewer.mode === "plan") {
          viewer.center();
          refreshUi(true);
        } else {
          goToRoom(viewer.room);
        }
        break;
      case "time":
        withDissolve(() => {
          viewer.setWarm(!viewer.warm);
          refreshUi(true);
        });
        break;
      case "zoom":
        viewer.zoomBy(Number(key) > 0 ? 1.17 : 1 / 1.17);
        break;
      case "look":
        if (tourOpening) {
          const key2 = key === "original" ? "base" : key === "minimal" ? "proposal" : key;
          if (["base", "proposal"].includes(key2) && tourOpening.active !== key2) {
            withDissolve(() => {
              tourOpening.active = key2;
              viewer.stop();
              viewer.updateDesign(key2 === "base" ? createDefaultLayout() : tourOpening.chosen);
              refreshUi();
            });
          }
        } else {
          if (key !== viewer.design.key) {
            withDissolve(() => editor.switchTo(key));
          }
        }
        break;
      case "edit":
        if (uiState.edit) {
          editor.close();
        } else {
          editor.open(null, "items");
        }
        break;
      case "closeEdit":
        editor.close();
        break;
      case "tab":
        editor.open(null, key);
        break;
      case "select":
        editor.open(key, "items", true);
        break;
      case "back":
        editor.open(null, uiState.tab);
        break;
      case "arrange":
        if (viewer.mode === "plan") {
          changeMode(viewer.lastMode);
          if (editor.selectedItem) {
            editor.focus(editor.selectedItem);
          }
        } else {
          changeMode("plan");
          showToast("Drag the selected piece to move it");
        }
        break;
      case "color":
        if (editor.selectedItem) {
          editor.setItem({ ...editor.selectedItem, color: key || null }, true, false);
        }
        break;
      case "wall":
        editor.paint(key);
        break;
      case "palette":
        withDissolve(() => editor.palette(key));
        break;
      case "replace":
        editor.replace(key);
        break;
      case "add":
        editor.add(key);
        break;
      case "duplicate":
        if (editor.selectedItem) {
          editor.add(editor.selectedItem.kind, editor.selectedItem);
        }
        break;
      case "remove":
        editor.remove(key);
        break;
      case "nudge": {
        const [nx, ny] = key.split(",").map(Number);
        editor.nudge(nx, ny);
        break;
      }
      case "rotate":
        editor.rotate(Number(key));
        break;
      case "strip":
        editor.clear(key, true);
        break;
      case "empty":
        editor.clear(key, false);
        break;
      case "undo":
        editor.step(false);
        break;
      case "redo":
        editor.step(true);
        break;
      case "reset": {
        const value = createDefaultLayout(viewer.design.key);
        if (layoutsMatch(value, viewer.design)) {
          showToast("This layout is already at its original settings");
        } else {
          withDissolve(() => editor.commit(value, null, false));
          showToast("Layout reset");
        }
        break;
      }
      case "help":
        openDialog(controlsDialogBody(Boolean(tourOpening)), "help");
        break;
      case "settings":
        openDialog(settingsDialogBody(viewer.graphicsPreset), "settings");
        break;
      case "graphics":
        if (Object.hasOwn(graphicsPresets, key)) {
          const preset = key as GraphicsPreset;
          viewer.setGraphicsPreset(preset);
          saveGraphicsPreset(preset);
          for (const choice of dialog.querySelectorAll<HTMLElement>('[data-action="graphics"]')) {
            choice.setAttribute("aria-pressed", String(choice.dataset.key === key));
          }
        }
        break;
      case "tour":
        viewer.stop();
        try {
          downloadTour(viewer, captureView(), applyView, originalAppMarkup);
          showToast("Tour downloaded");
        } catch {
          showToast("Could not prepare tour. Reset the room view and try again.", 3600);
        }
        break;
      case "restart":
        if (tourOpening) {
          withDissolve(() => {
            viewer.stop();
            tourOpening.active = "proposal";
            viewer.updateDesign(tourOpening.chosen);
            applyView(tourOpening.view);
            refreshUi();
          });
        }
        break;
      case "versions":
        openDialog(versionsDialogBody(viewer, layoutLibrary), "versions");
        break;
      case "restore":
        restoreVersion(key);
        break;
      case "forget":
        openConfirmDialog("Delete this saved version?", "deleteSaved", key, "Delete");
        break;
      case "deleteSaved":
        layoutLibrary.saved = layoutLibrary.saved.filter((input) => input.id !== key);
        if (!saveLibrary(layoutLibrary)) {
          showToast("Browser storage unavailable");
        }
        openDialog(versionsDialogBody(viewer, layoutLibrary), "versions");
        break;
      case "references":
        openDialog(referencesDialogBody(key || viewer.room), "photos");
        break;
      case "viewRef":
        if (key === "plan") {
          changeMode("plan");
        } else {
          goToRoom(key, true);
        }
        break;
      case "compare":
        startComparison(key);
        break;
      case "endCompare":
        endComparison();
        break;
      case "present":
        if (uiState.edit) {
          editor.close();
        }
        uiState.clean = !uiState.clean;
        refreshUi();
        break;
      case "screen":
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        } else {
          document.documentElement
            .requestFullscreen()
            .catch(() => showToast("Full screen is unavailable in this browser"));
        }
        break;
      case "snap": {
        viewer.stop();
        const title = viewer.mode === "plan" ? "Floor plan" : getRoomView(viewer.room).title;
        downloadFile(designExportName(viewer.design) + " - " + title + ".jpg", viewer.snapshot(3840, 0.978));
        showToast("Photo saved");
        break;
      }
      case "glb":
        exportModel();
        break;
      case "export":
        exportLayoutJson(viewer.design);
        break;
      case "artFile":
        byId("artUpload").dataset.operation = key;
        byId("artUpload").click();
        break;
      case "import":
        byId("import").click();
        break;
      case "close":
        closeDialog();
        break;
    }
  }
  function bindUiEvents() {
    viewportInput = bindViewportInput(viewer, uiState, editor, dispatchAction, showToast);
    document.addEventListener("click", (event) => {
      const target = event.target as HTMLElement | null;
      const element = target?.closest<HTMLButtonElement>("button[data-action]");
      if (element && !element.disabled) {
        const action = element.dataset.action!;
        dispatchAction(action, element.dataset.key || "");
        if (
          [
            "mode",
            "tilt",
            "walls",
            "room",
            "walk",
            "stopWalk",
            "look",
            "viewRef",
            "restore",
            "home",
            "endCompare",
            "restart",
            "closeEdit",
            "time",
            "present",
            "zoom",
            "palette",
          ].includes(action) &&
          !dialog.open &&
          !uiState.compare &&
          !uiState.pop
        ) {
          viewer.canvas.focus({ preventScroll: true });
        }
        return;
      }
      if (uiState.pop && !target?.closest("#popover")) {
        closePopover();
      }
      if (event.target === dialog) {
        const bounds = dialog.getBoundingClientRect();
        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        ) {
          closeDialog();
        }
      }
    });
    document.addEventListener("submit", (event) => {
      if ((event.target as HTMLElement | null)?.id === "saveForm") {
        event.preventDefault();
        saveVersion();
      }
    });
    document.addEventListener("input", (event) => {
      const target = event.target as HTMLInputElement;
      if (target.id === "split") {
        byId("comparison").style.setProperty("--split", target.value + "%");
      }
      if (target.id === "scale" || target.id === "hang") {
        byId(target.id + "Out").textContent =
          target.id === "scale" ? Math.round(100 * Number(target.value)) + "%" : formatFeet(Number(target.value));
        if (target.id === "scale" && editor.selectedItem) {
          byId("measure").textContent = formatDimensions(
            furnitureCatalog[editor.selectedItem.kind],
            Number(target.value),
          );
        }
        editor.adjust(target.id === "scale" ? "scale" : "y", Number(target.value));
      }
    });
    document.addEventListener("change", (event) => {
      const target = event.target as HTMLInputElement | HTMLSelectElement;
      const value = target.value;
      byId("toast").hidden = true;
      switch (target.id) {
        case "family":
          uiState.family = value;
          renderEditorPanel(viewer, uiState);
          break;
        case "roomLook":
          withDissolve(() => editor.styleRoom(value));
          break;
        case "space":
          if (viewer.mode !== "plan") {
            goToRoom(value);
          }
          uiState.space = value;
          refreshUi();
          break;
        case "artSite":
          editor.relocateArt(Number(value));
          break;
        case "scale":
        case "hang":
          editor.adjust(target.id === "scale" ? "scale" : "y", Number(value), true);
          break;
        case "colorColor":
          dispatchAction("color", value);
          break;
        case "wallColor":
          dispatchAction("wall", value);
          break;
        case "artUpload":
          handleArtworkUpload(target as HTMLInputElement);
          break;
        case "import":
          importLayout((target as HTMLInputElement).files?.[0]);
          break;
        case "before":
          uiState.compare.left = value;
          renderComparison();
          break;
        case "after":
          uiState.compare.right = value;
          renderComparison();
          break;
      }
    });
    new ResizeObserver(() => {
      if (
        !(
          viewer.viewportWidth === viewer.canvas.clientWidth &&
          viewer.viewportHeight === viewer.canvas.clientHeight
        )
      ) {
        viewer.resize();
        if (uiState.compare) {
          renderComparison();
        }
      }
    }).observe(viewer.canvas);
  }
  function showStartupError() {
    if (startupFailed) return;
    startupFailed = true;
    const loadingOverlay = byId("loading");
    if (tourOpening) {
      loadingOverlay.hidden = false;
      loadingOverlay.className = "error";
      loadingOverlay.innerHTML =
        '<div class="loadingWord">2016 Blossom Blvd</div><img id="preview" alt="Floor plan" src="' +
        window.MEDIA!["Plan.png"] +
        '"><p>Use a browser with WebGL 2 and hardware acceleration enabled.</p>';
      return;
    }
    loadingOverlay.className = "error";
    loadingOverlay.hidden = false;
    loadingOverlay.innerHTML =
      '<div class="loadingWord">2016 Blossom Blvd</div><img id="preview" src="' +
      window.MEDIA!["Living.webp"] +
      '" alt="Living room"><div class="fallbackNav">' +
      referencePhotos
        .map(
          ([referencePhoto, referencePhoto2, referencePhoto3]) =>
            '<button class="ghost" data-preview="' + referencePhoto3 + '">' + referencePhoto2 + "</button>",
        )
        .join("") +
      '</div><p>Open in a browser with WebGL 2 and hardware acceleration enabled to walk through the apartment.</p><button id="retry" class="pine">Try again</button>';
    byId("retry").onclick = () => location.reload();
    loadingOverlay.querySelectorAll<HTMLButtonElement>("button[data-preview]").forEach(
      (element) =>
        (element.onclick = () => {
          const preview = byId<HTMLImageElement>("preview");
          preview.src = window.MEDIA![element.dataset.preview!];
          preview.alt = element.textContent || "";
        }),
    );
  }
  async function startResidence() {
    renderBootChrome(tourOpening);
    byId("planLabels").innerHTML = planLabelsHtml();
    await Promise.all(
      [...Object.values(layoutLibrary.drafts), ...layoutLibrary.saved.map((viewer2) => viewer2.design)].map(
        async (layout) => {
          try {
            await preloadLayoutPhotos(layout);
          } catch {
            layout.items = layout.items.filter((item) => !item.image);
          }
        },
      ),
    );
    const openingPreset = new URLSearchParams(location.search).get("graphics");
    viewer = new ResidenceViewer(byId<HTMLCanvasElement>("view"), readGraphicsPreset(undefined, openingPreset));
    await viewer.start(layoutLibrary.drafts[layoutLibrary.key] || createDefaultLayout(layoutLibrary.key));
    if (tourOpening) {
      applyView(tourOpening.view);
    }
    if (new URLSearchParams(location.search).get("view") === "mirror") {
      viewer.faceMirror(viewer.shell.mirrors[0], true);
    }
    editor = new DesignEditor(viewer, uiState, layoutLibrary, refreshUi, showToast);
    editor.history(viewer.design.key);
    bindUiEvents();
    viewer.onChange = syncHud;
    refreshUi();
    viewer.render();
    byId("loading").hidden = true;
    viewer.canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      showStartupError();
    });
    let now = performance.now();
    function transform(input: number) {
      const value = Math.max(1e-5, (input - now) / 1e3);
      now = input;
      if (!startupFailed) {
        if (!uiState.compare && !document.hidden) {
          viewer.tick(value);
        }
        requestAnimationFrame(transform);
      }
    }
    requestAnimationFrame(transform);
  }
  startResidence().catch((error) => {
    console.error(error);
    showStartupError();
  });
}
