import { expect, test } from "bun:test";
import { getRoomView, isInsideFloor, roomAtPosition } from "./rooms.ts";

test("room boundaries keep the original door and hall transitions", () => {
  expect(roomAtPosition(6, 4.439)).toBe("bath");
  expect(roomAtPosition(6, 4.44)).toBe("ensuite");
  expect(roomAtPosition(6, 6.59)).toBe("primary");
  expect(roomAtPosition(4, 6)).toBe("hall");
  expect(roomAtPosition(4.2, 6)).toBe("living");
  expect(roomAtPosition(2.419, 8.18)).toBe("dining");
  expect(roomAtPosition(2.42, 8.18)).toBe("kitchen");
});

test("room lookup defaults to the living room and floor edges are inclusive", () => {
  expect(getRoomView("hall").eye[2]).toBe(Math.PI);
  expect(getRoomView("unknown").id).toBe("living");
  expect(isInsideFloor(-0.11, -0.04)).toBe(true);
  expect(isInsideFloor(-0.111, -0.04)).toBe(false);
  expect(isInsideFloor(6.7, 4.7)).toBe(true);
});
