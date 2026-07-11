import { generateAdityaDataset } from './generator';
import { cleanObservations } from './clean';
import { synchronize, engineerFeatures } from './features';
import { forecast, forecastHistory } from './engine';
import { MODEL_REGISTRY } from './models';
import { supabase, supabaseEnabled } from './supabase';
import type {
  Alert,
  FeatureRow,
  IngestionJob,
  Observation,
  Prediction,
  SensorHealth,
  SolarEvent,
} from './types';
import { riskMeta } from './utils';

/**
 * Central data store — orchestrates the full pipeline:
 *   generate/ingest → clean → synchronize → features → forecast
 * and persists results to Supabase when available.
 *
 * Holds an in-memory cache so the UI can render immediately and
 * refresh from the database asynchronously.
 */

interface StoreState {
  observations: Observation[];
  features: FeatureRow[];
  events: SolarEvent[];
  prediction: Prediction | null;
  predictionHistory: Prediction[];
  ingestionJobs: IngestionJob[];
  horizon: 15 | 30 | 60;
  lastUpdated: string;
  activeModelName: string;
  activeModelVersion: string;
  models: typeof MODEL_REGISTRY;
}

type Listener = () => void;

class DataStore {
  private state: StoreState = {
    observations: [],
    features: [],
    events: [],
    prediction: null,
    predictionHistory: [],
    ingestionJobs: [],
    horizon: 30,
    lastUpdated: new Date().toISOString(),
    activeModelName: ACTIVE_MODEL.name,
    activeModelVersion: ACTIVE_MODEL.version,
    models: MODEL_REGISTRY.slice(),
  };
  private listeners = new Set<Listener>();

  /** Subscribe to store changes. Returns an unsubscribe fn. */
  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  getState(): StoreState {
    return this.state;
  }

  private setState(patch: Partial<StoreState>) {
    this.state = { ...this.state, ...patch, lastUpdated: new Date().toISOString() };
    this.listeners.forEach((l) => l());
  }

  /** Run the full pipeline from a set of observations. */
  runPipeline(observations: Observation[], events: SolarEvent[], horizon: 15 | 30 | 60) {
    const cleaned = cleanObservations(observations);
    const soft = cleaned.filter((o) => o.instrument === 'SoLEXS');
    const hard = cleaned.filter((o) => o.instrument === 'HEL1OS');
    const sync = synchronize(soft, hard);

    // last flare index for previous_flare_delay feature
    const lastFlareTs = events.length
      ? events[events.length - 1].timestamp
      : '';
    const lastFlareIndex = sync.timestamps.indexOf(lastFlareTs);

    const features = engineerFeatures(
      sync.timestamps,
      sync.tIndex,
      sync.softFlux,
      sync.hardFlux,
      lastFlareIndex >= 0 ? lastFlareIndex : -Infinity
    );

    const modelName = this.state.activeModelName;
    const modelVersion = this.state.activeModelVersion;

    const prediction = forecast(
      features,
      horizon,
      modelName,
      modelVersion
    );
    const history = forecastHistory(
      features,
      horizon,
      6,
      modelName,
      modelVersion
    );

    this.setState({
      observations: cleaned,
      features,
      events,
      prediction,
      predictionHistory: history,
      horizon,
    });

    void this.persist(prediction, events);
  }

  /** Set the active model for live inference and re-run the pipeline. */
  setActiveModel(name: string, version?: string) {
    const ver = version ?? this.state.activeModelVersion;
    this.setState({ activeModelName: name, activeModelVersion: ver });
    // Recompute predictions with the newly selected model
    this.runPipeline(this.state.observations, this.state.events, this.state.horizon);
  }

  /** Simulate retraining a model: bump metrics and version, update timestamp. */
  retrainModel(name: string) {
    const idx = this.state.models.findIndex((m) => m.name === name);
    if (idx === -1) return;
    const m = { ...this.state.models[idx] } as any;
    // small deterministic improvement for demo
    const improve = 0.01 + Math.random() * 0.01;
    m.accuracy = Math.min(0.999, Number((m.accuracy + improve).toFixed(3)));
    m.precision = Math.min(0.999, Number((m.precision + improve * 0.8).toFixed(3)));
    m.recall = Math.min(0.999, Number((m.recall + improve * 0.8).toFixed(3)));
    m.f1 = Number(((m.precision + m.recall) / 2).toFixed(3));
    m.auc = Math.min(0.999, Number((m.auc + improve * 0.6).toFixed(3)));
    // bump patch version
    const parts = (m.version || '0.0.0').split('.').map((p: string) => Number(p));
    parts[2] = (parts[2] || 0) + 1;
    m.version = parts.join('.');
    m.trained_at = new Date().toISOString();
    const models = this.state.models.slice();
    models[idx] = m;
    // update active version if necessary
    const activeName = this.state.activeModelName;
    const activeVersion = this.state.activeModelVersion;
    if (activeName === m.name) {
      this.setState({ models, activeModelVersion: m.version });
    } else {
      this.setState({ models });
    }
    // Recompute predictions using possibly-updated model
    this.runPipeline(this.state.observations, this.state.events, this.state.horizon);
  }

