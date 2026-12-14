# Smart Route Recommendation — API Contracts

All endpoints below require authentication (`protect` middleware via HTTP-only JWT cookie `accessToken` or `Authorization: Bearer <token>`) and use a dedicated higher rate limiter (`600 requests / 15 min per IP`).

---

## 1. `GET /api/routes/recommend`

Computes the optimal routes between two stations with one McRAPTOR Pareto search (all journeys of at most three trains that no other journey beats on time, fare, expected delay and transfers at once), then picks the best of that set for each priority (`fastest`, `cheapest`, `safest`), plus an optional `custom` priority when slider weights are provided.

### Query Parameters

| Parameter | Type | Required | Description |
|---|---|---|---|
| `from` | string \| int | Yes | Origin station ID, city name, or station name (e.g. `Cairo`) |
| `to` | string \| int | Yes | Destination station ID, city name, or station name (e.g. `Aswan`) |
| `date` | string | No | Optional departure date `YYYY-MM-DD` (must not be in the past) |
| `priority` | string | No | Primary priority for the search trace: `fastest` (default), `cheapest`, `safest` |
| `time` | number | No | Custom weight for travel + waiting minutes (`>= 0`) |
| `price` | number | No | Custom weight for total ticket price in EGP (`>= 0`) |
| `delay` | number | No | Custom weight for expected delay minutes (`>= 0`) |
| `transfers` | number | No | Custom penalty weight per train transfer (`>= 0`) |
| `excludeJourneyIds` | string | No | Comma-separated positive integers (e.g. `425,453`) for non-destructive replanning |
| `excludeTrainIds` | string | No | Comma-separated positive integers (e.g. `4,5`) to exclude specific trains |

### Success Response (`200 OK`)

```json
{
  "success": true,
  "found": true,
  "origin": {
    "station_id": 1,
    "station_name": "Cairo Station",
    "city": "Cairo"
  },
  "destination": {
    "station_id": 11,
    "station_name": "Aswan Station",
    "city": "Aswan"
  },
  "date": null,
  "selectedPriority": "fastest",
  "delaySource": "model",
  "fallbackReason": null,
  "recommendations": {
    "fastest": {
      "found": true,
      "priority": "fastest",
      "cost": 592.18,
      "totals": {
        "total_time_minutes": 570,
        "ride_time_minutes": 540,
        "wait_time_minutes": 30,
        "total_price": 450,
        "expected_delay_minutes": 35.9,
        "transfers": 1
      },
      "segments": [
        {
          "journey_id": 425,
          "train_id": 4,
          "train_number": "T004",
          "train_type": "express",
          "route_id": 21,
          "route_name": "Cairo - Asyut",
          "from_station_id": 1,
          "from_station": "Cairo Station",
          "from_city": "Cairo",
          "to_station_id": 8,
          "to_station": "Asyut Station",
          "to_city": "Asyut",
          "departure": "2026-12-04T06:00:00.000Z",
          "arrival": "2026-12-04T10:00:00.000Z",
          "duration_minutes": 240,
          "distance_km": 380,
          "price": 190,
          "expected_delay": 24.1,
          "available_seats": 20,
          "wait_before_minutes": 0
        }
      ],
      "transfersDetail": [
        {
          "station_id": 8,
          "city": "Asyut",
          "wait_minutes": 30
        }
      ],
      "explanation": "Selected for fastest: 9h 30m, EGP 450, 1 transfer (30 min at Asyut). Highest segment delay: Cairo - Asyut (~24.1 min expected)."
    },
    "cheapest": { "...": "same shape, without trace" },
    "safest": { "...": "same shape, without trace" }
  },
  "alternatives": [
    {
      "totals": { "total_time_minutes": 570, "ride_time_minutes": 540, "wait_time_minutes": 30, "total_price": 450, "expected_delay_minutes": 48.3, "transfers": 1 },
      "segments": [ { "...": "same shape as in recommendations" } ],
      "chosenFor": ["fastest", "safest"]
    }
  ],
  "trace": {
    "maxSteps": 450,
    "truncated": false,
    "steps": [
      {
        "step": 1,
        "type": "relax",
        "fromStationId": 1,
        "fromCity": "Cairo",
        "toStationId": 8,
        "toCity": "Asyut",
        "journeyId": 425,
        "kind": "ride",
        "waitMinutes": 0,
        "edgeCost": 244.82,
        "newCost": 244.82
      },
      {
        "step": 2,
        "type": "visit",
        "nodeId": "ARR:425",
        "stationId": 8,
        "stationName": "Asyut Station",
        "city": "Asyut",
        "time": "2026-12-04T10:00:00.000Z",
        "cost": 244.82,
        "totalTime": 240,
        "totalPrice": 190,
        "totalDelay": 24.1,
        "transfers": 0
      },
      {
        "step": 3,
        "type": "path",
        "fromStationId": 1,
        "fromCity": "Cairo",
        "toStationId": 8,
        "toCity": "Asyut",
        "journeyId": 425,
        "kind": "ride",
        "waitMinutes": 0,
        "cost": 244.82
      }
    ]
  },
  "meta": {
    "algorithm": "mcraptor",
    "paretoOptionCount": 3,
    "referenceTime": "2026-12-03T21:00:00.000Z",
    "stationCount": 11,
    "totalScheduledJourneys": 145,
    "candidateJourneyCount": 145,
    "excludedJourneyIds": [],
    "excludedTrainIds": [],
    "fallbackReason": null
  }
}
```

