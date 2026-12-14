// Constants shared by the WebGL shader and the CPU fallback, so the two agree.
export const tuning = {
  softMix: 0.8, softLift: 0.03, softEdgeLow: 0.04, softEdgeHigh: 0.18, softRadius: 0.012,
  leakColor: [1, 0.55, 0.25], leakAt: [0.04, 0.08], leakReach: 0.95, leakMix: 0.8,
  vignetteStart: 0.45, vignetteMix: 0.75,
  grainMix: 0.28, grainCell: 2,
};
