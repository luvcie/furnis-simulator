import { furnitureCatalog } from "../../../design/catalog.ts";
import { wallPlacement } from "../scene/coordinates.ts";
import { clamp } from "../scene/math.ts";
import { byId } from "./dom.ts";
import type { ResidenceViewer } from "../scene/residence-scene.ts";
import type { DesignEditor } from "./edit-session.ts";

function bindViewportInput(
  viewer: ResidenceViewer,
  uiState: any,
  editor: DesignEditor,
  dispatch: (action: string, key?: string, trigger?: any) => void,
  notify: (message: string, duration?: number) => void,
) {
  const canvas = viewer.canvas;
  const pointers = new Map<number, { x: number; y: number }>();
  let drag: any = null;
  let pinchDistance = 0;
  let stickPointerId: number | null = null;
  let queuedDragPosition: { x: number; y: number } | null = null;
  let dragFrame: number | undefined;

  function applyDragPosition() {
    dragFrame = undefined;
    if (!queuedDragPosition) return;
    const { x, y } = queuedDragPosition;
    queuedDragPosition = null;
    moveFurniture(drag, x, y);
  }

  function cancelDragFrame() {
    if (dragFrame !== undefined) cancelAnimationFrame(dragFrame);
    dragFrame = undefined;
    queuedDragPosition = null;
  }

  function queueDragPosition(x: number, y: number) {
    queuedDragPosition = { x, y };
    dragFrame ??= requestAnimationFrame(applyDragPosition);
  }
  const viewportBlocked = () => byId<HTMLDialogElement>("dialog").open || Boolean(uiState.compare);
  function stopDrag() {
    cancelDragFrame();
    if (drag && drag.moving) {
      editor.release(true);
    }
    drag = null;
    pinchDistance = 0;
    pointers.clear();
    canvas.classList.remove("dragging");
  }
  function resetStick() {
    viewer.joy = { x: 0, y: 0 };
    stickPointerId = null;
    (byId("stickPad").firstElementChild as HTMLElement).style.transform = "";
  }
  function stop() {
    stopDrag();
    viewer.stop();
    resetStick();
  }
  function beginFurnitureDrag(gesture: any) {
    if (!uiState.edit || !gesture.item || gesture.button !== 0 || gesture.forceLook) return false;
    const definition = furnitureCatalog[gesture.item.kind];
    if (definition.flat && viewer.selected !== gesture.item.id) return false;
    if (viewer.selected !== gesture.item.id) editor.open(gesture.item.id);
    gesture.onWall = definition.wall;
    gesture.planeHeight = viewer.mode === "first" ? clamp(gesture.hit.point.y, 0, 1.11) : 0;
    gesture.anchor = gesture.onWall
      ? viewer.wallAt(gesture.x, gesture.y, gesture.item)
      : viewer.floorAt(gesture.x, gesture.y, gesture.planeHeight);
    return !!gesture.anchor;
  }
  function moveFurniture(gesture: any, clientX: number, clientY: number) {
    const { item, anchor } = gesture;
    if (gesture.onWall) {
      const placement = viewer.wallAt(clientX, clientY, item);
      if (placement) {
        editor.preview({
          ...item,
          ...wallPlacement(
            item.site,
            item.offset + placement.offset - anchor.offset,
            item.y + placement.y - anchor.y,
          ),
        });
      }
    } else {
      const placement = viewer.floorAt(clientX, clientY, gesture.planeHeight);
      if (placement) {
        editor.preview({ ...item, x: item.x + placement.x - anchor.x, z: item.z + placement.z - anchor.z });
      }
    }
  }
  function handleCanvasTap(gesture: any) {
    const hit = gesture.hit;
    if (!hit) return;
    const item = gesture.item;
    if (item && !uiState.clean && !uiState.tour && (!furnitureCatalog[item.kind].flat || uiState.edit)) {
      editor.open(item.id, "items", viewer.mode === "first");
      return;
    }
    if (viewer.selected) {
      editor.open(null, "items");
      return;
    }
    if (viewer.mode === "first" && !uiState.edit) {
      const mirror = viewer.shell.mirrors.find((mirror2: any) => mirror2.parent === hit.object.parent);
      if (mirror && viewer.faceMirror(mirror)) return;
    }
    if (uiState.edit && viewer.mode === "plan" && !uiState.clean && hit.normal?.y > 0.5) {
      dispatch("pickRoom", "", hit.point);
      return;
    }
    if (!(viewer.mode === "plan" && (!hit.normal || hit.normal.y < 0.34))) {
      if (hit.normal?.y < 0.4 && hit.point.y > 0.15) {
        const normal = hit.normal;
        const walkX = hit.point.x + normal.x * 0.61;
        const walkZ = hit.point.z + normal.z * 0.61;
        if (!viewer.walkTo(walkX, walkZ)) {
          notify("Choose a clear spot on the floor");
        }
        return;
      }
      if (!viewer.walkTo(hit.point.x, hit.point.z)) {
        notify("Choose a clear spot on the floor");
      }
    }
  }
  const pointerDistance = () => {
    const [first, second] = Array.from(pointers.values());
    return Math.hypot(first.x - second.x, first.y - second.y);
  };
  canvas.addEventListener("pointerdown", (event) => {
    if (viewportBlocked() || event.button > 2) return;
    if (uiState.pop) {
      dispatch("dismiss");
      return;
    }
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    const x2 = event.clientX;
    const y2 = event.clientY;
    pointers.set(event.pointerId, { x: x2, y: y2 });
    if (pointers.size > 1) {
      cancelDragFrame();
      if (drag?.moving) {
        editor.release(true);
      }
      drag = null;
      pinchDistance = pointerDistance();
      return;
    }
    const hit = viewer.pick(x2, y2);
    const item = hit?.id ? viewer.design.items.find((item2) => item2.id === hit.id) : null;
    drag = {
      id: event.pointerId,
      button: event.button,
      x: x2,
      y: y2,
      lastX: x2,
      lastY: y2,
      forceLook: event.altKey || event.shiftKey,
      hit,
      item,
    };
    if (event.button === 0) {
      viewer.cancelPath();
    }
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!pointers.has(event.pointerId)) return;
    const { clientX, clientY } = event;
    pointers.set(event.pointerId, { x: clientX, y: clientY });
    if (pointers.size > 1) {
      const distance = pointerDistance();
      if (distance > 12 && pinchDistance > 12) viewer.zoomBy(pinchDistance / distance);
      pinchDistance = distance;
      return;
    }
    if (!drag || drag.id !== event.pointerId || viewportBlocked()) return;
    if (!drag.started) {
      const threshold = event.pointerType === "touch" ? 7 : 4;
      if (Math.hypot(drag.x - clientX, drag.y - clientY) < threshold) return;
      drag.started = true;
      drag.moving = beginFurnitureDrag(drag);
      canvas.classList.add("dragging");
    }
    if (drag.moving) {
      queueDragPosition(clientX, clientY);
    } else {
      viewer.look(clientX - drag.lastX, clientY - drag.lastY, drag.button !== 0 || drag.forceLook);
    }
    drag.lastX = clientX;
    drag.lastY = clientY;
  });
  function endPointer(event: PointerEvent) {
    pointers.delete(event.pointerId);
    if (!drag || drag.id !== event.pointerId) return;
    const canceled = event.type !== "pointerup" || viewportBlocked();
    if (dragFrame !== undefined) cancelAnimationFrame(dragFrame);
    if (drag.moving && !canceled) applyDragPosition();
    cancelDragFrame();
    const finishedDrag = drag;
    drag = null;
    canvas.classList.remove("dragging");
    if (finishedDrag.moving) {
      editor.release(canceled);
    } else if (!canceled && !finishedDrag.started && finishedDrag.button === 0) {
      handleCanvasTap(finishedDrag);
    }
  }
  for (let eventType of ["pointerup", "pointercancel", "lostpointercapture"] as const)
    canvas.addEventListener(eventType, endPointer);
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      if (!(viewportBlocked() || drag?.moving)) {
        viewer.zoomBy(
          Math.exp(
            clamp(
              (event.deltaY || event.deltaX) *
                (event.deltaMode === 1 ? 0.015 : event.ctrlKey ? 0.0078 : 0.00135),
              -0.48,
              0.48,
            ),
          ),
        );
      }
    },
    { passive: false },
  );
  const stickPad = byId("stickPad");
  const stickKnob = stickPad.firstElementChild as HTMLElement;
  function moveStick(event: PointerEvent) {
    if (event.pointerId !== stickPointerId) return;
    const bounds = stickPad.getBoundingClientRect();
    const stickRadius = bounds.width * 0.33;
    const offsetX = event.clientX - bounds.left - bounds.width * 0.5;
    const offsetY = event.clientY - bounds.top - bounds.height * 0.5;
    const distance = Math.max(stickRadius, Math.hypot(offsetX, offsetY));
    const x = offsetX / distance;
    const y = offsetY / distance;
    viewer.joy = { x, y };
    stickKnob.style.transform = `translate(${x * stickRadius}px, ${y * stickRadius}px)`;
  }
  stickPad.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    stickPointerId = event.pointerId;
    stickPad.setPointerCapture(event.pointerId);
    moveStick(event);
  });
  stickPad.addEventListener("pointermove", moveStick);
  for (let eventType of ["pointerup", "pointercancel", "lostpointercapture"] as const)
    stickPad.addEventListener(eventType, (event) => {
      if (event.pointerId === stickPointerId) {
        resetStick();
      }
    });
  const movementKeys = [
    "KeyW",
    "KeyA",
    "KeyS",
    "KeyD",
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "KeyQ",
    "KeyE",
    "ShiftLeft",
    "ShiftRight",
  ];
  window.addEventListener("keydown", (event) => {
    const target = event.target as HTMLElement | null;
    if (event.isComposing || event.defaultPrevented) return;
    if (event.code === "Escape") {
      if (byId<HTMLDialogElement>("dialog").open) return;
      if (drag) {
        stopDrag();
        return;
      }
      dispatch("backward");
      event.preventDefault();
      return;
    }
    if (viewportBlocked() || drag?.moving || target?.matches?.("input,select,textarea,[contenteditable]"))
      return;
    if ((event.ctrlKey || event.metaKey) && ["KeyZ", "KeyY"].includes(event.code)) {
      dispatch(event.code === "KeyY" || event.shiftKey ? "redo" : "undo");
      event.preventDefault();
      return;
    }
    if (event.ctrlKey || event.metaKey) return;
    if (movementKeys.includes(event.code)) {
      if (target !== canvas && target !== document.body) return;
      if (!event.code.startsWith("Shift")) {
        event.preventDefault();
        if (uiState.pop) {
          dispatch("dismiss");
        }
      }
      viewer.keys.add(event.code);
      return;
    }
    if (event.repeat) return;
    const shortcuts: Record<string, [string, string?]> = {
      KeyT: ["tilt"],
      KeyV: ["mode", viewer.mode === "first" ? "third" : "first"],
      KeyP: ["mode", viewer.mode === "plan" ? viewer.lastMode : "plan"],
      KeyC: ["snap"],
      KeyH: ["present"],
      KeyR: ["edit"],
      BracketLeft: ["rotate", "15"],
      BracketRight: ["rotate", "-15"],
      Equal: ["zoom", "-1"],
      Minus: ["zoom", "1"],
    };
    if (event.key === "?" || event.code === "F1") {
      event.preventDefault();
      dispatch("help");
    } else {
      if (viewer.selected && ["Delete", "Backspace"].includes(event.code)) {
        event.preventDefault();
        dispatch("remove", viewer.selected);
      } else {
        if (shortcuts[event.code]) {
          event.preventDefault();
          const [action, key] = shortcuts[event.code];
          dispatch(action, key);
        } else {
          if (/^[1-5]$/.test(event.key)) {
            dispatch("look", ["original", "minimal", "maximal", "modern", "office"][Number(event.key) - 1]);
          }
        }
      }
    }
  });
  window.addEventListener("keyup", (event) => viewer.keys.delete(event.code));
  document.addEventListener("focusin", (event) => {
    if (event.target !== canvas) {
      viewer.keys.clear();
      viewer.joy = { x: 0, y: 0 };
    }
  });
  window.addEventListener("blur", stop);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stop();
    } else {
      viewer.mark();
    }
  });
  return { stop, stopDrag };
}

export { bindViewportInput };
