import type { FeatureRow, Observation } from './types';

/**
 * PHASE 4 — Time synchronization + PHASE 5 — Feature engineering.
 *
 * SoLEXS (soft X-ray, W/m²) and HEL1OS (hard X-ray, counts/s) are sampled
 * on the same 1-minute grid in our pipeline. This module:
 *   1. Pivots the two instrument streams onto a common timeline.
 *   2. Interpolates residual 1-sample gaps.
 *   3. Computes the full feature vector required by the forecasting engine.
 */

/** Linear interpolation between two numbers. */
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Pivot SoLEXS + HEL1OS onto a common timeline, interpolating gaps. */
export function synchronize(soft: Observation[], hard: Observation[]): {
  timestamps: string[];
  tIndex: number[];
  softFlux: number[];
  hardFlux: number[];
} {
  // Build a union timeline of all 1-minute bins.
  const softMap = new Map<string, number | null>();
  const hardMap = new Map<string, number | null>();
  soft.forEach((o) => softMap.set(o.timestamp, o.soft_xray_flux));
  hard.forEach((o) => hardMap.set(o.timestamp, o.hard_xray_flux));

  const allTs = Array.from(new Set([...softMap.keys(), ...hardMap.keys()])).sort();

  const softArr = allTs.map((t) => softMap.get(t) ?? null);
  const hardArr = allTs.map((t) => hardMap.get(t) ?? null);

  // Interpolate any remaining single-sample gaps.
  const interp = (arr: (number | null)[]): number[] => {
    const out = arr.map((v) => (v == null ? NaN : v));
    for (let i = 0; i < out.length; i++) {
      if (Number.isNaN(out[i])) {
        const prev = out[i - 1];
        const next = out[i + 1];
        if (Number.isFinite(prev) && Number.isFinite(next)) {
          out[i] = lerp(prev, next, 0.5);
        } else if (Number.isFinite(prev)) {
          out[i] = prev;
        } else if (Number.isFinite(next)) {
          out[i] = next;
        } else {
          out[i] = 0;
        }
      }
    }
    return out;
  };

  return {
    timestamps: allTs,
    tIndex: allTs.map((_, i) => i),
    softFlux: interp(softArr),
    hardFlux: interp(hardArr),
  };
}

/** Moving average over a window (right-aligned, partial windows use available data). */
function movingAverage(arr: number[], w: number): number[] {
  const out = new Array<number>(arr.length).fill(NaN);
  let sum = 0;
  for (let i = 0; i < arr.length; i++) {
    sum += arr[i];
    if (i >= w) sum -= arr[i - w];
    const count = Math.min(i + 1, w);
    out[i] = sum / count;
  }
  return out;
}

/** Rolling standard deviation over a window. */
function rollingStd(arr: number[], w: number): number[] {
  const out = new Array<number>(arr.length).fill(NaN);
  for (let i = 0; i < arr.length; i++) {
    const start = Math.max(0, i - w + 1);
    const slice = arr.slice(start, i + 1);
    const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
    const variance =
      slice.reduce((a, b) => a + (b - mean) ** 2, 0) / slice.length;
    out[i] = Math.sqrt(variance);
  }
  return out;
}

/** Rolling min/max. */
function rollingMinMax(arr: number[], w: number): { min: number[]; max: number[] } {
  const min = new Array<number>(arr.length).fill(NaN);
  const max = new Array<number>(arr.length).fill(NaN);
  for (let i = 0; i < arr.length; i++) {
    const start = Math.max(0, i - w + 1);
    const slice = arr.slice(start, i + 1);
    min[i] = Math.min(...slice);
    max[i] = Math.max(...slice);
  }
  return { min, max };
}

/** Count of local peaks (sample > both neighbours) within a window. */
function peakCount(arr: number[], w: number): number[] {
  const out = new Array<number>(arr.length).fill(0);
  for (let i = 0; i < arr.length; i++) {
    const start = Math.max(1, i - w + 1);
    let count = 0;
    for (let j = start; j < i; j++) {
      if (arr[j] > arr[j - 1] && arr[j] > arr[j + 1]) count++;
    }
    out[i] = count;
  }
  return out;
}

/** Simple linear-trend slope over window (least-squares). */
function rollingSlope(arr: number[], w: number): number[] {
  const out = new Array<number>(arr.length).fill(NaN);
  for (let i = 0; i < arr.length; i++) {
    const start = Math.max(0, i - w + 1);
    const slice = arr.slice(start, i + 1);
    const n = slice.length;
    const xs = Array.from({ length: n }, (_, k) => k);
    const xm = xs.reduce((a, b) => a + b, 0) / n;
    const ym = slice.reduce((a, b) => a + b, 0) / n;
    let num = 0;
    let den = 0;
    for (let k = 0; k < n; k++) {
      num += (xs[k] - xm) * (slice[k] - ym);
      den += (xs[k] - xm) ** 2;
    }
    out[i] = den === 0 ? 0 : num / den;
  }
  return out;
}

