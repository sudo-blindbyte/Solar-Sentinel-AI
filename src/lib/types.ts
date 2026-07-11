/**
 * Core domain types for Solar Sentinel AI.
 * Mirrors the Supabase schema in supabase/migrations/.
 */

export type Instrument = 'SoLEXS' | 'HEL1OS';
export type FlareClass = 'A' | 'B' | 'C' | 'M' | 'X';
export type RiskLevel = 'normal' | 'watch' | 'warning' | 'critical';
export type HorizonMin = 15 | 30 | 60;

/** A single cleaned X-ray flux observation point (one instrument). */
export interface Observation {
  id?: string;
  mission: 'Aditya-L1';
  instrument: Instrument;
  /** ISO timestamp */
  timestamp: string;
  /** Seconds since first observation (time index). */
  t_index: number;
  /** Soft X-ray flux (W/m²) for SoLEXS; null for HEL1OS. */
  soft_xray_flux: number | null;
  /** Hard X-ray count/intensity for HEL1OS; null for SoLEXS. */
  hard_xray_flux: number | null;
  /** Energy band label if known (e.g. 1-8 Å, 0.5-4 Å, 12-25 keV). */
  energy_band: string | null;
  /** Quality flag from cleaning. */
  quality: 'valid' | 'flagged' | 'missing';
  /** Source file name or 'synthetic'. */
  source: string;
}

/** A synchronized, feature-rich observation row used by the engine. */
export interface FeatureRow {
  timestamp: string;
  t_index: number;
  soft_xray_flux: number;
  hard_xray_flux: number;
  soft_ma5: number;
  soft_ma15: number;
  hard_ma5: number;
  hard_ma15: number;
  soft_rms15: number;
  hard_rms15: number;
  soft_roc: number;
  hard_roc: number;
  flux_gradient: number;
  energy_ratio: number;
  peak_count_15: number;
  rolling_max_soft_15: number;
  rolling_min_soft_15: number;
  rolling_max_hard_15: number;
  rolling_min_hard_15: number;
  variance_soft_15: number;
  soft_hard_ratio: number;
  trend_soft_30: number;
  previous_flare_delay_min: number;
}

/** Output of the hybrid multi-sensor forecasting engine. */
export interface Prediction {
  id?: string;
  timestamp: string;
  probability: number;
  predicted_class: FlareClass;
  horizon_min: HorizonMin;
  confidence: number;
  risk_score: number;
  risk_level: RiskLevel;
  top_features: FeatureContribution[];
  explanation: string;
  model_name: string;
  model_version: string;
}

export interface FeatureContribution {
  feature: string;
  label: string;
  value: number;
  /** SHAP-style signed contribution toward the flare probability. */
  contribution: number;
}

export interface ModelVersion {
  id?: string;
  name: string;
  version: string;
  type: 'RandomForest' | 'XGBoost' | 'LightGBM' | 'CatBoost' | 'LSTM' | 'GRU' | 'Hybrid';
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  auc: number;
  trained_at: string;
  is_active: boolean;
}

export interface SolarEvent {
  id?: string;
  timestamp: string;
  class: FlareClass;
  instrument: Instrument;
  peak_flux: number;
  duration_min: number;
  confidence: number;
  detected_by: 'auto' | 'manual';
}

export interface Alert {
  id?: string;
  timestamp: string;
  level: RiskLevel;
  title: string;
  message: string;
  acknowledged: boolean;
  related_prediction_id: string | null;
}

export interface SensorHealth {
  instrument: Instrument;
  status: 'nominal' | 'degraded' | 'offline';
  uptime_pct: number;
  last_reading: string;
  samples_24h: number;
  data_gap_min: number;
  notes: string;
}

export interface IngestionJob {
  id: string;
  source: string;
  instrument: Instrument | 'auto';
  status: 'queued' | 'processing' | 'completed' | 'failed';
  rows: number;
  started_at: string;
  finished_at: string | null;
  message: string;
}
