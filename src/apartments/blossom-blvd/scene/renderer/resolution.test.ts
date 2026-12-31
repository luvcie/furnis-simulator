import { expect, test } from "bun:test";
import { Camera } from "three";
import { RenderResolution } from "./resolution.ts";

test("canvas resolution keeps the existing scale and pixel limits", () => {
  const resolution = new RenderResolution();
  resolution.resize(820, 550, 1, false);
  expect(resolution.baseScale).toBe(1.28);
  resolution.resize(820, 550, 2, false);
  expect(resolution.baseScale).toBe(1.65);
  resolution.resize(1920, 1080, 2, true);
  expect(resolution.baseScale).toBe(Math.sqrt(1_960_000 / (1920 * 1080)));
});

test("Low Spec limits resolution and switching back restores the standard scale", () => {
  const resolution = new RenderResolution();
  resolution.resize(820, 550, 2, false, true);
  expect(resolution.baseScale).toBe(0.82);
  resolution.resize(1920, 1080, 2, false, true);
  expect(resolution.baseScale).toBe(Math.sqrt(800_000 / (1920 * 1080)));
  resolution.resize(820, 550, 2, false);
  expect(resolution.baseScale).toBe(1.65);
});

test("slow movement scales down and restores after the camera settles", () => {
  const resolution = new RenderResolution();
  const camera = new Camera();
  resolution.scaleForFrame(camera, true, true, 300);
  for (let frame = 1; frame < 6; frame++) {
    expect(resolution.scaleForFrame(camera, true, true, 300 + 50 * frame)).toBe(1);
  }
  expect(resolution.scaleForFrame(camera, true, true, 600)).toBe(0.79);
  expect(resolution.shouldRestore(782)).toBe(false);
  expect(resolution.shouldRestore(783)).toBe(true);
  expect(resolution.scaleForFrame(camera, true, false, 783)).toBe(1);
  expect(resolution.isDownscaled).toBe(false);
});

test("editing or a long gap resets the movement adaptation", () => {
  const camera = new Camera();
  for (const [adapt, time] of [
    [false, 650],
    [true, 866],
  ] as Array<[boolean, number]>) {
    const resolution = new RenderResolution();
    for (let t = 300; t <= 600; t += 50) {
      resolution.scaleForFrame(camera, true, true, t);
    }
    expect(resolution.isDownscaled).toBe(true);
    expect(resolution.scaleForFrame(camera, adapt, true, time)).toBe(1);
    expect(resolution.isDownscaled).toBe(false);
  }
});
