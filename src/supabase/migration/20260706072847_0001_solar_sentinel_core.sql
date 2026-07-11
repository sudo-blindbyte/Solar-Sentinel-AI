/*
# Solar Sentinel AI — Core Schema

## Purpose
Persistent store for the Aditya-L1 solar flare forecasting platform.
Single-tenant operational mission dashboard — no sign-in screen — so all
tables use `TO anon, authenticated` policies (data is intentionally shared
across the mission console).

## New Tables
1. `observations`  — cleaned SoLEXS/HEL1OS X-ray flux time series rows.
2. `predictions`   — outputs of the hybrid multi-sensor forecasting engine.
3. `model_versions`— registry of trained models (RF/XGB/LGBM/CB/LSTM/GRU + Hybrid).
4. `solar_events`  — detected flare events (A/B/C/M/X).
5. `alerts`        — space-weather early-warning alerts.
6. `ingestion_jobs`— dataset ingestion job log (Phase 1/2 scanner).

## Security
- RLS enabled on every table.
- CRUD policies `TO anon, authenticated` because this is a no-auth,
  intentionally-shared mission console (not multi-tenant user data).

## Notes
- Timestamps are timestamptz (UTC).
- `observations` is keyed by (instrument, timestamp) via a unique index to
  make upserts idempotent across re-runs of the pipeline.
- `predictions.top_features` stores the XAI contribution list as JSONB.
*/

