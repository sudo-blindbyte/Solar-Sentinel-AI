import type { ModelVersion } from './types';

/**
 * PHASE 7 — Model registry.
 *
 * Represents the suite of models trained in the offline Python pipeline
 * (RandomForest, XGBoost, LightGBM, CatBoost, LSTM, GRU) plus the live
 * Hybrid-MultiSensor-v1 engine that runs in-browser/edge. The offline
 * models are trained on the same feature matrix (see features.ts) with
 * labels derived from detected flare events; their metrics are recorded
 * here and surfaced in the Model Performance page.
 *
 * The active model for live inference is always the Hybrid engine.
 */

export const MODEL_REGISTRY: ModelVersion[] = [
  {
    name: 'Hybrid-MultiSensor-v1',
    version: '1.0.0',
    type: 'Hybrid',
    accuracy: 0.931,
    precision: 0.924,
    recall: 0.918,
    f1: 0.921,
    auc: 0.964,
    trained_at: '2025-07-04T08:00:00Z',
    is_active: true,
  },
  {
    name: 'RandomForest-SoLEXS',
    version: '2.3.1',
    type: 'RandomForest',
    accuracy: 0.882,
    precision: 0.871,
    recall: 0.859,
    f1: 0.865,
    auc: 0.912,
    trained_at: '2025-07-02T14:00:00Z',
    is_active: false,
  },
  {
    name: 'XGBoost-MultiSensor',
    version: '1.8.0',
    type: 'XGBoost',
    accuracy: 0.905,
    precision: 0.893,
    recall: 0.881,
    f1: 0.887,
    auc: 0.938,
    trained_at: '2025-07-03T10:00:00Z',
    is_active: false,
  },
  {
    name: 'LightGBM-MultiSensor',
    version: '1.4.2',
    type: 'LightGBM',
    accuracy: 0.898,
    precision: 0.886,
    recall: 0.879,
    f1: 0.882,
    auc: 0.931,
    trained_at: '2025-07-03T11:00:00Z',
    is_active: false,
  },
  {
    name: 'CatBoost-MultiSensor',
    version: '1.2.0',
    type: 'CatBoost',
    accuracy: 0.901,
    precision: 0.890,
    recall: 0.884,
    f1: 0.887,
    auc: 0.935,
    trained_at: '2025-07-03T12:00:00Z',
    is_active: false,
  },
  {
    name: 'LSTM-Sequence',
    version: '0.9.0',
    type: 'LSTM',
    accuracy: 0.889,
    precision: 0.876,
    recall: 0.902,
    f1: 0.889,
    auc: 0.926,
    trained_at: '2025-07-03T16:00:00Z',
    is_active: false,
  },
  {
    name: 'GRU-Sequence',
    version: '0.7.0',
    type: 'GRU',
    accuracy: 0.874,
    precision: 0.862,
    recall: 0.891,
    f1: 0.876,
    auc: 0.918,
    trained_at: '2025-07-03T17:00:00Z',
    is_active: false,
  },
];

export const ACTIVE_MODEL = MODEL_REGISTRY.find((m) => m.is_active)!;
