"""
FastAPI microservice for Rail Egypt delay prediction.

Matches the exact request/response contract expected by
backend/src/services/aiDelay.service.js:
  - POST /predict-delay/batch -> { "items": [...] } -> { "predictions": [...], "model_version": ... }
  - POST /predict-delay       -> { ... }            -> { "predicted_delay_minutes": ..., ... }
  - GET  /health
  - GET  /model-info
"""

from __future__ import annotations

import json
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

import joblib
import pandas as pd
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
MODELS_DIR = BASE_DIR / "models"
MODEL_PATH = MODELS_DIR / "delay_model.joblib"
METRICS_PATH = MODELS_DIR / "metrics.json"

load_dotenv(BASE_DIR / ".env")

ALL_FEATURES = [
    "route_id",
    "origin_city",
    "destination_city",
    "train_type",
    "distance_km",
    "hour",
    "weekday",
    "month",
    "is_weekend",
    "is_holiday",
]


class DelayFeatures(BaseModel):
    journey_id: int | None = None
    route_id: int = Field(..., ge=1)
    route_name: str | None = None
    origin_city: str = Field(..., min_length=1)
    destination_city: str = Field(..., min_length=1)
    distance_km: float = Field(..., gt=0)
    hour: int = Field(..., ge=0, le=23)
    weekday: int = Field(..., ge=0, le=6)
    month: int = Field(..., ge=1, le=12)
    is_weekend: int = Field(..., ge=0, le=1)
    is_holiday: int = Field(..., ge=0, le=1)
    train_type: Literal["express", "normal"] | str = "express"


class BatchDelayRequest(BaseModel):
    items: list[DelayFeatures] = Field(..., min_length=1)


class DelayPredictionItem(BaseModel):
    journey_id: int | None = None
    route_id: int
    predicted_delay_minutes: float


class BatchDelayResponse(BaseModel):
    predictions: list[DelayPredictionItem]
    model_version: str


state: dict[str, object] = {
    "model": None,
    "metrics": None,
}


def load_artifacts() -> None:
    if MODEL_PATH.exists():
        state["model"] = joblib.load(MODEL_PATH)
    else:
        state["model"] = None

    if METRICS_PATH.exists():
        state["metrics"] = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
    else:
        state["metrics"] = None


@asynccontextmanager
async def lifespan(_app: FastAPI):
    load_artifacts()
    yield
    state["model"] = None


app = FastAPI(
    title="Rail Egypt AI Delay Prediction Service",
    version="1.0.0",
    lifespan=lifespan,
)

cors_origins = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:4000").split(",")
    if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def require_model():
    model = state.get("model")
    if model is None:
        raise HTTPException(
            status_code=503,
            detail="Delay prediction model is not loaded. Run train.py first.",
        )
    return model


def predict_dataframe(items: list[DelayFeatures]) -> list[DelayPredictionItem]:
    model = require_model()
    rows = []
    for item in items:
        rows.append(
            {
                "route_id": str(item.route_id),
                "origin_city": str(item.origin_city),
                "destination_city": str(item.destination_city),
                "train_type": str(item.train_type).lower(),
                "distance_km": float(item.distance_km),
                "hour": int(item.hour),
                "weekday": int(item.weekday),
                "month": int(item.month),
                "is_weekend": int(item.is_weekend),
                "is_holiday": int(item.is_holiday),
            }
        )

    df = pd.DataFrame(rows, columns=ALL_FEATURES)
    preds = model.predict(df)

    results: list[DelayPredictionItem] = []
    for item, raw_pred in zip(items, preds):
        val = max(0.0, round(float(raw_pred), 1))
        results.append(
            DelayPredictionItem(
                journey_id=item.journey_id,
                route_id=item.route_id,
                predicted_delay_minutes=val,
            )
        )
    return results


@app.get("/health")
def health():
    model = state.get("model")
    if model is None:
        raise HTTPException(
            status_code=503,
            detail="Model file not loaded. Run train.py to generate models/delay_model.joblib.",
        )
    metrics = state.get("metrics") or {}
    return {
        "status": "ok",
        "model_loaded": True,
        "model_version": metrics.get("model_version", "rf-v1"),
    }


@app.get("/model-info")
def model_info():
    require_model()
    metrics = state.get("metrics")
    if not metrics:
        raise HTTPException(status_code=503, detail="Model metrics file is missing.")
    return metrics


@app.post("/predict-delay", response_model=DelayPredictionItem)
def predict_single(payload: DelayFeatures):
    return predict_dataframe([payload])[0]


@app.post("/predict-delay/batch", response_model=BatchDelayResponse)
def predict_batch(payload: BatchDelayRequest):
    predictions = predict_dataframe(payload.items)
    metrics = state.get("metrics") or {}
    return BatchDelayResponse(
        predictions=predictions,
        model_version=metrics.get("model_version", "rf-v1"),
    )
