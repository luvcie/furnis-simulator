import { furnitureCatalog } from "../../../design/catalog.ts";
import { rotateFloorOffset, wallPlacement } from "../scene/coordinates.ts";
import { getRoomView, isInsideFloor, roomAtPosition, roomViews, windowOutlooks, type RoomView } from "../scene/rooms.ts";
import { doorways, fittedStorage, obstacleRects, wallSites } from "../scene/shell.ts";
import { PI, wallHeight, playerRadius, clamp } from "../scene/math.ts";
import type { LayoutDesign, LayoutItem } from "./default-layouts.ts";

export interface Footprint {
  x: number;
  z: number;
  a: number;
  c: number;
  s: number;
  u: number;
  h: number;
  w: number;
  d: number;
  circle: boolean;
  rx: number;
  rz: number;
}

export interface Point2D {
  x: number;
  z: number;
}

export interface Pose2D extends Point2D {
  yaw: number;
  pitch: number;
  face: number;
  zoom?: number;
}

export type RoutePlanner = (start: Point2D, goal: Point2D | null | undefined) => Point2D[] | null;

function createFootprint(
  x: number,
  z: number,
  width: number,
  depth: number,
  angle = 0,
  circular = false,
): Footprint {
  const cosAngle = Math.cos(angle);
  const sinAngle = Math.sin(angle);
  const halfWidth = width / 2;
  const halfDepth = depth / 2;
  return {
    x,
    z,
    a: angle,
    c: cosAngle,
    s: sinAngle,
    u: halfWidth,
    h: halfDepth,
    w: width,
    d: depth,
    circle: circular,
    rx: circular ? halfWidth : Math.abs(cosAngle * halfWidth) + Math.abs(sinAngle * halfDepth),
    rz: circular ? halfDepth : Math.abs(sinAngle * halfWidth) + Math.abs(cosAngle * halfDepth),
  };
}
function itemFootprints(item: LayoutItem): Footprint[] {
  const definition = furnitureCatalog[item.kind];
  const scale = item.scale || 1;
  return definition.wall
    ? []
    : (definition.parts || [[0, 0, definition.w, definition.d ?? 0]]).map(([part, part2, part3, part4], index) => {
        const [component, component2] = rotateFloorOffset(part * scale, part2 * scale, item.a);
        return createFootprint(
          item.x + component,
          item.z + component2,
          part3 * scale,
          part4 * scale,
          item.a,
          Boolean(definition.round || (index === 0 && (item.kind === "bistro" || item.kind === "tulip"))),
        );
      });
}
const architectureFootprints: Footprint[] = obstacleRects.map(
  ([obstacleRect, obstacleRect2, obstacleRect3, obstacleRect4]) =>
    createFootprint(
      (obstacleRect + obstacleRect3) * 0.5,
      (obstacleRect2 + obstacleRect4) * 0.5,
      obstacleRect3 - obstacleRect,
      obstacleRect4 - obstacleRect2,
    ),
);
const doorwayFootprints: Footprint[] = doorways.map(([doorway, doorway2, doorway3, doorway4]) =>
  doorway === "x"
    ? createFootprint(doorway2, (doorway3 + doorway4) / 2, 0.67, doorway4 - doorway3)
    : createFootprint((doorway3 + doorway4) / 2, doorway2, doorway4 - doorway3, 0.67),
);
const fittedStorageZones = fittedStorage.map(([input, input2, input3, input4, input5, count], index) => {
  const offset = input5 === "west";
  const width = offset ? input4 - input2 : input3 - input;
  const zone = offset
    ? createFootprint(input - 0.8 / 2, (input2 + input4) / 2, 0.8, width)
    : createFootprint((input + input3) / 2, input4 + 0.8 / 2, width, 0.8);
  const panels = Array.from({ length: count }, (_entry, index2) => {
    const offset2 = (width * (index2 + 0.5)) / count;
    return offset ? { x: input - 0.435, z: input2 + offset2 } : { x: input + offset2, z: input4 + 0.435 };
  });
  return { zone, panels, room: index === 0 ? "guest" : index === 4 ? "primary" : "entry", width };
});
const entryDoorZone = createFootprint(9.949, 2.264, 0.943, 0.93);
const galleyZone = createFootprint(3.727, 9.552, 0.918, 2.688);
function pointHitsFootprint(footprint: Footprint, x: number, z: number, radius = playerRadius): boolean {
  const deltaX = x - footprint.x;
  const deltaZ = z - footprint.z;
  if (Math.abs(deltaX) >= footprint.rx + radius || Math.abs(deltaZ) >= footprint.rz + radius) return false;
  if (footprint.circle) return deltaX * deltaX + deltaZ * deltaZ < (footprint.u + radius) ** 2;
  const edgeDeltaX = Math.max(0, Math.abs(deltaX * footprint.c - deltaZ * footprint.s) - footprint.u);
  const edgeDeltaZ = Math.max(0, Math.abs(deltaZ * footprint.c + deltaX * footprint.s) - footprint.h);
  return edgeDeltaX * edgeDeltaX + edgeDeltaZ * edgeDeltaZ < radius * radius;
}
function separatedOnAxes(reference: Footprint, other: Footprint, padding: number): boolean {
  const cosDifference = Math.abs(reference.c * other.c + reference.s * other.s);
  const sinDifference = Math.abs(reference.s * other.c - reference.c * other.s);
  const deltaX = reference.x - other.x;
  const deltaZ = reference.z - other.z;
  return (
    Math.abs(deltaX * reference.c - deltaZ * reference.s) >=
      reference.u + other.u * cosDifference + other.h * sinDifference + padding ||
    Math.abs(deltaZ * reference.c + deltaX * reference.s) >=
      reference.h + other.h * cosDifference + other.u * sinDifference + padding
  );
}
function footprintsOverlap(first: Footprint, second: Footprint, padding = 0.014): boolean {
  return Math.abs(first.x - second.x) > first.rx + second.rx + padding ||
    Math.abs(first.z - second.z) > first.rz + second.rz + padding
    ? false
    : first.circle
      ? pointHitsFootprint(second, first.x, first.z, first.u + padding)
      : second.circle
        ? pointHitsFootprint(first, second.x, second.z, second.u + padding)
        : !separatedOnAxes(first, second, padding) && !separatedOnAxes(second, first, padding);
}
const isUsableWallSite = (siteId: number | undefined): siteId is number =>
  siteId !== undefined && !!wallSites[siteId] && ![2, 4, 8, 13].includes(siteId);
