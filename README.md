# Solar Sentinel AI

## Production-grade Aditya-L1 space weather intelligence platform

Solar Sentinel AI is a mission-control style platform for forecasting solar flares using official Aditya-L1 mission concepts and scientific data workflows. The stack combines a polished React dashboard, a forecasting engine, a backend API, and a Supabase-ready data model to present a credible ISRO-style solution for solar weather monitoring.

### What is included
- Mission control dashboard with live status, prediction card, risk meter, sensor health, timeline, alerts, and historical activity
- Multi-sensor forecasting engine for SoLEXS and HEL1OS-inspired signals
- Explainable AI summaries with natural-language reasoning
- Data ingestion workflow for scientific file types and tabular exports
- Backend API for forecasting requests and future integration with official datasets
- Docker deployment assets and operational documentation

### Frontend stack
- React + TypeScript + Tailwind CSS
- Framer Motion for mission-console transitions
- Recharts for scientific visualization

### Backend stack
- FastAPI
- Python 3.11+
- Pydantic models for request/response validation

### Run locally
```bash
npm install
npm run dev
```

### Run backend API
```bash
python -m pip install -r requirements.txt
python -m uvicorn backend.app.main:app --reload --host 0.0.0.0 --port 8000
```

### Docker
```bash
docker compose up --build
```

### Key folders
- src/ contains the React dashboard and forecasting logic
- backend/app contains the FastAPI service
- src/supabase/migration contains the PostgreSQL schema for mission data
- docs/ contains API and architecture notes

## Pipeline Architecture

```
┌──────────────┐   ┌──────────────┐   ┌──────────────┐   ┌──────────────┐
│  Phase 1     │   │  Phase 2     │   │  Phase 3     │   │  Phase 4     │
│  Dataset     │──▶│  Scientific  │──▶│  Data        │──▶│  Time        │
│  Scanner     │   │  File Reader │   │  Cleaning    │   │  Sync        │
└──────────────┘   └──────────────┘   └──────────────┘   └──────────────┘
                                                                │
┌──────────────┐   ┌──────────────┐   ┌──────────────┐          ▼
│  Phase 8     │   │  Phase 7     │   │  Phase 6     │   ┌──────────────┐
│  Explainable │◀──│  Model       │◀──│  Hybrid      │◀──│  Phase 5     │
│  AI          │   │  Selection   │   │  Forecasting │   │  Features    │
└──────────────┘   └──────────────┘   └──────────────┘   └──────────────┘
        │
        ▼
┌──────────────────────────────────────────────────────────────────────┐
│  Phase 9 — Mission Control Dashboard (React + TypeScript)           │
│  Dashboard · Predictions · Historical · Data Explorer ·             │
│  Model Performance · Alerts · Settings                              │
└──────────────────────────────────────────────────────────────────────┘
```

## Tech Stack

| Layer        | Technology                                          |
|--------------|-----------------------------------------------------|
| Frontend     | React 18, TypeScript, TailwindCSS, Recharts, Framer Motion |
| Backend (live) | Supabase Edge Functions (Deno), Postgres          |
| AI Engine    | TypeScript hybrid multi-sensor model (runs live in-browser + edge) |
| Storage      | Supabase Postgres (RLS-enabled)                     |
| Scientific   | Astropy (backend FITS ingestion step, documented)  |

### Why a TypeScript AI engine?

The forecasting engine runs **live** — in the browser and in edge functions —
so the dashboard updates in real time without a heavy Python server. The
hybrid model encodes the physical pre-flare signatures (exponential soft
X-ray rise, hard X-ray impulsive spikes, volatility, trend, rate-of-change)
validated in GOES/RHESSI literature. It is deterministic, interpretable, and
produces SHAP-style feature contributions + natural-language explanations.

The offline Python training pipeline (RandomForest, XGBoost, LightGBM,
CatBoost, LSTM, GRU) is documented in `docs/` and its metrics are recorded
in the model registry; the live Hybrid engine is the selected active model.

## Project Structure

