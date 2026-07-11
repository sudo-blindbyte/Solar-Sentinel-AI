import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

/**
 * Solar Sentinel AI — Forecast Edge Function
 *
 * POST /functions/v1/solar-forecast
 * Body: { soft: number[], hard: number[], timestamps: string[], horizon?: 15|30|60 }
 *
 * Runs the same hybrid multi-sensor forecasting pipeline that the browser
 * engine uses, server-side, so external systems (ground stations, notebooks)
 * can request predictions without running the full frontend. Persists the
 * resulting prediction to the `predictions` table.
 */

interface ForecastRequest {
  soft: number[];
  hard: number[];
  timestamps: string[];
  horizon?: 15 | 30 | 60;
}

// --- Inline engine (mirrors src/lib/engine.ts) ---------------------------

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}
function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}
function logSafe(v: number, floor = -10): number {
  return v > 0 ? Math.log10(v) : floor;
}

function movingAverage(arr: number[], w: number): number[] {
  const out = new Array<number>(arr.length).fill(NaN);
  let sum = 0;
  for (let i = 0; i < arr.length; i++) {
    sum += arr[i];
    if (i >= w) sum -= arr[i - w];
    out[i] = sum / Math.min(i + 1, w);
  }
  return out;
}

function rollingStd(arr: number[], w: number): number[] {
  const out = new Array<number>(arr.length).fill(NaN);
  for (let i = 0; i < arr.length; i++) {
    const start = Math.max(0, i - w + 1);
    const slice = arr.slice(start, i + 1);
    const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
    const variance = slice.reduce((a, b) => a + (b - mean) ** 2, 0) / slice.length;
    out[i] = Math.sqrt(variance);
  }
  return out;
}

function rollingSlope(arr: number[], w: number): number[] {
  const out = new Array<number>(arr.length).fill(NaN);
  for (let i = 0; i < arr.length; i++) {
    const start = Math.max(0, i - w + 1);
    const slice = arr.slice(start, i + 1);
    const n = slice.length;
    const xs = Array.from({ length: n }, (_, k) => k);
    const xm = xs.reduce((a, b) => a + b, 0) / n;
    const ym = slice.reduce((a, b) => a + b, 0) / n;
    let num = 0, den = 0;
    for (let k = 0; k < n; k++) {
      num += (xs[k] - xm) * (slice[k] - ym);
      den += (xs[k] - xm) ** 2;
    }
    out[i] = den === 0 ? 0 : num / den;
  }
  return out;
}

interface Row {
  soft: number; hard: number; soft_roc: number; hard_roc: number;
  trend_soft_30: number; soft_rms15: number; peak_count_15: number; flux_gradient: number;
}

function buildRows(soft: number[], hard: number[]): Row[] {
  const softRoc = soft.map((v, i) => i === 0 ? 0 : (v - soft[i - 1]) / Math.max(Math.abs(soft[i - 1]), 1e-12));
  const hardRoc = hard.map((v, i) => i === 0 ? 0 : (v - hard[i - 1]) / Math.max(Math.abs(hard[i - 1]), 1e-12));
  const softRms15 = rollingStd(soft, 15);
  const trendSoft30 = rollingSlope(soft, 30);
  const peakCount15 = new Array<number>(soft.length).fill(0);
  for (let i = 1; i < soft.length - 1; i++) {
    for (let j = Math.max(1, i - 14); j < i; j++) {
      if (soft[j] > soft[j - 1] && soft[j] > soft[j + 1]) peakCount15[i]++;
    }
  }
  return soft.map((s, i) => ({
    soft: s, hard: hard[i],
    soft_roc: softRoc[i], hard_roc: hardRoc[i],
    trend_soft_30: trendSoft30[i] ?? 0,
    soft_rms15: softRms15[i] ?? 0,
    peak_count_15: peakCount15[i],
    flux_gradient: i === 0 ? 0 : s - soft[i - 1],
  }));
}

const FEATURE_LABELS: Record<string, string> = {
  soft_roc: "Soft Flux Rate of Change",
  trend_soft_30: "Soft Flux Trend (30 min)",
  hard_roc: "Hard Intensity Rate of Change",
  soft_rms15: "Soft Flux Volatility (15)",
  flux_gradient: "Flux Gradient",
  peak_count_15: "Peak Count (15 min)",
  hard_ma5: "Hard Intensity MA(5)",
};

function scoreClasses(soft: number, trend: number, roc: number) {
  const l = logSafe(soft);
  const tb = clamp01((trend * 1e7 + roc * 2) * 0.5);
  const raw = {
    A: sigmoid(-(l + 7.5) * 3) * (1 - tb * 0.5),
    B: sigmoid(-(l + 6.5) * 3) * (0.7 + tb * 0.3),
    C: sigmoid(-(l + 5.5) * 3) * (0.8 + tb * 0.4),
    M: sigmoid(-(l + 4.5) * 3) * (0.7 + tb * 0.6),
    X: sigmoid(-(l + 3.5) * 3) * (0.5 + tb * 0.8),
  };
  const arr = Object.values(raw);
  const max = Math.max(...arr);
  const exps = arr.map((v) => Math.exp(v - max));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  const keys = ["A", "B", "C", "M", "X"] as const;
  const dist = keys.reduce((acc, k, i) => ({ ...acc, [k]: exps[i] / sum }), {} as Record<string, number>);
  return dist;
}