`alternatives` lists the Pareto set (at most 12, quickest first): every journey no other journey beats on duration, fare, expected delay and transfers at once. Each recommendation is one of them; `chosenFor` names the priorities that picked it. The trace records the Pareto search, scored with the weights of the selected priority: a `relax` step for each ride (and change of train) of a journey the search keeps, then a `visit` of the station it reaches. Why this algorithm: [ALGORITHM_ANALYSIS.md](ALGORITHM_ANALYSIS.md).

### Error Responses (`400 Bad Request`)

| `code` | Example Reason |
|---|---|
| `MISSING_PARAMS` | `from` or `to` missing |
| `UNKNOWN_STATION` | Station name/city/id not found |
| `SAME_STATION` | `from` and `to` resolve to the same station |
| `INVALID_PRIORITY` | `priority` not in `fastest \| cheapest \| safest` |
| `INVALID_DATE` | `date` not formatted as `YYYY-MM-DD` |
| `PAST_DATE` | `date` is earlier than today |
| `INVALID_WEIGHTS` | Negative, non-numeric, or all-zero weights |
| `INVALID_FILTER_IDS` | `excludeJourneyIds` / `excludeTrainIds` contain non-positive or non-integer values |

```json
{
  "success": false,
  "code": "SAME_STATION",
  "message": "Origin and destination stations must be different"
}
```

---

## 2. `GET /api/routes/delay-heatmap`

Returns predicted expected delay per route for a given hour (`0–23`) and optional `date` (`YYYY-MM-DD`) or `month` (`1–12`).

### Query Parameters

| Parameter | Type | Required | Description |
|---|---|---|---|
| `hour` | integer (`0..23`) | No | Defaults to current hour |
| `date` | string (`YYYY-MM-DD`) | No | Optional date used for month & weekday features |
| `month` | integer (`1..12`) | No | Optional month override when `date` is omitted |

### Success Response (`200 OK`)

```json
{
  "success": true,
  "hour": 8,
  "month": 12,
  "weekday": 3,
  "delaySource": "model",
  "fallbackReason": null,
  "routes": [
    {
      "route_id": 1,
      "route_name": "Cairo - Alexandria",
      "origin_station": "Cairo Station",
      "origin_city": "Cairo",
      "destination_station": "Sidi Gaber Station",
      "destination_city": "Alexandria",
      "distance_km": 225,
      "expected_delay_minutes": 24.9,
      "severity": "medium"
    }
  ]
}
```

---

## 3. `GET /api/ai/status`

Checks Python AI microservice health. Always returns `200 OK` so the frontend can safely inspect mode/fallback status even when Python is offline.

### Response (`200 OK`, Python UP)
```json
{
  "success": true,
  "available": true,
  "mode": "model",
  "fallback": "historical_average",
  "health": {
    "status": "ok",
    "model_loaded": true,
    "model_version": "rf-v1"
  },
  "modelInfo": { "...": "metrics.json payload" }
}
```

### Response (`200 OK`, Python DOWN)
```json
{
  "success": true,
  "available": false,
  "mode": "historical_average",
  "fallback": "historical_average",
  "reason": "fetch failed"
}
```

---

## 4. `GET /api/ai/model-info`

Passthrough endpoint for the trained model metrics (`MAE`, `RMSE`, `R²`, baseline comparison, and feature importances).

### Response (`200 OK`, Python UP)
```json
{
  "success": true,
  "available": true,
  "fallback": "historical_average",
  "modelInfo": {
    "model_name": "RandomForestRegressor",
    "model_version": "rf-v1",
    "dataset": {
      "real_total_rows": 384,
      "real_train_rows": 288,
      "real_test_rows": 96,
      "synthetic_train_rows": 3000
    },
    "metrics": {
      "random_forest": { "mae": 3.124, "rmse": 4.239, "r2": 0.8829 },
      "baseline_route_average": { "mae": 8.619, "rmse": 10.677, "r2": 0.2574 }
    },
    "feature_importances": [
      { "feature": "hour", "importance": 0.336 }
    ]
  }
}
```

### Response (`200 OK`, Python DOWN)
```json
{
  "success": true,
  "available": false,
  "fallback": "historical_average",
  "modelInfo": null,
  "reason": "fetch failed"
}
```