  /** Remove a model from the registry (demo-only). */
  deleteModel(name: string) {
    const models = this.state.models.filter((m) => m.name !== name);
    const wasActive = this.state.activeModelName === name;
    if (wasActive && models.length > 0) {
      this.setState({ models, activeModelName: models[0].name, activeModelVersion: models[0].version });
    } else {
      this.setState({ models });
    }
    // Recompute predictions to reflect change
    this.runPipeline(this.state.observations, this.state.events, this.state.horizon);
  }

  /** Replace the local model registry (from server) and update active model fields. */
  updateModels(models: any[]) {
    if (!models || !Array.isArray(models)) return;
    const active = models.find((m) => m.is_active) || models[0];
    this.setState({ models, activeModelName: active?.name ?? this.state.activeModelName, activeModelVersion: active?.version ?? this.state.activeModelVersion });
    this.runPipeline(this.state.observations, this.state.events, this.state.horizon);
  }

  /** Initialize with a synthetic dataset so the app is demoable immediately. */
  initialize(horizon: 15 | 30 | 60 = 30) {
    if (this.state.features.length > 0) return;
    const { observations, events } = generateAdityaDataset(360, 42);
    this.runPipeline(observations, events, horizon);
  }

  /** Change the forecast horizon and recompute. */
  setHorizon(horizon: 15 | 30 | 60) {
    this.runPipeline(
      this.state.observations,
      this.state.events,
      horizon
    );
  }

  /** Add ingestion job record. */
  addIngestionJob(job: IngestionJob) {
    this.setState({ ingestionJobs: [job, ...this.state.ingestionJobs].slice(0, 20) });
  }

  /** Derive sensor health from current observations. */
  sensorHealth(): SensorHealth[] {
    const obs = this.state.observations;
    const now = Date.now();
    const dayAgo = now - 24 * 60 * 60 * 1000;
    const instruments: ('SoLEXS' | 'HEL1OS')[] = ['SoLEXS', 'HEL1OS'];
    return instruments.map((inst) => {
      const stream = obs.filter((o) => o.instrument === inst);
      const valid = stream.filter((o) => o.quality === 'valid');
      const missing = stream.filter((o) => o.quality === 'missing');
      const flagged = stream.filter((o) => o.quality === 'flagged');
      const recent = stream.filter(
        (o) => new Date(o.timestamp).getTime() >= dayAgo
      );
      const uptime = stream.length
        ? valid.length / stream.length
        : 0;
      const last = stream[stream.length - 1];
      let status: SensorHealth['status'] = 'nominal';
      if (uptime < 0.85) status = 'degraded';
      if (uptime < 0.5 || !last) status = 'offline';
      return {
        instrument: inst,
        status,
        uptime_pct: uptime * 100,
        last_reading: last ? last.timestamp : new Date().toISOString(),
        samples_24h: recent.length,
        data_gap_min: missing.length,
        notes:
          flagged.length > 0
            ? `${flagged.length} flagged outlier(s) suppressed`
            : 'All channels nominal',
      };
    });
  }

  /** Derive alerts from the current prediction + events. */
  alerts(): Alert[] {
    const out: Alert[] = [];
    const p = this.state.prediction;
    if (p) {
      const meta = riskMeta(p.risk_level);
      out.push({
        timestamp: p.timestamp,
        level: p.risk_level,
        title: `${meta.label} — ${p.predicted_class}-Class flare forecast`,
        message: p.explanation,
        acknowledged: false,
        related_prediction_id: p.id ?? null,
      });
    }
    // Historical event alerts
    this.state.events.slice(-3).reverse().forEach((e) => {
      out.push({
        timestamp: e.timestamp,
        level: e.class === 'X' ? 'critical' : e.class === 'M' ? 'warning' : 'watch',
        title: `${e.class}-Class flare detected`,
        message: `Peak flux ${e.peak_flux.toExponential(2)} W/m² detected by ${e.instrument}; duration ~${e.duration_min} min.`,
        acknowledged: true,
        related_prediction_id: null,
      });
    });
    return out;
  }

  /** Persist prediction + events to Supabase (best-effort). */
  private async persist(prediction: Prediction, events: SolarEvent[]) {
    if (!supabaseEnabled) return;
    try {
      if (prediction) {
        await supabase.from('predictions').upsert({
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
      }
      if (events.length) {
        await supabase.from('solar_events').upsert(
          events.map((e) => ({
            timestamp: e.timestamp,
            class: e.class,
            instrument: e.instrument,
            peak_flux: e.peak_flux,
            duration_min: e.duration_min,
            confidence: e.confidence,
            detected_by: e.detected_by,
          }))
        );
      }
    } catch {
      // Persistence is best-effort; UI runs from in-memory state.
    }
  }

  /** Load persisted history for cross-session continuity (best-effort). */
  async loadHistory(): Promise<{ predictions: Prediction[]; events: SolarEvent[] } | null> {
    if (!supabaseEnabled) return null;
    try {
      const [p, e] = await Promise.all([
        supabase
          .from('predictions')
          .select('*')
          .order('timestamp', { ascending: false })
          .limit(200),
        supabase
          .from('solar_events')
          .select('*')
          .order('timestamp', { ascending: false })
          .limit(200),
      ]);
      return {
        predictions: (p.data as Prediction[]) ?? [],
        events: (e.data as SolarEvent[]) ?? [],
      };
    } catch {
      return null;
    }
  }
}

export const store = new DataStore();
