export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
/** Live mic / native spoken-word envelope. Geometry never supplies fake audio. */
export class WaveDynamics {
  constructor() {
    this.level = 0;
    this.phase = 0;
    this.time = 0;
    this.target = 0;
    this.stats = { peakLevel: 0, peakHeight: 0, frames: 0, quietFrames: 0 };
  }
  update(features, dt, active = true) {
    const elapsed = Number.isFinite(dt) ? clamp(dt, 0, 2) : 0;
    const step = Math.min(elapsed, 0.05);
    const target = active && Number.isFinite(features.level) ? clamp(features.level) : 0;
    this.time += step;
    this.level +=
      (target - this.level) * (1 - Math.exp(-elapsed / (target > this.level ? 0.028 : 0.085)));
    this.target = target;
    // Keep the traveling folds; their height follows syllables and pauses.
    this.phase += step * (0.78 + Math.pow(this.level, 0.55) * 0.28);
    this.stats.peakLevel = Math.max(this.stats.peakLevel, this.level);
    this.stats.frames++;
    if (this.level < 0.025) this.stats.quietFrames++;
    return this;
  }
  get amplitude() {
    return 0.1 + Math.pow(this.level, 0.75) * 0.98;
  }
}
