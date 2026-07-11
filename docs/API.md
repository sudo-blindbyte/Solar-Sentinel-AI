# Solar Sentinel AI — API Reference

## Base URL

All API endpoints are served via Supabase Edge Functions:

```
https://<project>.supabase.co/functions/v1/
```

## Authentication

Requests use the Supabase anon key in the `Authorization` header:

```
Authorization: Bearer <VITE_SUPABASE_ANON_KEY>
Content-Type: application/json
```

---

## POST /solar-forecast

Run the hybrid multi-sensor forecasting engine on a pre-extracted X-ray flux
time series. Returns a full prediction (probability, class, horizon,
confidence, risk, XAI contributions, explanation) and persists it to the
`predictions` table.

### Request Body

| Field         | Type       | Required | Description                          |
|---------------|------------|----------|--------------------------------------|
| `soft`        | `number[]` | yes      | Soft X-ray flux (W/m²), SoLEXS       |
| `hard`        | `number[]` | yes      | Hard X-ray intensity (counts/s), HEL1OS |
| `timestamps`  | `string[]` | yes      | ISO timestamps, same length as soft/hard |
| `horizon`     | `15\|30\|60` | no     | Forecast horizon (default: 30)       |

Minimum: 30 samples.

### Example Request

```bash
curl -X POST https://<project>.supabase.co/functions/v1/solar-forecast \
  -H "Authorization: Bearer <anon-key>" \
  -H "Content-Type: application/json" \
  -d '{
    "soft": [2.1e-7, 2.3e-7, ...],
    "hard": [42, 45, ...],
    "timestamps": ["2025-07-06T00:00:00Z", "2025-07-06T00:01:00Z", ...],
    "horizon": 30
  }'
```

### Example Response (200 OK)

```json
{
  "prediction": {
    "timestamp": "2025-07-06T05:59:00Z",
    "probability": 0.91,
    "predicted_class": "M",
    "horizon_min": 30,
    "confidence": 0.78,
    "risk_score": 91,
    "risk_level": "critical",
    "top_features": [
      { "feature": "soft_roc", "label": "Soft Flux Rate of Change", "value": 0.42, "contribution": 0.18 },
      { "feature": "trend_soft_30", "label": "Soft Flux Trend (30 min)", "value": 1.2e-8, "contribution": 0.15 }
    ],
    "explanation": "Solar activity has increased steadily during the last 30 minutes. The model predicts a 91% probability of an M-Class flare within the next ~30 minutes, with both Soft X-Ray flux rising and Hard X-Ray activity elevated. Key factors: soft flux rate of change, soft flux trend, hard intensity rate of change.",
    "model_name": "Hybrid-MultiSensor-v1",
    "model_version": "1.0.0"
  }
}
```

### Error Responses

| Status | Cause                                        |
|--------|----------------------------------------------|
| 400    | Missing fields / unequal array lengths / <30 samples |
| 405    | Non-POST method                              |
| 500    | Internal server error                        |

---

## Supabase Data Tables (REST via PostgREST)

All tables are accessible via the Supabase REST API with the anon key.

### GET /rest/v1/predictions?order=timestamp.desc&limit=50

Returns recent predictions.

### GET /rest/v1/solar_events?order=timestamp.desc

Returns detected flare events.

### GET /rest/v1/observations?instrument=eq.SoLEXS&limit=100

Returns filtered observations.

### GET /rest/v1/model_versions?is_active=eq.true

Returns the active model.

### GET /rest/v1/alerts?level=eq.critical&order=timestamp.desc

Returns critical alerts.

---

## In-Browser Ingestion API

The frontend exposes the ingestion pipeline programmatically:

```typescript
import { scanFiles, parseTabularPayload } from './lib/ingest';

// Phase 1: scan + classify
const scanned = scanFiles(fileArray);

// Phase 2: parse tabular payload
const result = parseTabularPayload(csvText, 'SoLEXS', 'observation.csv');
```

## Engine API (TypeScript)

```typescript
import { generateAdityaDataset } from './lib/generator';
import { cleanObservations } from './lib/clean';
import { synchronize, engineerFeatures } from './lib/features';
import { forecast } from './lib/engine';

const { observations, events } = generateAdityaDataset(360, 42);
const cleaned = cleanObservations(observations);
const soft = cleaned.filter(o => o.instrument === 'SoLEXS');
const hard = cleaned.filter(o => o.instrument === 'HEL1OS');
const sync = synchronize(soft, hard);
const features = engineerFeatures(sync.timestamps, sync.tIndex, sync.softFlux, sync.hardFlux);
const prediction = forecast(features, 30);
```
