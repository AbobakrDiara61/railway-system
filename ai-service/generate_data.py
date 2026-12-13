"""
Data loader & synthetic delay dataset generator for Rail Egypt AI Service.

Loads real completed journeys from MySQL (status = 'completed') and augments
them with 3,000 clearly flagged synthetic rows (`is_synthetic = 1`) following
the exact Egyptian rail delay patterns used in backend/scripts/seedRouteNetwork.js.
"""

from __future__ import annotations

import os
from pathlib import Path
import numpy as np
import pandas as pd
import mysql.connector
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"

# Load ai-service/.env if present, then fall back to backend/.env for DB credentials
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR.parent / "backend" / ".env")

HOLIDAY_MONTH_DAYS = {"01-07", "01-25", "03-20", "04-25", "05-01", "07-23"}

# Mirrors base delay factors per route from seedRouteNetwork.js
ROUTE_BASE_DELAYS = {
    "Cairo - Alexandria": 9,
    "Cairo - Aswan": 16,
    "Cairo - Luxor": 13,
    "Alexandria - Mansoura": 18,
    "Cairo - Tanta": 14,
    "Tanta - Alexandria": 8,
    "Tanta - Mansoura": 22,
    "Cairo - Mansoura": 15,
    "Alexandria - Cairo": 8,
    "Tanta - Cairo": 11,
    "Mansoura - Tanta": 20,
    "Cairo - Giza": 2,
    "Giza - Beni Suef": 4,
    "Beni Suef - Minya": 5,
    "Minya - Asyut": 6,
    "Asyut - Sohag": 7,
    "Sohag - Luxor": 16,
    "Luxor - Aswan": 7,
    "Cairo - Minya": 6,
    "Minya - Luxor": 8,
    "Cairo - Asyut": 5,
    "Asyut - Aswan": 5,
    "Aswan - Luxor": 7,
    "Luxor - Cairo": 12,
}


def get_db_connection():
    return mysql.connector.connect(
        host=os.getenv("DB_HOST") or os.getenv("MYSQL_HOST") or "localhost",
        port=int(os.getenv("DB_PORT") or os.getenv("MYSQL_PORT") or 3306),
        user=os.getenv("DB_USER") or os.getenv("MYSQL_USER") or "root",
        password=os.getenv("DB_PASSWORD") or os.getenv("MYSQL_PASS") or "",
        database=os.getenv("DB_NAME") or os.getenv("MYSQL_DATABASE") or "railway",
    )


def load_real_completed_journeys() -> tuple[pd.DataFrame, pd.DataFrame]:
    """Fetch real completed journeys and the route catalog from MySQL."""
    conn = get_db_connection()
    try:
        completed_sql = """
            SELECT
                j.journey_id,
                j.route_id,
                r.route_name,
                s1.city AS origin_city,
                s2.city AS destination_city,
                CAST(r.distance_km AS DOUBLE) AS distance_km,
                HOUR(j.departure_date_time) AS hour,
                WEEKDAY(j.departure_date_time) AS weekday,
                MONTH(j.departure_date_time) AS month,
                CASE WHEN WEEKDAY(j.departure_date_time) IN (4, 5) THEN 1 ELSE 0 END AS is_weekend,
                CASE WHEN DATE_FORMAT(j.departure_date_time, '%m-%d') IN
                    ('01-07','01-25','03-20','04-25','05-01','07-23') THEN 1 ELSE 0 END AS is_holiday,
                t.type AS train_type,
                CAST(j.delay_minutes AS DOUBLE) AS delay_minutes
            FROM journey_instance j
            JOIN route r ON r.route_id = j.route_id
            JOIN station s1 ON s1.station_id = r.origin_station_id
            JOIN station s2 ON s2.station_id = r.destination_station_id
            JOIN train t ON t.train_id = j.train_id
            WHERE j.status = 'completed' AND j.actual_arrival_date_time IS NOT NULL
            ORDER BY j.journey_id
        """
        routes_sql = """
            SELECT
                r.route_id,
                r.route_name,
                s1.city AS origin_city,
                s2.city AS destination_city,
                CAST(r.distance_km AS DOUBLE) AS distance_km
            FROM route r
            JOIN station s1 ON s1.station_id = r.origin_station_id
            JOIN station s2 ON s2.station_id = r.destination_station_id
            ORDER BY r.route_id
        """
        with conn.cursor(dictionary=True) as cur:
            cur.execute(completed_sql)
            real_df = pd.DataFrame(cur.fetchall())
            cur.execute(routes_sql)
            routes_df = pd.DataFrame(cur.fetchall())
    finally:
        conn.close()

    real_df["is_synthetic"] = 0
    return real_df, routes_df