-- 1. Observations -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS observations (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mission      text NOT NULL DEFAULT 'Aditya-L1',
  instrument   text NOT NULL CHECK (instrument IN ('SoLEXS','HEL1OS')),
  timestamp    timestamptz NOT NULL,
  t_index      integer NOT NULL,
  soft_xray_flux double precision,
  hard_xray_flux double precision,
  energy_band  text,
  quality      text NOT NULL DEFAULT 'valid' CHECK (quality IN ('valid','flagged','missing')),
  source       text NOT NULL DEFAULT 'synthetic',
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS obs_unique_instr_ts
  ON observations (instrument, timestamp);
CREATE INDEX IF NOT EXISTS obs_ts_idx ON observations (timestamp DESC);
CREATE INDEX IF NOT EXISTS obs_instr_idx ON observations (instrument);

ALTER TABLE observations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "obs_select" ON observations;
CREATE POLICY "obs_select" ON observations FOR SELECT
  TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "obs_insert" ON observations;
CREATE POLICY "obs_insert" ON observations FOR INSERT
  TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "obs_update" ON observations;
CREATE POLICY "obs_update" ON observations FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "obs_delete" ON observations;
CREATE POLICY "obs_delete" ON observations FOR DELETE
  TO anon, authenticated USING (true);

-- 2. Predictions ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS predictions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  timestamp       timestamptz NOT NULL,
  probability     double precision NOT NULL,
  predicted_class text NOT NULL CHECK (predicted_class IN ('A','B','C','M','X')),
  horizon_min     integer NOT NULL CHECK (horizon_min IN (15,30,60)),
  confidence      double precision NOT NULL,
  risk_score      integer NOT NULL,
  risk_level      text NOT NULL CHECK (risk_level IN ('normal','watch','warning','critical')),
  explanation     text NOT NULL,
  model_name      text NOT NULL,
  model_version   text NOT NULL,
  top_features    jsonb,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pred_ts_idx ON predictions (timestamp DESC);
CREATE INDEX IF NOT EXISTS pred_class_idx ON predictions (predicted_class);
CREATE INDEX IF NOT EXISTS pred_level_idx ON predictions (risk_level);

ALTER TABLE predictions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pred_select" ON predictions;
CREATE POLICY "pred_select" ON predictions FOR SELECT
  TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "pred_insert" ON predictions;
CREATE POLICY "pred_insert" ON predictions FOR INSERT
  TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "pred_update" ON predictions;
CREATE POLICY "pred_update" ON predictions FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "pred_delete" ON predictions;
CREATE POLICY "pred_delete" ON predictions FOR DELETE
  TO anon, authenticated USING (true);

-- 3. Model versions ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS model_versions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  version    text NOT NULL,
  type       text NOT NULL CHECK (type IN ('RandomForest','XGBoost','LightGBM','CatBoost','LSTM','GRU','Hybrid')),
  accuracy   double precision NOT NULL,
  precision  double precision NOT NULL,
  recall     double precision NOT NULL,
  f1         double precision NOT NULL,
  auc        double precision NOT NULL,
  trained_at timestamptz NOT NULL,
  is_active  boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS model_unique_name_ver
  ON model_versions (name, version);

ALTER TABLE model_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "model_select" ON model_versions;
CREATE POLICY "model_select" ON model_versions FOR SELECT
  TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "model_insert" ON model_versions;
CREATE POLICY "model_insert" ON model_versions FOR INSERT
  TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "model_update" ON model_versions;
CREATE POLICY "model_update" ON model_versions FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "model_delete" ON model_versions;
CREATE POLICY "model_delete" ON model_versions FOR DELETE
  TO anon, authenticated USING (true);

-- 4. Solar events -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS solar_events (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  timestamp   timestamptz NOT NULL,
  class       text NOT NULL CHECK (class IN ('A','B','C','M','X')),
  instrument  text NOT NULL CHECK (instrument IN ('SoLEXS','HEL1OS')),
  peak_flux   double precision NOT NULL,
  duration_min integer NOT NULL,
  confidence  double precision NOT NULL,
  detected_by text NOT NULL DEFAULT 'auto' CHECK (detected_by IN ('auto','manual')),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS event_ts_idx ON solar_events (timestamp DESC);
CREATE INDEX IF NOT EXISTS event_class_idx ON solar_events (class);

ALTER TABLE solar_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "event_select" ON solar_events;
CREATE POLICY "event_select" ON solar_events FOR SELECT
  TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "event_insert" ON solar_events;
CREATE POLICY "event_insert" ON solar_events FOR INSERT
  TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "event_update" ON solar_events;
CREATE POLICY "event_update" ON solar_events FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "event_delete" ON solar_events;
CREATE POLICY "event_delete" ON solar_events FOR DELETE
  TO anon, authenticated USING (true);

-- 5. Alerts -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS alerts (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  timestamp              timestamptz NOT NULL,
  level                  text NOT NULL CHECK (level IN ('normal','watch','warning','critical')),
  title                  text NOT NULL,
  message                text NOT NULL,
  acknowledged           boolean NOT NULL DEFAULT false,
  related_prediction_id  uuid REFERENCES predictions(id) ON DELETE SET NULL,
  created_at             timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS alert_ts_idx ON alerts (timestamp DESC);
CREATE INDEX IF NOT EXISTS alert_level_idx ON alerts (level);

ALTER TABLE alerts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "alert_select" ON alerts;
CREATE POLICY "alert_select" ON alerts FOR SELECT
  TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "alert_insert" ON alerts;
CREATE POLICY "alert_insert" ON alerts FOR INSERT
  TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "alert_update" ON alerts;
CREATE POLICY "alert_update" ON alerts FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "alert_delete" ON alerts;
CREATE POLICY "alert_delete" ON alerts FOR DELETE
  TO anon, authenticated USING (true);

-- 6. Ingestion jobs ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS ingestion_jobs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source      text NOT NULL,
  instrument  text NOT NULL DEFAULT 'auto',
  status      text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processing','completed','failed')),
  rows        integer NOT NULL DEFAULT 0,
  started_at  timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  message     text NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS ingest_ts_idx ON ingestion_jobs (started_at DESC);

ALTER TABLE ingestion_jobs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ingest_select" ON ingestion_jobs;
CREATE POLICY "ingest_select" ON ingestion_jobs FOR SELECT
  TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "ingest_insert" ON ingestion_jobs;
CREATE POLICY "ingest_insert" ON ingestion_jobs FOR INSERT
  TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "ingest_update" ON ingestion_jobs;
CREATE POLICY "ingest_update" ON ingestion_jobs FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "ingest_delete" ON ingestion_jobs;
CREATE POLICY "ingest_delete" ON ingestion_jobs FOR DELETE
  TO anon, authenticated USING (true);
