// Presentation policy only: never alter the 120 Hz motor or direct pointer gain.
// A small window resists one-off OS stalls; repeated slow tails reduce cost.
// The floor holds the sheet at 80% linear resolution at worst: the phones we
// build for (4 GB / iPhone 11 and up) must never lose the pen to a slow tail.
export class FramePolicy {
  scale = 1;
  samples = [];
  fast = 0;
  observe(ms) {
    if (!(ms > 0 && ms < 1000)) return this.scale;
    this.samples.push(ms);
    if (this.samples.length < 8) return this.scale;
    const sorted = [...this.samples].sort((a, b) => a - b),
      p75 = sorted[5];
    this.samples = [];
    if (p75 > 40) {
      this.scale = Math.max(0.8, this.scale * 0.9);
      this.fast = 0;
    } else if (p75 < 18) {
      if (++this.fast >= 3) {
        this.scale = Math.min(1, this.scale + 0.05);
        this.fast = 0;
      }
    } else this.fast = 0;
    return this.scale;
  }
  resetWindow() {
    this.samples = [];
    this.fast = 0;
  }
}
export function summarizeFrames(samples) {
  const s = [...samples].sort((a, b) => a - b),
    at = (q) => (s.length ? s[Math.ceil(q * s.length) - 1] : null);
  return {
    samples: s.length,
    medianMs: at(0.5),
    p95Ms: at(0.95),
    hitchesOver50: s.filter((x) => x > 50).length,
  };
}
