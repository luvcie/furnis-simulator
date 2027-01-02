import { parseSuggestions, type Suggestion } from "../inventory/suggestions.ts";
import { furnitureLabel, furnitureSurface, onSurface } from "../maps/belongings.ts";
import type { Compartment, MapFurnitureItem } from "../maps/schema.ts";
import { backupLimits } from "./backup.ts";
import { readPhoto } from "./storage.ts";

export interface PhotoSource {
  label: string;
  photoIds: string[];
  space?: Compartment;
}

export function photoContext(source: PhotoSource, piece?: MapFurnitureItem) {
  const { space } = source;
  const top = piece && furnitureSurface(piece);
  return {
    location: source.label.slice(0, 500),
    photoCount: source.photoIds.length,
    destination: piece && top && (space || top.supportsTop) ? {
      name: [furnitureLabel(piece), space?.label ?? "On top"].join(" › ").slice(0, 500),
      width: space?.width ?? top.width,
      depth: space?.depth ?? top.depth,
      height: space?.height,
      round: !space && top.round,
      existing: (piece.belongings ?? []).filter(item => onSurface(item, space?.id)).map(item => item.label.slice(0, 120)),
    } : undefined,
  };
}

export function mountLiveShare(
  root: HTMLElement, mapId: string, source: PhotoSource, piece: MapFurnitureItem | undefined,
  review: (items: Suggestion[]) => void, busy: (sharing: boolean) => void,
) {
  const context = photoContext(source, piece);
  const ids = [...source.photoIds];
  root.innerHTML = `
    <h3>Live photo review</h3>
    <p class="share-scope"></p>
    <p>The agent can request these photos one at a time. Its provider may process them remotely.</p>
    <button class="pine" type="button">Share with local agent</button>
    <p role="status"></p>
    <details><summary>Connect an agent</summary>
      <p>Configure a local stdio MCP server in your agent with this command from the Furnis project folder.</p>
      <code>bun run mcp --live</code>
      <p>Once connected, ask it to get the photo context and review the shared pictures. Sharing ends after a proposal, when you close this window or after 15 minutes.</p>
    </details>`;
  const button = root.querySelector("button")!;
  const status = root.querySelector('[role="status"]')!;
  const destination = context.destination;
  root.querySelector(".share-scope")!.textContent =
    `${context.location} · ${ids.length} photo${ids.length === 1 ? "" : "s"}. ` +
    (destination ? `Share measurements${destination.existing.length ? " and existing item names" : ""} for ${destination.name}.` :
      "View only. Choose a piece with a usable surface to get item suggestions.");
  if (!ids.length || ids.length > backupLimits.photos || !["127.0.0.1", "localhost"].includes(location.hostname)) {
    button.disabled = true;
    status.textContent = !ids.length ? "Add photos to this location first." :
      ids.length > backupLimits.photos ? "Share up to 256 photos at a time." : "Live sharing requires a local Furnis app.";
  }

  let socket: WebSocket | undefined;
  function stop(message = "Sharing stopped.") {
    const previous = socket;
    socket = undefined;
    previous?.close();
    button.textContent = "Share with local agent";
    button.className = "pine";
    status.textContent = message;
    busy(false);
  }

  button.onclick = () => {
    if (socket) return stop();
    const ws = new WebSocket("ws://127.0.0.1:8766/photos");
    socket = ws;
    busy(true);
    button.textContent = "Stop sharing";
    button.className = "secondary";
    status.textContent = "Connecting…";
    ws.onopen = () => {
      if (socket === ws) ws.send(JSON.stringify(context));
    };
    ws.onclose = event => {
      if (socket !== ws) return;
      stop(event.reason === "Expired" ? "Sharing expired." :
        "Disconnected. Check that the live MCP server is running and another tab isn’t sharing.");
    };
    ws.onmessage = async event => {
      if (socket !== ws) return;
      if (event.data === "ready") {
        status.textContent = destination ? "Connected. Ask your agent to inspect the photos and propose items." :
          "Connected. Ask your agent to inspect the photos.";
        return;
      }
      try {
        if (typeof event.data !== "string" || event.data.length > 512 * 1024) throw new Error();
        const message = JSON.parse(event.data);
        if (Number.isInteger(message.number) && message.number >= 1 && message.number <= ids.length) {
          const photo = await readPhoto(mapId, ids[message.number - 1]).catch(() => undefined);
          if (socket !== ws || ws.readyState !== WebSocket.OPEN) return;
          const available = photo && photo.size <= backupLimits.photoBytes;
          ws.send(available ? photo : "missing");
          status.textContent = available ? `Shared photo ${message.number} of ${ids.length}.` : "Photo unavailable.";
          return;
        }
        if (!piece || !destination) throw new Error();
        const { items } = parseSuggestions({ version: 1, apartmentId: mapId, furnitureId: piece.id, items: message.items });
        review(items);
        ws.send("received");
        stop("Suggestions received. Sharing stopped.");
        button.disabled = true;
      } catch {
        if (socket === ws && ws.readyState === WebSocket.OPEN) ws.send("invalid");
        status.textContent = "Invalid request. Ask your agent to check its suggestions.";
      }
    };
  };
  window.addEventListener("pagehide", stopSharing);
  function stopSharing() { if (socket) stop(); }
  return () => {
    window.removeEventListener("pagehide", stopSharing);
    stopSharing();
  };
}
