import { mulberry32 } from './utils';
import type { Observation, SolarEvent } from './types';

/**
 * Deterministic synthetic Aditya-L1 X-ray flux generator.
 *
 * The real SoLEXS measures soft X-ray flux in the ~1-8 Å band (W/m²),
 * the canonical NOAA GOES flux scale (A/B/C/M/X). HEL1OS measures
 * hard X-ray counts in the ~12-25 keV band (count·s⁻¹), which spikes
 * during the impulsive phase of flares.
 *
 * This generator produces a correlated two-instrument time series with
 * embedded flare events so the full AI pipeline (cleaning → sync →
 * features → forecast → explain) is demonstrable end-to-end.
 */

export interface GeneratedDataset {
  observations: Observation[];
  events: SolarEvent[];
}

const SOFT_BAND = '1-8 Å (Soft X-Ray)';
const HARD_BAND = '12-25 keV (Hard X-Ray)';

/** GOES soft X-ray class peak flux (W/m²). */
function classPeakFlux(cls: 'A' | 'B' | 'C' | 'M' | 'X'): number {
  // log10 midpoint of each class decade
  const base: Record<string, number> = {
    A: -7.6, // 10^-8 .. 10^-7 → ~2.5e-8
    B: -6.6,
    C: -5.6,
    M: -4.6,
    X: -3.6,
  };
  return Math.pow(10, base[cls] + 0.4);
}

interface FlareSpec {
  class: 'A' | 'B' | 'C' | 'M' | 'X';
  /** index of peak within the series */
  peakIndex: number;
  /** total duration in samples (rise + decay) */
  duration: number;
  /** multiplier on hard xray impulsive spike */
  hardSpike: number;
}

/** Build a flare event using an exponential rise + exponential decay profile. */
function flareProfile(
  cls: 'A' | 'B' | 'C' | 'M' | 'X',
  center: number,
  duration: number,
  i: number
): { soft: number; hard: number } {
  const peak = classPeakFlux(cls);
  const half = duration / 2;
  const rise = Math.max(1, Math.round(half * 0.3)); // 30% rise
  const decay = duration - rise;
  const di = i - center;
  let amp: number;
  if (di < 0) {
    // exponential rise
    amp = Math.exp((di / rise) * 4.5); // sharp ramp
  } else {
    // exponential decay (slower for bigger flares)
    const tau = decay * (cls === 'X' ? 1.4 : cls === 'M' ? 1.2 : 1.0);
    amp = Math.exp((-di / tau) * 3.2);
  }
  const soft = peak * amp;
  // Hard X-ray impulsive component: peaks slightly before soft peak, decays fast.
  const hardImpulse = cls === 'A' || cls === 'B' ? 0.3 : 1.0;
  const hardDi = di + rise * 0.2;
  const hardAmp =
    hardImpulse * Math.exp((hardDi / rise) * 5) * (hardDi < 0 ? 1 : Math.exp((-hardDi / (decay * 0.4)) * 4));
  const hardPeak = peak * 1e7 * hardAmp; // counts/s scale
  return { soft, hard: Math.max(0, hardPeak) };
}

/**
 * Generate a correlated SoLEXS + HEL1OS time series with embedded flares.
 * @param n         number of 1-minute samples
 * @param seed      deterministic seed
 * @param startISO  ISO timestamp of sample 0
 */
export function generateAdityaDataset(
  n = 360,
  seed = 42,
  startISO = '2025-07-06T00:00:00Z'
): GeneratedDataset {
  const rand = mulberry32(seed);
  const observations: Observation[] = [];
  const events: SolarEvent[] = [];

  // Embedded flare schedule (peak index, class, duration).
  const flares: FlareSpec[] = [
    { class: 'B', peakIndex: 38, duration: 22, hardSpike: 1.0 },
    { class: 'C', peakIndex: 92, duration: 30, hardSpike: 1.2 },
    { class: 'M', peakIndex: 168, duration: 44, hardSpike: 1.6 },
    { class: 'C', peakIndex: 240, duration: 26, hardSpike: 1.1 },
    { class: 'X', peakIndex: 312, duration: 60, hardSpike: 2.2 },
  ];

  const baseSoft = 2.0e-7; // ~ low B-class background
  const baseHard = 40; // counts/s background

  const startTime = new Date(startISO).getTime();

  for (let i = 0; i < n; i++) {
    const ts = new Date(startTime + i * 60_000).toISOString();

    // Background + slow diurnal-like modulation + noise
    const mod = 1 + 0.18 * Math.sin((i / n) * Math.PI * 2);
    const softNoise = (rand() - 0.5) * 1.2e-7;
    let soft = baseSoft * mod + softNoise;

    // Hard X-ray: correlated with soft but noisier, lower baseline drift
    const hardNoise = (rand() - 0.5) * 18;
    let hard = baseHard * (0.7 + 0.5 * mod) + hardNoise;

    // Add flare contributions
    for (const f of flares) {
      const di = i - f.peakIndex;
      if (Math.abs(di) < f.duration) {
        const prof = flareProfile(f.class, f.peakIndex, f.duration, i);
        soft += prof.soft;
        hard += prof.hard * f.hardSpike;
      }
    }

    // Occasional sensor glitches / missing data (~1.5%)
    let softQ: Observation['quality'] = 'valid';
    let hardQ: Observation['quality'] = 'valid';
    let softVal: number | null = soft;
    let hardVal: number | null = hard;
    if (rand() < 0.012) {
      softVal = null;
      softQ = 'missing';
    } else if (rand() < 0.006) {
      softVal = soft * 50; // outlier spike
      softQ = 'flagged';
    }
    if (rand() < 0.012) {
      hardVal = null;
      hardQ = 'missing';
    } else if (rand() < 0.006) {
      hardVal = hard * 8;
      hardQ = 'flagged';
    }

    observations.push({
      mission: 'Aditya-L1',
      instrument: 'SoLEXS',
      timestamp: ts,
      t_index: i,
      soft_xray_flux: softVal,
      hard_xray_flux: null,
      energy_band: SOFT_BAND,
      quality: softQ,
      source: 'synthetic',
    });
    observations.push({
      mission: 'Aditya-L1',
      instrument: 'HEL1OS',
      timestamp: ts,
      t_index: i,
      soft_xray_flux: null,
      hard_xray_flux: hardVal,
      energy_band: HARD_BAND,
      quality: hardQ,
      source: 'synthetic',
    });
  }

  // Record detected events at peak indices
  for (const f of flares) {
    const ts = new Date(startTime + f.peakIndex * 60_000).toISOString();
    events.push({
      timestamp: ts,
      class: f.class,
      instrument: 'SoLEXS',
      peak_flux: classPeakFlux(f.class),
      duration_min: f.duration,
      confidence: 0.92 + rand() * 0.06,
      detected_by: 'auto',
    });
  }

  return { observations, events };
}
