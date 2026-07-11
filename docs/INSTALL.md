# Installation Guide

## Prerequisites

- Node.js 18+ and npm
- Python 3.11+
- Docker (optional)

## Quick Start

```bash
# 1. Install frontend dependencies
npm install

# 2. Start the frontend dashboard
npm run dev

# 3. Start the backend API (optional but recommended)
python -m pip install -r requirements.txt
python -m uvicorn backend.app.main:app --reload --host 0.0.0.0 --port 8000
```

## Docker

```bash
docker compose up --build
```