def generate_synthetic_rows(routes_df: pd.DataFrame, n_rows: int = 3000, seed: int = 42) -> pd.DataFrame:
    """
    Generate n_rows synthetic delay observations matching the seed's logical patterns:
    rush hours, summer heat, Fridays/holidays, train type, route bottlenecks, and noise.
    """
    rng = np.random.default_rng(seed)
    routes_records = routes_df.to_dict("records")
    n_routes = len(routes_records)

    rows = []
    for i in range(n_rows):
        route = routes_records[int(rng.integers(0, n_routes))]
        distance_km = float(route["distance_km"])
        base_delay = ROUTE_BASE_DELAYS.get(route["route_name"], 10)

        hour = int(rng.integers(5, 24))
        month = int(rng.integers(1, 13))
        weekday = int(rng.integers(0, 7))  # 0=Mon .. 4=Fri .. 6=Sun
        is_weekend = 1 if weekday in (4, 5) else 0
        is_holiday = 1 if rng.random() < 0.04 else 0
        train_type = "express" if rng.random() < 0.6 else "normal"

        delay = float(base_delay)

        # Rush hours
        if 7 <= hour <= 9:
            delay += 13
        elif 16 <= hour <= 19:
            delay += 16
        elif hour >= 20:
            delay += 4
        else:
            delay += 1

        # Summer heat (Jun-Aug)
        if 6 <= month <= 8:
            delay += 14 if distance_km >= 350 else 9

        # Fridays (weekday == 4 in Python) & holidays
        if weekday == 4 or is_holiday == 1:
            delay += 9 if distance_km >= 180 else -3

        if train_type == "normal":
            delay += 6

        delay += round(distance_km * 0.012)
        delay += float(rng.normal(0.0, 2.2))

        rows.append(
            {
                "journey_id": -1 - i,
                "route_id": int(route["route_id"]),
                "route_name": route["route_name"],
                "origin_city": route["origin_city"],
                "destination_city": route["destination_city"],
                "distance_km": distance_km,
                "hour": hour,
                "weekday": weekday,
                "month": month,
                "is_weekend": is_weekend,
                "is_holiday": is_holiday,
                "train_type": train_type,
                "delay_minutes": float(max(0, round(delay))),
                "is_synthetic": 1,
            }
        )

    return pd.DataFrame(rows)


def build_dataset(n_synthetic: int = 3000, save_csv: bool = True) -> pd.DataFrame:
    real_df, routes_df = load_real_completed_journeys()
    synth_df = generate_synthetic_rows(routes_df, n_rows=n_synthetic)
    combined = pd.concat([real_df, synth_df], ignore_index=True)

    if save_csv:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        out_path = DATA_DIR / "delay_training_data.csv"
        combined.to_csv(out_path, index=False)

    return combined


if __name__ == "__main__":
    df = build_dataset(n_synthetic=3000, save_csv=True)
    n_real = int((df["is_synthetic"] == 0).sum())
    n_synth = int((df["is_synthetic"] == 1).sum())
    print(f"Dataset built: {n_real} real MySQL rows + {n_synth} synthetic rows = {len(df)} total rows.")
    print(f"Saved to {DATA_DIR / 'delay_training_data.csv'}")
