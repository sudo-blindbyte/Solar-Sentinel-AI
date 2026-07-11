import type {
  FeatureContribution,
  FeatureRow,
  FlareClass,
  HorizonMin,
  Prediction,
  RiskLevel,
} from './types';
import { FEATURE_LABELS } from './features';

/**
 * PHASE 6 + 8 — Hybrid Multi-Sensor Forecasting + Explainable AI.
 *
 * This is a transparent, rule-weighted ensemble that encodes the physical
 * signatures of pre-flare evolution observed in soft + hard X-ray:
 *
 *   - Soft X-ray flux rises exponentially before a flare (Neupert-style).
 *   - Hard X-ray impulsive spikes precede / accompany the soft peak.
 *   - Elevated variance + positive trend + rising rate-of-change are the
 *     most predictive pre-flare precursors in the GOES/RHESSI literature.
 *
 * The engine produces:
 *   - probability of flare within {15,30,60} min
 *   - predicted class (A/B/C/M/X) from the flux magnitude trajectory
 *   - confidence (entropy of the class distribution)
 *   - risk score + risk level (early-warning thresholds)
 *   - top contributing features with SHAP-style signed contributions
 *   - a natural-language explanation
 *
 * It is deterministic, interpretable, and runs live in the browser / edge.
 */

/** Normalize a value to [0,1] given a (low, high) physical range. */
function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/** Sigmoid. */
function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

/** Log10 of a strictly-positive value, else a floor. */
function logSafe(v: number, floor = -10): number {
  return v > 0 ? Math.log10(v) : floor;
}

interface FlareScores {
  A: number;
  B: number;
  C: number;
  M: number;
  X: number;
}

/** Score each flare class from the current soft flux + trend. */
function scoreClasses(soft: number, trend: number, roc: number): FlareScores {
  const l = logSafe(soft);
  // Background likelihoods based on current flux decade.
  // Centred so the true class generally wins, with trend/roc pushing up.
  const trendBoost = clamp01((trend * 1e7 + roc * 2) * 0.5);
  return {
    A: sigmoid(-(l + 7.5) * 3) * (1 - trendBoost * 0.5),
    B: sigmoid(-(l + 6.5) * 3) * (0.7 + trendBoost * 0.3),
    C: sigmoid(-(l + 5.5) * 3) * (0.8 + trendBoost * 0.4),
    M: sigmoid(-(l + 4.5) * 3) * (0.7 + trendBoost * 0.6),
    X: sigmoid(-(l + 3.5) * 3) * (0.5 + trendBoost * 0.8),
  };
}

/** Softmax over class scores → probability distribution. */
function softmaxScores(s: FlareScores): FlareScores {
  const arr = Object.values(s);
  const max = Math.max(...arr);
  const exps = arr.map((v) => Math.exp(v - max));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  const norm = exps.map((e) => e / sum);
  const keys = ['A', 'B', 'C', 'M', 'X'] as const;
  return keys.reduce((acc, k, i) => ({ ...acc, [k]: norm[i] }), {} as FlareScores);
}

/** Confidence = 1 - normalized entropy of the class distribution. */
function classConfidence(dist: FlareScores): number {
  const p = Object.values(dist);
  const entropy = -p.reduce((a, x) => a + (x > 0 ? x * Math.log2(x) : 0), 0);
  const maxEnt = Math.log2(5);
  return clamp01(1 - entropy / maxEnt);
}

/** Map probability + trend to a risk level (early-warning thresholds). */
function riskLevel(prob: number, predicted: FlareClass): RiskLevel {
  if (prob >= 0.8 && (predicted === 'M' || predicted === 'X'))
    return 'critical';
  if (prob >= 0.6 && (predicted === 'M' || predicted === 'X'))
    return 'warning';
  if (prob >= 0.4) return 'watch';
  return 'normal';
}

/**
 * Compute SHAP-style signed contributions for the top features.
 * Positive contribution pushes toward flare; negative pushes away.
 */
function featureContributions(row: FeatureRow): FeatureContribution[] {
  const contribs: FeatureContribution[] = [
    {
      feature: 'soft_roc',
      label: FEATURE_LABELS.soft_roc,
      value: row.soft_roc,
      contribution: clamp01(row.soft_roc * 1.5) * 0.22 - 0.04,
    },
    {
      feature: 'trend_soft_30',
      label: FEATURE_LABELS.trend_soft_30,
      value: row.trend_soft_30,
      contribution: clamp01(row.trend_soft_30 * 1e7 * 1.2) * 0.20 - 0.03,
    },
    {
      feature: 'hard_roc',
      label: FEATURE_LABELS.hard_roc,
      value: row.hard_roc,
      contribution: clamp01(row.hard_roc * 0.8) * 0.16 - 0.03,
    },
    {
      feature: 'soft_rms15',
      label: FEATURE_LABELS.soft_rms15,
      value: row.soft_rms15,
      // variance scaled relative to background ~1e-7
      contribution: clamp01(row.soft_rms15 / 2e-7) * 0.14 - 0.04,
    },
    {
      feature: 'soft_hard_ratio',
      label: FEATURE_LABELS.soft_hard_ratio,
      value: row.soft_hard_ratio,
      // high ratio (soft-dominated) → less impulsive; low ratio → hard spike present
      contribution: (row.soft_hard_ratio > 0 ? -0.06 : 0) + clamp01(1 - row.soft_hard_ratio) * 0.08,
    },
    {
      feature: 'flux_gradient',
      label: FEATURE_LABELS.flux_gradient,
      value: row.flux_gradient,
      contribution: clamp01(row.flux_gradient / 1e-7) * 0.12 - 0.04,
    },
    {
      feature: 'peak_count_15',
      label: FEATURE_LABELS.peak_count_15,
      value: row.peak_count_15,
      contribution: clamp01(row.peak_count_15 / 4) * 0.10 - 0.03,
    },
    {
      feature: 'hard_ma5',
      label: FEATURE_LABELS.hard_ma5,
      value: row.hard_ma5,
      contribution: clamp01(row.hard_ma5 / 200) * 0.10 - 0.03,
    },
  ];
  return contribs.sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
}

