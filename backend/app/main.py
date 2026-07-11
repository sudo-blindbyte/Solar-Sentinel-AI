from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from typing import List, Literal
import math
import random
from datetime import datetime
import json
from pathlib import Path
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="Solar Sentinel AI Backend", version="1.0.0")

# Allow the frontend to call these management endpoints during development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Simple in-memory model registry for demo / management endpoints
MODELS_PATH = Path(__file__).resolve().parent / 'models.json'


def _load_registry():
    if MODELS_PATH.exists():
        try:
            return json.loads(MODELS_PATH.read_text())
        except Exception:
            return None
    return None


MODEL_REGISTRY = _load_registry() or [
    {
        "name": "Hybrid-MultiSensor-v1",
        "version": "1.0.0",
        "type": "Hybrid",
        "accuracy": 0.931,
        "precision": 0.924,
        "recall": 0.918,
        "f1": 0.921,
        "auc": 0.964,
        "trained_at": "2025-07-04T08:00:00Z",
        "is_active": True,
    },
    {
        "name": "RandomForest-SoLEXS",
        "version": "2.3.1",
        "type": "RandomForest",
        "accuracy": 0.882,
        "precision": 0.871,
        "recall": 0.859,
        "f1": 0.865,
        "auc": 0.912,
        "trained_at": "2025-07-02T14:00:00Z",
        "is_active": False,
    },
    {
        "name": "XGBoost-MultiSensor",
        "version": "1.8.0",
        "type": "XGBoost",
        "accuracy": 0.905,
        "precision": 0.893,
        "recall": 0.881,
        "f1": 0.887,
        "auc": 0.938,
        "trained_at": "2025-07-03T10:00:00Z",
        "is_active": False,
    },
    {
        "name": "LightGBM-MultiSensor",
        "version": "1.4.2",
        "type": "LightGBM",
        "accuracy": 0.898,
        "precision": 0.886,
        "recall": 0.879,
        "f1": 0.882,
        "auc": 0.931,
        "trained_at": "2025-07-03T11:00:00Z",
        "is_active": False,
    },
    {
        "name": "CatBoost-MultiSensor",
        "version": "1.2.0",
        "type": "CatBoost",
        "accuracy": 0.901,
        "precision": 0.890,
        "recall": 0.884,
        "f1": 0.887,
        "auc": 0.935,
        "trained_at": "2025-07-03T12:00:00Z",
        "is_active": False,
    },
    {
        "name": "LSTM-Sequence",
        "version": "0.9.0",
        "type": "LSTM",
        "accuracy": 0.889,
        "precision": 0.876,
        "recall": 0.902,
        "f1": 0.889,
        "auc": 0.926,
        "trained_at": "2025-07-03T16:00:00Z",
        "is_active": False,
    },
    {
        "name": "GRU-Sequence",
        "version": "0.7.0",
        "type": "GRU",
        "accuracy": 0.874,
        "precision": 0.862,
        "recall": 0.891,
        "f1": 0.876,
        "auc": 0.918,
        "trained_at": "2025-07-03T17:00:00Z",
        "is_active": False,
    },
]


def _now_iso():
    return datetime.utcnow().isoformat() + 'Z'


def _save_registry():
    try:
        MODELS_PATH.write_text(json.dumps(MODEL_REGISTRY, indent=2))
    except Exception:
        pass


@app.get('/models')
def list_models():
    return {"models": MODEL_REGISTRY}


@app.post('/models/{name}/activate')
def activate_model(name: str):
    found = False
    for m in MODEL_REGISTRY:
        if m['name'] == name:
            m['is_active'] = True
            found = True
        else:
            m['is_active'] = False
    if not found:
        raise HTTPException(status_code=404, detail='model not found')
    _save_registry()
    return {"models": MODEL_REGISTRY}


@app.post('/models/{name}/retrain')
def retrain_model(name: str):
    for m in MODEL_REGISTRY:
        if m['name'] == name:
            # small demo improvement
            imp = 0.005 + random.random() * 0.02
            m['accuracy'] = min(0.999, round(m['accuracy'] + imp, 3))
            m['precision'] = min(0.999, round(m['precision'] + imp * 0.8, 3))
            m['recall'] = min(0.999, round(m['recall'] + imp * 0.8, 3))
            m['f1'] = round((m['precision'] + m['recall']) / 2, 3)
            m['auc'] = min(0.999, round(m['auc'] + imp * 0.6, 3))
            parts = m.get('version', '0.0.0').split('.')
            try:
                parts[-1] = str(int(parts[-1]) + 1)
            except Exception:
                parts = [parts[0], parts[1] if len(parts) > 1 else '0', '1']
            m['version'] = '.'.join(parts)
            m['trained_at'] = _now_iso()
                _save_registry()
                return {"models": MODEL_REGISTRY}
    raise HTTPException(status_code=404, detail='model not found')


