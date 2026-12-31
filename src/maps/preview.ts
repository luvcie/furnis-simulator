import { computeMapBounds, wallBasis } from "./geometry.ts";
import type { ApartmentMap } from "./schema.ts";

/** Render a crisp architectural SVG thumbnail for the apartment picker card or minimap. */
export function renderMapPreviewSvg(map: ApartmentMap): string {
  const bounds = computeMapBounds(map);
  const pad = Math.max(0.6, Math.max(bounds.width, bounds.depth) * 0.12);
  const vx = bounds.minX - pad;
  const vz = bounds.minZ - pad;
  const vw = bounds.width + pad * 2;
  const vh = bounds.depth + pad * 2;

  const roomMarkup = map.rooms
    .map((room) => {
      const fill =
        room.floor === "tile"
          ? "#e3e5e0"
          : room.floor === "concrete"
            ? "#dcdad3"
            : room.floor === "carpet"
              ? "#e7e0d4"
              : "#ebe5d8";
      const pts = room.points.map(([x, z]) => `${x.toFixed(2)},${z.toFixed(2)}`).join(" ");
      return `<polygon points="${pts}" fill="${fill}"/>`;
    })
    .join("");

  const wallMarkup = map.walls
    .map((wall) => {
      const t = Math.max(0.12, wall.thickness);
      return `<line x1="${wall.x1.toFixed(2)}" y1="${wall.z1.toFixed(2)}" x2="${wall.x2.toFixed(2)}" y2="${wall.z2.toFixed(2)}" stroke="#425047" stroke-width="${t.toFixed(2)}" stroke-linecap="square"/>`;
    })
    .join("");

  const openingMarkup = map.openings
    .map((opening) => {
      const wall = map.walls.find((w) => w.id === opening.wallId);
      if (!wall) return "";
      const { tx, tz } = wallBasis(wall);
      const x1 = wall.x1 + tx * (opening.offset - opening.width * 0.5);
      const z1 = wall.z1 + tz * (opening.offset - opening.width * 0.5);
      const x2 = wall.x1 + tx * (opening.offset + opening.width * 0.5);
      const z2 = wall.z1 + tz * (opening.offset + opening.width * 0.5);
      const stroke = opening.kind === "window" ? "#7eaeb3" : "#f5f3ee";
      const width = Math.max(0.14, wall.thickness + 0.03);
      return `<line x1="${x1.toFixed(2)}" y1="${z1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${z2.toFixed(2)}" stroke="${stroke}" stroke-width="${width.toFixed(2)}"/>`;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx.toFixed(2)} ${vz.toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}" preserveAspectRatio="xMidYMid meet"><rect x="${vx.toFixed(2)}" y="${vz.toFixed(2)}" width="${vw.toFixed(2)}" height="${vh.toFixed(2)}" fill="#f3f0e8"/>${roomMarkup}${wallMarkup}${openingMarkup}</svg>`;
}

export function renderMapPreviewDataUrl(map: ApartmentMap): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderMapPreviewSvg(map))}`;
}
