"""
Train a RandomForestRegressor for delay prediction on Rail Egypt journeys.

Training uses real completed journeys (75% train split) + 3,000 synthetic rows.
Evaluation (MAE, RMSE, R²) is computed strictly on a held-out 25% test set
composed ONLY of real MySQL rows, and compared against a per-route-average baseline.

Artifacts written:
  - ai-service/models/delay_model.joblib
  - ai-service/models/metrics.json
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

from generate_data import build_dataset

BASE_DIR = Path(__file__).resolve().parent
MODELS_DIR = BASE_DIR / "models"

CATEGORICAL_FEATURES = ["route_id", "origin_city", "destination_city", "train_type"]
NUMERIC_FEATURES = ["distance_km", "hour", "weekday", "month", "is_weekend", "is_holiday"]
ALL_FEATURES = CATEGORICAL_FEATURES + NUMERIC_FEATURES


def compute_metrics(y_true: pd.Series, y_pred: np.ndarray) -> dict[str, float]:
    mae = float(mean_absolute_error(y_true, y_pred))
    rmse = float(np.sqrt(mean_squared_error(y_true, y_pred)))
    r2 = float(r2_score(y_true, y_pred))
    return {
        "mae": round(mae, 3),
        "rmse": round(rmse, 3),
        "r2": round(r2, 4),
    }


def aggregate_feature_importances(pipeline: Pipeline) -> list[dict[str, object]]:
    pre: ColumnTransformer = pipeline.named_steps["preprocessor"]
    reg: RandomForestRegressor = pipeline.named_steps["regressor"]
    ohe: OneHotEncoder = pre.named_transformers_["cat"]
    cat_names = list(ohe.get_feature_names_out(CATEGORICAL_FEATURES))
    expanded_names = cat_names + NUMERIC_FEATURES

    grouped: dict[str, float] = {f: 0.0 for f in ALL_FEATURES}
    for name, imp in zip(expanded_names, reg.feature_importances_):
        matched = None
        for cat in CATEGORICAL_FEATURES:
            if name.startswith(f"{cat}_"):
                matched = cat
                break
        key = matched if matched else name
        grouped[key] = grouped.get(key, 0.0) + float(imp)

    ranked = sorted(grouped.items(), key=lambda kv: kv[1], reverse=True)
    return [{"feature": k, "importance": round(v, 4)} for k, v in ranked]


def train_and_evaluate():
    df = build_dataset(n_synthetic=3000, save_csv=True)

    # Ensure consistent types for categorical encoder
    for col in CATEGORICAL_FEATURES:
        df[col] = df[col].astype(str)

    real_df = df[df["is_synthetic"] == 0].copy()
    synth_df = df[df["is_synthetic"] == 1].copy()

    if len(real_df) < 20:
        raise RuntimeError(f"Expected >= 20 real completed rows in MySQL, found {len(real_df)}.")

    # Held-out test set made ONLY of real MySQL rows
    real_train_df, real_test_df = train_test_split(
        real_df, test_size=0.25, random_state=42
    )
    train_df = pd.concat([real_train_df, synth_df], ignore_index=True)

    X_train = train_df[ALL_FEATURES]
    y_train = train_df["delay_minutes"]
    X_test = real_test_df[ALL_FEATURES]
    y_test = real_test_df["delay_minutes"]

    # Baseline: average delay per route_id computed on the training set
    route_means = train_df.groupby("route_id")["delay_minutes"].mean().to_dict()
    global_mean = float(y_train.mean())
    y_pred_baseline = np.array(
        [route_means.get(rid, global_mean) for rid in real_test_df["route_id"]],
        dtype=float,
    )
    baseline_metrics = compute_metrics(y_test, y_pred_baseline)

    preprocessor = ColumnTransformer(
        transformers=[
            ("cat", OneHotEncoder(handle_unknown="ignore"), CATEGORICAL_FEATURES),
            ("num", "passthrough", NUMERIC_FEATURES),
        ]
    )

    pipeline = Pipeline(
        steps=[
            ("preprocessor", preprocessor),
            (
                "regressor",
                RandomForestRegressor(
                    n_estimators=200,
                    max_depth=16,
                    min_samples_leaf=2,
                    random_state=42,
                    n_jobs=-1,
                ),
            ),
        ]
    )

    pipeline.fit(X_train, y_train)
    y_pred_rf = np.clip(pipeline.predict(X_test), 0, None)
    rf_metrics = compute_metrics(y_test, y_pred_rf)
    feature_importances = aggregate_feature_importances(pipeline)

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    model_path = MODELS_DIR / "delay_model.joblib"
    metrics_path = MODELS_DIR / "metrics.json"

    joblib.dump(pipeline, model_path)

    metrics_payload = {
        "model_name": "RandomForestRegressor",
        "model_version": "rf-v1",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "dataset": {
            "real_total_rows": int(len(real_df)),
            "real_train_rows": int(len(real_train_df)),
            "real_test_rows": int(len(real_test_df)),
            "synthetic_train_rows": int(len(synth_df)),
            "total_train_rows": int(len(train_df)),
            "evaluation_set": "Held-out 25% real MySQL completed journeys only",
        },
        "features": ALL_FEATURES,
        "metrics": {
            "random_forest": rf_metrics,
            "baseline_route_average": baseline_metrics,
            "mae_improvement": round(baseline_metrics["mae"] - rf_metrics["mae"], 3),
            "rmse_improvement": round(baseline_metrics["rmse"] - rf_metrics["rmse"], 3),
        },
        "feature_importances": feature_importances,
    }

    metrics_path.write_text(json.dumps(metrics_payload, indent=2), encoding="utf-8")

    print("\n=== MODEL TRAINING & EVALUATION (Held-out Real MySQL Test Set) ===")
    print(f"Real rows: {len(real_df)} (train={len(real_train_df)}, test={len(real_test_df)}) | Synthetic train rows: {len(synth_df)}")
    print(f"Baseline (Route Mean) -> MAE: {baseline_metrics['mae']} | RMSE: {baseline_metrics['rmse']} | R²: {baseline_metrics['r2']}")
    print(f"RandomForestRegressor -> MAE: {rf_metrics['mae']} | RMSE: {rf_metrics['rmse']} | R²: {rf_metrics['r2']}")
    print("Top Feature Importances:")
    for item in feature_importances[:6]:
        print(f"  - {item['feature']}: {item['importance']}")
    print(f"\nSaved model to {model_path}")
    print(f"Saved metrics to {metrics_path}")


if __name__ == "__main__":
    train_and_evaluate()
