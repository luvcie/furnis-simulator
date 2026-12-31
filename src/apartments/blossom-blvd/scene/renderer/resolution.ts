import { type Camera, Matrix4 } from "three";

export class RenderResolution {
  #lastCameraWorld = new Matrix4();
  #lastProjection = new Matrix4();
  #lastFrameTime = 0;
  #slowFrames = 0;
  #restoreAt = 0;
  baseScale = 1;

  resize(width: number, height: number, pixelRatio: number, coarsePointer: boolean, lowSpec = false) {
    this.resetFrameClock();
    if (lowSpec) {
      this.resetAdaptation();
      this.baseScale = Math.min(0.82, Math.sqrt(800_000 / (width * height)));
      return;
    }
    const pixelBudget = coarsePointer ? 1_960_000 : 3_456_000;
    this.baseScale = Math.min(
      1.65,
      Math.max(pixelRatio || 1, 1.28),
      Math.sqrt(pixelBudget / (width * height)),
    );
  }

  resetFrameClock() {
    this.#lastFrameTime = 0;
  }

  resetAdaptation() {
    this.#slowFrames = 0;
    this.#restoreAt = 0;
  }

  get isDownscaled() {
    return this.#restoreAt !== 0;
  }

  shouldRestore(now = performance.now()) {
    return this.isDownscaled && now >= this.#restoreAt;
  }

  scaleForFrame(camera: Camera, canAdapt: boolean, moving: boolean, now = performance.now()): number {
    const interval = now - this.#lastFrameTime;
    const viewChanged =
      !this.#lastCameraWorld.equals(camera.matrixWorld) ||
      !this.#lastProjection.equals(camera.projectionMatrix);
    this.#lastCameraWorld.copy(camera.matrixWorld);
    this.#lastProjection.copy(camera.projectionMatrix);
    this.#lastFrameTime = now;

    if (!canAdapt || interval > 265) {
      this.resetAdaptation();
    } else if (viewChanged || moving) {
      this.#slowFrames = Math.max(0, Math.min(this.#slowFrames + (interval > 46 ? 1 : -2), 7));
      if (this.#slowFrames >= 6 || this.isDownscaled) this.#restoreAt = now + 183;
    } else if (now >= this.#restoreAt) {
      this.resetAdaptation();
    }

    return this.isDownscaled ? this.baseScale * 0.79 : this.baseScale;
  }
}