const floorItemHeightByKind: Record<string, number> = { shelf: 1.937, sideboard: 0.9, work: 1.34, writing: 0.8 };
const floorItemHeightByForm: Record<string, number> = {
  bed: 1.22,
  sofa: 1.005,
  armchair: 0.924,
  dining: 1.06,
  side: 0.61,
  coffee: 0.43,
};
function wallItemHitsFloor(wallItem: LayoutItem, floorItem: LayoutItem): boolean {
  const floorDefinition = furnitureCatalog[floorItem.kind];
  const wallDefinition = furnitureCatalog[wallItem.kind];
  const wallH = wallDefinition.h ?? 0;
  if (
    (floorItemHeightByKind[floorItem.kind] || floorItemHeightByForm[floorDefinition.form] || 0) *
      floorItem.scale <
    (wallItem.y ?? 0) - (wallH * wallItem.scale) / 2
  )
    return false;
  const wallFootprint = createFootprint(
    wallItem.x + 0.072 * Math.sin(wallItem.a),
    wallItem.z + 0.072 * Math.cos(wallItem.a),
    wallDefinition.w * wallItem.scale,
    0.155,
    wallItem.a,
  );
  return itemFootprints(floorItem).some((input) => footprintsOverlap(wallFootprint, input, 0.008));
}
function placementIssue(
  item: LayoutItem,
  items: LayoutItem[],
  protectDoorways = true,
  protectClearances = true,
): string {
  const definition = furnitureCatalog[item.kind];
  if (!definition || !Number.isFinite(item.scale) || item.scale < 0.38 || item.scale > 2.4) return "size";
  if (definition.wall) {
    if (!isUsableWallSite(item.site)) return "wall";
    const defH = definition.h ?? 0;
    const itemY = item.y ?? 0;
    const itemOffset = item.offset ?? 0;
    const value = wallSites[item.site]?.[3] || 0;
    if ([16, 17].includes(item.site) && itemY - defH * item.scale * 0.5 < 1.515) return "overlap";
    if (
      value < definition.w * item.scale + Math.abs(itemOffset) * 2 - 0.001 ||
      itemY < (defH * item.scale) / 2 + 0.27 ||
      itemY > wallHeight - 0.06 - defH * item.scale * 0.5
    )
      return "wall";
    for (let item2 of items) {
      if (item2.id === item.id) continue;
      if (item2.site == null && wallItemHitsFloor(item, item2)) return "overlap";
      if (item2.site !== item.site) continue;
      const value2 = furnitureCatalog[item2.kind];
      const def2H = value2.h ?? 0;
      if (
        Math.abs((item2.offset ?? 0) - itemOffset) <
          (definition.w * item.scale + value2.w * item2.scale) / 2 + 0.01 &&
        Math.abs((item2.y ?? 0) - itemY) < (defH * item.scale + def2H * item2.scale) / 2 + 0.01
      )
        return "overlap";
    }
    return "";
  }
  if (
    !definition.flat &&
    items.some(
      (item2) => item2.id !== item.id && furnitureCatalog[item2.kind].wall && wallItemHitsFloor(item2, item),
    )
  )
    return "overlap";
  for (let value of itemFootprints(item)) {
    if (!isInsideFloor(value.x, value.z)) return "floor";
    for (let architectureFootprint of architectureFootprints)
      if (footprintsOverlap(value, architectureFootprint, definition.flat ? 0.002 : 0.012)) return "wall";
    if (
      !definition.flat &&
      protectDoorways &&
      doorwayFootprints.some((doorwayFootprint) => footprintsOverlap(value, doorwayFootprint, 0.008))
    )
      return "door";
    if (!definition.flat && protectClearances) {
      if (
        fittedStorageZones.some((fittedStorageZone) =>
          footprintsOverlap(value, fittedStorageZone.zone, 0.004),
        )
      )
        return "closet";
      if (footprintsOverlap(value, entryDoorZone, 0.004)) return "door";
      if (footprintsOverlap(value, galleyZone, 0.004)) return "galley";
    }
    for (let item2 of items) {
      const value2 = furnitureCatalog[item2.kind];
      if (!(item2.id === item.id || value2.wall || !!value2.flat != !!definition.flat)) {
        for (let value3 of itemFootprints(item2))
          if (footprintsOverlap(value, value3, 0.008)) return item2.id;
      }
    }
  }
  return "";
}
function findWallPlacement(
  item: LayoutItem,
  items: LayoutItem[],
  roomId: string | null | undefined,
  targetX: number,
  targetZ: number,
  sameWallOnly = false,
): LayoutItem | null {
  const definition = furnitureCatalog[item.kind];
  const width = definition.w * item.scale;
  const height = (definition.h ?? 0) * item.scale;
  let bestPlacement: LayoutItem | null = null;
  let bestScore = 1 / 0;
  wallSites.forEach(([wallSite, wallSite2, wallSite3, wallSite4, wallSite5], index) => {
    if (
      wallSite5 !== roomId ||
      wallSite4 < width ||
      (sameWallOnly && index !== item.site) ||
      !isUsableWallSite(index)
    )
      return;
    const clampedValue = clamp(
      (targetX - wallSite) * Math.cos(wallSite3) - (targetZ - wallSite2) * Math.sin(wallSite3),
      -0.5 * (wallSite4 - width),
      0.5 * (wallSite4 - width),
    );
    const y2 = clamp(
      item.y || 1.669,
      ([16, 17].includes(index) ? 1.52 : 0.35) + height / 2,
      wallHeight - 0.062 - height / 2,
    );
    for (let value of [0, 0.31, -0.31, 0.58, -0.58, 0.77, -0.77])
      for (let index2 = 0; index2 <= Math.ceil(wallSite4 / 0.065) * 2; index2++) {
        const offset = (index2 % 2 === 0 ? 1 : -1) * Math.ceil(index2 / 2) * 0.065;
        const offset2 = clampedValue + offset;
        if (Math.abs(offset2) > (wallSite4 - width) / 2 + 1e-4) continue;
        const item2: LayoutItem = { ...item, ...wallPlacement(index, offset2, y2 + value) };
        if (placementIssue(item2, items)) continue;
        let offset3 = (targetX - item2.x) ** 2 + (targetZ - item2.z) ** 2 + value * value * 1.7;
        if (index === item.site) {
          offset3 -= 0.006;
        }
        if (offset3 < bestScore) {
          bestScore = offset3;
          bestPlacement = item2;
        }
      }
  });
  return bestPlacement;
}
function findFloorPlacement(
  item: LayoutItem,
  items: LayoutItem[],
  roomId: string | null | undefined,
  targetX: number,
  targetZ: number,
  searchRadius = 4,
  angles: number[] = [item.a],
): LayoutItem | null {
  if (furnitureCatalog[item.kind].wall) return findWallPlacement(item, items, roomId, targetX, targetZ);
  let bestPlacement: LayoutItem | null = null;
  let bestScore = 1 / 0;
  for (
    let ring = 0;
    ring <= Math.ceil(searchRadius / 0.07) && !((ring * 0.07) ** 2 > bestScore + 0.05);
    ring++
  ) {
    const sampleCount = ring === 0 ? 1 : Math.max(12, ring * 6);
    for (let sample = 0; sample < sampleCount; sample++) {
      const x2 = targetX + ring * 0.07 * Math.cos((2 * PI * sample) / sampleCount);
      const z = targetZ + ring * 0.07 * Math.sin((2 * PI * sample) / sampleCount);
      if (!((roomId && roomAtPosition(x2, z) !== roomId) || !isInsideFloor(x2, z)))
        for (let angleIndex = 0; angleIndex < angles.length; angleIndex++) {
          const candidate: LayoutItem = { ...item, x: x2, z, a: angles[angleIndex] };
          if (placementIssue(candidate, items)) continue;
          const score = (x2 - targetX) ** 2 + (z - targetZ) ** 2 + angleIndex * 0.021;
          if (score < bestScore) {
            bestPlacement = candidate;
            bestScore = score;
          }
          if (score === 0) return candidate;
        }
    }
  }
  return bestPlacement;
}
const primaryBedViewOverride = new WeakMap<Footprint[], boolean>();
function roomViewFor(obstacles: Footprint[], roomId: string): RoomView {
  const roomView = getRoomView(roomId);
  return roomId === "primary" && primaryBedViewOverride.get(obstacles)
    ? { ...roomView, eye: [7.83, 7.591, 2.452, -0.174], lens: 1.092 }
    : roomView;
}
function obstaclesForItems(items: LayoutItem[]): Footprint[] {
  const obstacles = architectureFootprints.slice();
  for (let item of items) {
    if (!furnitureCatalog[item.kind].flat && !furnitureCatalog[item.kind].wall) {
      obstacles.push(...itemFootprints(item));
      if (
        furnitureCatalog[item.kind].form === "bed" &&
        roomAtPosition(item.x, item.z) === "primary" &&
        Math.sin(item.a) > 0.73
      ) {
        primaryBedViewOverride.set(obstacles, true);
      }
    }
  }
  return obstacles;
}
function isPositionFree(obstacles: Footprint[], x: number, z: number, radius = playerRadius): boolean {
  if (!isInsideFloor(x, z)) return false;
  for (let index = 0; index < obstacles.length; index++)
    if (pointHitsFootprint(obstacles[index], x, z, radius)) return false;
  return true;
}
function slideMove(obstacles: Footprint[], pose: Point2D, deltaX: number, deltaZ: number): number {
  const steps = Math.ceil(Math.hypot(deltaX, deltaZ) / 0.036);
  const startX = pose.x;
  const startZ = pose.z;
  if (steps === 0) return 0;
  deltaX /= steps;
  deltaZ /= steps;
  for (let step = 0; step < steps; step++) {
    if (isPositionFree(obstacles, pose.x + deltaX, pose.z + deltaZ)) {
      pose.x += deltaX;
      pose.z += deltaZ;
      continue;
    }
    if (isPositionFree(obstacles, pose.x + deltaX, pose.z)) {
      pose.x += deltaX;
    }
    if (isPositionFree(obstacles, pose.x, pose.z + deltaZ)) {
      pose.z += deltaZ;
    }
  }
  return Math.hypot(pose.x - startX, pose.z - startZ);
}
function findFreePosition(
  obstacles: Footprint[],
  targetX: number,
  targetZ: number,
  roomId: string | null = null,
  searchRadius = 3,
): Point2D | null {
  if (isPositionFree(obstacles, targetX, targetZ) && (!roomId || roomAtPosition(targetX, targetZ) === roomId))
    return { x: targetX, z: targetZ };
  for (let ring = 1; ring <= Math.ceil(searchRadius / 0.05); ring++) {
    const radius = ring * 0.05;
    const sampleCount = ring * 6;
    for (let sample = 0; sample < sampleCount; sample++) {
      const angle = (PI * 2 * sample) / sampleCount;
      const x = targetX + radius * Math.cos(angle);
      const z = targetZ + radius * Math.sin(angle);
      if (isPositionFree(obstacles, x, z) && (!roomId || roomAtPosition(x, z) === roomId)) return { x, z };
    }
  }
  return null;
}
function roomStartPose(obstacles: Footprint[], roomId: string): Pose2D | null {
  const [x, z, yaw, pitch] = roomViewFor(obstacles, roomId).eye;
  const clearPosition = findFreePosition(obstacles, x, z, roomId);
  return clearPosition ? { ...clearPosition, yaw, pitch, face: yaw + PI } : null;
}
function windowPoseFor(windowId: string, routeTo: RoutePlanner, pose: Point2D | null | undefined): Pose2D | null {
  const outlook = windowOutlooks.find((windowOutlook) => windowOutlook.id === windowId);
  if (outlook && pose) {
    for (let [x, z, yaw, pitch, zoom] of outlook.sites)
      if (routeTo(pose, { x, z })) return { x, z, yaw, pitch, face: yaw + PI, zoom };
  }
  return null;
}
function isPathClear(
  obstacles: Footprint[],
  start: Point2D,
  goal: Point2D,
  radius = playerRadius + 0.002,
): boolean {
  const steps = Math.ceil(Math.hypot(goal.x - start.x, goal.z - start.z) / 0.039);
  for (let step = 1; step < steps; step++)
    if (
      !isPositionFree(
        obstacles,
        start.x + ((goal.x - start.x) * step) / steps,
        start.z + ((goal.z - start.z) * step) / steps,
        radius,
      )
    )
      return false;
  return true;
}
const navCellSize = 0.086;
const navColumns = 125;
const navRows = 135;
const navCellCenter = (cellIndex: number): Point2D => ({
  x: (cellIndex % navColumns) * navCellSize,
  z: Math.floor(cellIndex / navColumns) * navCellSize,
});
function createRoutePlanner(obstacles: Footprint[]): RoutePlanner {
  const cellCount = navColumns * navRows;
  const walkableCache = new Int8Array(cellCount);
  const isWalkableCell = (cellIndex: number): boolean => {
    if (cellIndex < 0 || cellIndex >= cellCount) return false;
    if (!walkableCache[cellIndex]) {
      const center = navCellCenter(cellIndex);
      walkableCache[cellIndex] = isPositionFree(obstacles, center.x, center.z, playerRadius + 0.027) ? 1 : -1;
    }
    return walkableCache[cellIndex] > 0;
  };
  function closestCell(pose: Point2D): number {
    const column = Math.round(pose.x / navCellSize);
    const row = Math.round(pose.z / navCellSize);
    let nearestDistanceSquared = Infinity;
    let nearestIndex = -1;
    for (let rowOffset = -3; rowOffset <= 3; rowOffset++)
      for (let columnOffset = -3; columnOffset <= 3; columnOffset++) {
        const cellIndex = column + columnOffset + navColumns * (row + rowOffset);
        const center = navCellCenter(cellIndex);
        const distanceSquared = (pose.x - center.x) ** 2 + (pose.z - center.z) ** 2;
        if (
          distanceSquared < nearestDistanceSquared &&
          isWalkableCell(cellIndex) &&
          isPathClear(obstacles, pose, center, playerRadius)
        ) {
          nearestIndex = cellIndex;
          nearestDistanceSquared = distanceSquared;
        }
      }
    return nearestIndex;
  }
  return (start: Point2D, goal: Point2D | null | undefined): Point2D[] | null => {
    if (!goal || !isPositionFree(obstacles, goal.x, goal.z) || !isPositionFree(obstacles, start.x, start.z))
      return null;
    if (isPathClear(obstacles, start, goal)) return [{ x: goal.x, z: goal.z }];
    const startCell = closestCell(start);
    const goalCell = closestCell(goal);
    if (startCell < 0 || goalCell < 0) return null;
    const travelCosts = new Float32Array(cellCount).fill(Infinity);
    const predecessors = new Int32Array(cellCount).fill(-1);
    const visited = new Uint8Array(cellCount);
    const frontier: Array<{ idx: number; score: number }> = [];
    function pushCell(idx: number, score: number): void {
      let heapIndex = frontier.length;
      for (; heapIndex > 0; ) {
        const parentIndex = (heapIndex - 1) >> 1;
        if (frontier[parentIndex].score <= score) break;
        frontier[heapIndex] = frontier[parentIndex];
        heapIndex = parentIndex;
      }
      frontier[heapIndex] = { idx, score };
    }
    function popCell(): number {
      const best = frontier[0];
      const tail = frontier.pop()!;
      if (!frontier.length) return best.idx;
      let heapIndex = 0;
      for (; 2 * heapIndex + 1 < frontier.length; ) {
        let childIndex = 2 * heapIndex + 1;
        if (childIndex + 1 < frontier.length && frontier[childIndex + 1].score < frontier[childIndex].score) {
          childIndex++;
        }
        if (frontier[childIndex].score >= tail.score) break;
        frontier[heapIndex] = frontier[childIndex];
        heapIndex = childIndex;
      }
      frontier[heapIndex] = tail;
      return best.idx;
    }
    travelCosts[startCell] = 0;
    pushCell(startCell, 0);
    while (frontier.length) {
      const currentCell = popCell();
      if (currentCell === goalCell) break;
      if (!visited[currentCell]) {
        visited[currentCell] = 1;
        for (let rowStep = -1; rowStep <= 1; rowStep++)
          for (let columnStep = -1; columnStep <= 1; columnStep++) {
            if (!columnStep && !rowStep) continue;
            const neighborCell = currentCell + columnStep + rowStep * navColumns;
            if (
              visited[neighborCell] ||
              !isWalkableCell(neighborCell) ||
              (columnStep &&
                rowStep &&
                (!isWalkableCell(currentCell + columnStep) ||
                  !isWalkableCell(currentCell + rowStep * navColumns)))
            )
              continue;
            const neighborCost = travelCosts[currentCell] + (columnStep && rowStep ? Math.SQRT2 : 1);
            if (neighborCost >= travelCosts[neighborCell]) continue;
            travelCosts[neighborCell] = neighborCost;
            predecessors[neighborCell] = currentCell;
            const remainingColumns = Math.abs((goalCell % navColumns) - (neighborCell % navColumns));
            const remainingRows = Math.abs(
              Math.floor(goalCell / navColumns) - Math.floor(neighborCell / navColumns),
            );
            pushCell(
              neighborCell,
              neighborCost +
                Math.max(remainingColumns, remainingRows) +
                0.41421 * Math.min(remainingColumns, remainingRows),
            );
          }
      }
    }
    if (!Number.isFinite(travelCosts[goalCell])) return null;
    const waypoints: Point2D[] = [{ x: goal.x, z: goal.z }];
    for (let cellIndex = goalCell; cellIndex !== -1; cellIndex = predecessors[cellIndex])
      waypoints.push(navCellCenter(cellIndex));
    waypoints.push(start);
    waypoints.reverse();
    const shortenedPath: Point2D[] = [];
    for (let waypointIndex = 0; waypointIndex < waypoints.length - 1; ) {
      let nextWaypoint = waypoints.length - 1;
      for (
        ;
        nextWaypoint > waypointIndex + 1 &&
        !isPathClear(obstacles, waypoints[waypointIndex], waypoints[nextWaypoint], playerRadius + 0.011);

      )
        nextWaypoint--;
      shortenedPath.push(waypoints[nextWaypoint]);
      waypointIndex = nextWaypoint;
    }
    return shortenedPath;
  };
}
function isLayoutWalkable(layout: LayoutDesign, player: Point2D, checkStoragePanels = true): boolean {
  const obstacles = obstaclesForItems(layout.items);
  const startPose =
    findFreePosition(obstacles, player.x, player.z, roomAtPosition(player.x, player.z)) ||
    findFreePosition(obstacles, player.x, player.z, null, 12);
  if (!startPose) return false;
  const routeTo = createRoutePlanner(obstacles);
  for (let room of roomViews) {
    const destination = roomStartPose(obstacles, room.id);
    if (!destination || !routeTo(startPose, destination)) return false;
  }
  if (checkStoragePanels) {
    for (let { panels: room } of fittedStorageZones)
      for (let destination of room) if (!routeTo(startPose, destination)) return false;
  }
  return true;
}

export {
  itemFootprints,
  isUsableWallSite,
  placementIssue,
  findWallPlacement,
  findFloorPlacement,
  roomViewFor,
  obstaclesForItems,
  isPositionFree,
  slideMove,
  findFreePosition,
  roomStartPose,
  windowPoseFor,
  createRoutePlanner,
  isLayoutWalkable,
};
