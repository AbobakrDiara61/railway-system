# Rail Egypt — AI Delay Prediction Microservice

FastAPI microservice providing `RandomForestRegressor` delay predictions for the Smart Route Recommendation engine in `backend/`.

## Setup & Installation

```powershell
cd ai-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

*(If running on Windows with Python 3.14 and a package tries to compile, pass `--only-binary=:all:` to `pip install`.)*

## Configuration

Copy `.env.example` to `.env` if you need custom settings. By default it reads `DB_*` (or legacy `MYSQL_*`) from `ai-service/.env` and falls back to `../backend/.env`.

## Training Data & Model Training

- **Real rows (`is_synthetic = 0`):** 384 completed historical journeys loaded directly from MySQL (`journey_instance WHERE status = 'completed'`).
- **Synthetic rows (`is_synthetic = 1`):** 3,000 generated rows following the same Egyptian railway delay patterns (rush hours, summer heat, Friday/holiday shifts, train type, and route bottlenecks) so the Random Forest stabilizes across all `(route_id, hour, weekday, train_type)` combinations.
- **Evaluation split:** A held-out 25% split of **real MySQL rows only** (96 rows) is kept completely out of training to measure real-world `MAE`, `RMSE`, and `R²` against the per-route-average baseline.

Run training:
```powershell
python train.py
```

Outputs:
- `models/delay_model.joblib`
- `models/metrics.json`

## Running the Service (Port 8000)

```powershell
uvicorn app:app --host 0.0.0.0 --port 8000
```

## Endpoints & Sample Requests

- `GET /health`
- `GET /model-info`
- `POST /predict-delay`
- `POST /predict-delay/batch`

### Sample Batch Request
```bash
curl -X POST http://localhost:8000/predict-delay/batch \
  -H "Content-Type: application/json" \
  -d '{
    "items": [
      {
        "journey_id": 101,
        "route_id": 1,
        "route_name": "Cairo - Alexandria",
        "origin_city": "Cairo",
        "destination_city": "Alexandria",
        "distance_km": 225,
        "hour": 8,
        "weekday": 3,
        "month": 12,
        "is_weekend": 0,
        "is_holiday": 0,
        "train_type": "express"
      }
    ]
  }'
```

### Sample Response
```json
{
  "predictions": [
    {
      "journey_id": 101,
      "route_id": 1,
      "predicted_delay_minutes": 27.4
    }
  ],
  "model_version": "rf-v1"
}
```