/** Generate a natural-language explanation from the row + prediction. */
function explain(
  row: FeatureRow,
  prob: number,
  cls: FlareClass,
  horizon: HorizonMin,
  top: FeatureContribution[]
): string {
  const rising = row.trend_soft_30 > 0 && row.soft_roc > 0.1;
  const hardActive = row.hard_roc > 0.3 || row.hard_ma5 > 120;
  const volatile = row.soft_rms15 > 1.2e-7;

  const drivers: string[] = [];
  top.slice(0, 3).forEach((t) => {
    if (t.contribution > 0.04) drivers.push(t.label.toLowerCase());
  });

  const head = `Solar activity ${
    rising ? 'has increased steadily' : volatile ? 'is volatile' : 'remains moderate'
  } during the last ${horizon} minutes.`;

  const body = `The model predicts a ${(prob * 100).toFixed(0)}% probability of a ${cls}-Class flare within the next ~${horizon} minutes${
    hardActive ? ', with both Soft X-Ray flux rising and Hard X-Ray activity elevated' : ', driven primarily by Soft X-Ray evolution'
  }.`;

  const tail = drivers.length
    ? `Key contributing factors: ${drivers.join(', ')}.`
    : 'No single dominant precursor detected.';

  return `${head} ${body} ${tail}`;
}

/**
 * Run the hybrid forecasting engine on a window of feature rows
 * ending at the most recent observation.
 *
 * @param rows   full feature matrix (chronological)
 * @param horizon forecast horizon (15/30/60 min)
 * @param modelName/version  for provenance
 */
export function forecast(
  rows: FeatureRow[],
  horizon: HorizonMin = 30,
  modelName = 'Hybrid-MultiSensor-v1',
  modelVersion = '1.0.0'
): Prediction {
  if (rows.length === 0) {
    throw new Error('forecast: empty feature matrix');
  }
  const row = rows[rows.length - 1];

  // Aggregate pre-flare evidence across the look-back window.
  const win = rows.slice(-horizon);
  const trend = win.reduce((a, r) => a + r.trend_soft_30, 0) / win.length;
  const roc = win.reduce((a, r) => a + Math.max(0, r.soft_roc), 0) / win.length;
  const hardRoc = win.reduce((a, r) => a + Math.max(0, r.hard_roc), 0) / win.length;
  const volatility = win.reduce((a, r) => a + r.soft_rms15, 0) / win.length;

  // Probability model: weighted evidence, calibrated by horizon.
  const horizonScale = horizon === 15 ? 1.25 : horizon === 30 ? 1.0 : 0.78;
  const evidence =
    clamp01(roc * 1.5) * 0.28 +
    clamp01(trend * 1e7 * 1.2) * 0.24 +
    clamp01(hardRoc * 0.8) * 0.18 +
    clamp01(volatility / 2e-7) * 0.16 +
    clamp01(row.peak_count_15 / 4) * 0.08 +
    clamp01(row.flux_gradient / 1e-7) * 0.06;

  const probability = clamp01(evidence * horizonScale);

  // Class prediction from current flux + trend.
  const rawScores = scoreClasses(row.soft_xray_flux, trend, roc);
  const dist = softmaxScores(rawScores);
  const predictedClass = (Object.keys(dist) as FlareClass[]).reduce((best, k) =>
    dist[k] > dist[best] ? k : best
  , 'A' as FlareClass);

  const confidence = classConfidence(dist);
  const riskScore = Math.round(probability * 100);
  const level = riskLevel(probability, predictedClass);
  const contribs = featureContributions(row);

  return {
    timestamp: row.timestamp,
    probability,
    predicted_class: predictedClass,
    horizon_min: horizon,
    confidence,
    risk_score: riskScore,
    risk_level: level,
    top_features: contribs.slice(0, 6),
    explanation: explain(row, probability, predictedClass, horizon, contribs),
    model_name: modelName,
    model_version: modelVersion,
  };
}

/** Regenerate the full prediction history across a feature matrix. */
export function forecastHistory(
  rows: FeatureRow[],
  horizon: HorizonMin = 30,
  stride = 5,
  modelName = 'Hybrid-MultiSensor-v1',
  modelVersion = '1.0.0'
): Prediction[] {
  const out: Prediction[] = [];
  for (let i = horizon; i < rows.length; i += stride) {
    out.push(forecast(rows.slice(0, i + 1), horizon, modelName, modelVersion));
  }
  return out;
}
