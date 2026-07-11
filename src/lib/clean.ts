import type { Instrument, Observation } from './types';

/**
 * PHASE 3 — Scientific data cleaning.
 *
 * - Removes duplicate timestamps per instrument
 * - Handles missing values (mark, then forward-fill for small gaps)
 * - Removes invalid/outlier sensor readings (statistical flagging)
 * - Normalizes units (soft flux stays W/m²; hard stays counts/s)
 * - Validates observations against physical plausibility
 */

const SOFT_MIN = 1e-9; // W/m², below A-class floor
const SOFT_MAX = 1e-2; // W/m², above X10
const HARD_MAX = 1e9; // counts/s sanity ceiling

/** Z-score based outlier flag for a windowed series. */
function isOutlier(values: number[], idx: number, window = 20): boolean {
  const start = Math.max(0, idx - window);
  const slice = values.slice(start, idx + 1).filter((v) => Number.isFinite(v));
  if (slice.length < 5) return false;
  const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
  const variance = slice.reduce((a, b) => a + (b - mean) ** 2, 0) / slice.length;
  const std = Math.sqrt(variance) || 1e-12;
  const z = Math.abs(values[idx] - mean) / std;
  // Flares are legitimately extreme — only flag absurd 8σ spikes relative to local window.
  return z > 8;
}

/** Forward-fill small gaps (≤3 samples) for a numeric column. */
function forwardFill(values: (number | null)[]): (number | null)[] {
  const out = [...values];
  let lastValid: number | null = null;
  let gapStart = -1;
  for (let i = 0; i < out.length; i++) {
    if (out[i] != null && Number.isFinite(out[i] as number)) {
      if (gapStart >= 0 && i - gapStart <= 3 && lastValid != null) {
        for (let j = gapStart; j < i; j++) out[j] = lastValid;
      }
      gapStart = -1;
      lastValid = out[i];
    } else if (gapStart < 0) {
      gapStart = i;
    }
  }
  return out;
}

/**
 * Clean a single-instrument observation stream.
 * Returns a new array with quality flags applied and small gaps filled.
 */
export function cleanObservations(obs: Observation[]): Observation[] {
  // 1. Sort by timestamp
  const sorted = [...obs].sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  // 2. Deduplicate by (instrument, timestamp) — keep first
  const seen = new Set<string>();
  const deduped = sorted.filter((o) => {
    const key = `${o.instrument}|${o.timestamp}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // 3. Separate numeric series per instrument
  const byInstrument: Record<Instrument, Observation[]> = {
    SoLEXS: deduped.filter((o) => o.instrument === 'SoLEXS'),
    HEL1OS: deduped.filter((o) => o.instrument === 'HEL1OS'),
  };

  const cleaned: Observation[] = [];

  (Object.keys(byInstrument) as Instrument[]).forEach((inst) => {
    const stream = byInstrument[inst];
    const col = inst === 'SoLEXS' ? 'soft_xray_flux' : 'hard_xray_flux';
    const raw = stream.map((o) => (o[col] as number | null) ?? null);

    // Physical plausibility checks
    const physChecked = raw.map((v) => {
      if (v == null) return null;
      if (inst === 'SoLEXS') {
        if (v < SOFT_MIN || v > SOFT_MAX) return null;
      } else {
        if (v < 0 || v > HARD_MAX) return null;
      }
      return v;
    });

    // Outlier flagging
    const finite = physChecked.map((v) => (v == null ? NaN : v));
    const flagged = finite.map((v, i) => ({
      v,
      outlier: Number.isFinite(v) && isOutlier(finite.map((x) => (Number.isNaN(x) ? 0 : x)), i),
    }));

    // Forward-fill small gaps
    const filled = forwardFill(
      flagged.map((f) => (f.outlier ? null : f.v))
    );

    stream.forEach((o, i) => {
      const val = filled[i];
      let quality: Observation['quality'] = 'valid';
      if (val == null) quality = 'missing';
      else if (flagged[i].outlier) quality = 'flagged';
      cleaned.push({
        ...o,
        [col]: val,
        quality,
      } as Observation);
    });
  });

  return cleaned.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}
