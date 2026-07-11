# Backend Scientific Pipeline (optional)

The live platform runs a TypeScript AI engine in the browser + edge. For
ingesting **native** Aditya-L1 scientific files (`.fits`, `.fits.gz`, `.lc`,
`.pi`, `.gti`), this Python backend uses Astropy to extract the X-ray flux
time series and emits CSV/JSON that the frontend ingests.

## Python Backend

### Requirements

```bash
pip install astropy pandas numpy scikit-learn xgboost lightgbm catboost tensorflow shap
```

### Ingestion Script (`backend/ingest_fits.py`)

```python
#!/usr/bin/env python3
"""Aditya-L1 FITS ingestion → CSV export for Solar Sentinel AI."""
import sys, json, glob, os
import pandas as pd
import numpy as np
from astropy.io import fits
from pathlib import Path

def detect_instrument(filename: str) -> str:
    f = filename.lower()
    if any(h in f for h in ['solexs', 'solex', 'soft', 'sxr']):
        return 'SoLEXS'
    if any(h in f for h in ['hel1os', 'hel1', 'hard', 'hxr']):
        return 'HEL1OS'
    return 'unknown'

def read_fits_table(path: str) -> pd.DataFrame:
    """Read the primary data table from a FITS file."""
    with fits.open(path, memmap=True) as hdul:
        for hdu in hdul:
            if isinstance(hdu, fits.BinTableHDU):
                data = hdu.data
                cols = [c.name for c in hdu.columns]
                df = pd.DataFrame(np.asarray(data), columns=cols)
                return df
        # Fallback: primary HDU image header → no tabular data
        return pd.DataFrame()

def process_dir(input_dir: str, output_dir: str):
    os.makedirs(output_dir, exist_ok=True)
    patterns = ['*.fits', '*.fits.gz', '*.lc', '*.pi', '*.gti']
    for pat in patterns:
        for path in glob.glob(os.path.join(input_dir, pat)):
            instrument = detect_instrument(path)
            try:
                df = read_fits_table(path)
                if df.empty:
                    continue
                # Normalize column names
                df.columns = [c.lower() for c in df.columns]
                ts_col = next((c for c in ['time', 'timestamp', 'time_iso', 'mjd'] if c in df.columns), None)
                flux_col = next((c for c in ['flux', 'rate', 'count', 'counts', 'count_rate'] if c in df.columns), None)
                if ts_col and flux_col:
                    out = df[[ts_col, flux_col]].rename(columns={ts_col: 'timestamp', flux_col: 'flux'})
                    out['instrument'] = instrument
                    stem = Path(path).stem
                    out.to_csv(os.path.join(output_dir, f'{stem}.csv'), index=False)
                    print(f'  {path} → {stem}.csv ({len(out)} rows, {instrument})')
            except Exception as e:
                print(f'  {path}: ERROR {e}')

if __name__ == '__main__':
    input_dir = sys.argv[sys.argv.index('--input') + 1] if '--input' in sys.argv else './data'
    output_dir = sys.argv[sys.argv.index('--output') + 1] if '--output' in sys.argv else './exports'
    process_dir(input_dir, output_dir)
```

### Offline Model Training (`backend/train_models.py`)

```python
#!/usr/bin/env python3
"""Train the model suite on the engineered feature matrix."""
import pandas as pd
import numpy as np
import json, pickle
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, roc_auc_score
# from xgboost import XGBClassifier
# from lightgbm import LGBMClassifier
# from catboost import CatBoostClassifier
# import tensorflow as tf

def load_features(csv_path: str):
    df = pd.read_csv(csv_path)
    # Label: flare occurred within horizon (look-ahead)
    return df

def train_random_forest(X, y):
    scaler = StandardScaler()
    Xs = scaler.fit_transform(X)
    clf = RandomForestClassifier(n_estimators=200, random_state=42)
    clf.fit(Xs, y)
    return clf, scaler

# Save artifacts: model.pkl, scaler.pkl, feature_columns.json
```

### Model Artifacts

The trained models persist as:

- `model.pkl` — serialized sklearn / xgboost model
- `scaler.pkl` — fitted StandardScaler
- `feature_columns.json` — ordered feature column names

These are loaded by the backend inference service; the live frontend uses
the TypeScript hybrid engine which mirrors the same feature definitions.