/**
 * Build the full feature matrix from synchronized streams.
 * Returns one FeatureRow per minute.
 */
export function engineerFeatures(
  timestamps: string[],
  tIndex: number[],
  softFlux: number[],
  hardFlux: number[],
  lastFlareIndex = -Infinity
): FeatureRow[] {
  const softMa5 = movingAverage(softFlux, 5);
  const softMa15 = movingAverage(softFlux, 15);
  const hardMa5 = movingAverage(hardFlux, 5);
  const hardMa15 = movingAverage(hardFlux, 15);
  const softRms15 = rollingStd(softFlux, 15);
  const hardRms15 = rollingStd(hardFlux, 15);
  const softRoc = softFlux.map((v, i) =>
    i === 0 ? 0 : (v - softFlux[i - 1]) / Math.max(Math.abs(softFlux[i - 1]), 1e-12)
  );
  const hardRoc = hardFlux.map((v, i) =>
    i === 0 ? 0 : (v - hardFlux[i - 1]) / Math.max(Math.abs(hardFlux[i - 1]), 1e-12)
  );
  const fluxGradient = softFlux.map((v, i) => i === 0 ? 0 : v - softFlux[i - 1]);
  const energyRatio = softFlux.map((s, i) => {
    const h = hardFlux[i];
    return h <= 0 ? 0 : s / (s + h * 1e-8);
  });
  const peakCount15 = peakCount(softFlux, 15);
  const softMM = rollingMinMax(softFlux, 15);
  const hardMM = rollingMinMax(hardFlux, 15);
  const varSoft15 = rollingStd(softFlux, 15).map((s) => s * s);
  const softHardRatio = softFlux.map((s, i) => {
    const h = hardFlux[i];
    return h <= 0 ? 0 : s / h;
  });
  const trendSoft30 = rollingSlope(softFlux, 30);

  return timestamps.map((ts, i) => ({
    timestamp: ts,
    t_index: tIndex[i],
    soft_xray_flux: softFlux[i],
    hard_xray_flux: hardFlux[i],
    soft_ma5: softMa5[i] ?? softFlux[i],
    soft_ma15: softMa15[i] ?? softFlux[i],
    hard_ma5: hardMa5[i] ?? hardFlux[i],
    hard_ma15: hardMa15[i] ?? hardFlux[i],
    soft_rms15: softRms15[i] ?? 0,
    hard_rms15: hardRms15[i] ?? 0,
    soft_roc: softRoc[i],
    hard_roc: hardRoc[i],
    flux_gradient: fluxGradient[i],
    energy_ratio: energyRatio[i],
    peak_count_15: peakCount15[i],
    rolling_max_soft_15: softMM.max[i] ?? softFlux[i],
    rolling_min_soft_15: softMM.min[i] ?? softFlux[i],
    rolling_max_hard_15: hardMM.max[i] ?? hardFlux[i],
    rolling_min_hard_15: hardMM.min[i] ?? hardFlux[i],
    variance_soft_15: varSoft15[i] ?? 0,
    soft_hard_ratio: softHardRatio[i],
    trend_soft_30: trendSoft30[i] ?? 0,
    previous_flare_delay_min: i - lastFlareIndex < 0 ? 9999 : i - lastFlareIndex,
  }));
}

/** Feature labels for XAI display. */
export const FEATURE_LABELS: Record<string, string> = {
  soft_xray_flux: 'Soft X-Ray Flux',
  hard_xray_flux: 'Hard X-Ray Intensity',
  soft_ma5: 'Soft Flux MA(5)',
  soft_ma15: 'Soft Flux MA(15)',
  hard_ma5: 'Hard Intensity MA(5)',
  hard_ma15: 'Hard Intensity MA(15)',
  soft_rms15: 'Soft Flux Volatility (15)',
  hard_rms15: 'Hard Intensity Volatility (15)',
  soft_roc: 'Soft Flux Rate of Change',
  hard_roc: 'Hard Intensity Rate of Change',
  flux_gradient: 'Flux Gradient',
  energy_ratio: 'Soft/Hard Energy Ratio',
  peak_count_15: 'Peak Count (15 min)',
  rolling_max_soft_15: 'Max Soft Flux (15 min)',
  rolling_min_soft_15: 'Min Soft Flux (15 min)',
  rolling_max_hard_15: 'Max Hard Intensity (15 min)',
  rolling_min_hard_15: 'Min Hard Intensity (15 min)',
  variance_soft_15: 'Soft Flux Variance (15 min)',
  soft_hard_ratio: 'Soft:Hard Ratio',
  trend_soft_30: 'Soft Flux Trend (30 min)',
  previous_flare_delay_min: 'Time Since Last Flare',
};