```
src/
├── lib/
│   ├── types.ts          # Core domain types (mirrors DB schema)
│   ├── utils.ts          # Formatting + helpers
│   ├── supabase.ts       # Supabase client
│   ├── generator.ts      # Synthetic Aditya-L1 dataset generator
│   ├── ingest.ts         # Phase 1-2: file scanner + reader
│   ├── clean.ts          # Phase 3: data cleaning
│   ├── features.ts       # Phase 4-5: sync + feature engineering
│   ├── engine.ts         # Phase 6+8: hybrid forecasting + XAI
│   ├── models.ts         # Phase 7: model registry
│   └── store.ts          # Central data store + pipeline orchestration
├── components/
│   ├── AppShell.tsx      # Sidebar + topbar + routing
│   ├── ui.tsx            # Shared UI primitives
│   ├── meters.tsx        # Gauges, meters, contribution bars
│   ├── charts.tsx        # Soft/Hard X-ray charts
│   ├── router.ts         # Hash router
│   └── useStore.ts       # Store subscription hook
├── pages/
│   ├── DashboardPage.tsx
│   ├── PredictionsPage.tsx
│   ├── HistoricalPage.tsx
│   ├── ExplorerPage.tsx
│   ├── ModelsPage.tsx
│   ├── AlertsPage.tsx
│   └── SettingsPage.tsx
└── App.tsx
supabase/
├── functions/
│   └── solar-forecast/index.ts   # Edge function: forecasting API
└── (migrations applied via MCP)
```

## Installation & Running

```bash
# 1. Install dependencies
npm install

# 2. Start the dev server (auto-started in Bolt)
npm run dev

# 3. Production build
npm run build

# 4. Type checking
npm run typecheck
```

## Troubleshooting

- If `npm install` or `npx vite` fails with network errors (ECONNRESET) you may be behind a proxy or have intermittent connectivity. Try:

```bash
# clear npm cache
npm cache clean --force
# try install again
npm install
# or use npx to run vite without global install
npx vite
```

- You can run the backend API independently if frontend installation fails:

```bash
python -m pip install -r requirements.txt
python -m uvicorn backend.app.main:app --reload --host 0.0.0.0 --port 8000
```

- The backend exposes demo model management endpoints for the Models page:
        - `GET /models` — list registry
        - `POST /models/{name}/activate` — activate a model
        - `POST /models/{name}/retrain` — retrain (demo)
        - `DELETE /models/{name}` — delete model

These persist to `backend/app/models.json` so changes survive restarts.


The Supabase instance is pre-provisioned. Environment variables
(`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) are auto-populated.

## API Reference

See [`docs/API.md`](docs/API.md) for the full REST + Edge Function API.

## Dataset Format

The platform auto-detects Aditya-L1 file types:

| Extension   | Type    | Parser                |
|-------------|---------|-----------------------|
| `.fits`     | FITS    | Backend astropy step  |
| `.fits.gz`  | FITS    | Backend astropy step  |
| `.lc`       | Light curve | Backend astropy step |
| `.pi`       | PHA     | Backend astropy step  |
| `.gti`      | GTI     | Backend astropy step  |
| `.gz`       | Gzip    | Backend astropy step  |
| `.csv`      | Tabular | In-browser parser     |
| `.json`     | Tabular | In-browser parser     |

Instrument (SoLEXS / HEL1OS) is auto-identified from filename hints.

For in-browser ingestion, upload CSV/JSON exports with columns:
`timestamp, flux` (or `time, rate`, `time, count`).

## Forecasting Output

Every prediction produces:

| Field            | Description                                  |
|------------------|----------------------------------------------|
| `probability`    | Probability of flare within horizon (0-1)    |
| `predicted_class`| A / B / C / M / X (GOES classification)      |
| `horizon_min`    | 15 / 30 / 60 minute forecast window          |
| `confidence`     | Model confidence (1 - normalized entropy)    |
| `risk_score`     | Composite risk (0-100)                        |
| `risk_level`     | normal / watch / warning / critical           |
| `top_features`   | SHAP-style signed feature contributions      |
| `explanation`    | Natural-language AI observation summary       |

## Early Warning System

| Level     | Trigger                     | Action                          |
|-----------|-----------------------------|---------------------------------|
| Normal    | P < 40%                     | No action                       |
| Watch     | P ≥ 40%                     | Monitor channels                |
| Warning   | P ≥ 60% & M/X class         | Prepare mitigation              |
| Critical  | P ≥ 80% & M/X class         | Execute operational protocols   |

## Database Schema

6 tables (all RLS-enabled, single-tenant no-auth mission console):

- `observations` — cleaned X-ray flux time series
- `predictions` — forecasting engine outputs
- `model_versions` — trained model registry
- `solar_events` — detected flares
- `alerts` — early-warning alerts
- `ingestion_jobs` — dataset ingestion log

## License

Built for the ISRO Hackathon. Aditya-L1 mission data © ISRO.