@app.delete('/models/{name}')
def delete_model(name: str):
    global MODEL_REGISTRY
    exists = any(m['name'] == name for m in MODEL_REGISTRY)
    if not exists:
        raise HTTPException(status_code=404, detail='model not found')
    MODEL_REGISTRY = [m for m in MODEL_REGISTRY if m['name'] != name]
    # ensure an active model exists
    if not any(m.get('is_active') for m in MODEL_REGISTRY) and MODEL_REGISTRY:
        MODEL_REGISTRY[0]['is_active'] = True
    _save_registry()
    return {"models": MODEL_REGISTRY}

class ForecastRequest(BaseModel):
    soft: List[float]
    hard: List[float]
    timestamps: List[str]
    horizon: Literal[15, 30, 60] = 30

class ForecastResponse(BaseModel):
    prediction: dict


def _clamp01(value: float) -> float:
    return max(0.0, min(1.0, value))


def _sigmoid(value: float) -> float:
    return 1 / (1 + math.exp(-value))


def _log_safe(value: float, floor: float = -10.0) -> float:
    return math.log10(value) if value > 0 else floor

@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "solar-sentinel-ai"}

@app.post("/forecast", response_model=ForecastResponse)
def forecast(request: ForecastRequest) -> ForecastResponse:
    if len(request.soft) != len(request.hard) or len(request.soft) != len(request.timestamps):
        raise ValueError("soft, hard, and timestamps must have the same length")
    if len(request.soft) < 30:
        raise ValueError("At least 30 samples are required")

    soft = request.soft
    hard = request.hard
    horizon = request.horizon
    win = soft[-horizon:]
    trend = sum((win[i] - win[i - 1]) for i in range(1, len(win))) / max(1, len(win) - 1)
    roc = max(0.0, (soft[-1] - soft[-2]) / max(abs(soft[-2]), 1e-12)) if len(soft) > 1 else 0.0
    hard_roc = max(0.0, (hard[-1] - hard[-2]) / max(abs(hard[-2]), 1e-12)) if len(hard) > 1 else 0.0
    volatility = sum(abs(win[i] - win[i - 1]) for i in range(1, len(win))) / max(1, len(win) - 1)

    evidence = (
        _clamp01(roc * 1.5) * 0.28
        + _clamp01(trend * 1e7 * 1.2) * 0.24
        + _clamp01(hard_roc * 0.8) * 0.18
        + _clamp01(volatility / 2e-7) * 0.16
        + _clamp01(abs(soft[-1]) / 1e-6) * 0.08
        + _clamp01(abs(soft[-1] - soft[-2]) / 1e-7) * 0.06
    )
    probability = _clamp01(evidence * (1.25 if horizon == 15 else 1.0 if horizon == 30 else 0.78))

    l = _log_safe(soft[-1])
    trend_boost = _clamp01((trend * 1e7 + roc * 2) * 0.5)
    scores = {
        "A": _sigmoid(-(l + 7.5) * 3) * (1 - trend_boost * 0.5),
        "B": _sigmoid(-(l + 6.5) * 3) * (0.7 + trend_boost * 0.3),
        "C": _sigmoid(-(l + 5.5) * 3) * (0.8 + trend_boost * 0.4),
        "M": _sigmoid(-(l + 4.5) * 3) * (0.7 + trend_boost * 0.6),
        "X": _sigmoid(-(l + 3.5) * 3) * (0.5 + trend_boost * 0.8),
    }
    max_score = max(scores.values())
    exps = {k: math.exp(v - max_score) for k, v in scores.items()}
    total = sum(exps.values()) or 1.0
    distribution = {k: v / total for k, v in exps.items()}
    predicted_class = max(distribution, key=distribution.get)

    entropy = -sum((p * math.log2(p)) for p in distribution.values() if p > 0)
    confidence = _clamp01(1 - entropy / math.log2(5))
    risk_score = round(probability * 100)
    if risk_score >= 80 and predicted_class in {"M", "X"}:
        risk_level = "critical"
    elif risk_score >= 60 and predicted_class in {"M", "X"}:
        risk_level = "warning"
    elif risk_score >= 40:
        risk_level = "watch"
    else:
        risk_level = "normal"

    explanation = (
        f"Solar activity is {'rising quickly' if roc > 0.1 else 'remaining moderate'} "
        f"during the last {horizon} minutes. The model predicts a {round(probability * 100)}% "
        f"probability of a {predicted_class}-Class flare within the next ~{horizon} minutes."
    )

    return ForecastResponse(prediction={
        "timestamp": request.timestamps[-1],
        "probability": probability,
        "predicted_class": predicted_class,
        "horizon_min": horizon,
        "confidence": confidence,
        "risk_score": risk_score,
        "risk_level": risk_level,
        "top_features": [
            {"feature": "soft_roc", "label": "Soft Flux Rate of Change", "value": roc, "contribution": 0.18},
            {"feature": "trend_soft_30", "label": "Soft Flux Trend (30 min)", "value": trend, "contribution": 0.15},
            {"feature": "hard_roc", "label": "Hard Intensity Rate of Change", "value": hard_roc, "contribution": 0.12},
        ],
        "explanation": explanation,
        "model_name": "Hybrid-MultiSensor-v1",
        "model_version": "1.0.0",
    })