function classConfidence(dist: Record<string, number>): number {
  const p = Object.values(dist);
  const entropy = -p.reduce((a, x) => a + (x > 0 ? x * Math.log2(x) : 0), 0);
  return clamp01(1 - entropy / Math.log2(5));
}

function forecast(rows: Row[], timestamps: string[], horizon: number) {
  const row = rows[rows.length - 1];
  const win = rows.slice(-horizon);
  const trend = win.reduce((a, r) => a + r.trend_soft_30, 0) / win.length;
  const roc = win.reduce((a, r) => a + Math.max(0, r.soft_roc), 0) / win.length;
  const hardRoc = win.reduce((a, r) => a + Math.max(0, r.hard_roc), 0) / win.length;
  const volatility = win.reduce((a, r) => a + r.soft_rms15, 0) / win.length;
  const hs = horizon === 15 ? 1.25 : horizon === 30 ? 1.0 : 0.78;
  const evidence =
    clamp01(roc * 1.5) * 0.28 +
    clamp01(trend * 1e7 * 1.2) * 0.24 +
    clamp01(hardRoc * 0.8) * 0.18 +
    clamp01(volatility / 2e-7) * 0.16 +
    clamp01(row.peak_count_15 / 4) * 0.08 +
    clamp01(row.flux_gradient / 1e-7) * 0.06;
  const probability = clamp01(evidence * hs);
  const dist = scoreClasses(row.soft, trend, roc);
  const predictedClass = (Object.keys(dist) as string[]).reduce((b, k) => dist[k] > dist[b] ? k : b, "A");
  const confidence = classConfidence(dist);
  const riskScore = Math.round(probability * 100);
  let level = "normal";
  if (probability >= 0.8 && (predictedClass === "M" || predictedClass === "X")) level = "critical";
  else if (probability >= 0.6 && (predictedClass === "M" || predictedClass === "X")) level = "warning";
  else if (probability >= 0.4) level = "watch";

  const contribs = [
    { feature: "soft_roc", contribution: clamp01(row.soft_roc * 1.5) * 0.22 - 0.04 },
    { feature: "trend_soft_30", contribution: clamp01(row.trend_soft_30 * 1e7 * 1.2) * 0.20 - 0.03 },
    { feature: "hard_roc", contribution: clamp01(row.hard_roc * 0.8) * 0.16 - 0.03 },
    { feature: "soft_rms15", contribution: clamp01(row.soft_rms15 / 2e-7) * 0.14 - 0.04 },
    { feature: "flux_gradient", contribution: clamp01(row.flux_gradient / 1e-7) * 0.12 - 0.04 },
    { feature: "peak_count_15", contribution: clamp01(row.peak_count_15 / 4) * 0.10 - 0.03 },
  ].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
    .slice(0, 6)
    .map((c) => ({ ...c, label: FEATURE_LABELS[c.feature] ?? c.feature, value: (row as any)[c.feature] ?? 0 }));

  const rising = trend > 0 && roc > 0.1;
  const hardActive = hardRoc > 0.3;
  const drivers = contribs.filter((c) => c.contribution > 0.04).slice(0, 3).map((c) => c.label.toLowerCase());
  const explanation = `Solar activity ${rising ? "has increased steadily" : "remains moderate"} during the last ${horizon} minutes. The model predicts a ${(probability * 100).toFixed(0)}% probability of a ${predictedClass}-Class flare within the next ~${horizon} minutes${hardActive ? ", with both Soft X-Ray flux rising and Hard X-Ray activity elevated" : ""}. Key factors: ${drivers.join(", ") || "none dominant"}.`;

  return {
    timestamp: timestamps[timestamps.length - 1],
    probability, predicted_class: predictedClass, horizon_min: horizon,
    confidence, risk_score: riskScore, risk_level: level,
    top_features: contribs, explanation,
    model_name: "Hybrid-MultiSensor-v1", model_version: "1.0.0",
  };
}

// --- Handler --------------------------------------------------------------

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    if (req.method !== "POST") {
      return new Response(
        JSON.stringify({ error: "Method not allowed. Use POST." }),
        { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = (await req.json()) as ForecastRequest;
    if (!body.soft || !body.hard || !body.timestamps) {
      return new Response(
        JSON.stringify({ error: "Missing required fields: soft, hard, timestamps" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (body.soft.length !== body.hard.length || body.soft.length !== body.timestamps.length) {
      return new Response(
        JSON.stringify({ error: "soft, hard, timestamps must be equal length" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (body.soft.length < 30) {
      return new Response(
        JSON.stringify({ error: "Need at least 30 samples to forecast" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const horizon = (body.horizon ?? 30) as 15 | 30 | 60;
    const rows = buildRows(body.soft, body.hard);
    const prediction = forecast(rows, body.timestamps, horizon);

    // Persist to Supabase (best-effort)
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (supabaseUrl && serviceKey) {
      try {
        const sb = createClient(supabaseUrl, serviceKey);
        await sb.from("predictions").insert({
          timestamp: prediction.timestamp,
          probability: prediction.probability,
          predicted_class: prediction.predicted_class,
          horizon_min: prediction.horizon_min,
          confidence: prediction.confidence,
          risk_score: prediction.risk_score,
          risk_level: prediction.risk_level,
          explanation: prediction.explanation,
          model_name: prediction.model_name,
          model_version: prediction.model_version,
          top_features: prediction.top_features,
        });
      } catch {
        // persistence is best-effort
      }
    }

    return new Response(JSON.stringify({ prediction }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
